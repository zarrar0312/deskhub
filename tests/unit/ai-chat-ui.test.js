// Tests AI-C-01..14: Track B Chat UI controller helpers and IPC bridge lifecycle.

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ctrlMod from '../../src/ai/ui/chat-controller.js';
import bridgeMod from '../../src/ai/gateway/ipc-bridge.js';

const { computeContextGauge, renderMessageHtml, exportMessageAsFile, extractFirstCodeBlock } = ctrlMod;
const { createAiBridge } = bridgeMod;

describe('AI-C-01..10: Chat UI controller & markdown helpers', () => {
  it('calibrates context gauge percentages and triggers warn flag at >= 80%', () => {
    const low = computeContextGauge({ numCtx: 4096, lastPromptTokens: 800, lastCompletionTokens: 200 });
    expect(low.percent).toBe(24);
    expect(low.nearLimit).toBe(false);

    const warn = computeContextGauge({ numCtx: 4096, lastPromptTokens: 3000, lastCompletionTokens: 400 });
    expect(warn.percent).toBeGreaterThanOrEqual(80);
    expect(warn.nearLimit).toBe(true);
  });

  it('renders streaming markdown cleanly, extracts code blocks, and creates safe filenames', () => {
    const html = renderMessageHtml('```js\nconst a = 1;', { streaming: true });
    expect(html).toContain('<pre');
    const code = extractFirstCodeBlock('Intro\n```python\nprint("hi")\n```\nDone');
    expect(code.trim()).toBe('print("hi")');
    expect(exportMessageAsFile('# Answer', 'My Chat?').suggestedFilename).toBe('My Chat_.md');
  });
});

describe('AI-C-11..14: Electron IPC AI Bridge registration & lifecycle', () => {
  it('registers all ai:* handlers and lazily starts/stops gateway cleanly', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-bridge-'));
    const prevOverride = process.env.DESKHUB_ROOT_OVERRIDE;
    process.env.DESKHUB_ROOT_OVERRIDE = tmpDir;
    const bridge = createAiBridge({
      root: tmpDir,
      logger: { info: () => {}, warn: () => {}, error: () => {} },
      emit: () => {},
    });
    const handlers = new Map();
    bridge.registerHandlers({
      handle: (ch, fn) => handlers.set(ch, fn),
      ok: (data) => ({ ok: true, data }),
      fail: (code) => ({ ok: false, errorCode: code }),
    });

    try {
      expect(handlers.has('ai:getStatus')).toBe(true);
      expect(handlers.has('ai:chatStart')).toBe(true);
      expect(handlers.has('ai:chatStop')).toBe(true);

      const st = await handlers.get('ai:getStatus')();
      expect(st.ok).toBe(true);
      expect(st.data.gateway.running).toBe(true);

      const created = await handlers.get('ai:conversationCreate')({ title: 'Track B Chat' });
      expect(created.data.conversation.title).toBe('Track B Chat');
      const listed = await handlers.get('ai:conversationsList')('chat');
      expect(listed.data.conversations).toHaveLength(1);
    } finally {
      await bridge.shutdown();
      if (prevOverride === undefined) delete process.env.DESKHUB_ROOT_OVERRIDE;
      else process.env.DESKHUB_ROOT_OVERRIDE = prevOverride;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
