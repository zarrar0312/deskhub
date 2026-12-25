// Unit test for model catalog resolution and lockfile persistence.

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import catMod from '../../src/ai/models/catalog.js';
import kvMod from '../../src/ai/models/kv-estimator.js';

const {
  loadCatalog,
  resolveTagForRole,
  loadCatalogLock,
  updateCatalogLock,
  removeCatalogLock,
} = catMod;
const { estimateKvBytes } = kvMod;

describe('Model catalog and lockfile', () => {
  it('writes default catalog.json with logical IDs and resolves tags cleanly', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-cat-'));
    try {
      const cat = loadCatalog({ aiRoot: tmpDir });
      expect(cat.models.map((m) => m.id)).toEqual(['chat-default', 'chat-high', 'vision-default']);
      expect(resolveTagForRole('chat-default', cat)).toBe('qwen3:4b-instruct-2507-q4_K_M');
      expect(resolveTagForRole('vision-default', cat)).toBe('qwen3-vl:2b-instruct');

      const lockAfterPut = updateCatalogLock('chat-default', { tag: 'qwen3:4b-instruct-2507-q4_K_M', digest: 'sha256:abc' }, { aiRoot: tmpDir });
      expect(lockAfterPut.locked['chat-default'].digest).toBe('sha256:abc');

      removeCatalogLock('chat-default', { aiRoot: tmpDir });
      expect(loadCatalogLock({ aiRoot: tmpDir }).locked['chat-default']).toBeUndefined();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('estimates KV cache growth within 10% of measured qwen3 q8_0 footprint (AI-S-10)', () => {
    const qwenInfo = {
      'qwen3.block_count': 36,
      'qwen3.attention.head_count': 32,
      'qwen3.attention.head_count_kv': 8,
      'qwen3.attention.key_length': 128,
      'qwen3.attention.value_length': 128,
    };
    const est4k = estimateKvBytes({ modelInfo: qwenInfo, numCtx: 4096, kvType: 'q8_0' });
    const est8k = estimateKvBytes({ modelInfo: qwenInfo, numCtx: 8192, kvType: 'q8_0' });
    // Measured Config C - Config B delta was 419,451,372 B
    const delta = est8k - est4k;
    expect(delta).toBeGreaterThan(380_000_000);
    expect(delta).toBeLessThan(460_000_000);
  });
});
