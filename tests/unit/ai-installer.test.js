// Tests AI-S-03: Ollama installer disk guard, SHA-256 rejection, retries, and idempotence.

import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import installer from '../../src/ai/engine/installer.js';

const { PINNED_OLLAMA, assertSufficientDisk, installOllama } = installer;

function makeFakeFetch(payloadBuffer, { failFirstAttempt = false } = {}) {
  let calls = 0;
  return async () => {
    calls += 1;
    if (failFirstAttempt && calls === 1) {
      return { ok: false, status: 503 };
    }
    return {
      ok: true,
      status: 200,
      headers: { get: (k) => (k.toLowerCase() === 'content-length' ? String(payloadBuffer.length) : null) },
      body: Readable.from([payloadBuffer]),
    };
  };
}

describe('AI-S-03: Ollama private installer safety and verification', () => {
  it('pins v0.40.22 standalone Windows zip (not OllamaSetup.exe)', () => {
    expect(PINNED_OLLAMA.assetName).toBe('ollama-windows-amd64.zip');
    expect(PINNED_OLLAMA.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(PINNED_OLLAMA.url).toContain('ollama-windows-amd64.zip');
  });

  it('rejects installation cleanly when free disk is below the threshold', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-inst-disk-'));
    try {
      expect(() => assertSufficientDisk(tmpDir, Number.MAX_SAFE_INTEGER)).toThrow(/Not enough free disk/i);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('aborts and cleans partial download when SHA-256 does not match', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-inst-sha-'));
    try {
      const fakeBytes = Buffer.from('corrupted-zip-bytes');
      const pinned = { ...PINNED_OLLAMA, sha256: '0'.repeat(64) };
      await expect(
        installOllama({
          aiRoot: tmpDir,
          pinned,
          minFreeDiskBytes: 1024,
          fetchImpl: makeFakeFetch(fakeBytes),
          extractImpl: async () => {},
          verifyImpl: async () => 'ollama version 0.40.22',
        }),
      ).rejects.toThrow(/SHA-256 verification failed/i);

      expect(fs.existsSync(path.join(tmpDir, 'engine', 'ollama', '.staging', 'ollama-windows-amd64.zip.part'))).toBe(false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('retries transient errors, unpacks cleanly, writes metadata, and stays idempotent on second run', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-inst-ok-'));
    try {
      const payload = Buffer.from('valid-fake-zip');
      const sha256 = crypto.createHash('sha256').update(payload).digest('hex');
      const pinned = { ...PINNED_OLLAMA, sha256 };

      const first = await installOllama({
        aiRoot: tmpDir,
        pinned,
        minFreeDiskBytes: 1024,
        fetchImpl: makeFakeFetch(payload, { failFirstAttempt: true }),
        extractImpl: async (_zip, destDir) => {
          fs.mkdirSync(destDir, { recursive: true });
          fs.writeFileSync(path.join(destDir, 'ollama.exe'), 'fake-exe');
        },
        verifyImpl: async () => 'ollama version is 0.40.22',
      });

      expect(first.alreadyInstalled).toBe(false);
      expect(first.versionOutput).toContain('0.40.22');
      expect(fs.existsSync(first.exePath)).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, 'engine', 'ollama', '.staging'))).toBe(false);

      const second = await installOllama({
        aiRoot: tmpDir,
        pinned,
        minFreeDiskBytes: 1024,
        fetchImpl: async () => {
          throw new Error('Should not download again when already installed');
        },
        verifyImpl: async () => 'ollama version is 0.40.22',
      });
      expect(second.alreadyInstalled).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
