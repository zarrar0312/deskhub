// Tests AI-G-01..10: System prompt budget, 6-block KV order, selector >=0.9 precision/recall, tool loop repair/confirm.

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import pbMod from '../../src/ai/gateway/prompt-builder.js';
import selMod from '../../src/ai/gateway/select-tools.js';
import loopMod from '../../src/ai/gateway/tool-loop.js';
import toolsMod from '../../src/ai/tools/index.js';

const { SYSTEM_CHAT_PROMPT, estimateTokens, buildSixBlockMessages } = pbMod;
const { selectTools } = selMod;
const { runToolLoop } = loopMod;
const { createDefaultToolRegistry } = toolsMod;

describe('AI-G-01..02: Prompt builder system size & KV-stable 6-block layout', () => {
  it('keeps system.chat.md under 120 tokens', () => {
    const tokens = estimateTokens(SYSTEM_CHAT_PROMPT);
    expect(tokens).toBeGreaterThan(20);
    expect(tokens).toBeLessThan(120);
  });

  it('assembles messages in fixed 6-block order with deterministic prefix across turns', () => {
    const reg = createDefaultToolRegistry();
    const calc = reg.get('calculate');
    const time = reg.get('get_time');

    const turn1 = buildSixBlockMessages({
      selectedTools: [time, calc], // unsorted input
      recalledNotes: [{ category: 'pref', content: 'Prefer metric units' }],
      messages: [{ role: 'user', content: 'What is 10 + 5?' }],
    });
    const turn2 = buildSixBlockMessages({
      selectedTools: [calc, time],
      recalledNotes: [{ category: 'pref', content: 'Prefer metric units' }],
      messages: [
        { role: 'user', content: 'What is 10 + 5?' },
        { role: 'assistant', content: '15' },
        { role: 'user', content: 'Now double it.' },
      ],
    });

    // Prefix blocks (system, sorted tool guide, memory) must stay byte-identical for KV reuse!
    expect(turn1[0].content).toBe(turn2[0].content);
    expect(turn1[1].content).toBe(turn2[1].content);
    expect(turn1[2].content).toBe(turn2[2].content);
    expect(turn2.at(-1).content).toBe('Now double it.');
  });
});

describe('AI-G-03..04: Tool pre-selector precision/recall across 40 prompts', () => {
  it('achieves >= 0.90 precision & recall and caps candidates at <= 5', () => {
    const reg = createDefaultToolRegistry();
    const cases = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, '../fixtures/tool-selector-40.json'), 'utf8'),
    );
    expect(cases).toHaveLength(40);

    let tp = 0;
    let fp = 0;
    let fn = 0;

    for (const c of cases) {
      const picked = selectTools({
        messages: [{ role: 'user', content: c.prompt }],
        toolRegistry: reg,
      });
      expect(picked.length).toBeLessThanOrEqual(5);

      const pickedSet = new Set(picked);
      const expectedSet = new Set(c.expected);
      for (const id of pickedSet) {
        if (expectedSet.has(id)) tp += 1;
        else fp += 1;
      }
      for (const id of expectedSet) {
        if (!pickedSet.has(id)) fn += 1;
      }
    }

    const precision = tp / (tp + fp || 1);
    const recall = tp / (tp + fn || 1);
    expect(precision).toBeGreaterThanOrEqual(0.9);
    expect(recall).toBeGreaterThanOrEqual(0.9);
  });
});

describe('AI-G-05..10: Tool execution loop validation, repair, and confirmation', () => {
  it('repairs bad arguments on retry, executes validated tool, and produces final reply', async () => {
    const reg = createDefaultToolRegistry();
    let stepCalls = 0;
    const fakeClient = {
      chat: async ({ messages }) => {
        stepCalls += 1;
        if (stepCalls === 1) {
          // Invalid arg type -> triggers repair retry
          return {
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [{ function: { name: 'calculate', arguments: { badArg: 1 } } }],
            },
          };
        }
        if (stepCalls === 2) {
          expect(messages.at(-1).role).toBe('tool');
          expect(messages.at(-1).content).toContain('invalid');
          return {
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [{ function: { name: 'calculate', arguments: { expression: '20 * 3' } } }],
            },
          };
        }
        expect(JSON.parse(messages.at(-1).content).result).toBe(60);
        return { message: { role: 'assistant', content: 'The answer is 60.' }, eval_count: 6 };
      },
    };

    const res = await runToolLoop({
      engineClient: fakeClient,
      route: { modelRole: 'chat-default', ollamaTag: 'qwen3:4b-instruct-2507-q4_K_M', keepAlive: '45m', think: false },
      messages: [{ role: 'user', content: 'Calculate 20 * 3' }],
      selectedToolIds: ['calculate'],
      toolRegistry: reg,
      ollamaTools: reg.toOllamaTools(['calculate']),
      options: { temperature: 0 },
    });

    expect(res.content).toBe('The answer is 60.');
    expect(res.toolCalls).toHaveLength(1);
    expect(res.toolCalls[0].result.result).toBe(60);
  });

  it('requires explicit confirmation before executing needs-confirm tools', async () => {
    const reg = createDefaultToolRegistry([
      {
        id: 'write_note',
        name: 'Write Note',
        description: 'Save a persistent note.',
        inputSchema: { type: 'object', required: ['text'], properties: { text: { type: 'string' } }, additionalProperties: false },
        examples: [{ userPrompt: 'Save note hi', toolCall: { name: 'write_note', arguments: { text: 'hi' } } }],
        safetyLevel: 'needs-confirm',
        timeoutMs: 1000,
        execute: async () => ({ saved: true }),
      },
    ]);

    const fakeClient = {
      chat: async () => ({
        message: {
          role: 'assistant',
          content: '',
          tool_calls: [{ function: { name: 'write_note', arguments: { text: 'secret' } } }],
        },
      }),
    };

    const denied = await runToolLoop({
      engineClient: fakeClient,
      route: { modelRole: 'chat-default', ollamaTag: 'm', keepAlive: '45m', think: false },
      messages: [{ role: 'user', content: 'Save note secret' }],
      selectedToolIds: ['write_note'],
      toolRegistry: reg,
      ollamaTools: reg.toOllamaTools(['write_note']),
      options: {},
      onConfirmTool: async () => false,
    });

    expect(denied.content).toMatch(/requires confirmation/i);
    expect(denied.toolCalls).toHaveLength(0);
  });
});
