// Memory budgets, keep-alive defaults, thread caps, and timeout ceilings for Desk Hub AI.
// Calls Node os module only. Called by engine supervisor, model manager, and gateway.

'use strict';

const os = require('os');

const GIB = 1024 * 1024 * 1024;
const MIB = 1024 * 1024;

const ENGINE_LIMITS = Object.freeze({
  minFreeDiskBytes: 15 * GIB,
  spawnReadyTimeoutMs: 15000,
  healthPollIntervalMs: 250,
  stopGraceTimeoutMs: 5000,
  crashRestartWindowMs: 60000,
  maxCrashRestartsPerWindow: 3,
  firstChunkTimeoutMs: 30000,
  streamIdleTimeoutMs: 60000,
  pullStallTimeoutMs: 60000,
  downloadMaxRetries: 3,
  downloadBackoffBaseMs: 1000,
  httpTimeoutMs: 5000,
  logMaxBytes: 10 * 1024 * 1024,
  lazyShutdownIdleMs: 10 * 60 * 1000,
});

const KEEP_ALIVE_POLICY = Object.freeze({
  chatDefault: '45m',
  chatHighThinking: '10m',
  vision: '2m',
  speech: 0,
});

const CONTEXT_WINDOWS = Object.freeze({
  defaultChatNumCtx: 4096,
  expandedChatNumCtx: 8192,
  maxLaptopChatNumCtx: 16384,
  workModeNumCtx: 32768,
});

function computeMemoryBudget(totalRamBytes = os.totalmem()) {
  const safeTotal = Number.isFinite(totalRamBytes) && totalRamBytes > 0 ? totalRamBytes : 16 * GIB;
  const activeShareBytes = Math.floor(safeTotal * 0.60);
  const headroomReserveBytes = Math.floor(safeTotal * 0.25);
  // P4 safety floor: cap shared AI active allocation to 8 GiB on <= 16.5 GiB machines
  // so Windows + Electron + OWUI remain comfortable.
  const laptopSafeCapBytes = safeTotal <= 16.5 * GIB ? 8 * GIB : activeShareBytes;
  const safeBudgetBytes = Math.min(activeShareBytes, safeTotal - headroomReserveBytes, laptopSafeCapBytes);

  return Object.freeze({
    totalRamBytes: safeTotal,
    activeShareBytes,
    headroomReserveBytes,
    safeBudgetBytes,
    safeBudgetMiB: Math.floor(safeBudgetBytes / MIB),
  });
}

function computeDefaultThreads(cpus = os.cpus()) {
  const logical = Array.isArray(cpus) && cpus.length > 0 ? cpus.length : 8;
  // On hybrid Intel laptops (e.g. 12 cores / 16 logical), keeping threads near physical
  // P-core count (6-8) avoids memory-bandwidth thrashing; validated in P1 Step 8.
  return Math.max(4, Math.min(8, Math.floor(logical / 2)));
}

module.exports = {
  GIB,
  MIB,
  ENGINE_LIMITS,
  KEEP_ALIVE_POLICY,
  CONTEXT_WINDOWS,
  computeMemoryBudget,
  computeDefaultThreads,
};
