// Unit tests for Node verified OCI pull fallback (SHA-256 verification and manifest layout).

import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import ociMod from '../../src/ai/engine/oci-pull.js';

const { parseModelRef, pullOciDirect } = ociMod;

describe('OCI pull verified fallback', () => {
  it('parses Ollama library tags and namespaced model tags cleanly', () => {
    expect(parseModelRef('qwen3:4b-instruct-2507-q4_K_M')).toEqual({
      registry: 'registry.ollama.ai',
      namespace: 'library',
      model: 'qwen3',
      tag: '4b-instruct-2507-q4_K_M',
    });
  });

  it('writes verified blobs + manifest into Ollama directory structure and rejects hash mismatch', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-oci-'));
    try {
      const cfgBuf = Buffer.from('{"config":true}');
      const cfgSha = `sha256:${crypto.createHash('sha256').update(cfgBuf).digest('hex')}`;
      const layerBuf = Buffer.from('fake-gguf-blob');
      const layerSha = `sha256:${crypto.createHash('sha256').update(layerBuf).digest('hex')}`;

      const manifest = {
        schemaVersion: 2,
        config: { digest: cfgSha, size: cfgBuf.length },
        layers: [{ digest: layerSha, size: layerBuf.length }],
      };

      const fakeFetch = async (url) => {
        if (url.endsWith('/manifests/tag1')) {
          return { ok: true, status: 200, text: async () => JSON.stringify(manifest) };
        }
        if (url.endsWith(cfgSha)) {
          return { ok: true, status: 200, headers: { get: () => String(cfgBuf.length) }, body: Readable.from([cfgBuf]) };
        }
        return { ok: true, status: 200, headers: { get: () => String(layerBuf.length) }, body: Readable.from([layerBuf]) };
      };

      const res = await pullOciDirect({ modelTag: 'demo:tag1', modelsDir: tmpDir, fetchImpl: fakeFetch });
      expect(res.status).toBe('success');
      expect(fs.existsSync(path.join(tmpDir, 'blobs', layerSha.replace(':', '-')))).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, 'manifests', 'registry.ollama.ai', 'library', 'demo', 'tag1'))).toBe(true);

      // Corrupt blob check
      const badFetch = async (url) => {
        if (url.endsWith('/manifests/tag1')) {
          return { ok: true, status: 200, text: async () => JSON.stringify(manifest) };
        }
        return { ok: true, status: 200, headers: { get: () => '3' }, body: Readable.from([Buffer.from('bad')]) };
      };
      await expect(
        pullOciDirect({ modelTag: 'demo:tag1', modelsDir: path.join(tmpDir, 'bad'), fetchImpl: badFetch }),
      ).rejects.toThrow(/SHA-256 mismatch/i);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
