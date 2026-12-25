// Tests MP-01..07 for 03-local-ai-picker-and-ram.md:
// Dynamic /api/tags + /api/show discovery (hides speech & embedding), /api/ps "AI models: X.X GB", per-chat model remember, zero Budget text on screen.

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import discMod from '../../src/ai/models/chat-discovery.js';
import effortMod from '../../src/ai/models/effort.js';
import dbMod from '../../src/ai/gateway/db.js';

const { isChatCapableModel, formatAiModelsRam, createChatModelDiscovery } = discMod;
const { resolveEffortConfig } = effortMod;
const { createAiDatabase } = dbMod;

describe('03-local-ai-picker-and-ram MP-01..07', () => {
  it('MP-01/02/03: lists chat models dynamically from /api/tags + /api/show and filters speech/embedding models', async () => {
    const fakeClient = {
      list: async () => [
        { name: 'qwen3:4b-instruct-2507-q4_K_M', size: 2500000000, modified_at: '2026-12-01' },
        { name: 'nomic-embed-text:latest', size: 274000000, modified_at: '2026-12-01' },
        { name: 'whisper-small:latest', size: 500000000, modified_at: '2026-12-01' },
        { name: 'qwen3.5:2b', size: 2680000000, modified_at: '2026-12-01' },
        { name: 'custom-embed-v2:latest', size: 300000000, modified_at: '2026-12-01' },
      ],
      show: async (name) => {
        if (name === 'custom-embed-v2:latest') return { capabilities: ['embedding'] };
        if (name === 'qwen3.5:2b') return { capabilities: ['completion', 'vision', 'tools', 'thinking'] };
        return { capabilities: ['completion', 'tools'] };
      },
      ps: async () => [{ name: 'qwen3:4b-instruct-2507-q4_K_M', size: 2.6 * 1024 ** 3 }],
    };

    const disc = createChatModelDiscovery({ client: fakeClient });
    const models = await disc.listChatModels();
    expect(models.map((m) => m.tag)).toEqual(['qwen3:4b-instruct-2507-q4_K_M', 'qwen3.5:2b']);
    expect(isChatCapableModel('piper-tts:en', ['speech'])).toBe(false);
    expect(isChatCapableModel('bge-large:latest', ['embedding'])).toBe(false);

    const ram = await disc.getLiveRamStats();
    expect(ram.label).toBe('AI models: 2.6 GB');
    expect(formatAiModelsRam(0)).toBe('AI models: 0 GB');
  });

  it('MP-04/05: preserves selected custom model tag through resolveEffortConfig and SQLite per conversation', () => {
    const resolved = resolveEffortConfig({
      effort: 'medium',
      requestedModel: 'qwen3.5:2b',
      catalog: { models: [{ id: 'chat-default', tag: 'qwen3:4b-instruct-2507-q4_K_M' }] },
    });
    expect(resolved.ollamaTag).toBe('qwen3.5:2b');

    const db = createAiDatabase({ sqlitePath: ':memory:' });
    try {
      const c1 = db.createConversation({ title: 'Chat A', modelRole: 'qwen3.5:2b' });
      const c2 = db.createConversation({ title: 'Chat B', modelRole: 'qwen3:4b-instruct-2507-q4_K_M' });
      expect(db.getConversation(c1.id).model_role).toBe('qwen3.5:2b');
      expect(db.getConversation(c2.id).model_role).toBe('qwen3:4b-instruct-2507-q4_K_M');
      db.updateConversationModel(c2.id, 'phi4-mini');
      expect(db.getConversation(c2.id).model_role).toBe('phi4-mini');
    } finally {
      db.close();
    }
  });

  it('MP-06/07: removes Budget / "RAM Used by AI" denominator from Page 4 UI and keeps memory-budget internal logic', () => {
    const page4Code = fs.readFileSync(path.resolve(__dirname, '../../src/renderer/components/AiChatPage.jsx'), 'utf8');
    expect(page4Code).not.toContain('RAM Used by AI');
    expect(page4Code).not.toContain('safeBudgetBytes');
    expect(page4Code).toContain('data-testid="chat-model-picker"');
    expect(page4Code).toContain('data-testid="ai-ram-usage"');
  });
});
