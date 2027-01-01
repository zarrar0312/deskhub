// Persistent Home redesign state store (specs 02, 03, 04, 05, 06).
// Atomic JSON under settingsDir/home-state.json. Holds real user data only — never hardcodes samples.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { readJson, writeJsonAtomic } = require('./json-store');

const DEFAULT_CATEGORIES = ['AI Assistants', 'Search', 'Local'];
const MAX_REWIND = 5;
const MAX_RECENT = 12;

function defaultCategoryForPlatform(p) {
  if (!p) return 'AI Assistants';
  if (p.kind === 'local' || p.isLocal) return 'Local';
  const id = String(p.id || '').toLowerCase();
  const host = String(p.startUrl || '').toLowerCase();
  if (id === 'perplexity' || host.includes('perplexity.ai')) return 'Search';
  if (id === 'chess' || host.includes('chess.com')) return 'Play';
  return 'AI Assistants';
}

function makeDefaultState() {
  return {
    schemaVersion: 1,
    categories: [...DEFAULT_CATEGORIES],
    platformMeta: {}, // { [platformId]: { category, accountId, lastOpenedAt, useCount, order } }
    savedLayouts: [], // [{ id, name, panes: [{ platformId, accountId, url }], direction, createdAt }]
    rewindHistory: [], // [{ id, panes: [{ platformId, accountId, url }], direction, savedAt }] max 5 distinct
    recentItems: [], // [{ platformId, accountId, openedAt }]
    hiddenBuiltIns: [], // built-in platform IDs removed from home grid (undoable; keeps logins/cookies)
    askPair: [], // [platformId1, platformId2]
    prefs: {
      railPinned: false,
      viewMode: 'grid', // 'grid' | 'list'
      showPagePreviews: true,
    },
  };
}

function arrangementKey(panes = [], direction = 'horizontal') {
  const norm = (Array.isArray(panes) ? panes : [])
    .filter((p) => p && p.platformId)
    .map((p) => `${p.platformId}:${p.accountId || 'guest'}`)
    .join('|');
  return `${direction}::${norm}`;
}

function createHomeStore({ settingsDir, logger, fsImpl = fs }) {
  const filePath = path.join(settingsDir, 'home-state.json');
  let state = makeDefaultState();

  function persist() {
    try {
      fsImpl.mkdirSync(path.dirname(filePath), { recursive: true });
      writeJsonAtomic(filePath, state, fsImpl);
      return { ok: true };
    } catch (err) {
      if (logger) logger.warn('homeStore.write', { reason: err.code || 'unknown' }, 'failed');
      return { ok: false };
    }
  }

  function load() {
    const res = readJson(filePath, fsImpl);
    if (res.ok && res.data && typeof res.data === 'object') {
      const d = res.data;
      state = {
        schemaVersion: 1,
        categories: Array.isArray(d.categories) && d.categories.length > 0
          ? d.categories.filter((c) => typeof c === 'string' && c.trim() && c.trim().toLowerCase() !== 'all').slice(0, 40)
          : [...DEFAULT_CATEGORIES],
        platformMeta: d.platformMeta && typeof d.platformMeta === 'object' && !Array.isArray(d.platformMeta) ? { ...d.platformMeta } : {},
        savedLayouts: Array.isArray(d.savedLayouts) ? d.savedLayouts.slice(0, 50) : [],
        rewindHistory: Array.isArray(d.rewindHistory) ? d.rewindHistory.slice(-MAX_REWIND) : [],
        recentItems: Array.isArray(d.recentItems) ? d.recentItems.slice(0, MAX_RECENT) : [],
        hiddenBuiltIns: Array.isArray(d.hiddenBuiltIns) ? d.hiddenBuiltIns.filter((x) => typeof x === 'string') : [],
        askPair: Array.isArray(d.askPair) ? d.askPair.filter((x) => typeof x === 'string').slice(0, 2) : [],
        prefs: {
          railPinned: Boolean(d.prefs?.railPinned),
          viewMode: d.prefs?.viewMode === 'list' ? 'list' : 'grid',
          showPagePreviews: d.prefs?.showPagePreviews !== false,
        },
      };
    } else {
      state = makeDefaultState();
    }
    return get();
  }

  function get() {
    return JSON.parse(JSON.stringify(state));
  }

  function setPrefs(patch) {
    if (!patch || typeof patch !== 'object') return get();
    if (typeof patch.railPinned === 'boolean') state.prefs.railPinned = patch.railPinned;
    if (patch.viewMode === 'grid' || patch.viewMode === 'list') state.prefs.viewMode = patch.viewMode;
    if (typeof patch.showPagePreviews === 'boolean') state.prefs.showPagePreviews = patch.showPagePreviews;
    persist();
    return get();
  }

  function ensureCategory(name) {
    const clean = String(name || '').trim().slice(0, 24);
    if (!clean || clean.toLowerCase() === 'all') return null;
    const existing = state.categories.find((c) => c.toLowerCase() === clean.toLowerCase());
    if (existing) return existing;
    state.categories.push(clean);
    return clean;
  }

  function addCategory(name) {
    const clean = String(name || '').trim().slice(0, 24);
    if (!clean) return { ok: false, reason: 'empty' };
    if (clean.toLowerCase() === 'all') return { ok: false, reason: 'reserved' };
    if (state.categories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      return { ok: false, reason: 'duplicate' };
    }
    state.categories.push(clean);
    persist();
    return { ok: true, state: get(), name: clean };
  }

  function renameCategory(oldName, newName) {
    const clean = String(newName || '').trim().slice(0, 24);
    if (!oldName || String(oldName).toLowerCase() === 'all') return { ok: false, reason: 'reserved' };
    if (!clean || clean.toLowerCase() === 'all') return { ok: false, reason: 'invalid' };
    const idx = state.categories.indexOf(oldName);
    if (idx === -1) return { ok: false, reason: 'not-found' };
    if (state.categories.some((c, i) => i !== idx && c.toLowerCase() === clean.toLowerCase())) {
      return { ok: false, reason: 'duplicate' };
    }
    state.categories[idx] = clean;
    for (const meta of Object.values(state.platformMeta)) {
      if (meta && meta.category === oldName) meta.category = clean;
    }
    persist();
    return { ok: true, state: get() };
  }

  function moveCategory(name, delta) {
    const idx = state.categories.indexOf(name);
    if (idx === -1) return { ok: false };
    const nextIdx = Math.max(0, Math.min(state.categories.length - 1, idx + (delta > 0 ? 1 : -1)));
    if (nextIdx === idx) return { ok: true, state: get() };
    const [item] = state.categories.splice(idx, 1);
    state.categories.splice(nextIdx, 0, item);
    persist();
    return { ok: true, state: get() };
  }

  function deleteCategory(name) {
    if (!name || String(name).toLowerCase() === 'all') return { ok: false, reason: 'reserved' };
    const idx = state.categories.indexOf(name);
    if (idx === -1) return { ok: false };
    state.categories.splice(idx, 1);
    // Keep all cards — clear their deleted category so they remain under All.
    for (const meta of Object.values(state.platformMeta)) {
      if (meta && meta.category === name) meta.category = null;
    }
    persist();
    return { ok: true, state: get() };
  }

  function updatePlatformMeta(platformId, patch) {
    if (!platformId || typeof platformId !== 'string') return get();
    const cur = state.platformMeta[platformId] || {};
    const next = { ...cur };
    if ('category' in patch) {
      next.category = patch.category ? (ensureCategory(patch.category) || null) : null;
    }
    if ('accountId' in patch) {
      next.accountId = typeof patch.accountId === 'string' && patch.accountId ? patch.accountId : null;
    }
    if ('order' in patch && Number.isFinite(patch.order)) next.order = patch.order;
    if ('displayName' in patch) {
      next.displayName = typeof patch.displayName === 'string' && patch.displayName.trim() ? patch.displayName.trim().slice(0, 48) : null;
    }
    if (patch.recordOpen) {
      const nowIso = new Date().toISOString();
      next.lastOpenedAt = nowIso;
      next.useCount = (Number(next.useCount) || 0) + 1;
      state.recentItems = [
        { platformId, accountId: next.accountId || null, openedAt: nowIso },
        ...state.recentItems.filter((r) => r.platformId !== platformId),
      ].slice(0, MAX_RECENT);
    }
    state.platformMeta[platformId] = next;
    persist();
    return get();
  }

  function setPlatformOrder(orderedIds) {
    if (!Array.isArray(orderedIds)) return get();
    orderedIds.forEach((id, idx) => {
      if (typeof id === 'string') {
        state.platformMeta[id] = { ...(state.platformMeta[id] || {}), order: idx + 1 };
      }
    });
    persist();
    return get();
  }

  function setHidden(platformId, hidden) {
    if (typeof platformId !== 'string') return get();
    if (hidden) {
      if (!state.hiddenBuiltIns.includes(platformId)) state.hiddenBuiltIns.push(platformId);
    } else {
      state.hiddenBuiltIns = state.hiddenBuiltIns.filter((x) => x !== platformId);
    }
    persist();
    return get();
  }

  function saveLayout({ name, panes, direction = 'horizontal' }) {
    const validPanes = (Array.isArray(panes) ? panes : [])
      .filter((p) => p && typeof p.platformId === 'string' && p.platformId)
      .slice(0, 4)
      .map((p) => ({
        platformId: p.platformId,
        accountId: typeof p.accountId === 'string' ? p.accountId : null,
        url: typeof p.url === 'string' ? p.url : '',
      }));
    if (validPanes.length === 0) return { ok: false, reason: 'empty' };
    const cleanName = String(name || '').trim().slice(0, 40) || 'Saved layout';
    const layout = {
      id: `lay_${crypto.randomUUID().slice(0, 8)}`,
      name: cleanName,
      panes: validPanes,
      direction: direction === 'vertical' ? 'vertical' : 'horizontal',
      createdAt: new Date().toISOString(),
    };
    state.savedLayouts.unshift(layout);
    state.savedLayouts = state.savedLayouts.slice(0, 50);
    persist();
    return { ok: true, layout, state: get() };
  }

  function renameLayout(id, name) {
    const target = state.savedLayouts.find((l) => l.id === id);
    const clean = String(name || '').trim().slice(0, 40);
    if (!target || !clean) return { ok: false };
    target.name = clean;
    persist();
    return { ok: true, state: get() };
  }

  function deleteLayout(id) {
    state.savedLayouts = state.savedLayouts.filter((l) => l.id !== id);
    persist();
    return { ok: true, state: get() };
  }

  function pushRewindSnapshot({ panes, direction = 'horizontal' }) {
    const validPanes = (Array.isArray(panes) ? panes : [])
      .filter((p) => p && typeof p.platformId === 'string' && p.platformId)
      .slice(0, 4)
      .map((p) => ({
        platformId: p.platformId,
        accountId: typeof p.accountId === 'string' ? p.accountId : null,
        url: typeof p.url === 'string' ? p.url : '',
      }));
    if (validPanes.length === 0) return get();
    const key = arrangementKey(validPanes, direction);
    const existingIdx = state.rewindHistory.findIndex((r) => arrangementKey(r.panes, r.direction) === key);
    if (existingIdx !== -1) {
      // Refresh timestamp and move to newest spot so history holds 5 DISTINCT arrangements.
      state.rewindHistory.splice(existingIdx, 1);
    }
    state.rewindHistory.push({
      id: `rw_${crypto.randomUUID().slice(0, 8)}`,
      panes: validPanes,
      direction: direction === 'vertical' ? 'vertical' : 'horizontal',
      savedAt: new Date().toISOString(),
    });
    state.rewindHistory = state.rewindHistory.slice(-MAX_REWIND);
    persist();
    return get();
  }

  function setAskPair(pair) {
    if (!Array.isArray(pair)) return get();
    state.askPair = pair.filter((x) => typeof x === 'string' && x).slice(0, 2);
    persist();
    return get();
  }

  return {
    load,
    get,
    setPrefs,
    addCategory,
    renameCategory,
    moveCategory,
    deleteCategory,
    updatePlatformMeta,
    setPlatformOrder,
    setHidden,
    saveLayout,
    renameLayout,
    deleteLayout,
    pushRewindSnapshot,
    setAskPair,
    defaultCategoryForPlatform,
  };
}

module.exports = {
  DEFAULT_CATEGORIES,
  MAX_REWIND,
  defaultCategoryForPlatform,
  arrangementKey,
  createHomeStore,
};
