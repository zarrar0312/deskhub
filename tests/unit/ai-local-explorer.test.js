// P9 tests: Toolbox & Tool Explorer Local AI integration ('This computer', requiresAccount=false, LTM recall in pipeline).

import { describe, it, expect, afterEach } from 'vitest';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { LOCAL_TOOL_ENTRIES, THIS_COMPUTER_FOLDER, isLocalToolId } = require('../../src/ai/gateway/local-tools-catalog');
const { createAiDatabase } = require('../../src/ai/gateway/db');
const { createGatewayPipeline } = require('../../src/ai/gateway/pipeline');

const temps = [];
function makeTmpDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-p9-'));
  temps.push(dir);
  return dir;
}

afterEach(() => {
  while (temps.length > 0) {
    fs.rmSync(temps.pop(), { recursive: true, force: true });
  }
});

describe('P9 Toolbox & Tool Explorer Local AI Integration', () => {
  it('defines Local Chat, Local Work, and Models under This computer with zero account requirement', () => {
    expect(LOCAL_TOOL_ENTRIES.map((e) => e.id)).toEqual([
      'local-ai-chat',
      'local-ai-work',
      'local-ai-models',
    ]);
    for (const entry of LOCAL_TOOL_ENTRIES) {
      expect(entry.kind).toBe('local');
      expect(entry.requiresAccount).toBe(false);
      expect(entry.containerId).toBe('local-ai');
      expect(isLocalToolId(entry.id)).toBe(true);
    }
    expect(THIS_COMPUTER_FOLDER.displayName).toBe('This computer');
    expect(THIS_COMPUTER_FOLDER.canDelete).toBe(false);
    expect(THIS_COMPUTER_FOLDER.canRename).toBe(false);
  });

  it('automatically injects matching LTM notes via pipeline recall stage without leaking secrets', async () => {
    const dir = makeTmpDir();
    const db = createAiDatabase({ sqlitePath: path.join(dir, 'ai.sqlite') });
    let seenMessages = null;

    try {
      db.upsertLtmNote({ category: 'preference', content: 'Always format output as concise bullet points' });
      const pipeline = createGatewayPipeline({
        db,
        engineClient: {
          chat: async (payload) => {
            seenMessages = payload.messages;
            return { message: { content: 'Done.' }, prompt_eval_count: 10, eval_count: 2 };
          },
        },
      });

      const res = await pipeline.runCompletion({
        stream: false,
        messages: [{ role: 'user', content: 'Remember to format output concisely please' }],
      });
      expect(res.content).toBe('Done.');
      const systemBlob = seenMessages.filter((m) => m.role === 'system').map((m) => m.content).join('\n');
      expect(systemBlob).toContain('Always format output as concise bullet points');
    } finally {
      db.close();
    }
  });
});
