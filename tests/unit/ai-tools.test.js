// Tests AI-A-12, AI-A-13: Starter 7 pure tools schema validation, safe calculation, and providers.

import { describe, it, expect } from 'vitest';
import toolsMod from '../../src/ai/tools/index.js';
import calcMod from '../../src/ai/tools/calculate/index.js';

const { createDefaultToolRegistry } = toolsMod;

describe('AI-A-12..13: starter 7 AI tools and contract enforcement', () => {
  it('registers all 7 starter tools with valid schemas and examples', () => {
    const reg = createDefaultToolRegistry();
    const ids = reg.list().map((t) => t.id).sort();
    expect(ids).toEqual([
      'browser_back',
      'browser_click',
      'browser_open',
      'browser_read',
      'browser_search',
      'calculate',
      'clipboard_read',
      'get_time',
      'list_downloads',
      'list_open_chats',
      'read_capture',
      'search_ltm',
    ]);
  });

  it('evaluates arithmetic expressions safely without eval', async () => {
    const evalExpr = calcMod.execute.evaluateExpression;
    expect(evalExpr('(12 + 8) * 3')).toBe(60);
    expect(evalExpr('sqrt(144) + 2^3')).toBe(20);
    expect(() => evalExpr('process.exit(1)')).toThrow();
    expect(() => evalExpr('10 / 0')).toThrow(/Division by zero/i);

    const reg = createDefaultToolRegistry();
    const res = await reg.invoke('calculate', { expression: '2450 * 0.18' });
    expect(res.result).toBeCloseTo(441);
    await expect(reg.invoke('calculate', { expression: 123 })).rejects.toThrow(/Invalid arguments/i);
  });

  it('executes get_time and provider-backed tools cleanly', async () => {
    const reg = createDefaultToolRegistry();
    const timeRes = await reg.invoke('get_time', { timeZone: 'UTC' });
    expect(timeRes.iso).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const providers = {
      clipboardRead: async () => 'Copied snippet text',
      listOpenChats: async () => [{ platform: 'ChatGPT', account: 'Work', title: 'Draft' }],
      readCapture: async (id) => ({ id: id || 'cap-1', title: 'Chat capture', content: 'Hello world' }),
      listDownloads: async () => [{ id: 'dl-1', name: 'report.pdf', size: 1024 }],
      searchLtm: async ({ query }) => [{ id: 'ltm-1', content: `Remembered: ${query}` }],
    };

    expect((await reg.invoke('clipboard_read', {}, { providers })).text).toBe('Copied snippet text');
    expect((await reg.invoke('list_open_chats', {}, { providers })).count).toBe(1);
    expect((await reg.invoke('read_capture', {}, { providers })).content).toBe('Hello world');
    expect((await reg.invoke('list_downloads', {}, { providers })).count).toBe(1);
    expect((await reg.invoke('search_ltm', { query: 'theme' }, { providers })).count).toBe(1);
  });
});
