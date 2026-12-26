// Hidden persistent model download/install registry in userData, written atomically.
// Ollama owns all model blobs/manifests; on startup and refresh we reconcile strictly with GET /api/tags.

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SCHEMA_VERSION = 1;
const IN_FLIGHT_STATES = new Set(['queued', 'downloading', 'verifying']);

function normalizeTagName(tag) {
  const clean = String(tag || '').trim();
  if (!clean) return '';
  return clean.includes(':') ? clean : `${clean}:latest`;
}

function atomicWriteJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function createEmptyStore(modelsDir = null) {
  return {
    schemaVersion: SCHEMA_VERSION,
    modelsDir: modelsDir ? path.resolve(modelsDir) : null,
    updatedAt: new Date().toISOString(),
    records: {},
  };
}

function createModelRecordStore({ filePath, modelsDir = null } = {}) {
  if (!filePath) throw new Error('createModelRecordStore requires filePath');

  let state = createEmptyStore(modelsDir);
  let loaded = false;

  function persist() {
    if (modelsDir) state.modelsDir = path.resolve(modelsDir);
    state.updatedAt = new Date().toISOString();
    atomicWriteJson(filePath, state);
  }

  function load() {
    if (!fs.existsSync(filePath)) {
      state = createEmptyStore(modelsDir);
      persist();
      loaded = true;
      return getSnapshot();
    }

    try {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const records = raw && typeof raw.records === 'object' && raw.records !== null ? { ...raw.records } : {};
      const now = new Date().toISOString();
      let changed = false;

      if (modelsDir && raw.modelsDir !== path.resolve(modelsDir)) {
        changed = true;
      }

      // Recover any in-flight downloads left active when the previous app process exited.
      for (const [key, rec] of Object.entries(records)) {
        if (rec && IN_FLIGHT_STATES.has(rec.state)) {
          records[key] = {
            ...rec,
            state: 'failed',
            lastError: 'Download stopped when Desk Hub closed. Click Retry to resume.',
            dates: {
              ...(rec.dates || {}),
              updatedAt: now,
            },
          };
          changed = true;
        }
      }

      state = {
        schemaVersion: SCHEMA_VERSION,
        modelsDir: modelsDir ? path.resolve(modelsDir) : (raw.modelsDir || null),
        updatedAt: raw.updatedAt || now,
        records,
      };
      if (changed) persist();
    } catch {
      state = createEmptyStore(modelsDir);
      persist();
    }

    loaded = true;
    return getSnapshot();
  }

  function ensureLoaded() {
    if (!loaded) load();
  }

  function upsert(tag, patch = {}) {
    ensureLoaded();
    const cleanTag = String(tag || '').trim();
    if (!cleanTag) return null;
    const now = new Date().toISOString();
    const existing = state.records[cleanTag];
    const dates = {
      createdAt: existing?.dates?.createdAt || now,
      updatedAt: now,
      installedAt: existing?.dates?.installedAt || null,
      deletedAt: existing?.dates?.deletedAt ?? null,
      ...(patch.dates || {}),
    };
    if (patch.state === 'installed') {
      dates.installedAt = dates.installedAt || now;
      dates.deletedAt = null;
    }

    const next = {
      tag: cleanTag,
      digest: patch.digest !== undefined ? patch.digest : (existing?.digest || null),
      size: patch.size !== undefined ? Number(patch.size || 0) : Number(existing?.size || 0),
      state: patch.state || existing?.state || 'queued',
      dates,
      lastError: patch.lastError !== undefined ? patch.lastError : (existing?.lastError || null),
    };
    state.records[cleanTag] = next;
    persist();
    return structuredClone(next);
  }

  function markDeleted(tag) {
    ensureLoaded();
    const cleanTag = String(tag || '').trim();
    if (!cleanTag) return null;
    const now = new Date().toISOString();
    return upsert(cleanTag, {
      state: 'cancelled',
      lastError: null,
      dates: {
        deletedAt: now,
        installedAt: null,
      },
    });
  }

  function reconcileWithTags(tagsList = [], { activeTags = null } = {}) {
    ensureLoaded();
    const now = new Date().toISOString();
    const activeNorms = new Set(
      activeTags ? [...activeTags].map((t) => normalizeTagName(t)).filter(Boolean) : [],
    );
    const installedByNorm = new Map();
    for (const item of Array.isArray(tagsList) ? tagsList : []) {
      const rawName = String(item?.name || item?.model || '').trim();
      if (!rawName) continue;
      installedByNorm.set(normalizeTagName(rawName), {
        tag: rawName,
        digest: item?.digest || null,
        size: Number(item?.size || 0),
      });
    }

    let changed = false;
    const seenNorms = new Set();

    for (const [key, rec] of Object.entries(state.records)) {
      const norm = normalizeTagName(key);
      seenNorms.add(norm);
      const live = installedByNorm.get(norm);
      if (live) {
        if (
          rec.state !== 'installed' ||
          rec.digest !== live.digest ||
          rec.size !== live.size ||
          rec.lastError !== null
        ) {
          state.records[key] = {
            ...rec,
            tag: rec.tag || live.tag,
            digest: live.digest || rec.digest || null,
            size: live.size || rec.size || 0,
            state: 'installed',
            lastError: null,
            dates: {
              ...(rec.dates || {}),
              createdAt: rec.dates?.createdAt || now,
              updatedAt: now,
              installedAt: rec.dates?.installedAt || now,
              deletedAt: null,
            },
          };
          changed = true;
        }
      } else if (activeNorms.has(norm)) {
        // Active in-flight/failed/cancelled state in this live session — do not overwrite as crashed.
        continue;
      } else if (rec.state === 'installed' || IN_FLIGHT_STATES.has(rec.state)) {
        state.records[key] = {
          ...rec,
          state: rec.state === 'installed' ? 'cancelled' : 'failed',
          lastError: rec.state === 'installed'
            ? null
            : 'Download stopped when Desk Hub closed. Click Retry to resume.',
          dates: {
            ...(rec.dates || {}),
            updatedAt: now,
            deletedAt: rec.state === 'installed' ? now : (rec.dates?.deletedAt || null),
          },
        };
        changed = true;
      }
    }

    // Add models present in Ollama /api/tags that have no local record yet
    for (const [norm, live] of installedByNorm.entries()) {
      if (seenNorms.has(norm)) continue;
      state.records[live.tag] = {
        tag: live.tag,
        digest: live.digest,
        size: live.size,
        state: 'installed',
        dates: {
          createdAt: now,
          updatedAt: now,
          installedAt: now,
          deletedAt: null,
        },
        lastError: null,
      };
      changed = true;
    }

    if (changed) persist();
    return getSnapshot();
  }

  function getRecord(tag) {
    ensureLoaded();
    return state.records[tag] ? structuredClone(state.records[tag]) : null;
  }

  function getSnapshot() {
    ensureLoaded();
    return structuredClone(state);
  }

  return {
    filePath,
    load,
    upsert,
    markDeleted,
    reconcileWithTags,
    getRecord,
    getSnapshot,
  };
}

module.exports = {
  SCHEMA_VERSION,
  normalizeTagName,
  createModelRecordStore,
};
