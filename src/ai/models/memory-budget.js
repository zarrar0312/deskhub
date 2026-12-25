// Shared RAM budget & LRU eviction controller for loaded AI models (P4 §4.1).
// Prevents swap thrashing by unloading idle LRU models cleanly before loading another.

'use strict';

const os = require('node:os');
const { computeMemoryBudget, MIB } = require('../config/limits');
const { estimateKvBytes } = require('./kv-estimator');

const DEFAULT_RUNNER_OVERHEAD_BYTES = 256 * MIB;

function createMemoryBudgetManager({
  engine,
  totalRamBytes = os.totalmem(),
  getCatalogLock = null,
} = {}) {
  const lastUsedAt = new Map();
  const activePins = new Map(); // tag -> count

  function markUsed(tag) {
    if (tag) lastUsedAt.set(tag, Date.now());
  }

  function pinModel(tag) {
    if (!tag) return () => {};
    markUsed(tag);
    activePins.set(tag, (activePins.get(tag) || 0) + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const next = (activePins.get(tag) || 1) - 1;
      if (next <= 0) activePins.delete(tag);
      else activePins.set(tag, next);
      markUsed(tag);
    };
  }

  function isPinned(tag) {
    return (activePins.get(tag) || 0) > 0;
  }

  function estimateModelLoadBytes({ tag, weightsBytes = 0, numCtx = 4096, kvType = 'q8_0', modelInfo = null } = {}) {
    const lock = typeof getCatalogLock === 'function' ? getCatalogLock() : null;
    const lockedEntry = lock && lock.locked
      ? Object.values(lock.locked).find((e) => e.tag === tag)
      : null;

    const baseWeights = weightsBytes || lockedEntry?.sizeBytes || 2_500_000_000;
    const info = modelInfo || lockedEntry?.model_info || {};
    const kvBytes = estimateKvBytes({ modelInfo: info, numCtx, kvType });
    return baseWeights + kvBytes + DEFAULT_RUNNER_OVERHEAD_BYTES;
  }

  async function getSnapshot({ totalRam = totalRamBytes } = {}) {
    const budget = computeMemoryBudget(totalRam);
    let running = [];
    try {
      running = await engine.ps();
    } catch {
      running = [];
    }
    const usedByAiBytes = running.reduce((acc, m) => acc + Number(m.size || 0), 0);
    const availableAiBytes = Math.max(0, budget.safeBudgetBytes - usedByAiBytes);
    return {
      totalRamBytes: budget.totalRamBytes,
      safeBudgetBytes: budget.safeBudgetBytes,
      headroomReserveBytes: budget.headroomReserveBytes,
      usedByAiBytes,
      availableAiBytes,
      loadedModels: running.map((m) => ({
        tag: m.name,
        sizeBytes: Number(m.size || 0),
        contextLength: m.context_length || null,
        expiresAt: m.expires_at || null,
        pinned: isPinned(m.name),
        lastUsedAt: lastUsedAt.get(m.name) || 0,
      })),
    };
  }

  async function ensureFitForModel({
    tag,
    weightsBytes = 0,
    numCtx = 4096,
    kvType = 'q8_0',
    modelInfo = null,
    totalRam = totalRamBytes,
  }) {
    const budget = computeMemoryBudget(totalRam);
    let running = [];
    try {
      running = await engine.ps();
    } catch {
      running = [];
    }

    const alreadyLoaded = running.find((m) => m.name === tag && (!m.context_length || m.context_length >= numCtx));
    if (alreadyLoaded) {
      markUsed(tag);
      return { fitted: true, alreadyLoaded: true, evicted: [] };
    }

    const neededBytes = estimateModelLoadBytes({ tag, weightsBytes, numCtx, kvType, modelInfo });
    if (neededBytes > budget.safeBudgetBytes) {
      const err = new Error(
        `This model needs ${(neededBytes / (1024 ** 3)).toFixed(1)} GB, which exceeds your local AI memory limit (${(budget.safeBudgetBytes / (1024 ** 3)).toFixed(1)} GB).`,
      );
      err.code = 'MODEL_EXCEEDS_BUDGET';
      throw err;
    }

    let currentUsed = running.reduce((acc, m) => acc + Number(m.size || 0), 0);
    // If replacing same tag with larger ctx, its current footprint will be replaced cleanly
    const sameModelLoaded = running.find((m) => m.name === tag);
    if (sameModelLoaded) currentUsed -= Number(sameModelLoaded.size || 0);

    const evicted = [];
    const candidates = running
      .filter((m) => m.name !== tag && !isPinned(m.name))
      .sort((a, b) => (lastUsedAt.get(a.name) || 0) - (lastUsedAt.get(b.name) || 0));

    for (const victim of candidates) {
      if (currentUsed + neededBytes <= budget.safeBudgetBytes) break;
      await engine.unload(victim.name);
      evicted.push(victim.name);
      currentUsed = Math.max(0, currentUsed - Number(victim.size || 0));
    }

    if (currentUsed + neededBytes > budget.safeBudgetBytes) {
      const err = new Error('Another local AI request is still busy. Try again in a moment once it finishes.');
      err.code = 'ACTIVE_MODEL_BUSY';
      throw err;
    }

    markUsed(tag);
    return { fitted: true, alreadyLoaded: false, evicted, neededBytes };
  }

  return {
    markUsed,
    pinModel,
    isPinned,
    estimateModelLoadBytes,
    getSnapshot,
    ensureFitForModel,
  };
}

module.exports = {
  DEFAULT_RUNNER_OVERHEAD_BYTES,
  createMemoryBudgetManager,
};
