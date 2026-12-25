// Logical model catalog (catalog.json) and verified digest lockfile (catalog.lock.json).
// Calls Node fs/path only. Called by engine, gateway, model manager, and P5/P7/P8 flows.

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { ensureAiTree } = require('../config/paths');

const DEFAULT_CATALOG = Object.freeze({
  schemaVersion: 1,
  models: [
    {
      id: 'chat-default',
      tag: 'qwen3:4b-instruct-2507-q4_K_M',
      displayName: 'Qwen3 4B Fast',
      role: 'chat',
      efforts: ['low', 'medium'],
      defaultInstall: true,
      approxDownloadBytes: 2500000000,
      nativeContextLength: 262144,
      recommendedNumCtx: 4096,
      capabilities: ['completion', 'tools'],
      keepAlive: '45m',
      licence: 'Apache-2.0',
      sourceUrl: 'https://ollama.com/library/qwen3/tags',
    },
    {
      id: 'chat-high',
      tag: 'qwen3:4b-thinking-2507-q4_K_M',
      displayName: 'Qwen3 4B Thinking',
      role: 'chat',
      efforts: ['high'],
      defaultInstall: false,
      approxDownloadBytes: 2500000000,
      nativeContextLength: 262144,
      recommendedNumCtx: 4096,
      capabilities: ['completion', 'thinking', 'tools'],
      keepAlive: '10m',
      licence: 'Apache-2.0',
      sourceUrl: 'https://ollama.com/library/qwen3/tags',
    },
    {
      id: 'vision-default',
      tag: 'qwen3-vl:2b-instruct',
      displayName: 'Qwen3 VL 2B Vision',
      role: 'vision',
      efforts: ['low', 'medium', 'high'],
      defaultInstall: true,
      approxDownloadBytes: 1900000000,
      nativeContextLength: 262144,
      recommendedNumCtx: 4096,
      capabilities: ['completion', 'vision'],
      keepAlive: '2m',
      licence: 'Apache-2.0',
      sourceUrl: 'https://ollama.com/library/qwen3-vl/tags',
    },
  ],
});

function atomicWriteJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function loadCatalog({ aiRoot = null, modelsRoot = null } = {}) {
  const paths = ensureAiTree({ aiRoot, modelsRoot });
  if (!fs.existsSync(paths.catalogPath)) {
    atomicWriteJson(paths.catalogPath, DEFAULT_CATALOG);
    return structuredClone(DEFAULT_CATALOG);
  }
  const parsed = JSON.parse(fs.readFileSync(paths.catalogPath, 'utf8'));
  if (!parsed || !Array.isArray(parsed.models)) {
    throw new Error('catalog.json is malformed.');
  }
  return parsed;
}

function saveCatalog(catalog, { aiRoot = null, modelsRoot = null } = {}) {
  const paths = ensureAiTree({ aiRoot, modelsRoot });
  atomicWriteJson(paths.catalogPath, catalog);
  return paths.catalogPath;
}

function resolveModelEntry(idOrTag, catalog = DEFAULT_CATALOG) {
  if (!idOrTag) return null;
  const list = Array.isArray(catalog.models) ? catalog.models : [];
  return list.find((m) => m.id === idOrTag || m.tag === idOrTag) || null;
}

function resolveTagForRole(idOrTag, catalog = DEFAULT_CATALOG) {
  const entry = resolveModelEntry(idOrTag, catalog);
  return entry ? entry.tag : idOrTag;
}

function loadCatalogLock({ aiRoot = null, modelsRoot = null } = {}) {
  const paths = ensureAiTree({ aiRoot, modelsRoot });
  if (!fs.existsSync(paths.catalogLockPath)) {
    const empty = { schemaVersion: 1, locked: {} };
    atomicWriteJson(paths.catalogLockPath, empty);
    return empty;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(paths.catalogLockPath, 'utf8'));
    return parsed && typeof parsed.locked === 'object' && parsed.locked !== null
      ? parsed
      : { schemaVersion: 1, locked: {} };
  } catch {
    return { schemaVersion: 1, locked: {} };
  }
}

function updateCatalogLock(roleId, lockEntry, opts = {}) {
  const paths = ensureAiTree(opts);
  const current = loadCatalogLock(opts);
  current.locked[roleId] = {
    ...lockEntry,
    updatedAt: new Date().toISOString(),
  };
  atomicWriteJson(paths.catalogLockPath, current);
  return current;
}

function removeCatalogLock(roleId, opts = {}) {
  const paths = ensureAiTree(opts);
  const current = loadCatalogLock(opts);
  delete current.locked[roleId];
  atomicWriteJson(paths.catalogLockPath, current);
  return current;
}

module.exports = {
  DEFAULT_CATALOG,
  loadCatalog,
  saveCatalog,
  resolveModelEntry,
  resolveTagForRole,
  loadCatalogLock,
  updateCatalogLock,
  removeCatalogLock,
};
