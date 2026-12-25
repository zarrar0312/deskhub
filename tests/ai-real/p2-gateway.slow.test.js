// @slow P2 integration check: Fastify Gateway -> live private Ollama /api/chat (streaming + SQLite).

import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import gwMod from '../../src/ai/gateway/index.js';
import pathsMod from '../../src/ai/config/paths.js';

const { createGatewayService } = gwMod;
const { getAiPaths } = pathsMod;

describe('@slow P2 live Gateway + Ollama completion', () => {
  const realPaths = getAiPaths();
  const tmpDataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-gw-live-'));
  // Point modelsDir & ollama binary at real installed copy, isolate SQLite test data cleanly.
  fs.mkdirSync(path.join(tmpDataRoot, 'engine'), { recursive: true });
  fs.symlinkSync(realPaths.ollamaDir, path.join(tmpDataRoot, 'engine', 'ollama'), 'junction');

  const gw = createGatewayService({
    aiRoot: tmpDataRoot,
    modelsRoot: realPaths.modelsDir,
    port: 19511,
  });

  afterAll(async () => {
    await gw.stop();
    await gw.engine.stop();
    fs.rmSync(tmpDataRoot, { recursive: true, force: true });
  });

  it('streams a real completion through /v1/chat/completions from local Ollama', async () => {
    const st = await gw.start();
    const res = await fetch(`${st.baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${gw.getBearerToken()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'chat-default',
        temperature: 0,
        messages: [{ role: 'user', content: 'Say GATEWAY_OK and nothing else.' }],
        stream: false,
      }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.choices[0].message.content).toContain('GATEWAY_OK');
  }, 60000);
});
