// Tests P5-01..09 for 04-page5-ai-models.md:
// 18-model flat size-sorted catalog, llmfit integrated-GPU exclusion, exact fit formula, disk headroom guard, FIFO queue, cancel & remove.

import { describe, it, expect } from 'vitest';
import page5SvcMod from '../../src/ai/models/page5-service.js';
import fitMod from '../../src/ai/models/system-fit.js';

const { loadPage5Catalog, createPage5ModelService, DISK_HEADROOM_BYTES } = page5SvcMod;
const { normalizeSystemHardware, evaluateModelFit } = fitMod;

describe('04-page5-ai-models P5-01..09', () => {
  it('P5-01/02: loads all 18 catalog models sorted flat by size ascending with zero cloud-only models', () => {
    const models = loadPage5Catalog();
    expect(models).toHaveLength(18);
    expect(models.every((m) => m.cloudOnly === false)).toBe(true);
    for (let i = 1; i < models.length; i += 1) {
      expect(models[i].sizeBytes).toBeGreaterThanOrEqual(models[i - 1].sizeBytes);
    }
    expect(models[0].ollamaTag).toBe('llama3.2:3b');
    expect(models[models.length - 1].ollamaTag).toBe('qwen3.5:35b');
  });

  it('P5-03/04: excludes integrated Iris Xe unified_memory VRAM and applies exact fit formula', () => {
    const hw = normalizeSystemHardware({
      total_ram_gb: 15.7,
      available_ram_gb: 5.22,
      has_gpu: true,
      gpu_name: 'Intel(R) Iris(R) Xe Graphics',
      gpu_vram_gb: 7.85,
      unified_memory: true,
    });
    expect(hw.dedicatedVramGb).toBe(0);
    expect(hw.integratedGpuOnly).toBe(true);

    expect(evaluateModelFit(2.02, hw).tier).toBe('good');
    expect(evaluateModelFit(2.68, hw).tier).toBe('good');
    expect(evaluateModelFit(8.02, hw).tier).toBe('okay');
    expect(evaluateModelFit(22.07, hw).tier).toBe('poor');
    expect(evaluateModelFit(2.68, hw).needGB).toBeCloseTo(2.68 * 1.15 + 1.0, 2);
  });

  it('P5-05/06/07/08/09: enforces 5GB disk headroom, runs single FIFO pull queue, cancels cleanly, removes models', async () => {
    const catalog = loadPage5Catalog();
    const smallModel = catalog[0]; // llama3.2:3b (~2.02 GB)
    let installed = [];
    let pullResolve;
    const removedTags = [];

    const fakeEngine = {
      ensureReady: async () => {},
      client: {
        list: async () => installed.map((t) => ({ name: t })),
        version: async () => ({ version: '0.40.25' }),
        pull: async (tag, { signal }) => {
          await new Promise((resolve, reject) => {
            pullResolve = resolve;
            if (signal) {
              signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
            }
          });
          installed.push(tag);
        },
        deleteModel: async (tag) => {
          removedTags.push(tag);
          installed = installed.filter((x) => x !== tag);
        },
      },
    };

    // Insufficient disk space blocked
    const lowDiskSvc = createPage5ModelService({
      engine: fakeEngine,
      paths: { modelsDir: '/tmp/models' },
      catalog,
      checkDiskFn: () => smallModel.sizeBytes + (2 * 1024 ** 3), // Only 2 GB extra (< 5 GB headroom)
      detectHardwareFn: async () => normalizeSystemHardware({ total_ram_gb: 15.7, unified_memory: true, has_gpu: true, gpu_vram_gb: 7.85 }),
    });
    const blocked = await lowDiskSvc.startDownload(smallModel.ollamaTag);
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain('5 GB');
    expect(DISK_HEADROOM_BYTES).toBe(5 * 1024 ** 3);

    // Sufficient disk space: FIFO queue & Cancel & Remove
    const svc = createPage5ModelService({
      engine: fakeEngine,
      paths: { modelsDir: '/tmp/models' },
      catalog,
      checkDiskFn: () => 200 * 1024 ** 3,
      detectHardwareFn: async () => normalizeSystemHardware({ total_ram_gb: 15.7, unified_memory: true, has_gpu: true, gpu_vram_gb: 7.85 }),
    });

    const d1 = await svc.startDownload('llama3.2:3b');
    const d2 = await svc.startDownload('phi4-mini');
    expect(d1.ok).toBe(true);
    expect(d2.ok).toBe(true);

    let st = await svc.getState();
    const row1 = st.models.find((m) => m.ollamaTag === 'llama3.2:3b');
    const row2 = st.models.find((m) => m.ollamaTag === 'phi4-mini');
    expect(row1.download.status).toBe('downloading');
    expect(row2.download.status).toBe('queued');

    // Cancel queued d2, then finish d1, then remove d1
    svc.cancelDownload('phi4-mini');
    pullResolve();
    await new Promise((r) => setTimeout(r, 20));

    st = await svc.getState();
    expect(st.models.find((m) => m.ollamaTag === 'llama3.2:3b').downloaded).toBe(true);
    expect(st.models.find((m) => m.ollamaTag === 'phi4-mini').download).toBeNull();

    await svc.removeModel('llama3.2:3b');
    expect(removedTags).toEqual(['llama3.2:3b']);
  });
});
