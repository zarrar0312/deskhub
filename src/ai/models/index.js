// Unified Model Manager service combining catalog, lockfile, pull/delete, LRU RAM budget, and effort mapping.
// Exposes P4 capabilities for gateway /desk/models routes and Settings UI.

'use strict';

const fs = require('node:fs');
const { assertSufficientDisk } = require('../engine/installer');
const {
  loadCatalog,
  saveCatalog,
  resolveModelEntry,
  loadCatalogLock,
  updateCatalogLock,
  removeCatalogLock,
} = require('./catalog');
const { createMemoryBudgetManager } = require('./memory-budget');
const { resolveEffortConfig } = require('./effort');
const { getDirectoryStats, moveModelsFolder } = require('./storage');

function createModelManager({ engine, paths, onPersistModelsDir = null } = {}) {
  const getCatOpts = () => ({ aiRoot: paths.root, modelsRoot: paths.modelsDir });
  const memory = createMemoryBudgetManager({
    engine,
    getCatalogLock: () => loadCatalogLock(getCatOpts()),
  });

  async function listModels() {
    const cat = loadCatalog(getCatOpts());
    const lock = loadCatalogLock(getCatOpts());
    let tags = [];
    let running = [];
    if (engine && engine.status().state === 'ready') {
      try { tags = await engine.list(); } catch { tags = []; }
      try { running = await engine.ps(); } catch { running = []; }
    } else if (fs.existsSync(paths.ollamaExe)) {
      // Fall back cleanly to lockfile status when engine isn't started yet (lazy startup)
      tags = Object.values(lock.locked || {}).map((l) => ({
        name: l.tag,
        size: l.sizeBytes,
        digest: l.digest,
      }));
    }

    const installedMap = new Map(tags.map((t) => [t.name, t]));
    const loadedSet = new Set(running.map((r) => r.name));

    const models = cat.models.map((entry) => {
      const inst = installedMap.get(entry.tag);
      const locked = lock.locked ? lock.locked[entry.id] : null;
      return {
        ...entry,
        installed: Boolean(inst),
        loaded: loadedSet.has(entry.tag),
        diskBytes: inst?.size || locked?.sizeBytes || 0,
        digest: inst?.digest || locked?.digest || null,
      };
    });

    return {
      models,
      modelsDir: paths.modelsDir,
      diskStats: getDirectoryStats(paths.modelsDir),
      memory: await memory.getSnapshot(),
    };
  }

  async function installModel(idOrTag, { onProgress = null, signal = null, minHeadroomBytes = 512 * 1024 * 1024 } = {}) {
    const cat = loadCatalog(getCatOpts());
    const entry = resolveModelEntry(idOrTag, cat);
    const targetTag = entry ? entry.tag : idOrTag;
    const neededDisk = (entry?.approxDownloadBytes || 2_000_000_000) + minHeadroomBytes;

    assertSufficientDisk(paths.modelsDir, neededDisk);
    await engine.ensureReady();
    await engine.pull(targetTag, onProgress, { signal });

    const tags = await engine.list();
    const t = tags.find((x) => x.name === targetTag);
    const show = await engine.show(targetTag);
    const keyId = entry ? entry.id : targetTag;

    updateCatalogLock(
      keyId,
      {
        tag: targetTag,
        digest: t ? t.digest : null,
        sizeBytes: t ? t.size : null,
        capabilities: show.capabilities || [],
        details: show.details || {},
        model_info: show.model_info || {},
      },
      getCatOpts(),
    );

    return { ok: true, id: keyId, tag: targetTag, sizeBytes: t?.size || 0 };
  }

  async function removeModel(idOrTag, { allowDefaultRemoval = false } = {}) {
    const cat = loadCatalog(getCatOpts());
    const entry = resolveModelEntry(idOrTag, cat);
    if (entry && entry.id === 'chat-default' && !allowDefaultRemoval) {
      const err = new Error('The default chat model cannot be removed unless another default is selected.');
      err.code = 'CANNOT_DELETE_DEFAULT_MODEL';
      throw err;
    }
    const targetTag = entry ? entry.tag : idOrTag;
    if (engine.status().state === 'ready') {
      try { await engine.unload(targetTag); } catch {}
      try { await engine.deleteModel(targetTag); } catch {}
    }
    removeCatalogLock(entry ? entry.id : targetTag, getCatOpts());
    return { ok: true, removed: targetTag };
  }

  async function relocateModelsFolder(targetDir) {
    return moveModelsFolder({
      sourceDir: paths.modelsDir,
      targetDir,
      engine,
      onPersistPath: onPersistModelsDir,
    });
  }

  return {
    memory,
    listModels,
    installModel,
    removeModel,
    relocateModelsFolder,
    loadCatalog: () => loadCatalog(getCatOpts()),
    saveCatalog: (c) => saveCatalog(c, getCatOpts()),
    resolveEffortConfig: (opts) => resolveEffortConfig({ ...opts, catalog: loadCatalog(getCatOpts()) }),
  };
}

module.exports = {
  createModelManager,
  createMemoryBudgetManager,
  resolveEffortConfig,
  moveModelsFolder,
};
