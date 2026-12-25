// Tests AI-M-01..15: Shared RAM budget, LRU eviction, active pin protection, effort dial, and storage relocation.

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import modelsMod from '../../src/ai/models/index.js';
import catMod from '../../src/ai/models/catalog.js';
import pathsMod from '../../src/ai/config/paths.js';

const {
  createModelManager,
  createMemoryBudgetManager,
  resolveEffortConfig,
  moveModelsFolder,
} = modelsMod;
const { DEFAULT_CATALOG } = catMod;
const { ensureAiTree } = pathsMod;

describe('AI-M-01..07: RAM budget & LRU eviction', () => {
  it('evicts least-recently-used idle model before loading a new one and never evicts pinned models', async () => {
    const unloaded = [];
    let running = [
      { name: 'vision-default-tag', size: 2_200_000_000, context_length: 4096 },
      { name: 'older-idle-tag', size: 3_500_000_000, context_length: 4096 },
      { name: 'active-chat-tag', size: 3_000_000_000, context_length: 4096 },
    ];
    const engine = {
      ps: async () => running,
      unload: async (tag) => {
        unloaded.push(tag);
        running = running.filter((m) => m.name !== tag);
      },
    };

    const budgetMgr = createMemoryBudgetManager({ engine, totalRamBytes: 16 * 1024 ** 3 });
    // Mark timestamps: older-idle-tag oldest, vision-default-tag newer, active-chat-tag pinned
    budgetMgr.markUsed('older-idle-tag');
    await new Promise((r) => setTimeout(r, 10));
    budgetMgr.markUsed('vision-default-tag');
    const release = budgetMgr.pinModel('active-chat-tag');

    try {
      const res = await budgetMgr.ensureFitForModel({
        tag: 'chat-high-tag',
        weightsBytes: 2_500_000_000,
        numCtx: 4096,
      });
      expect(res.fitted).toBe(true);
      expect(unloaded).toContain('older-idle-tag');
      expect(unloaded).not.toContain('active-chat-tag');
    } finally {
      release();
    }
  });

  it('rejects a model that exceeds the machine safe AI budget cleanly', async () => {
    const engine = { ps: async () => [] };
    const budgetMgr = createMemoryBudgetManager({ engine, totalRamBytes: 16 * 1024 ** 3 });
    await expect(
      budgetMgr.ensureFitForModel({ tag: 'huge:70b', weightsBytes: 40_000_000_000 }),
    ).rejects.toThrow(/exceeds your local AI memory limit/i);
  });
});

describe('AI-M-08..10: Effort dial (Low / Medium / High)', () => {
  it('uses chat-default for low/medium and gracefully falls back if chat-high is absent', () => {
    const low = resolveEffortConfig({
      effort: 'low',
      requestedModel: 'chat-default',
      catalog: DEFAULT_CATALOG,
      installedTags: ['qwen3:4b-instruct-2507-q4_K_M'],
    });
    expect(low.modelRole).toBe('chat-default');
    expect(low.think).toBe(false);

    const highMissing = resolveEffortConfig({
      effort: 'high',
      requestedModel: 'chat-default',
      catalog: DEFAULT_CATALOG,
      installedTags: ['qwen3:4b-instruct-2507-q4_K_M'],
    });
    expect(highMissing.modelRole).toBe('chat-default');
    expect(highMissing.highModelMissing).toBe(true);
    expect(highMissing.offerDownloadRole).toBe('chat-high');

    const highInstalled = resolveEffortConfig({
      effort: 'high',
      requestedModel: 'chat-default',
      catalog: DEFAULT_CATALOG,
      installedTags: ['qwen3:4b-instruct-2507-q4_K_M', 'qwen3:4b-thinking-2507-q4_K_M'],
    });
    expect(highInstalled.modelRole).toBe('chat-high');
    expect(highInstalled.think).toBe(true);
    expect(highInstalled.highModelMissing).toBe(false);
  });
});

describe('AI-M-11..15: Model manager guards and safe folder move', () => {
  it('blocks deleting chat-default without force flag and safely moves models folder', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-mm-'));
    try {
      const paths = ensureAiTree({ aiRoot: tmpDir });
      fs.writeFileSync(path.join(paths.modelsDir, 'sample-blob.bin'), 'model-bytes', 'utf8');

      let stopped = false;
      const engine = {
        status: () => ({ state: 'stopped' }),
        ps: async () => [],
        stop: async () => { stopped = true; },
      };

      const mgr = createModelManager({ engine, paths });
      await expect(mgr.removeModel('chat-default')).rejects.toThrow(/cannot be removed/i);

      const newModelsDir = path.join(tmpDir, 'relocated-models');
      const moved = await moveModelsFolder({
        sourceDir: paths.modelsDir,
        targetDir: newModelsDir,
        engine,
        headroomBytes: 1024,
      });

      expect(stopped).toBe(true);
      expect(moved.moved).toBe(true);
      expect(fs.existsSync(path.join(newModelsDir, 'sample-blob.bin'))).toBe(true);
      expect(fs.existsSync(paths.modelsDir)).toBe(false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
