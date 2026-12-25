// Process supervisor for Desk Hub's private Ollama daemon (127.0.0.1:11500).
// Calls Node child_process/fs/http only. Called by engine/index.js and gateway.

'use strict';

const { execFile, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { ENGINE_LIMITS } = require('../config/limits');
const { ensureAiTree } = require('../config/paths');
const { assertLoopbackHost, resolvePorts } = require('../config/ports');

function rotateLogIfNeeded(logPath, maxBytes = ENGINE_LIMITS.logMaxBytes) {
  try {
    if (!fs.existsSync(logPath)) return;
    const stat = fs.statSync(logPath);
    if (stat.size >= maxBytes) {
      const backup = `${logPath}.1`;
      fs.rmSync(backup, { force: true });
      fs.renameSync(logPath, backup);
    }
  } catch {
    // Best-effort log rotation must never prevent engine startup.
  }
}

async function probeOllamaVersion(baseUrl, timeoutMs = 1500, fetchImpl = global.fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${baseUrl}/api/version`, { signal: controller.signal });
    if (!res || !res.ok) return { ok: false, status: res ? res.status : 0 };
    const data = await res.json();
    if (!data || typeof data.version !== 'string') return { ok: false, status: res.status };
    return { ok: true, version: data.version };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

function forceKillTreeWindows(pid) {
  return new Promise((resolve) => {
    if (!pid || process.platform !== 'win32') return resolve();
    execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true }, () => resolve());
  });
}

function createOllamaSupervisor({
  aiRoot = null,
  modelsRoot = null,
  port = null,
  envOverrides = {},
  spawnImpl = spawn,
  fetchImpl = global.fetch,
  spawnReadyTimeoutMs = ENGINE_LIMITS.spawnReadyTimeoutMs,
  healthPollIntervalMs = ENGINE_LIMITS.healthPollIntervalMs,
  stopGraceTimeoutMs = ENGINE_LIMITS.stopGraceTimeoutMs,
  crashRestartWindowMs = ENGINE_LIMITS.crashRestartWindowMs,
  maxCrashRestartsPerWindow = ENGINE_LIMITS.maxCrashRestartsPerWindow,
} = {}) {
  const paths = ensureAiTree({ aiRoot, modelsRoot });
  const resolvedPort = port || resolvePorts({ runtimeJsonPath: paths.runtimeJsonPath }).ollama;
  const host = assertLoopbackHost('127.0.0.1');
  const baseUrl = `http://${host}:${resolvedPort}`;

  let child = null;
  let ownedChild = false;
  let state = 'stopped'; // stopped | starting | ready | stopping | failed
  let startedAt = null;
  let lastError = null;
  let stopping = false;
  let startPromise = null;
  let stopPromise = null;
  let logStream = null;
  const crashTimestamps = [];

  function status() {
    return {
      state,
      pid: child && child.pid ? child.pid : null,
      owned: ownedChild,
      host,
      port: resolvedPort,
      baseUrl,
      uptimeMs: startedAt && state === 'ready' ? Date.now() - startedAt : 0,
      restartCount: crashTimestamps.length,
      lastError,
    };
  }

  function closeLogStream() {
    if (logStream) {
      try { logStream.end(); } catch {}
      logStream = null;
    }
  }

  function buildChildEnv() {
    const cleanEnv = { ...process.env };
    // Never inherit global user OLLAMA_* settings into the private engine.
    for (const key of Object.keys(cleanEnv)) {
      if (key.toUpperCase().startsWith('OLLAMA_')) delete cleanEnv[key];
    }
    return {
      ...cleanEnv,
      OLLAMA_HOST: `${host}:${resolvedPort}`,
      OLLAMA_MODELS: paths.modelsDir,
      OLLAMA_NUM_PARALLEL: '1',
      OLLAMA_NOHISTORY: '1',
      OLLAMA_FLASH_ATTENTION: '1',
      OLLAMA_KV_CACHE_TYPE: 'q8_0',
      ...envOverrides,
    };
  }

  function pruneOldCrashes(now = Date.now()) {
    while (crashTimestamps.length > 0 && now - crashTimestamps[0] > crashRestartWindowMs) {
      crashTimestamps.shift();
    }
  }

  function spawnChild() {
    if (!fs.existsSync(paths.ollamaExe)) {
      const err = new Error(`Private Ollama binary not found at ${paths.ollamaExe}`);
      err.code = 'ENGINE_NOT_INSTALLED';
      throw err;
    }

    rotateLogIfNeeded(paths.ollamaLogPath);
    logStream = fs.createWriteStream(paths.ollamaLogPath, { flags: 'a' });

    const proc = spawnImpl(paths.ollamaExe, ['serve'], {
      cwd: paths.ollamaDir,
      env: buildChildEnv(),
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    ownedChild = true;
    if (proc.stdout) proc.stdout.on('data', (chunk) => { if (logStream) logStream.write(chunk); });
    if (proc.stderr) proc.stderr.on('data', (chunk) => { if (logStream) logStream.write(chunk); });

    proc.on('exit', (code, signal) => {
      if (child !== proc) return;
      child = null;
      ownedChild = false;
      closeLogStream();

      if (stopping) {
        state = 'stopped';
        startedAt = null;
        return;
      }

      const now = Date.now();
      pruneOldCrashes(now);
      crashTimestamps.push(now);
      lastError = `Ollama exited unexpectedly (code=${code}, signal=${signal})`;

      if (crashTimestamps.length > maxCrashRestartsPerWindow) {
        state = 'failed';
        startedAt = null;
        return;
      }

      state = 'stopped';
      startedAt = null;
      start().catch(() => {});
    });

    child = proc;
    return proc;
  }

  async function waitUntilReady(deadlineMs) {
    while (Date.now() < deadlineMs) {
      if (stopping) throw new Error('Engine startup cancelled by stop()');
      if (child && child.exitCode !== null) {
        throw new Error(`Ollama process exited early with code ${child.exitCode}`);
      }
      const probe = await probeOllamaVersion(baseUrl, 1200, fetchImpl);
      if (probe.ok) return probe;
      await new Promise((r) => setTimeout(r, healthPollIntervalMs));
    }
    const err = new Error(`Timed out waiting for Ollama on ${baseUrl}`);
    err.code = 'ENGINE_START_TIMEOUT';
    throw err;
  }

  async function start() {
    if (state === 'ready') return status();
    if (startPromise) return startPromise;

    startPromise = (async () => {
      stopping = false;
      state = 'starting';
      lastError = null;

      // Check whether the port is already alive BEFORE spawning a duplicate process.
      const preProbe = await probeOllamaVersion(baseUrl, 800, fetchImpl);
      if (preProbe.ok) {
        ownedChild = false;
        state = 'ready';
        startedAt = Date.now();
        return status();
      }

      try {
        spawnChild();
        await waitUntilReady(Date.now() + spawnReadyTimeoutMs);
        state = 'ready';
        startedAt = Date.now();
        return status();
      } catch (err) {
        lastError = err && err.message ? err.message : String(err);
        state = 'failed';
        if (child && child.pid) {
          const deadPid = child.pid;
          try { child.kill(); } catch {}
          await forceKillTreeWindows(deadPid);
          child = null;
        }
        closeLogStream();
        throw err;
      }
    })();

    try {
      return await startPromise;
    } finally {
      startPromise = null;
    }
  }

  async function ensureReady() {
    return start();
  }

  async function stop() {
    if (stopPromise) return stopPromise;
    stopPromise = (async () => {
      stopping = true;
      state = 'stopping';
      if (child) {
        const proc = child;
        const pid = proc.pid;
        await new Promise((resolve) => {
          let settled = false;
          const done = () => {
            if (settled) return;
            settled = true;
            resolve();
          };
          const timer = setTimeout(async () => {
            await forceKillTreeWindows(pid);
            done();
          }, stopGraceTimeoutMs);
          proc.once('exit', () => {
            clearTimeout(timer);
            done();
          });
          try {
            proc.kill('SIGTERM');
          } catch {
            clearTimeout(timer);
            done();
          }
        });
      }
      child = null;
      ownedChild = false;
      startedAt = null;
      closeLogStream();
      state = 'stopped';
      stopping = false;
      return status();
    })();

    try {
      return await stopPromise;
    } finally {
      stopPromise = null;
    }
  }

  function updateEnvOverrides(nextOverrides = {}) {
    Object.assign(envOverrides, nextOverrides);
  }

  return {
    start,
    ensureReady,
    stop,
    status,
    updateEnvOverrides,
    get baseUrl() { return baseUrl; },
    get paths() { return paths; },
  };
}

module.exports = {
  createOllamaSupervisor,
  probeOllamaVersion,
  rotateLogIfNeeded,
};
