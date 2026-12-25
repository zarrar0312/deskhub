// Tests AI-S-07: Ollama loopback client NDJSON parsing, split lines, stall timeouts, and abort cleanup.

import { describe, it, expect } from 'vitest';
import { Readable } from 'node:stream';
import clientMod from '../../src/ai/engine/client.js';

const { createOllamaClient } = clientMod;

describe('AI-S-07: Ollama client streaming and safety', () => {
  it('rejects non-loopback base URLs', () => {
    expect(() => createOllamaClient({ baseUrl: 'http://0.0.0.0:11500' })).toThrow(/127\.0\.0\.1/);
    expect(() => createOllamaClient({ baseUrl: 'https://127.0.0.1:11500' })).toThrow(/127\.0\.0\.1/);
  });

  it('parses split NDJSON chunks cleanly in chatStream and yields timings', async () => {
    const chunks = [
      Buffer.from('{"message":{"role":"assistant","content":"Hel'),
      Buffer.from('lo"},"done":false}\n{"message":{"role":"assistant","content":" world"},"done":true,"eval_count":2}\n'),
    ];
    const fakeFetch = async () => ({
      ok: true,
      status: 200,
      body: Readable.from(chunks),
    });

    const client = createOllamaClient({ baseUrl: 'http://127.0.0.1:11500', fetchImpl: fakeFetch });
    const events = [];
    for await (const ev of client.chatStream({ model: 'qwen3:4b-instruct-2507-q4_K_M', messages: [{ role: 'user', content: 'hi' }] })) {
      events.push(ev);
    }
    expect(events).toHaveLength(2);
    expect(events[0].message.content).toBe('Hello');
    expect(events[1].done).toBe(true);
    expect(events[1].eval_count).toBe(2);
  });

  it('aborts stream cleanly via AbortController and handles stalled streams', async () => {
    const stallStream = new Readable({
      read() {},
    });
    const fakeFetch = async (_url, opts) => {
      if (opts?.signal) {
        opts.signal.addEventListener('abort', () => stallStream.destroy());
      }
      return { ok: true, status: 200, body: stallStream };
    };

    const client = createOllamaClient({
      baseUrl: 'http://127.0.0.1:11500',
      fetchImpl: fakeFetch,
      firstChunkTimeoutMs: 60,
    });

    await expect(async () => {
      for await (const _ of client.chatStream({ model: 'm', messages: [] })) {
        // should timeout before emitting
      }
    }).rejects.toThrow(/first response/i);
  });

  it('calls /api/tags, /api/ps, /api/show, /api/generate keep_alive=0, and /api/delete', async () => {
    const seen = [];
    const fakeFetch = async (url, opts) => {
      seen.push({ url, method: opts.method, body: opts.body ? JSON.parse(opts.body) : null });
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ models: [{ name: 'qwen3:4b-instruct-2507-q4_K_M' }], status: 'ok' }),
      };
    };

    const client = createOllamaClient({ baseUrl: 'http://127.0.0.1:11500', fetchImpl: fakeFetch });
    expect((await client.list())[0].name).toBe('qwen3:4b-instruct-2507-q4_K_M');
    await client.ps();
    await client.show('qwen3:4b-instruct-2507-q4_K_M');
    await client.unload('qwen3:4b-instruct-2507-q4_K_M');
    await client.deleteModel('qwen3:4b-instruct-2507-q4_K_M');

    expect(seen.map((s) => `${s.method} ${s.url.replace('http://127.0.0.1:11500', '')}`)).toEqual([
      'GET /api/tags',
      'GET /api/ps',
      'POST /api/show',
      'POST /api/generate',
      'DELETE /api/delete',
    ]);
    expect(seen[3].body.keep_alive).toBe(0);
  });
});
