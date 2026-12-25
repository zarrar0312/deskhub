// Page 5 AI Models catalog, hardware fit, FIFO download queue, cancel, and remove service (04-page5-ai-models.md).

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { checkFreeDiskBytes } = require('../engine/installer');
const { detectHardware, evaluateModelFit } = require('./system-fit');

const DISK_HEADROOM_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB safety headroom

function loadPage5Catalog() {
  const p = path.join(__dirname, 'catalog.page5.json');
  const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
  const models = Array.isArray(raw.models) ? [...raw.models] : [];
  models.sort((a, b) => (a.sizeBytes - b.sizeBytes) || a.name.localeCompare(b.name));
  return models;
}

function compareSemver(a, b) {
  const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

function createPage5ModelService({
  engine,
  paths,
  catalog = null,
  emit = () => {},
  checkDiskFn = checkFreeDiskBytes,
  detectHardwareFn = detectHardware,
} = {}) {
  const items = catalog || loadPage5Catalog();
  let cachedHw = null;

  // Single-download FIFO queue state keyed by ollamaTag
  const downloadStates = new Map(); // tag -> { status: 'queued'|'downloading'|'failed', percent, completed, total, error, controller }
  const queue = [];
  let runningTag = null;

  function emitProgress(tag) {
    const st = downloadStates.get(tag) || null;
    try {
      emit('aiStream', {
        kind: 'page5Pull',
        tag,
        state: st ? { status: st.status, percent: st.percent, completed: st.completed, total: st.total, error: st.error } : null,
      });
    } catch {}
  }

  async function processQueue() {
    if (runningTag || queue.length === 0) return;
    const tag = queue.shift();
    const st = downloadStates.get(tag);
    if (!st || st.cancelled) {
      downloadStates.delete(tag);
      emitProgress(tag);
      return processQueue();
    }

    runningTag = tag;
    const ac = new AbortController();
    st.status = 'downloading';
    st.controller = ac;
    st.error = '';
    emitProgress(tag);

    try {
      if (engine.ensureReady) await engine.ensureReady();
      await engine.client.pull(tag, {
        signal: ac.signal,
        onProgress: (ev) => {
          const total = Number(ev?.total || 0);
          const completed = Number(ev?.completed || 0);
          st.total = total;
          st.completed = completed;
          if (total > 0) {
            st.percent = Math.min(100, Math.round((completed / total) * 100));
          }
          emitProgress(tag);
        },
      });
      downloadStates.delete(tag);
      emitProgress(tag);
    } catch (err) {
      if (ac.signal.aborted || st.cancelled) {
        downloadStates.delete(tag);
      } else {
        st.status = 'failed';
        st.controller = null;
        st.error = err && err.message ? err.message : 'Download did not finish cleanly.';
      }
      emitProgress(tag);
    } finally {
      runningTag = null;
      processQueue();
    }
  }

  async function getState() {
    if (!cachedHw) {
      cachedHw = await detectHardwareFn({ aiRoot: paths?.root || null });
    }
    let installedTags = new Set();
    let ollamaVersion = null;
    try {
      const st = engine && typeof engine.status === 'function' ? engine.status() : { running: true };
      const canQueryEngine = Boolean(engine && engine.client && (st.running || st.state === 'running'));
      if (canQueryEngine) {
        const [tagsRes, verRes] = await Promise.all([
          engine.client.list().catch(() => []),
          engine.client.version ? engine.client.version().catch(() => null) : Promise.resolve(null),
        ]);
        installedTags = new Set((Array.isArray(tagsRes) ? tagsRes : []).map((m) => String(m.name || m.model || '')));
        ollamaVersion = verRes && verRes.version ? verRes.version : null;
      }
    } catch {}

    let freeDiskBytes = null;
    try {
      if (paths?.modelsDir) freeDiskBytes = checkDiskFn(paths.modelsDir);
    } catch {}

    const models = items.map((m) => {
      const fit = evaluateModelFit(m.sizeGB, cachedHw);
      const downloaded = installedTags.has(m.ollamaTag);
      const dl = downloadStates.get(m.ollamaTag);
      const needsNewerEngine = Boolean(ollamaVersion && m.minOllama && compareSemver(ollamaVersion, m.minOllama) < 0);
      return {
        ...m,
        downloaded,
        fit,
        needsNewerEngine,
        download: dl ? { status: dl.status, percent: dl.percent || 0, error: dl.error || '' } : null,
      };
    });

    return {
      hardware: cachedHw,
      freeDiskBytes,
      freeDiskGB: freeDiskBytes !== null ? Math.round((freeDiskBytes / (1024 ** 3)) * 10) / 10 : null,
      ollamaVersion,
      models,
    };
  }

  async function startDownload(ollamaTag) {
    const model = items.find((m) => m.ollamaTag === ollamaTag || m.id === ollamaTag);
    if (!model) return { ok: false, error: 'Model is not in the Page 5 catalog.' };

    if (paths?.modelsDir) {
      let free = null;
      try { free = checkDiskFn(paths.modelsDir); } catch {}
      const requiredBytes = model.sizeBytes + DISK_HEADROOM_BYTES;
      if (free !== null && free < requiredBytes) {
        const freeGb = (free / (1024 ** 3)).toFixed(1);
        const reqGb = (requiredBytes / (1024 ** 3)).toFixed(1);
        return {
          ok: false,
          error: `Not enough free disk space (${freeGb} GB free, need ${reqGb} GB including 5 GB safety headroom).`,
        };
      }
    }

    const existing = downloadStates.get(model.ollamaTag);
    if (existing && (existing.status === 'downloading' || existing.status === 'queued')) {
      return { ok: true, alreadyQueued: true };
    }

    downloadStates.set(model.ollamaTag, {
      status: runningTag ? 'queued' : 'downloading',
      percent: 0,
      completed: 0,
      total: model.sizeBytes,
      error: '',
      cancelled: false,
      controller: null,
    });
    queue.push(model.ollamaTag);
    emitProgress(model.ollamaTag);
    processQueue();
    return { ok: true, tag: model.ollamaTag };
  }

  function cancelDownload(ollamaTag) {
    const st = downloadStates.get(ollamaTag);
    if (!st) return { ok: true, wasActive: false };
    st.cancelled = true;
    const idx = queue.indexOf(ollamaTag);
    if (idx !== -1) queue.splice(idx, 1);
    if (st.controller) {
      try { st.controller.abort(); } catch {}
    } else {
      downloadStates.delete(ollamaTag);
      emitProgress(ollamaTag);
    }
    return { ok: true, wasActive: true };
  }

  async function removeModel(ollamaTag) {
    if (!engine || !engine.client) return { ok: false, error: 'Engine unavailable.' };
    if (engine.ensureReady) await engine.ensureReady();
    await engine.client.deleteModel(ollamaTag);
    return { ok: true, removed: ollamaTag };
  }

  return {
    getState,
    startDownload,
    cancelDownload,
    removeModel,
    DISK_HEADROOM_BYTES,
  };
}

module.exports = {
  DISK_HEADROOM_BYTES,
  loadPage5Catalog,
  compareSemver,
  createPage5ModelService,
};
