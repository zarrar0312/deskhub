// Tests AI-A-01..15: Gateway auth guards, Host/Origin checks, SQLite WAL/FTS5, streaming SSE, abort.

import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import gwMod from '../../src/ai/gateway/index.js';
import rtMod from '../../src/ai/gateway/runtime-state.js';

const { createGatewayService } = gwMod;
const { readRuntimeState } = rtMod;

function makeFakeEngine({ onChatStream = null } = {}) {
  let lastSignal = null;
  return {
    get lastSignal() { return lastSignal; },
    status: () => ({ state: 'ready', port: 11500, pid: 100 }),
    ensureReady: async () => ({ state: 'ready' }),
    ps: async () => [],
    supervisor: null,
    client: {
      chat: async () => ({
        message: { role: 'assistant', content: 'Non-stream reply' },
        prompt_eval_count: 10,
        eval_count: 4,
      }),
      chatStream: async function* (payload, opts = {}) {
        lastSignal = opts.signal || null;
        if (onChatStream) {
          yield* onChatStream(payload, opts);
          return;
        }
        yield { message: { role: 'assistant', content: 'Hello ' }, done: false };
        yield { message: { role: 'assistant', content: 'Desk Hub' }, done: true, prompt_eval_count: 8, eval_count: 2 };
      },
    },
  };
}

describe('AI-A-01..15: Gateway security, SQLite, streaming, and error handling', () => {
  const activeGateways = [];
  const tempDirs = [];
  let nextPort = 18510;

  afterEach(async () => {
    while (activeGateways.length > 0) {
      await activeGateways.pop().stop().catch(() => {});
    }
    while (tempDirs.length > 0) {
      fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
    }
  });

  function startTestGateway(opts = {}) {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-gw-'));
    tempDirs.push(tmpDir);
    nextPort += 1;
    const gw = createGatewayService({ aiRoot: tmpDir, port: nextPort, ...opts });
    activeGateways.push(gw);
    return { gw, tmpDir };
  }

  it('writes bearer token in runtime.json, blocks unauthorized/bad Host/Origin requests', async () => {
    const { gw } = startTestGateway({ engine: makeFakeEngine() });
    const st = await gw.start();
    expect(st.running).toBe(true);
    expect(st.host).toBe('127.0.0.1');

    const rt = readRuntimeState(gw.paths.runtimeJsonPath);
    expect(rt.bearerToken).toBe(gw.getBearerToken());
    expect(rt.bearerToken.length).toBe(64);

    // Missing auth -> 401
    const unauth = await fetch(`${st.baseUrl}/desk/health`);
    expect(unauth.status).toBe(401);

    // Bad Origin -> 403
    const badOrigin = await fetch(`${st.baseUrl}/desk/health`, {
      headers: {
        Authorization: `Bearer ${gw.getBearerToken()}`,
        Origin: 'https://evil.example',
      },
    });
    expect(badOrigin.status).toBe(403);

    // Valid token -> 200
    const ok = await fetch(`${st.baseUrl}/desk/health`, {
      headers: { Authorization: `Bearer ${gw.getBearerToken()}` },
    });
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body.toolsCount).toBe(12);

    // Host header DNS rebinding rejection via fastify.inject
    const badHost = await gw.fastify.inject({
      method: 'GET',
      url: '/desk/health',
      headers: {
        host: 'attacker.com:11501',
        authorization: `Bearer ${gw.getBearerToken()}`,
      },
    });
    expect(badHost.statusCode).toBe(403);
  });

  it('streams SSE chunks over /v1/chat/completions and executes CRUD on SQLite + FTS5', async () => {
    const { gw } = startTestGateway({ engine: makeFakeEngine() });
    const st = await gw.start();
    const headers = {
      Authorization: `Bearer ${gw.getBearerToken()}`,
      'Content-Type': 'application/json',
    };

    // Create conversation + LTM note
    const convRes = await fetch(`${st.baseUrl}/desk/conversations`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ title: 'First chat' }),
    });
    const { conversation } = await convRes.json();
    expect(conversation.title).toBe('First chat');

    // Optimistic version conflict check
    const conflictRes = await fetch(`${st.baseUrl}/desk/conversations/${conversation.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ title: 'Updated', expectedVersion: 99 }),
    });
    expect(conflictRes.status).toBe(409);

    await fetch(`${st.baseUrl}/desk/ltm`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ category: 'preference', content: 'User prefers concise TypeScript answers.' }),
    });
    const authOnlyHeaders = { Authorization: headers.Authorization };
    const ltmSearch = await fetch(`${st.baseUrl}/desk/ltm?q=TypeScript`, { headers: authOnlyHeaders });
    const { notes } = await ltmSearch.json();
    expect(notes).toHaveLength(1);

    // SSE completion persistence into conversation
    const sseRes = await fetch(`${st.baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        conversationId: conversation.id,
        model: 'chat-default',
        messages: [{ role: 'user', content: 'Hi' }],
        stream: true,
      }),
    });
    expect(sseRes.status).toBe(200);
    const sseText = await sseRes.text();
    expect(sseText).toContain('Hello ');
    expect(sseText).toContain('Desk Hub');
    expect(sseText).toContain('[DONE]');

    const msgsRes = await fetch(`${st.baseUrl}/desk/conversations/${conversation.id}/messages`, { headers });
    const { messages } = await msgsRes.json();
    expect(messages).toHaveLength(2);
    expect(messages[1].content).toBe('Hello Desk Hub');
  });

  it('propagates client abort to upstream stream and stops cleanly removing runtime.json', async () => {
    let abortedSeen = false;
    const slowEngine = makeFakeEngine({
      onChatStream: async function* (_p, opts) {
        opts.signal.addEventListener('abort', () => {
          abortedSeen = true;
        });
        yield { message: { role: 'assistant', content: 'chunk1' }, done: false };
        await new Promise((r) => setTimeout(r, 1500));
        yield { message: { role: 'assistant', content: 'chunk2' }, done: true };
      },
    });

    const { gw } = startTestGateway({ engine: slowEngine });
    const st = await gw.start();
    const ac = new AbortController();

    const res = await fetch(`${st.baseUrl}/v1/chat/completions`, {
      method: 'POST',
      signal: ac.signal,
      headers: {
        Authorization: `Bearer ${gw.getBearerToken()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model: 'chat-default', messages: [{ role: 'user', content: 'Hi' }], stream: true }),
    });

    const reader = res.body.getReader();
    await reader.read(); // read first chunk
    ac.abort();
    await reader.cancel().catch(() => {});
    await new Promise((r) => setTimeout(r, 60));
    expect(abortedSeen).toBe(true);

    const rtPath = gw.paths.runtimeJsonPath;
    await gw.stop();
    expect(fs.existsSync(rtPath)).toBe(false);
  });
});
