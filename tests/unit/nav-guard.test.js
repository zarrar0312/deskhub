// Unit tests for nav-guard.js (Stage 6 gate, Box 1 6.4, Box 2 02-2.5, R-SEC-05, R-SEC-06).
// Includes hostile URL cases: lookalike hosts, userinfo tricks, punycode, uppercase schemes,
// trailing dots, ports, javascript:/data:/file: URLs.

import { describe, it, expect } from 'vitest';
import { decide } from '../../src/main/nav-guard.js';

const CLAUDE = {
  id: 'claude',
  allowedHosts: ['claude.ai', 'anthropic.com'],
  authHosts: ['accounts.google.com'],
};

describe('nav-guard', () => {
  it('allows exact allowedHosts and true subdomains', () => {
    expect(decide(CLAUDE, 'https://claude.ai/new').decision).toBe('stay');
    expect(decide(CLAUDE, 'https://console.anthropic.com/settings').decision).toBe('stay');
    expect(decide(CLAUDE, 'https://CLAUDE.AI./chat').decision).toBe('stay');
    expect(decide(CLAUDE, 'HTTPS://claude.ai:443/chat').decision).toBe('stay');
  });

  it('handles authHosts as stay for navigation and auth-window for popups', () => {
    expect(decide(CLAUDE, 'https://accounts.google.com/o/oauth2/auth', 'navigation').decision).toBe('stay');
    expect(decide(CLAUDE, 'https://accounts.google.com/o/oauth2/auth', 'popup').decision).toBe('auth-window');
  });

  it('sends other web links to external browser and mailto to mail app', () => {
    expect(decide(CLAUDE, 'https://en.wikipedia.org/wiki/AI').decision).toBe('external');
    expect(decide(CLAUDE, 'mailto:help@example.com').decision).toBe('external');
  });

  it('rejects hostile lookalike hosts, userinfo tricks, insecure platform URLs, and dangerous schemes', () => {
    expect(decide(CLAUDE, 'https://evilclaude.ai.example.com/').decision).toBe('external');
    expect(decide(CLAUDE, 'https://claude.ai.evil.com/').decision).toBe('external');
    expect(decide(CLAUDE, 'https://notclaude.ai/').decision).toBe('external');
    expect(decide(CLAUDE, 'https://claude.ai@evil.com/').decision).toBe('block');
    expect(decide(CLAUDE, 'https://user:pass@claude.ai/').decision).toBe('block');
    expect(decide(CLAUDE, 'http://claude.ai/').decision).toBe('block');
    expect(decide(CLAUDE, 'http://accounts.google.com/').decision).toBe('block');
    expect(decide(CLAUDE, 'javascript:alert(1)').decision).toBe('block');
    expect(decide(CLAUDE, 'data:text/html,<script>alert(1)</script>').decision).toBe('block');
    expect(decide(CLAUDE, 'file:///C:/Windows/win.ini').decision).toBe('block');
    expect(decide(CLAUDE, 'ftp://example.com/file').decision).toBe('block');
    expect(decide(CLAUDE, 'https://xn--clade-0wa.ai/').decision).toBe('external');
    expect(decide(CLAUDE, 'not a url at all').decision).toBe('block');
  });
});
