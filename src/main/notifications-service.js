// Offline-first notification data layer (spec 15).
// Main process owns network checks, validation, ETag caching, merging, and expiry.
// Renderer only receives sanitized plain-text records over narrow IPC.

const fs = require('fs');
const path = require('path');
const { readJson, writeJsonAtomic } = require('./json-store');

const MAX_ITEMS = 100;
const REQUEST_TIMEOUT_MS = 10 * 1000;
const BACKOFF_MS = [5000, 10000, 20000, 40000, 80000, 160000, 300000];
const POLL_INTERVAL_MS = 6 * 60 * 60 * 1000;
const MINIMIZED_PAUSE_MS = 30 * 60 * 1000;
const ALLOWED_TYPES = new Set(['app-update', 'info', 'warning', 'download']);

function collapseWhitespace(str) {
  return String(str).replace(/\s+/g, ' ').trim();
}

function sanitizeHttpsUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function parseIsoUtc(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

function validateNotification(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = typeof raw.id === 'string' ? collapseWhitespace(raw.id) : '';
  if (!id || id.length > 120) return null;

  const title = typeof raw.title === 'string' ? collapseWhitespace(raw.title) : '';
  if (!title || title.length > 80) return null;

  const body = typeof raw.body === 'string' ? collapseWhitespace(raw.body).slice(0, 400) : '';
  const createdAt = parseIsoUtc(raw.createdAt);
  if (!createdAt) return null;

  const expiresAt = raw.expiresAt === null || raw.expiresAt === undefined ? null : parseIsoUtc(raw.expiresAt);
  if (raw.expiresAt !== null && raw.expiresAt !== undefined && !expiresAt) return null;

  const type = ALLOWED_TYPES.has(raw.type) ? raw.type : 'info';
  const source = raw.source === 'local' ? 'local' : 'remote';
  const url = sanitizeHttpsUrl(raw.url);
  const readAt = raw.readAt ? parseIsoUtc(raw.readAt) : null;

  return { id, source, type, title, body, createdAt, expiresAt, url, readAt };
}

function isExpired(item, nowMs) {
  if (!item.expiresAt) return false;
  const exp = Date.parse(item.expiresAt);
  return Number.isFinite(exp) && exp <= nowMs;
}

function sortNewestFirst(items) {
  return items.slice().sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

function mergeNotifications(existing, incoming, nowMs = Date.now()) {
  const byId = new Map();
  for (const raw of Array.isArray(existing) ? existing : []) {
    const item = validateNotification(raw);
    if (item && !isExpired(item, nowMs)) byId.set(item.id, item);
  }
  for (const raw of Array.isArray(incoming) ? incoming : []) {
    const item = validateNotification(raw);
    if (!item || isExpired(item, nowMs)) continue;
    const prev = byId.get(item.id);
    // Remote wins on content; local readAt is strictly preserved.
    byId.set(item.id, { ...item, readAt: prev ? prev.readAt : null });
  }
  return sortNewestFirst([...byId.values()]).slice(0, MAX_ITEMS);
}

// Strict semver comparison (spec 15 §5). Handles optional leading 'v' and pre-release identifiers.
function parseSemver(ver) {
  const clean = String(ver || '').trim().replace(/^v/i, '');
  const m = clean.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/);
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    pre: m[4] ? m[4].split('.') : [],
  };
}

function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  for (const key of ['major', 'minor', 'patch']) {
    if (pa[key] !== pb[key]) return pa[key] > pb[key] ? 1 : -1;
  }
  if (pa.pre.length === 0 && pb.pre.length === 0) return 0;
  if (pa.pre.length === 0) return 1;
  if (pb.pre.length === 0) return -1;
  const len = Math.max(pa.pre.length, pb.pre.length);
  for (let i = 0; i < len; i += 1) {
    const xa = pa.pre[i];
    const xb = pb.pre[i];
    if (xa === undefined) return -1;
    if (xb === undefined) return 1;
    const na = /^\d+$/.test(xa);
    const nb = /^\d+$/.test(xb);
    if (na && nb) {
      const diff = Number(xa) - Number(xb);
      if (diff !== 0) return diff > 0 ? 1 : -1;
    } else if (na !== nb) {
      return na ? -1 : 1;
    } else if (xa !== xb) {
      return xa > xb ? 1 : -1;
    }
  }
  return 0;
}

function createDevFixtureItems(nowMs = Date.now()) {
  const iso = (offsetMs) => new Date(nowMs - offsetMs).toISOString();
  return [
    {
      id: 'fixture-update-001',
      source: 'remote',
      type: 'app-update',
      title: 'DeskHub 0.2.0 available',
      body: 'Improved top bar alignment, offline caching, and faster startup on Windows.',
      createdAt: iso(2 * 60 * 60 * 1000),
      expiresAt: null,
      url: 'https://example.com/deskhub/releases/0.2.0',
      readAt: null,
    },
    {
      id: 'fixture-info-002',
      source: 'remote',
      type: 'info',
      title: 'Offline mode ready',
      body: 'Your notifications stay cached locally and sync silently when connected.',
      createdAt: iso(24 * 60 * 60 * 1000),
      expiresAt: null,
      url: null,
      readAt: null,
    },
    {
      id: 'fixture-warning-003',
      source: 'remote',
      type: 'warning',
      title: 'Display scale check recommended',
      body: 'Verify layout spacing when switching between 100%, 125%, and 150% Windows display scaling.',
      createdAt: iso(3 * 24 * 60 * 60 * 1000),
      expiresAt: null,
      url: null,
      readAt: iso(2 * 24 * 60 * 60 * 1000),
    },
  ];
}

function createNotificationsService({
  settingsDir,
  logger,
  endpointUrl = null,
  fetchImpl = null,
  fixtureProvider = null,
  fsImpl = fs,
  now = () => Date.now(),
  onUpdate = () => {},
}) {
  const cachePath = path.join(settingsDir, 'notifications-cache.json');
  let items = [];
  let lastCheckedAt = null;
  let etag = null;
  let hasFetchedOnce = false;
  let inFlight = null;
  let backoffStep = 0;
  let backoffTimer = null;
  let pollTimer = null;
  let startupTimer = null;
  let minimizedAt = null;

  function persist() {
    try {
      fsImpl.mkdirSync(path.dirname(cachePath), { recursive: true });
      writeJsonAtomic(cachePath, { v: 1, lastCheckedAt, etag, items }, fsImpl);
    } catch {
      if (logger) logger.warn('notifications.persist', {}, 'failed to write cache');
    }
  }

  function load() {
    const res = readJson(cachePath, fsImpl);
    const nowMs = now();
    if (res.ok && res.data && typeof res.data === 'object') {
      lastCheckedAt = parseIsoUtc(res.data.lastCheckedAt);
      etag = typeof res.data.etag === 'string' ? res.data.etag : null;
      items = mergeNotifications([], res.data.items, nowMs);
      if (Array.isArray(res.data.items) && res.data.items.length > items.length) {
        persist();
      }
    } else if (typeof fixtureProvider === 'function') {
      items = mergeNotifications([], fixtureProvider(nowMs), nowMs);
      persist();
    } else {
      items = [];
    }
    return getState();
  }

  function getUnreadCount() {
    return items.reduce((acc, item) => acc + (item.readAt ? 0 : 1), 0);
  }

  function getState() {
    const nowMs = now();
    items = sortNewestFirst(items.filter((item) => !isExpired(item, nowMs))).slice(0, MAX_ITEMS);
    return {
      items: items.map((item) => ({ ...item })),
      unreadCount: getUnreadCount(),
      lastCheckedAt,
      loading: Boolean(inFlight) && items.length === 0 && !hasFetchedOnce,
      configured: Boolean(sanitizeHttpsUrl(endpointUrl)),
    };
  }

  function clearBackoff() {
    if (backoffTimer) {
      clearTimeout(backoffTimer);
      backoffTimer = null;
    }
    backoffStep = 0;
  }

  function scheduleBackoff() {
    if (backoffTimer) return;
    const delay = BACKOFF_MS[Math.min(backoffStep, BACKOFF_MS.length - 1)];
    backoffStep += 1;
    backoffTimer = setTimeout(() => {
      backoffTimer = null;
      refresh({ isRetry: true }).catch(() => {});
    }, delay);
    if (backoffTimer.unref) backoffTimer.unref();
  }

  async function refresh({ isRetry = false } = {}) {
    if (!isRetry) clearBackoff();
    if (inFlight) return inFlight;

    inFlight = (async () => {
      const nowMs = now();
      const safeEndpoint = sanitizeHttpsUrl(endpointUrl);
      if (!safeEndpoint) {
        if (typeof fixtureProvider === 'function') {
          items = mergeNotifications(items, fixtureProvider(nowMs), nowMs);
          lastCheckedAt = new Date(nowMs).toISOString();
          hasFetchedOnce = true;
          persist();
          const state = getState();
          onUpdate(state);
          return state;
        }
        hasFetchedOnce = true;
        return getState();
      }

      const doFetch = fetchImpl || globalThis.fetch;
      if (typeof doFetch !== 'function') {
        hasFetchedOnce = true;
        return getState();
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const headers = { Accept: 'application/json' };
        if (etag) headers['If-None-Match'] = etag;
        const response = await doFetch(safeEndpoint, {
          method: 'GET',
          headers,
          signal: controller.signal,
        });
        clearTimeout(timeout);
        if (response.status === 304) {
          lastCheckedAt = new Date(now()).toISOString();
          hasFetchedOnce = true;
          clearBackoff();
          persist();
          const state = getState();
          onUpdate(state);
          return state;
        }
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const nextEtag = response.headers && typeof response.headers.get === 'function' ? response.headers.get('etag') : null;
        if (nextEtag) etag = nextEtag;
        const payload = await response.json();
        const records = Array.isArray(payload) ? payload : (payload && Array.isArray(payload.items) ? payload.items : []);
        items = mergeNotifications(items, records, now());
        lastCheckedAt = new Date(now()).toISOString();
        hasFetchedOnce = true;
        clearBackoff();
        persist();
        const state = getState();
        onUpdate(state);
        return state;
      } catch {
        clearTimeout(timeout);
        hasFetchedOnce = true;
        if (logger) logger.warn('notifications.refresh', {}, 'silent background fetch failure');
        scheduleBackoff();
        return getState();
      } finally {
        inFlight = null;
      }
    })();

    return inFlight;
  }

  function markRead(id) {
    if (typeof id !== 'string' || !id) return getState();
    const target = items.find((item) => item.id === id);
    if (target && !target.readAt) {
      target.readAt = new Date(now()).toISOString();
      persist();
      const state = getState();
      onUpdate(state);
      return state;
    }
    return getState();
  }

  function markAllRead() {
    const ts = new Date(now()).toISOString();
    let changed = false;
    for (const item of items) {
      if (!item.readAt) {
        item.readAt = ts;
        changed = true;
      }
    }
    if (changed) {
      persist();
      const state = getState();
      onUpdate(state);
      return state;
    }
    return getState();
  }

  function resolveOpenableUrl(id) {
    if (typeof id !== 'string' || !id) return null;
    const item = items.find((entry) => entry.id === id);
    if (!item || !item.url) return null;
    return sanitizeHttpsUrl(item.url);
  }

  function startSchedule() {
    stopSchedule();
    startupTimer = setTimeout(() => {
      startupTimer = null;
      refresh().catch(() => {});
    }, 3000);
    if (startupTimer.unref) startupTimer.unref();

    pollTimer = setInterval(() => {
      if (minimizedAt !== null && (now() - minimizedAt) > MINIMIZED_PAUSE_MS) return;
      refresh().catch(() => {});
    }, POLL_INTERVAL_MS);
    if (pollTimer.unref) pollTimer.unref();
  }

  function stopSchedule() {
    if (startupTimer) {
      clearTimeout(startupTimer);
      startupTimer = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    clearBackoff();
  }

  function setMinimized(isMinimized) {
    if (isMinimized) {
      if (minimizedAt === null) minimizedAt = now();
    } else {
      const wasPaused = minimizedAt !== null && (now() - minimizedAt) > MINIMIZED_PAUSE_MS;
      minimizedAt = null;
      if (wasPaused) refresh().catch(() => {});
    }
  }

  return {
    load,
    getState,
    refresh,
    markRead,
    markAllRead,
    resolveOpenableUrl,
    startSchedule,
    stopSchedule,
    setMinimized,
    cachePath,
  };
}

module.exports = {
  MAX_ITEMS,
  REQUEST_TIMEOUT_MS,
  POLL_INTERVAL_MS,
  MINIMIZED_PAUSE_MS,
  collapseWhitespace,
  sanitizeHttpsUrl,
  validateNotification,
  mergeNotifications,
  compareSemver,
  createDevFixtureItems,
  createNotificationsService,
};
