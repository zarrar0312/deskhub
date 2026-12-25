// Tests shared markdown renderer (sanitization, streaming fence balancing, export) and tool registry.

import { describe, it, expect } from 'vitest';
import mdMod from '../../src/shared/markdown/index.js';
import regMod from '../../src/shared/tool-registry/index.js';

describe('shared markdown module', () => {
  it('renders formatted markdown safely and strips unsafe scripts/links', () => {
    const html = mdMod.render('# Title\n\n<script>alert(1)</script>\n\n[bad](javascript:alert(1))');
    expect(html).toContain('<h1>Title</h1>');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<a ');
    expect(html).not.toContain('href="javascript:');
  });

  it('balances unclosed code fences during streaming', () => {
    const partial = mdMod.renderStreaming('Here is code:\n```js\nconst x = 1;');
    expect(partial).toContain('<pre');
    expect(partial).toContain('const');
  });

  it('provides raw and file export representations', () => {
    const out = mdMod.toFile('# Hello', { title: 'Note: #1?' });
    expect(out.markdown).toBe('# Hello');
    expect(out.suggestedFilename).toBe('Note_ _1_.md');
    expect(mdMod.toRaw('# Hello')).toBe('# Hello');
  });
});

describe('shared tool registry contract', () => {
  it('validates definitions and input args with Ajv', async () => {
    const reg = regMod.createToolRegistry();
    reg.register({
      id: 'get_time',
      name: 'Get Time',
      description: 'Return the current local system time.',
      inputSchema: {
        type: 'object',
        properties: { tz: { type: 'string' } },
        additionalProperties: false,
      },
      examples: [{ userPrompt: 'What time is it?', toolCall: { name: 'get_time', arguments: {} } }],
      safetyLevel: 'read-only',
      timeoutMs: 2000,
      execute: async () => ({ time: '14:20' }),
    });

    expect(reg.list()).toHaveLength(1);
    expect(reg.validateArgs('get_time', { tz: 'Asia/Kolkata' }).ok).toBe(true);
    expect(reg.validateArgs('get_time', { bogus: 1 }).ok).toBe(false);
    await expect(reg.invoke('get_time', {})).resolves.toEqual({ time: '14:20' });
    await expect(reg.invoke('get_time', { bogus: 1 })).rejects.toThrow(/Invalid arguments/i);
  });
});
