// Tests AI-S-04, AI-S-05, AI-S-06: Ollama supervisor single-flight, isolated env, restart cap, clean stop.

import { describe, it, expect } from 'vitest';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import supMod from '../../src/ai/engine/supervisor.js';

const { createOllamaSupervisor, rotateLogIfNeeded } = supMod;

function makeFakeProc(pid = 43210, { onKill } = {}) {
  const proc = new EventEmitter();
  proc.pid = pid;
  proc.exitCode = null;
  proc.stdout = new EventEmitter();
  proc.stderr = new EventEmitter();
  proc.kill = (sig) => {
    proc.exitCode = 0;
    if (onKill) onKill(sig);
    setTimeout(() => proc.emit('exit', 0, sig || null), 5);
    return true;
  };
  return proc;
}

describe('AI-S-04..06: Ollama supervisor lifecycle and isolation', () => {
  it('spawns with 127.0.0.1 and private OLLAMA_MODELS, deduplicates concurrent ensureReady()', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-sup-'));
    try {
      const exePath = path.join(tmpDir, 'engine', 'ollama', 'ollama.exe');
      fs.mkdirSync(path.dirname(exePath), { recursive: true });
      fs.writeFileSync(exePath, 'stub', 'utf8');

      const spawnCalls = [];
      let healthy = false;
      const fakeSpawn = (cmd, args, opts) => {
        spawnCalls.push({ cmd, args, opts });
        healthy = true;
        return makeFakeProc(9001);
      };
      const fakeFetch = async () => ({
        ok: healthy,
        status: healthy ? 200 : 503,
        json: async () => ({ version: '0.40.22' }),
      });

      const sup = createOllamaSupervisor({
        aiRoot: tmpDir,
        port: 19500,
        spawnImpl: fakeSpawn,
        fetchImpl: fakeFetch,
        healthPollIntervalMs: 10,
      });

      const [r1, r2] = await Promise.all([sup.ensureReady(), sup.ensureReady()]);
      expect(r1.state).toBe('ready');
      expect(r2.pid).toBe(9001);
      expect(spawnCalls).toHaveLength(1);
      expect(spawnCalls[0].opts.env.OLLAMA_HOST).toBe('127.0.0.1:19500');
      expect(spawnCalls[0].opts.env.OLLAMA_MODELS).toBe(path.join(tmpDir, 'models'));

      const stopped = await sup.stop();
      expect(stopped.state).toBe('stopped');
      expect(stopped.pid).toBeNull();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('caps crash restarts at 3 inside the crash window and stops cleanly', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-sup-crash-'));
    try {
      const exePath = path.join(tmpDir, 'engine', 'ollama', 'ollama.exe');
      fs.mkdirSync(path.dirname(exePath), { recursive: true });
      fs.writeFileSync(exePath, 'stub', 'utf8');

      const procs = [];
      let healthy = false;
      const fakeSpawn = () => {
        const proc = makeFakeProc(8000 + procs.length);
        procs.push(proc);
        healthy = true;
        return proc;
      };
      const fakeFetch = async () => ({
        ok: healthy,
        status: healthy ? 200 : 503,
        json: async () => ({ version: '0.40.22' }),
      });

      const sup = createOllamaSupervisor({
        aiRoot: tmpDir,
        port: 19501,
        spawnImpl: fakeSpawn,
        fetchImpl: fakeFetch,
        healthPollIntervalMs: 10,
        crashRestartWindowMs: 10000,
        maxCrashRestartsPerWindow: 2,
      });

      await sup.ensureReady();
      // Crash 1 -> restarts
      healthy = false;
      procs[0].exitCode = 1;
      procs[0].emit('exit', 1, null);
      await new Promise((r) => setTimeout(r, 30));
      expect(procs.length).toBe(2);

      // Crash 2 -> restarts
      healthy = false;
      procs[1].exitCode = 1;
      procs[1].emit('exit', 1, null);
      await new Promise((r) => setTimeout(r, 30));
      expect(procs.length).toBe(3);

      // Crash 3 exceeds maxCrashRestartsPerWindow (2) -> enters failed without infinite loop
      healthy = false;
      procs[2].exitCode = 1;
      procs[2].emit('exit', 1, null);
      await new Promise((r) => setTimeout(r, 30));
      expect(procs.length).toBe(3);
      expect(sup.status().state).toBe('failed');

      await sup.stop();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('rotates ollama.log when exceeding max bytes', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-sup-log-'));
    try {
      const logPath = path.join(tmpDir, 'ollama.log');
      fs.writeFileSync(logPath, 'x'.repeat(200), 'utf8');
      rotateLogIfNeeded(logPath, 100);
      expect(fs.existsSync(`${logPath}.1`)).toBe(true);
      expect(fs.existsSync(logPath)).toBe(false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
