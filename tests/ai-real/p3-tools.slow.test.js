// @slow P3 live integration test: tool-calling via gateway -> live Ollama qwen3:4b-instruct-2507-q4_K_M.

import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import gwMod from '../../src/ai/gateway/index.js';
import pathsMod from '../../src/ai/config/paths.js';

const { createGatewayService } = gwMod;
const { getAiPaths } = pathsMod;

describe('@slow P3 real tool calling + negative no-tool checks (AI-G-11..13)', () => {
  const realPaths = getAiPaths();
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-p3-live-'));
  fs.mkdirSync(path.join(tmpRoot, 'engine'), { recursive: true });
  fs.symlinkSync(realPaths.ollamaDir, path.join(tmpRoot, 'engine', 'ollama'), 'junction');

  const gw = createGatewayService({
    aiRoot: tmpRoot,
    modelsRoot: realPaths.modelsDir,
    port: 19523,
    providers: {
      clipboardRead: async () => 'DESK_HUB_SECRET_42',
    },
  });

  afterAll(async () => {
    await gw.stop();
    await gw.engine.stop();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('executes real calculate and clipboard_read calls via Ollama qwen3', async () => {
    await gw.start();
    await gw.engine.ensureReady();

    const calcRes = await gw.pipeline.runCompletion({
      model: 'chat-default',
      temperature: 0,
      messages: [{ role: 'user', content: 'Calculate (18 * 15) + 30.' }],
      stream: false,
    });
    expect(calcRes.toolCalls.some((t) => t.toolId === 'calculate')).toBe(true);
    expect(calcRes.content).toContain('300');

    const clipRes = await gw.pipeline.runCompletion({
      model: 'chat-default',
      temperature: 0,
      messages: [{ role: 'user', content: 'Read what is on my clipboard right now.' }],
      stream: false,
    });
    expect(clipRes.toolCalls.some((t) => t.toolId === 'clipboard_read')).toBe(true);
    expect(clipRes.content).toContain('DESK_HUB_SECRET_42');
  }, 60000);

  it('answers general knowledge prompts directly without calling tools', async () => {
    const res = await gw.pipeline.runCompletion({
      model: 'chat-default',
      temperature: 0,
      messages: [{ role: 'user', content: 'What is the time complexity of binary search?' }],
      stream: false,
    });
    expect(res.toolCalls || []).toHaveLength(0);
    expect(res.content).toMatch(/log/i);
  }, 60000);
});
