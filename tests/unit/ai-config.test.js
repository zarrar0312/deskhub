// Tests AI-S-01 (ports & loopback validation) and AI-S-02 (paths & private AI directory tree).

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import portsMod from '../../src/ai/config/ports.js';
import pathsMod from '../../src/ai/config/paths.js';
import limitsMod from '../../src/ai/config/limits.js';

const {
  LOOPBACK_HOST,
  DEFAULT_PORTS,
  isValidPort,
  assertLoopbackHost,
  resolvePorts,
  serviceUrl,
} = portsMod;

const { resolveDefaultAiRoot, getAiPaths, ensureAiTree } = pathsMod;
const { computeMemoryBudget, computeDefaultThreads, ENGINE_LIMITS } = limitsMod;

describe('AI-S-01: local ports and loopback validation', () => {
  it('exposes the fixed 11500..11505 local loopback defaults', () => {
    expect(LOOPBACK_HOST).toBe('127.0.0.1');
    expect(DEFAULT_PORTS).toEqual({
      ollama: 11500,
      gateway: 11501,
      owui: 11502,
      stt: 11503,
      tts: 11504,
      opencode: 11505,
    });
    expect(serviceUrl('ollama')).toBe('http://127.0.0.1:11500');
    expect(serviceUrl('gateway', DEFAULT_PORTS, '/v1/chat/completions')).toBe(
      'http://127.0.0.1:11501/v1/chat/completions',
    );
  });

  it('supports runtime.json and env overrides with precedence overrides > env > runtime > defaults', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-ports-'));
    try {
      const runtimePath = path.join(tmpDir, 'runtime.json');
      fs.writeFileSync(runtimePath, JSON.stringify({ ports: { ollama: 12500, gateway: 12501 } }), 'utf8');

      const resolved = resolvePorts({
        runtimeJsonPath: runtimePath,
        env: { DESKHUB_PORT_GATEWAY: '13501' },
        overrides: { tts: 14504 },
      });

      expect(resolved.ollama).toBe(12500);
      expect(resolved.gateway).toBe(13501);
      expect(resolved.tts).toBe(14504);
      expect(resolved.owui).toBe(11502);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('rejects non-loopback hosts and out-of-range ports', () => {
    expect(assertLoopbackHost('127.0.0.1')).toBe('127.0.0.1');
    expect(() => assertLoopbackHost('0.0.0.0')).toThrow(/loopback/i);
    expect(() => assertLoopbackHost('localhost')).toThrow(/loopback/i);
    expect(isValidPort(11500)).toBe(true);
    expect(isValidPort(80)).toBe(false);
    expect(isValidPort(70000)).toBe(false);
    expect(() => serviceUrl('unknown')).toThrow();
  });
});

describe('AI-S-02: private AI path resolution and directory tree', () => {
  it('defaults to %APPDATA%\\DeskHub\\ai and avoids mutating global OLLAMA_* env vars', () => {
    const root = resolveDefaultAiRoot({ env: { APPDATA: 'C:\\Users\\Demo\\AppData\\Roaming' } });
    expect(root).toBe(path.join('C:\\Users\\Demo\\AppData\\Roaming', 'DeskHub', 'ai'));

    const ollamaGlobalVars = Object.keys(process.env).filter((k) => k.toUpperCase().startsWith('OLLAMA_'));
    expect(ollamaGlobalVars).toEqual([]);
  });

  it('creates all required subfolders under a custom DESKHUB_AI_ROOT cleanly', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-airoot-'));
    try {
      const paths = ensureAiTree({ env: { DESKHUB_AI_ROOT: tmpDir } });
      expect(paths.root).toBe(path.resolve(tmpDir));
      const mustExist = [
        paths.engineDir,
        paths.ollamaDir,
        paths.modelsDir,
        paths.runtimeDir,
        paths.owuiDir,
        paths.whisperDir,
        paths.kokoroDir,
        paths.opencodeDir,
        paths.ffmpegDir,
        paths.dataDir,
        paths.memoryDir,
        paths.exportsDir,
        paths.downloadsCacheDir,
        paths.checkpointsDir,
        paths.logsDir,
      ];
      for (const dir of mustExist) {
        expect(fs.existsSync(dir)).toBe(true);
      }

      const customModels = getAiPaths({ aiRoot: tmpDir, modelsRoot: path.join(tmpDir, 'alt-models') });
      expect(customModels.modelsDir).toBe(path.join(path.resolve(tmpDir), 'alt-models'));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('computes safe memory budget and thread defaults within bounds', () => {
    const budget16 = computeMemoryBudget(16 * 1024 ** 3);
    expect(budget16.safeBudgetMiB).toBe(8192);
    expect(ENGINE_LIMITS.minFreeDiskBytes).toBe(15 * 1024 ** 3);
    expect(computeDefaultThreads(Array(16).fill({}))).toBe(8);
    expect(computeDefaultThreads(Array(4).fill({}))).toBe(4);
  });
});
