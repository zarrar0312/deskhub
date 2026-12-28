import { describe, it, expect } from 'vitest';
import {
  getHostname,
  editDistance,
  scoreToolMatch,
  rankAndFilterTools,
  buildDemoQueries,
} from '../../src/renderer/state/platform-search.js';

const SAMPLE_TOOLS = [
  { id: 'chatgpt', name: 'ChatGPT', startUrl: 'https://chatgpt.com', status: 'open', isLocal: false },
  { id: 'claude', name: 'Claude', startUrl: 'https://claude.ai', status: 'not-open', isLocal: false },
  { id: 'gemini', name: 'Gemini', startUrl: 'https://gemini.google.com', status: 'sleeping', isLocal: false },
  { id: 'deepseek', name: 'DeepSeek', startUrl: 'https://chat.deepseek.com', status: 'not-open', isLocal: false },
  { id: 'perplexity', name: 'Perplexity', startUrl: 'https://www.perplexity.ai', status: 'not-open', isLocal: false },
  { id: 'local-chat', name: 'Local Chat', kind: 'local', domain: 'On this PC (127.0.0.1)', status: 'not-open', isLocal: true },
  { id: 'local-work', name: 'Local Work', kind: 'local', domain: 'On this PC (127.0.0.1)', status: 'open', isLocal: true },
];

describe('platform-search (Spec 12)', () => {
  it('extracts normalized hostnames for web and local tools', () => {
    expect(getHostname(SAMPLE_TOOLS[4])).toBe('perplexity.ai');
    expect(getHostname(SAMPLE_TOOLS[5])).toBe('on this pc (127.0.0.1)');
    expect(getHostname(null)).toBe('');
  });

  it('returns the original list unchanged for empty or whitespace queries', () => {
    expect(rankAndFilterTools(SAMPLE_TOOLS, '')).toBe(SAMPLE_TOOLS);
    expect(rankAndFilterTools(SAMPLE_TOOLS, '   ')).toBe(SAMPLE_TOOLS);
  });

  it('ranks strictly exact -> prefix -> word start', () => {
    expect(scoreToolMatch(SAMPLE_TOOLS[1], 'claude')).toBe(500);
    expect(scoreToolMatch(SAMPLE_TOOLS[0], 'chat')).toBe(400);
    expect(scoreToolMatch(SAMPLE_TOOLS[5], 'chat')).toBe(300);

    const chatRes = rankAndFilterTools(SAMPLE_TOOLS, 'chat');
    expect(chatRes.map((t) => t.id)).toEqual(['chatgpt', 'local-chat']);
  });

  it('applies edit-distance typo tolerance (1 edit for 4-7 letters, 2 edits for 8+)', () => {
    expect(editDistance('cluade', 'claude')).toBe(1);
    expect(editDistance('perplxty', 'perplexity')).toBe(2);

    // 4-7 chars: 1 edit allowed
    expect(rankAndFilterTools(SAMPLE_TOOLS, 'cluade').map((t) => t.id)).toEqual(['claude']);
    expect(rankAndFilterTools(SAMPLE_TOOLS, 'chatgbt').map((t) => t.id)).toEqual(['chatgpt']);
    expect(rankAndFilterTools(SAMPLE_TOOLS, 'gemni').map((t) => t.id)).toEqual(['gemini']);

    // 4-7 chars: 2 edits rejected
    expect(rankAndFilterTools(SAMPLE_TOOLS, 'clduae')).toEqual([]);

    // 8+ chars: 2 edits allowed
    expect(rankAndFilterTools(SAMPLE_TOOLS, 'perplxty').map((t) => t.id)).toEqual(['perplexity']);
    expect(rankAndFilterTools(SAMPLE_TOOLS, 'deepseak').map((t) => t.id)).toEqual(['deepseek']);

    // Under 4 chars: no typo tolerance
    expect(rankAndFilterTools(SAMPLE_TOOLS, 'clx')).toEqual([]);
  });

  it('uses local use counts as the tie-breaker within the same match tier', () => {
    const res = rankAndFilterTools(SAMPLE_TOOLS, 'local', { 'local-work': 12, 'local-chat': 2 });
    expect(res.map((t) => t.id)).toEqual(['local-work', 'local-chat']);

    // Higher match tier (exact/prefix) still beats use count
    const chatRes = rankAndFilterTools(SAMPLE_TOOLS, 'chat', { 'local-chat': 99, chatgpt: 1 });
    expect(chatRes.map((t) => t.id)).toEqual(['chatgpt', 'local-chat']);
  });

  it('returns an empty array when nothing matches', () => {
    expect(rankAndFilterTools(SAMPLE_TOOLS, 'zzzzqqqq')).toEqual([]);
  });

  it('builds the exact Claude -> ChatGPT -> Press Ctrl+K placeholder cycle', () => {
    expect(buildDemoQueries(SAMPLE_TOOLS)).toEqual(['Claude', 'ChatGPT', 'Press Ctrl+K']);
  });
});
