// Page 5 AI Models catalog, hardware fit, FIFO download queue, digest progress, stall guard, cancel, and remove service.

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { checkFreeDiskBytes } = require('../engine/installer');
const { pullOciDirect } = require('../engine/oci-pull');
const { DEFAULT_CATALOG, removeCatalogLock, resolveModelEntry } = require('./catalog');
const { createModelRecordStore, normalizeTagName } = require('./model-records');
const { detectHardware, evaluateModelFit } = require('./system-fit');

const DISK_HEADROOM_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB safety headroom
const DEFAULT_STALL_TIMEOUT_MS = 60 * 1000; // 60 s no-data stall guard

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

function bytesToGbString(bytes) {
  const gb = Math.max(0, Number(bytes) || 0) / (1024 ** 3);
  return gb.toFixed(2);
}

function humanizeDownloadError(err, { stalled = false } = {}) {
  if (stalled || err?.code === 'STREAM_IDLE_TIMEOUT' || err?.code === 'FIRST_CHUNK_TIMEOUT' || err?.code === 'DOWNLOAD_STALLED') {
    return 'Stalled — no download data received for 60 seconds. Check your connection and try again.';
  }
  const raw = String(err && err.message ? err.message : err || '');
  if (/no space|enospc|not enough free disk/i.test(raw)) {
    return 'Not enough free disk space to finish this download.';
  }
  if (/econnrefused|enotfound|etimedout|econnreset|fetch failed|network|socket/i.test(raw)) {
    return 'Connection lost while downloading this model. Check your internet connection and click Retry.';
  }
  if (/before finishing|without success|unexpected eof/i.test(raw)) {
    return 'The download stream closed before finishing. Click Retry to resume.';
  }
  if (/manifest|404|not found/i.test(raw)) {
    return 'This model could not be found on the server right now. Try again later.';
  }
  if (/tls|x509|certificate/i.test(raw)) {
    return 'Secure connection check failed while fetching this model.';
  }
  return raw ? `Download could not finish: ${raw.split('\n')[0].slice(0, 140)}` : 'Download could not finish cleanly.';
}

function sumDigestProgress(digestsMap, fallbackTotalBytes = 0, { finalSuccess = false } = {}) {
  let completed = 0;
  let total = 0;
  for (const entry of digestsMap.values()) {
    completed += Number(entry.completed || 0);
    total += Number(entry.total || 0);
  }
  const displayTotal = Math.max(total, Number(fallbackTotalBytes) || 0);
  const clampedCompleted = displayTotal > 0 ? Math.min(completed, displayTotal) : completed;
  const completedGB = bytesToGbString(clampedCompleted);
  const totalGB = bytesToGbString(displayTotal);

  let percent = 0;
  if (finalSuccess) {
    percent = 100;
  } else if (displayTotal > 0 && Number(totalGB) > 0) {
    percent = Math.min(99, Math.round((clampedCompleted / displayTotal) * 100));
  }

  return {
    completedBytes: clampedCompleted,
    totalBytes: displayTotal,
    completedGB,
    totalGB,
    percent,
  };
}

function isVerifyingStatus(statusText) {
  const s = String(statusText || '').toLowerCase();
  return s.includes('verifying') || s.includes('writing manifest') || s.includes('removing any unused layers');
}

function createPage5ModelService({
  engine,
  paths,
  catalog = null,
  emit = () => {},
  checkDiskFn = checkFreeDiskBytes,
  detectHardwareFn = detectHardware,
  stallTimeoutMs = DEFAULT_STALL_TIMEOUT_MS,
  pullOciFallbackFn = pullOciDirect,
  onModelStateChange = () => {},
  userDataDir = null,
  recordStore = null,
  getDefaultModelTagsFn = null,
} = {}) {
  const items = catalog || loadPage5Catalog();
  let cachedHw = null;

  const resolvedRecordsPath = !recordStore && (userDataDir || paths?.internalDir || paths?.dataDir)
    ? path.join(userDataDir || paths.internalDir || paths.dataDir, '.model-records.json')
    : null;
  const records = recordStore || (resolvedRecordsPath
    ? createModelRecordStore({ filePath: resolvedRecordsPath, modelsDir: paths?.modelsDir || null })
    : null);

  // Single-download FIFO queue state keyed by ollamaTag
  // state: 'queued' | 'downloading' | 'verifying' | 'installed' | 'failed' | 'cancelled'
  const downloadStates = new Map();
  const queue = [];
  let runningTag = null;

  if (records) {
    const snap = records.load();
    for (const rec of Object.values(snap.records || {})) {
      if (rec && rec.state === 'failed') {
        const meta = items.find((m) => normalizeTagName(m.ollamaTag) === normalizeTagName(rec.tag));
        downloadStates.set(rec.tag, {
          tag: rec.tag,
          modelSizeBytes: meta?.sizeBytes || rec.size || 0,
          status: 'failed',
          stalled: false,
          stalledTimeout: false,
          percent: 0,
          completed: 0,
          total: meta?.sizeBytes || rec.size || 0,
          completedGB: bytesToGbString(0),
          totalGB: bytesToGbString(meta?.sizeBytes || rec.size || 0),
          digests: new Map(),
          lastDigest: rec.digest || null,
          error: rec.lastError || 'Download did not finish before closing.',
          cancelled: false,
          controller: null,
        });
      }
    }
  }

  function syncRecord(tag, patch) {
    if (!records) return;
    try {
      records.upsert(tag, patch);
    } catch {}
  }

  function getProtectedDefaultTags() {
    const tags = new Set(
      (DEFAULT_CATALOG.models || [])
        .filter((m) => m.defaultInstall || m.id === 'chat-default' || m.id === 'vision-default')
        .map((m) => normalizeTagName(m.tag)),
    );
    for (const m of items) {
      if (m.isDefault) tags.add(normalizeTagName(m.ollamaTag));
    }
    if (typeof getDefaultModelTagsFn === 'function') {
      try {
        for (const t of getDefaultModelTagsFn() || []) {
          if (t) tags.add(normalizeTagName(t));
        }
      } catch {}
    }
    return tags;
  }

  function serializeDownloadState(st) {
    if (!st) return null;
    return {
      status: st.status,
      stalled: Boolean(st.stalled),
      percent: Number(st.percent || 0),
      completedBytes: Number(st.completed || 0),
      totalBytes: Number(st.total || 0),
      completedGB: st.completedGB || bytesToGbString(st.completed),
      totalGB: st.totalGB || bytesToGbString(st.total),
      error: st.error || '',
    };
  }

  function emitProgress(tag) {
    const st = downloadStates.get(tag) || null;
    try {
      emit('aiStream', {
        kind: 'page5Pull',
        tag,
        state: serializeDownloadState(st),
      });
    } catch {}
  }

  function applyChunkToState(st, ev, fallbackTotalBytes) {
    if (!ev || typeof ev !== 'object') return false;
    if (ev.error) {
      throw new Error(String(ev.error));
    }
    const prevStatus = st.status;
    const statusText = String(ev.status || '');
    if (isVerifyingStatus(statusText)) {
      st.status = 'verifying';
    } else if (statusText && statusText !== 'success' && st.status === 'queued') {
      st.status = 'downloading';
    }

    if (ev.digest) {
      st.lastDigest = ev.digest;
      const prev = st.digests.get(ev.digest) || { completed: 0, total: 0 };
      const nextCompleted = ev.completed !== undefined ? Math.max(prev.completed, Number(ev.completed || 0)) : prev.completed;
      const nextTotal = ev.total !== undefined ? Math.max(prev.total, Number(ev.total || 0)) : prev.total;
      st.digests.set(ev.digest, { completed: nextCompleted, total: nextTotal });
    }

    const summed = sumDigestProgress(st.digests, fallbackTotalBytes, { finalSuccess: statusText === 'success' });
    st.completed = summed.completedBytes;
    st.total = summed.totalBytes;
    st.completedGB = summed.completedGB;
    st.totalGB = summed.totalGB;
    const prevPercent = st.percent;
    st.percent = statusText === 'success'
      ? 100
      : st.status === 'verifying'
        ? Math.max(99, summed.percent)
        : Math.min(99, summed.percent);
    if (prevStatus !== st.status) {
      syncRecord(st.tag, {
        digest: st.lastDigest || null,
        size: st.total,
        state: st.status,
        lastError: null,
      });
    }
    const now = Date.now();
    if (prevStatus !== st.status || st.percent !== prevPercent || statusText === 'success' || now - (st.lastEmitAt || 0) >= 150) {
      st.lastEmitAt = now;
      emitProgress(st.tag);
    }
    return statusText === 'success';
  }

  async function iterateClientPull(tag, st, signal, fallbackTotalBytes) {
    if (!engine || !engine.client || typeof engine.client.pull !== 'function') {
      throw new Error('Model engine is unavailable.');
    }

    let sawSuccess = false;
    let stallTimer = null;
    const armStallTimer = () => {
      if (stallTimer) clearTimeout(stallTimer);
      if (stallTimeoutMs > 0) {
        stallTimer = setTimeout(() => {
          st.stalledTimeout = true;
          if (st.controller) {
            try { st.controller.abort(); } catch {}
          }
        }, stallTimeoutMs);
      }
    };

    const handleEvent = (ev) => {
      armStallTimer();
      if (applyChunkToState(st, ev, fallbackTotalBytes)) {
        sawSuccess = true;
      }
    };

    armStallTimer();
    try {
      const pullResult = engine.client.pull(tag, { signal });
      if (pullResult && typeof pullResult[Symbol.asyncIterator] === 'function') {
        for await (const ev of pullResult) {
          handleEvent(ev);
        }
      } else {
        // Fallback only for mocked client returning a Promise in legacy callers
        const awaited = await pullResult;
        if (awaited && typeof awaited[Symbol.asyncIterator] === 'function') {
          for await (const ev of awaited) {
            handleEvent(ev);
          }
        } else if (awaited && awaited.status === 'success') {
          sawSuccess = true;
        }
      }

      if (!sawSuccess && !signal.aborted && !st.cancelled) {
        const err = new Error('Download stream closed before finishing without status "success".');
        err.code = 'STREAM_NO_SUCCESS';
        throw err;
      }
    } catch (err) {
      const msg = String(err && err.message ? err.message : '');
      const hasCustomCa = Boolean(
        (process.env.NODE_EXTRA_CA_CERTS && process.env.NODE_EXTRA_CA_CERTS.trim()) ||
        (process.env.SSL_CERT_FILE && process.env.SSL_CERT_FILE.trim()),
      );
      if (
        !signal.aborted &&
        !st.cancelled &&
        !st.stalledTimeout &&
        hasCustomCa &&
        /x509:\s*certificate signed by unknown authority/i.test(msg) &&
        paths?.modelsDir &&
        pullOciFallbackFn
      ) {
        await pullOciFallbackFn({
          modelTag: tag,
          modelsDir: paths.modelsDir,
          onProgress: handleEvent,
          signal,
        });
        return;
      }
      throw err;
    } finally {
      if (stallTimer) clearTimeout(stallTimer);
    }
  }

  async function processQueue() {
    if (runningTag || queue.length === 0) return;
    const tag = queue.shift();
    const st = downloadStates.get(tag);
    if (!st || st.cancelled) {
      return processQueue();
    }

    runningTag = tag;
    const ac = new AbortController();
    st.status = 'downloading';
    st.stalled = false;
    st.stalledTimeout = false;
    st.controller = ac;
    st.error = '';
    syncRecord(tag, {
      digest: st.lastDigest || null,
      size: st.total || st.modelSizeBytes,
      state: 'downloading',
      lastError: null,
    });
    emitProgress(tag);

    try {
      if (engine.ensureReady) await engine.ensureReady();
      await iterateClientPull(tag, st, ac.signal, st.modelSizeBytes);

      let finalDigest = st.lastDigest || null;
      let finalSize = Math.max(st.completed, st.total || st.modelSizeBytes);
      try {
        const postTags = await engine.client.list();
        const hit = (Array.isArray(postTags) ? postTags : []).find(
          (t) => normalizeTagName(t.name || t.model) === normalizeTagName(tag),
        );
        if (hit) {
          finalDigest = hit.digest || finalDigest;
          if (hit.size) finalSize = Number(hit.size);
        }
        if (records) records.reconcileWithTags(postTags);
      } catch {}

      st.status = 'installed';
      st.stalled = false;
      st.percent = 100;
      st.completed = finalSize;
      st.total = finalSize;
      st.completedGB = bytesToGbString(finalSize);
      st.totalGB = bytesToGbString(finalSize);
      st.controller = null;
      syncRecord(tag, {
        digest: finalDigest,
        size: finalSize,
        state: 'installed',
        lastError: null,
      });
      emitProgress(tag);
      try { onModelStateChange(tag, 'installed'); } catch {}
    } catch (err) {
      st.controller = null;
      if (st.stalledTimeout || err?.code === 'STREAM_IDLE_TIMEOUT' || err?.code === 'FIRST_CHUNK_TIMEOUT') {
        st.status = 'failed';
        st.stalled = true;
        st.error = humanizeDownloadError(err, { stalled: true });
        syncRecord(tag, {
          digest: st.lastDigest || null,
          size: st.total || st.modelSizeBytes,
          state: 'failed',
          lastError: st.error,
        });
      } else if (st.cancelled || (ac.signal.aborted && !st.stalledTimeout)) {
        st.status = 'cancelled';
        st.stalled = false;
        st.error = '';
        syncRecord(tag, {
          digest: st.lastDigest || null,
          size: st.total || st.modelSizeBytes,
          state: 'cancelled',
          lastError: null,
        });
      } else {
        st.status = 'failed';
        st.stalled = false;
        st.error = humanizeDownloadError(err);
        syncRecord(tag, {
          digest: st.lastDigest || null,
          size: st.total || st.modelSizeBytes,
          state: 'failed',
          lastError: st.error,
        });
      }
      emitProgress(tag);
    } finally {
      runningTag = null;
      processQueue();
    }
  }

  function getLiveManagedTags() {
    const set = new Set();
    for (const [k, v] of downloadStates.entries()) {
      if (v && v.status && v.status !== 'installed') set.add(k);
    }
    return set;
  }

  async function reconcileWithEngine() {
    if (!engine || !engine.client) return null;
    try {
      const st = typeof engine.status === 'function' ? engine.status() : { running: true };
      const canQueryEngine = Boolean(st.running || st.state === 'running' || st.state === 'ready');
      if (!canQueryEngine) return null;
      const tagsRes = await engine.client.list();
      const installedNorms = new Set((Array.isArray(tagsRes) ? tagsRes : []).map((m) => normalizeTagName(m.name || m.model || '')));
      if (records) {
        records.reconcileWithTags(tagsRes, { activeTags: getLiveManagedTags() });
      }
      for (const [tag, dl] of downloadStates.entries()) {
        if (installedNorms.has(normalizeTagName(tag)) && dl.status !== 'downloading' && dl.status !== 'verifying') {
          downloadStates.delete(tag);
        }
      }
      return tagsRes;
    } catch {
      return null;
    }
  }

  async function getState() {
    if (!cachedHw) {
      cachedHw = await detectHardwareFn({ aiRoot: paths?.root || null });
    }
    let installedNorms = new Set();
    let ollamaVersion = null;
    try {
      const st = engine && typeof engine.status === 'function' ? engine.status() : { running: true };
      const canQueryEngine = Boolean(engine && engine.client && (st.running || st.state === 'running' || st.state === 'ready'));
      if (canQueryEngine) {
        const [tagsRes, verRes] = await Promise.all([
          engine.client.list().catch(() => null),
          engine.client.version ? engine.client.version().catch(() => null) : Promise.resolve(null),
        ]);
        if (Array.isArray(tagsRes)) {
          installedNorms = new Set(tagsRes.map((m) => normalizeTagName(m.name || m.model || '')));
          if (records) records.reconcileWithTags(tagsRes, { activeTags: getLiveManagedTags() });
        }
        ollamaVersion = verRes && verRes.version ? verRes.version : null;
      }
    } catch {}

    let freeDiskBytes = null;
    try {
      if (paths?.modelsDir) freeDiskBytes = checkDiskFn(paths.modelsDir);
    } catch {}

    const protectedDefaults = getProtectedDefaultTags();

    const models = items.map((m) => {
      const fit = evaluateModelFit(m.sizeGB, cachedHw);
      const norm = normalizeTagName(m.ollamaTag);
      const downloaded = installedNorms.has(norm);
      const dl = downloadStates.get(m.ollamaTag);
      if (downloaded && dl && dl.status === 'installed') {
        downloadStates.delete(m.ollamaTag);
      }
      const activeDl = downloadStates.get(m.ollamaTag);
      const needsNewerEngine = Boolean(ollamaVersion && m.minOllama && compareSemver(ollamaVersion, m.minOllama) < 0);
      return {
        ...m,
        isDefault: Boolean(m.isDefault || protectedDefaults.has(norm)),
        downloaded,
        fit,
        needsNewerEngine,
        download: serializeDownloadState(activeDl),
      };
    });

    return {
      hardware: cachedHw,
      freeDiskBytes,
      freeDiskGB: freeDiskBytes !== null ? Math.round((freeDiskBytes / (1024 ** 3)) * 10) / 10 : null,
      ollamaVersion,
      modelsDir: paths?.modelsDir || null,
      recordsPath: records ? records.filePath : null,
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
    if (existing && (existing.status === 'downloading' || existing.status === 'queued' || existing.status === 'verifying')) {
      return { ok: true, alreadyQueued: true };
    }

    const initialState = runningTag ? 'queued' : 'downloading';
    downloadStates.set(model.ollamaTag, {
      tag: model.ollamaTag,
      modelSizeBytes: model.sizeBytes,
      status: initialState,
      stalled: false,
      stalledTimeout: false,
      percent: 0,
      completed: 0,
      total: model.sizeBytes,
      completedGB: bytesToGbString(0),
      totalGB: bytesToGbString(model.sizeBytes),
      digests: new Map(),
      lastDigest: null,
      error: '',
      cancelled: false,
      controller: null,
    });
    syncRecord(model.ollamaTag, {
      size: model.sizeBytes,
      state: initialState,
      lastError: null,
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
      st.status = 'cancelled';
      st.stalled = false;
      st.error = '';
      syncRecord(ollamaTag, {
        digest: st.lastDigest || null,
        size: st.total || st.modelSizeBytes,
        state: 'cancelled',
        lastError: null,
      });
      emitProgress(ollamaTag);
    }
    return { ok: true, wasActive: true };
  }

  async function removeModel(ollamaTag, { allowDefaultRemoval = false } = {}) {
    if (!engine || !engine.client) return { ok: false, error: 'Engine unavailable.' };
    const cleanTag = String(ollamaTag || '').trim();
    const norm = normalizeTagName(cleanTag);
    if (!allowDefaultRemoval && getProtectedDefaultTags().has(norm)) {
      return { ok: false, error: 'This is a default model used by Desk Hub and cannot be removed.' };
    }

    if (engine.ensureReady) await engine.ensureReady();

    // Unload from RAM/VRAM first if currently running
    if (typeof engine.client.ps === 'function') {
      const running = await engine.client.ps().catch(() => []);
      const loadedHit = (Array.isArray(running) ? running : []).find(
        (r) => normalizeTagName(r?.name || r?.model) === norm,
      );
      if (loadedHit && typeof engine.client.unload === 'function') {
        await engine.client.unload(loadedHit.name || loadedHit.model || cleanTag);
      }
    }

    await engine.client.deleteModel(cleanTag);

    // Verify with Ollama GET /api/tags that it is genuinely gone
    let verifiedGone = true;
    if (typeof engine.client.list === 'function') {
      const postTags = await engine.client.list().catch(() => null);
      if (Array.isArray(postTags)) {
        const stillThere = postTags.some((t) => normalizeTagName(t?.name || t?.model) === norm);
        if (stillThere) {
          return { ok: false, error: 'Model still appears installed after delete. Try again cleanly.' };
        }
        if (records) {
          records.markDeleted(cleanTag);
          records.reconcileWithTags(postTags, { activeTags: getLiveManagedTags() });
        }
      } else if (records) {
        records.markDeleted(cleanTag);
      }
    } else if (records) {
      records.markDeleted(cleanTag);
    }

    if (paths?.root) {
      try {
        const entry = resolveModelEntry(cleanTag);
        removeCatalogLock(entry ? entry.id : cleanTag, { aiRoot: paths.root, modelsRoot: paths.modelsDir });
      } catch {}
    }

    let freeDiskBytes = null;
    try {
      if (paths?.modelsDir) freeDiskBytes = checkDiskFn(paths.modelsDir);
    } catch {}

    downloadStates.delete(cleanTag);
    emitProgress(cleanTag);
    try { onModelStateChange(cleanTag, 'deleted'); } catch {}

    return {
      ok: true,
      removed: cleanTag,
      verifiedGone,
      freeDiskBytes,
      freeDiskGB: freeDiskBytes !== null ? Math.round((freeDiskBytes / (1024 ** 3)) * 10) / 10 : null,
    };
  }

  return {
    getState,
    reconcileWithEngine,
    getRecordsSnapshot: () => (records ? records.getSnapshot() : null),
    startDownload,
    cancelDownload,
    removeModel,
    DISK_HEADROOM_BYTES,
    DEFAULT_STALL_TIMEOUT_MS,
  };
}

module.exports = {
  DISK_HEADROOM_BYTES,
  DEFAULT_STALL_TIMEOUT_MS,
  loadPage5Catalog,
  compareSemver,
  bytesToGbString,
  humanizeDownloadError,
  sumDigestProgress,
  createPage5ModelService,
};
