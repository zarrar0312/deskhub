// Tests P5-01..09 & 05-model-download-fix STEP 2:
// Real NDJSON async-generator pull stream tests, multi-digest progress (GB & %), states, errors, stall, cancel.

import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import page5SvcMod from '../../src/ai/models/page5-service.js';
import fitMod from '../../src/ai/models/system-fit.js';
import engineClientMod from '../../src/ai/engine/client.js';
import recordStoreMod from '../../src/ai/models/model-records.js';

const {
  loadPage5Catalog,
  createPage5ModelService,
  DISK_HEADROOM_BYTES,
  DEFAULT_STALL_TIMEOUT_MS,
  sumDigestProgress,
} = page5SvcMod;
const { normalizeSystemHardware, evaluateModelFit } = fitMod;
const { createOllamaClient } = engineClientMod;

function makeNdjsonStreamResponse(chunksWithDelays) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        for (const item of chunksWithDelays) {
          if (item.waitMs) await new Promise((r) => setTimeout(r, item.waitMs));
          if (item.abortNow) return;
          controller.enqueue(encoder.encode(`${JSON.stringify(item.line)}\n`));
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'application/x-ndjson' },
  });
}

describe('04-page5-ai-models & 05-model-download-fix STEP 2', () => {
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

  it('iterates real createOllamaClient NDJSON stream, sums multi-digest progress with GB/%, tracks all states, and cancels queued/active pulls', async () => {
    const catalog = loadPage5Catalog();
    const installed = new Set();
    const pullRequests = [];
    const emittedStates = [];

    const fakeFetch = async (url, opts = {}) => {
      if (url.endsWith('/api/tags')) {
        return new Response(JSON.stringify({
          models: [...installed].map((name) => ({ name, size: 2168958484, digest: 'sha256:final' })),
        }), { status: 200 });
      }
      if (url.endsWith('/api/version')) {
        return new Response(JSON.stringify({ version: '0.40.22' }), { status: 200 });
      }
      if (url.endsWith('/api/delete')) {
        const body = JSON.parse(opts.body || '{}');
        installed.delete(body.model);
        return new Response('{}', { status: 200 });
      }
      if (url.endsWith('/api/pull')) {
        const body = JSON.parse(opts.body || '{}');
        pullRequests.push({ url, body });
        expect(body.stream).toBe(true);

        if (body.model === 'llama3.2:3b') {
          return makeNdjsonStreamResponse([
            { line: { status: 'pulling manifest' }, waitMs: 10 },
            { line: { status: 'pulling sha256:layer1', digest: 'sha256:layer1', total: 2_000_000_000, completed: 1_000_000_000 }, waitMs: 15 },
            { line: { status: 'pulling sha256:layer2', digest: 'sha256:layer2', total: 1_000_000_000, completed: 500_000_000 }, waitMs: 15 },
            { line: { status: 'pulling sha256:layer2', digest: 'sha256:layer2', total: 1_000_000_000, completed: 1_000_000_000 }, waitMs: 15 },
            { line: { status: 'pulling sha256:layer1', digest: 'sha256:layer1', total: 2_000_000_000, completed: 2_000_000_000 }, waitMs: 15 },
            { line: { status: 'verifying sha256 digest' }, waitMs: 15 },
            { line: { status: 'writing manifest' }, waitMs: 10 },
            { line: { status: 'success' }, waitMs: 10 },
          ].map((x, idx) => {
            if (idx === 7) installed.add('llama3.2:3b');
            return x;
          }));
        }

        // Long stream for cancel testing
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode(`${JSON.stringify({ status: 'pulling manifest' })}\n`));
            const t = setInterval(() => {
              if (opts.signal?.aborted) {
                clearInterval(t);
                try { controller.close(); } catch {}
                return;
              }
              try {
                controller.enqueue(encoder.encode(`${JSON.stringify({ status: 'pulling sha256:a', digest: 'sha256:a', total: 1000, completed: 100 })}\n`));
              } catch {}
            }, 15);
            opts.signal?.addEventListener('abort', () => {
              clearInterval(t);
              try { controller.error(new Error('aborted')); } catch {}
            }, { once: true });
          },
        });
        return new Response(stream, { status: 200 });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };

    const client = createOllamaClient({ baseUrl: 'http://127.0.0.1:11500', fetchImpl: fakeFetch });
    const engine = {
      status: () => ({ state: 'ready' }),
      ensureReady: async () => {},
      client,
    };

    // Disk guard still works
    const lowDiskSvc = createPage5ModelService({
      engine,
      paths: { modelsDir: '/tmp/models' },
      catalog,
      checkDiskFn: () => catalog[0].sizeBytes + (2 * 1024 ** 3),
      detectHardwareFn: async () => normalizeSystemHardware({ total_ram_gb: 15.7 }),
    });
    const blocked = await lowDiskSvc.startDownload(catalog[0].ollamaTag);
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain('5 GB');
    expect(DISK_HEADROOM_BYTES).toBe(5 * 1024 ** 3);

    const svc = createPage5ModelService({
      engine,
      paths: { modelsDir: '/tmp/models' },
      catalog,
      emit: (_ch, payload) => {
        if (payload?.kind === 'page5Pull') emittedStates.push({ tag: payload.tag, ...payload.state });
      },
      checkDiskFn: () => 200 * 1024 ** 3,
      detectHardwareFn: async () => normalizeSystemHardware({ total_ram_gb: 15.7 }),
    });

    const d1 = await svc.startDownload('llama3.2:3b');
    const d2 = await svc.startDownload('phi4-mini');
    expect(d1.ok).toBe(true);
    expect(d2.ok).toBe(true);

    // phi4-mini is queued while llama3.2:3b downloads; cancel phi4-mini -> cancelled
    let st = await svc.getState();
    expect(st.models.find((m) => m.ollamaTag === 'phi4-mini').download.status).toBe('queued');
    svc.cancelDownload('phi4-mini');

    // Wait for llama3.2:3b NDJSON stream to complete
    await new Promise((r) => setTimeout(r, 220));

    expect(pullRequests.length).toBe(1);
    expect(pullRequests[0].url).toBe('http://127.0.0.1:11500/api/pull');
    expect(pullRequests[0].body).toEqual({ model: 'llama3.2:3b', stream: true });

    const seenStatuses = emittedStates.filter((e) => e.tag === 'llama3.2:3b').map((e) => e.status);
    expect(seenStatuses).toContain('downloading');
    expect(seenStatuses).toContain('verifying');
    expect(seenStatuses).toContain('installed');

    // Verify multi-digest summation math (1B + 0.5B out of 3B = 50%, and tiny 175B config layer doesn't hit 100% when model size is known)
    const halfway = new Map([
      ['sha256:layer1', { completed: 1_000_000_000, total: 2_000_000_000 }],
      ['sha256:layer2', { completed: 500_000_000, total: 1_000_000_000 }],
    ]);
    const summed = sumDigestProgress(halfway);
    expect(summed.completedBytes).toBe(1_500_000_000);
    expect(summed.totalBytes).toBe(3_000_000_000);
    expect(summed.percent).toBe(50);
    expect(summed.completedGB).toBe('1.40');
    expect(summed.totalGB).toBe('2.79');

    const tinyCfg = new Map([['sha256:cfg', { completed: 175, total: 175 }]]);
    const cfgOnly = sumDigestProgress(tinyCfg, 2_877_628_088);
    expect(cfgOnly.percent).toBe(0);
    expect(cfgOnly.totalGB).toBe('2.68');

    st = await svc.getState();
    expect(st.models.find((m) => m.ollamaTag === 'llama3.2:3b').downloaded).toBe(true);
    expect(st.models.find((m) => m.ollamaTag === 'phi4-mini').download.status).toBe('cancelled');

    // Active cancel stops running stream
    await svc.startDownload('phi4-mini');
    await new Promise((r) => setTimeout(r, 40));
    svc.cancelDownload('phi4-mini');
    await new Promise((r) => setTimeout(r, 40));
    st = await svc.getState();
    expect(st.models.find((m) => m.ollamaTag === 'phi4-mini').download.status).toBe('cancelled');
  });

  it('marks failed on stream error line, closed stream without success, and 60s stall timeout', async () => {
    expect(DEFAULT_STALL_TIMEOUT_MS).toBe(60000);
    const catalog = loadPage5Catalog();
    const wrapPullFetch = (pullHandler) => async (url, opts) => {
      if (url.endsWith('/api/tags')) return new Response(JSON.stringify({ models: [] }), { status: 200 });
      if (url.endsWith('/api/version')) return new Response(JSON.stringify({ version: '0.40.22' }), { status: 200 });
      if (url.endsWith('/api/pull')) return pullHandler(url, opts);
      throw new Error(`Unexpected URL: ${url}`);
    };

    // 1. Stream error line
    const errClient = createOllamaClient({
      baseUrl: 'http://127.0.0.1:11500',
      fetchImpl: wrapPullFetch(async () => makeNdjsonStreamResponse([
        { line: { status: 'pulling manifest' } },
        { line: { error: 'pull model manifest: file does not exist' } },
      ])),
    });
    const svcErr = createPage5ModelService({
      engine: { status: () => ({ state: 'ready' }), ensureReady: async () => {}, client: errClient },
      paths: { modelsDir: '/tmp/models' },
      catalog,
      checkDiskFn: () => 200 * 1024 ** 3,
      detectHardwareFn: async () => normalizeSystemHardware({ total_ram_gb: 15.7 }),
    });
    await svcErr.startDownload('qwen3.5:2b');
    await new Promise((r) => setTimeout(r, 50));
    let st = await svcErr.getState();
    const rowErr = st.models.find((m) => m.ollamaTag === 'qwen3.5:2b').download;
    expect(rowErr.status).toBe('failed');
    expect(rowErr.stalled).toBe(false);
    expect(rowErr.error.length).toBeGreaterThan(5);

    // 2. Stream closed without status: "success"
    const noSuccessClient = createOllamaClient({
      baseUrl: 'http://127.0.0.1:11500',
      fetchImpl: wrapPullFetch(async () => makeNdjsonStreamResponse([
        { line: { status: 'pulling manifest' } },
        { line: { status: 'pulling sha256:abc', digest: 'sha256:abc', total: 1000, completed: 500 } },
      ])),
    });
    const svcNoSuccess = createPage5ModelService({
      engine: { status: () => ({ state: 'ready' }), ensureReady: async () => {}, client: noSuccessClient },
      paths: { modelsDir: '/tmp/models' },
      catalog,
      checkDiskFn: () => 200 * 1024 ** 3,
      detectHardwareFn: async () => normalizeSystemHardware({ total_ram_gb: 15.7 }),
    });
    await svcNoSuccess.startDownload('qwen3.5:2b');
    await new Promise((r) => setTimeout(r, 50));
    st = await svcNoSuccess.getState();
    expect(st.models.find((m) => m.ollamaTag === 'qwen3.5:2b').download.status).toBe('failed');

    // 3. Stall detection (inject 50ms timeout representing 60s stall)
    const stallClient = createOllamaClient({
      baseUrl: 'http://127.0.0.1:11500',
      fetchImpl: wrapPullFetch(async (_u, opts) => {
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode(`${JSON.stringify({ status: 'pulling manifest' })}\n`));
            opts.signal?.addEventListener('abort', () => {
              try { controller.error(new Error('stalled abort')); } catch {}
            }, { once: true });
          },
        });
        return new Response(stream, { status: 200 });
      }),
    });
    const svcStall = createPage5ModelService({
      engine: { status: () => ({ state: 'ready' }), ensureReady: async () => {}, client: stallClient },
      paths: { modelsDir: '/tmp/models' },
      catalog,
      stallTimeoutMs: 50,
      checkDiskFn: () => 200 * 1024 ** 3,
      detectHardwareFn: async () => normalizeSystemHardware({ total_ram_gb: 15.7 }),
    });
    await svcStall.startDownload('qwen3.5:2b');
    await new Promise((r) => setTimeout(r, 120));
    st = await svcStall.getState();
    const rowStall = st.models.find((m) => m.ollamaTag === 'qwen3.5:2b').download;
    expect(rowStall.status).toBe('failed');
    expect(rowStall.stalled).toBe(true);
    expect(rowStall.error).toContain('Stalled');
  });

  it('STEP 3: writes atomic hidden model records, reconciles on restart with /api/tags, unloads before delete, and protects defaults', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-p5-rec-'));
    try {
      const userDataDir = path.join(tmpRoot, '.database');
      const modelsDir = path.join(tmpRoot, 'ai', 'models');
      const recordsFile = path.join(userDataDir, '.model-records.json');
      const callOrder = [];
      const installed = new Map([
        ['qwen3.5:2b', { name: 'qwen3.5:2b', size: 2877628088, digest: 'sha256:qwen2b' }],
        ['qwen3:4b-instruct-2507-q4_K_M', { name: 'qwen3:4b-instruct-2507-q4_K_M', size: 2500000000, digest: 'sha256:def4b' }],
      ]);
      const running = new Set(['qwen3.5:2b']);

      // Seed an interrupted in-flight record + stale installed record before restart
      const preStore = recordStoreMod.createModelRecordStore({ filePath: recordsFile, modelsDir });
      preStore.load();
      preStore.upsert('phi4-mini', { state: 'downloading', size: 2673617142 });
      preStore.upsert('gemma4:e2b', { state: 'installed', size: 4928474972, digest: 'sha256:stale' });

      const client = createOllamaClient({
        baseUrl: 'http://127.0.0.1:11500',
        fetchImpl: async (url, opts = {}) => {
          if (url.endsWith('/api/tags')) {
            return new Response(JSON.stringify({ models: [...installed.values()] }), { status: 200 });
          }
          if (url.endsWith('/api/version')) {
            return new Response(JSON.stringify({ version: '0.40.22' }), { status: 200 });
          }
          if (url.endsWith('/api/ps')) {
            return new Response(JSON.stringify({
              models: [...running].map((name) => ({ name, size: 2877628088 })),
            }), { status: 200 });
          }
          if (url.endsWith('/api/generate')) {
            const body = JSON.parse(opts.body || '{}');
            if (body.keep_alive === 0) {
              callOrder.push(`unload:${body.model}`);
              running.delete(body.model);
            }
            return new Response(JSON.stringify({ done: true }), { status: 200 });
          }
          if (url.endsWith('/api/delete')) {
            const body = JSON.parse(opts.body || '{}');
            callOrder.push(`delete:${body.model}`);
            installed.delete(body.model);
            return new Response('{}', { status: 200 });
          }
          throw new Error(`Unexpected URL: ${url}`);
        },
      });

      const stateChanges = [];
      let fakeFreeBytes = 50 * 1024 ** 3;
      const svc = createPage5ModelService({
        engine: { status: () => ({ state: 'ready' }), ensureReady: async () => {}, client },
        paths: { root: tmpRoot, modelsDir },
        userDataDir,
        checkDiskFn: () => fakeFreeBytes,
        detectHardwareFn: async () => normalizeSystemHardware({ total_ram_gb: 15.7 }),
        onModelStateChange: (tag, ev) => stateChanges.push(`${tag}:${ev}`),
      });

      // On start: interrupted phi4-mini recovers as failed; reconcile makes Ollama /api/tags truth
      await svc.reconcileWithEngine();
      const snap = JSON.parse(fs.readFileSync(recordsFile, 'utf8'));
      expect(snap.modelsDir).toBe(path.resolve(modelsDir));
      expect(snap.records['phi4-mini'].state).toBe('failed');
      expect(snap.records['phi4-mini'].lastError).toContain('Retry');
      expect(snap.records['gemma4:e2b'].state).toBe('cancelled'); // absent from /api/tags -> not installed
      expect(snap.records['qwen3.5:2b'].state).toBe('installed');
      expect(snap.records['qwen3.5:2b'].digest).toBe('sha256:qwen2b');
      expect(snap.records['qwen3.5:2b'].size).toBe(2877628088);
      expect(snap.records['qwen3.5:2b'].dates.installedAt).toBeTruthy();

      // Default model protection
      const blockedDef = await svc.removeModel('qwen3:4b-instruct-2507-q4_K_M');
      expect(blockedDef.ok).toBe(false);
      expect(blockedDef.error).toContain('default model');

      // Delete loaded model: unloads first -> DELETE /api/delete -> verifies gone -> updates record & free disk
      fakeFreeBytes = 53 * 1024 ** 3;
      const delRes = await svc.removeModel('qwen3.5:2b');
      expect(delRes.ok).toBe(true);
      expect(delRes.verifiedGone).toBe(true);
      expect(callOrder).toEqual(['unload:qwen3.5:2b', 'delete:qwen3.5:2b']);
      expect(stateChanges).toContain('qwen3.5:2b:deleted');

      const snapAfter = JSON.parse(fs.readFileSync(recordsFile, 'utf8'));
      expect(snapAfter.records['qwen3.5:2b'].state).toBe('cancelled');
      expect(snapAfter.records['qwen3.5:2b'].dates.deletedAt).toBeTruthy();

      const finalState = await svc.getState();
      expect(finalState.models.find((m) => m.ollamaTag === 'qwen3.5:2b').downloaded).toBe(false);
      expect(finalState.freeDiskGB).toBe(53);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('never shows "0.00 / 0.00 GB · 100%" on initial tiny config/template layers before weights finish', async () => {
    const tinyOnly = new Map([['sha256:cfg', { completed: 175, total: 175 }]]);
    const noFallback = sumDigestProgress(tinyOnly, 0);
    expect(noFallback.totalGB).toBe('0.00');
    expect(noFallback.percent).toBe(0);

    const withFallback = sumDigestProgress(tinyOnly, 2_877_628_088);
    expect(withFallback.totalGB).toBe('2.68');
    expect(withFallback.percent).toBe(0);

    const customCatalog = [
      { ...loadPage5Catalog()[0], ollamaTag: 'unknown-size:test', sizeBytes: 0, sizeGB: 0 },
    ];
    const emitted = [];
    const client = createOllamaClient({
      baseUrl: 'http://127.0.0.1:11500',
      fetchImpl: async (url) => {
        if (url.endsWith('/api/tags')) return new Response(JSON.stringify({ models: [] }), { status: 200 });
        if (url.endsWith('/api/version')) return new Response(JSON.stringify({ version: '0.40.22' }), { status: 200 });
        if (url.endsWith('/api/pull')) {
          return makeNdjsonStreamResponse([
            { line: { status: 'pulling manifest' }, waitMs: 5 },
            { line: { status: 'pulling sha256:cfg', digest: 'sha256:cfg', total: 175, completed: 175 }, waitMs: 10 },
            { line: { status: 'pulling sha256:tmpl', digest: 'sha256:tmpl', total: 4096, completed: 4096 }, waitMs: 10 },
            { line: { status: 'pulling sha256:weights', digest: 'sha256:weights', total: 2_000_000_000, completed: 200_000_000 }, waitMs: 10 },
            { line: { status: 'verifying sha256 digest' }, waitMs: 10 },
            { line: { status: 'success' }, waitMs: 5 },
          ]);
        }
        throw new Error(`Unexpected URL: ${url}`);
      },
    });

    const svc = createPage5ModelService({
      engine: { status: () => ({ state: 'ready' }), ensureReady: async () => {}, client },
      paths: { modelsDir: '/tmp/models' },
      catalog: customCatalog,
      emit: (_ch, p) => { if (p?.kind === 'page5Pull' && p.state) emitted.push(p.state); },
      checkDiskFn: () => 200 * 1024 ** 3,
      detectHardwareFn: async () => normalizeSystemHardware({ total_ram_gb: 15.7 }),
    });

    await svc.startDownload('unknown-size:test');
    await vi.waitFor(() => {
      expect(emitted.at(-1)?.status).toBe('installed');
    }, { timeout: 2000 });

    const badZeroHundred = emitted.filter((s) => s.completedGB === '0.00' && s.totalGB === '0.00' && s.percent === 100);
    expect(badZeroHundred).toEqual([]);
    const downloadingSnapshots = emitted.filter((s) => s.status === 'downloading');
    expect(downloadingSnapshots.every((s) => s.percent < 100)).toBe(true);
    expect(downloadingSnapshots.some((s) => s.percent === 10 && s.totalGB === '1.86')).toBe(true);
    expect(emitted.at(-1).status).toBe('installed');
    expect(emitted.at(-1).percent).toBe(100);
  });

  it('uses NODE_EXTRA_CA_CERTS / pullOciDirect fallback ONLY when custom CA is configured AND normal pull fails with x509', async () => {
    const prevExtraCa = process.env.NODE_EXTRA_CA_CERTS;
    const prevSslCert = process.env.SSL_CERT_FILE;
    const catalog = loadPage5Catalog();

    const makeSvc = ({ pullChunks, customCa = true, fallbackCalls }) => {
      if (customCa) process.env.NODE_EXTRA_CA_CERTS = 'C:\\fake-ca.pem';
      else delete process.env.NODE_EXTRA_CA_CERTS;
      delete process.env.SSL_CERT_FILE;

      const installed = new Set();
      const client = createOllamaClient({
        baseUrl: 'http://127.0.0.1:11500',
        fetchImpl: async (url) => {
          if (url.endsWith('/api/tags')) {
            return new Response(JSON.stringify({
              models: [...installed].map((name) => ({ name, size: 2877628088, digest: 'sha256:done' })),
            }), { status: 200 });
          }
          if (url.endsWith('/api/version')) return new Response(JSON.stringify({ version: '0.40.22' }), { status: 200 });
          if (url.endsWith('/api/pull')) {
            const chunks = pullChunks(installed);
            return makeNdjsonStreamResponse(chunks);
          }
          throw new Error(`Unexpected URL: ${url}`);
        },
      });

      return createPage5ModelService({
        engine: { status: () => ({ state: 'ready' }), ensureReady: async () => {}, client },
        paths: { modelsDir: '/tmp/models' },
        catalog,
        checkDiskFn: () => 200 * 1024 ** 3,
        detectHardwareFn: async () => normalizeSystemHardware({ total_ram_gb: 15.7 }),
        pullOciFallbackFn: async ({ modelTag, onProgress }) => {
          fallbackCalls.push(modelTag);
          onProgress({ status: 'pulling manifest', digest: 'sha256:fb', total: 2877628088, completed: 1400000000 });
          onProgress({ status: 'verifying sha256 digest' });
          installed.add(modelTag);
          onProgress({ status: 'success' });
          return { status: 'success' };
        },
      });
    };

    try {
      // 1. Custom CA present + normal pull succeeds -> fallback NOT called (0 times)
      const fb1 = [];
      const svc1 = makeSvc({
        customCa: true,
        fallbackCalls: fb1,
        pullChunks: (installed) => {
          installed.add('qwen3.5:2b');
          return [{ line: { status: 'pulling manifest' } }, { line: { status: 'success' } }];
        },
      });
      await svc1.startDownload('qwen3.5:2b');
      await new Promise((r) => setTimeout(r, 60));
      expect(fb1).toHaveLength(0);
      expect((await svc1.getState()).models.find((m) => m.ollamaTag === 'qwen3.5:2b').downloaded).toBe(true);

      // 2. Custom CA present + normal pull fails with non-x509 error -> fallback NOT called (0 times)
      const fb2 = [];
      const svc2 = makeSvc({
        customCa: true,
        fallbackCalls: fb2,
        pullChunks: () => [{ line: { status: 'pulling manifest' } }, { line: { error: 'connection reset by peer' } }],
      });
      await svc2.startDownload('qwen3.5:2b');
      await new Promise((r) => setTimeout(r, 60));
      expect(fb2).toHaveLength(0);
      expect((await svc2.getState()).models.find((m) => m.ollamaTag === 'qwen3.5:2b').download.status).toBe('failed');

      // 3. No custom CA env var + x509 error -> fallback NOT called (0 times)
      const fb3 = [];
      const svc3 = makeSvc({
        customCa: false,
        fallbackCalls: fb3,
        pullChunks: () => [{ line: { error: 'tls: failed to verify certificate: x509: certificate signed by unknown authority' } }],
      });
      await svc3.startDownload('qwen3.5:2b');
      await new Promise((r) => setTimeout(r, 60));
      expect(fb3).toHaveLength(0);
      expect((await svc3.getState()).models.find((m) => m.ollamaTag === 'qwen3.5:2b').download.status).toBe('failed');

      // 4. Custom CA present + normal pull fails specifically with x509 -> fallback called ONCE and installs model
      const fb4 = [];
      const svc4 = makeSvc({
        customCa: true,
        fallbackCalls: fb4,
        pullChunks: () => [{ line: { error: 'Get "https://ollama.com/...": tls: failed to verify certificate: x509: certificate signed by unknown authority' } }],
      });
      await svc4.startDownload('qwen3.5:2b');
      await new Promise((r) => setTimeout(r, 60));
      expect(fb4).toEqual(['qwen3.5:2b']);
      expect((await svc4.getState()).models.find((m) => m.ollamaTag === 'qwen3.5:2b').downloaded).toBe(true);
    } finally {
      if (prevExtraCa === undefined) delete process.env.NODE_EXTRA_CA_CERTS;
      else process.env.NODE_EXTRA_CA_CERTS = prevExtraCa;
      if (prevSslCert === undefined) delete process.env.SSL_CERT_FILE;
      else process.env.SSL_CERT_FILE = prevSslCert;
    }
  });
});
