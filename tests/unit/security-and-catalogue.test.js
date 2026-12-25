// Structural security, catalogue, naming, shortcuts, window-state, and contrast tests.
// Enforces R-SEC-01, R-SCOPE-03, R-UI-07, R-UI-10, A-V6, and Box 1 file 07 wording.

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { shellWebPreferences, platformWebPreferences } from '../../src/main/view-options.js';
import { matchShortcut } from '../../src/main/shortcuts.js';
import { pickWindowBounds } from '../../src/main/window-state.js';
import { CHANNELS } from '../../src/shared/constants.js';
import { ERRORS, describeError } from '../../src/shared/error-catalogue.js';

const ROOT = path.resolve(__dirname, '..', '..');

function walkJsFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkJsFiles(full));
    else if (/\.(js|jsx|html|css)$/.test(entry.name)) results.push(full);
  }
  return results;
}

function relativeLuminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(hex1, hex2) {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe('security and scope invariants', () => {
  it('enforces R-SEC-01 on shell and platform views, and R-SCOPE-03 (no preload on platform views)', () => {
    const shell = shellWebPreferences('/path/preload.js');
    expect(shell.contextIsolation).toBe(true);
    expect(shell.nodeIntegration).toBe(false);
    expect(shell.sandbox).toBe(true);
    expect(shell.webSecurity).toBe(true);
    expect(shell.preload).toBe('/path/preload.js');

    const fakeSession = { id: 'profile-1' };
    const plat = platformWebPreferences(fakeSession);
    expect(plat.contextIsolation).toBe(true);
    expect(plat.nodeIntegration).toBe(false);
    expect(plat.sandbox).toBe(true);
    expect(plat.webSecurity).toBe(true);
    expect(plat.session).toBe(fakeSession);
    expect(plat.preload).toBeUndefined();
  });

  it('never injects CSS or uses custom Canvas image editors (D2, R-SCOPE-03)', () => {
    const files = walkJsFiles(path.join(ROOT, 'src'));
    for (const file of files) {
      const code = fs.readFileSync(file, 'utf8').replace(/\/\/[^\n]*/g, '');
      expect(code).not.toMatch(/insertCSS\s*\(/);
      if (!file.endsWith('view-manager.js')) {
        expect(code).not.toMatch(/executeJavaScript\s*\(/);
      }
      if (file.endsWith('Library.jsx')) {
        expect(code).not.toContain('<canvas');
      }
    }
  });

  it('never contains the working name "Router" anywhere in src/ (R-UI-10)', () => {
    const files = walkJsFiles(path.join(ROOT, 'src'));
    for (const file of files) {
      const code = fs.readFileSync(file, 'utf8');
      expect(code).not.toContain('Router');
    }
  });

  it('keeps preload channels strictly in sync with CHANNELS', () => {
    const preload = fs.readFileSync(path.join(ROOT, 'src', 'preload', 'preload.js'), 'utf8');
    const found = [...preload.matchAll(/call\('([^']+)'\)/g)].map((m) => m[1]);
    expect(found.sort()).toEqual([...CHANNELS].sort());
  });
});

describe('error catalogue, shortcuts, window state, and theme contrast', () => {
  it('fills every error code cleanly without leftover NAME or Router tokens', () => {
    for (const code of Object.keys(ERRORS)) {
      const info = describeError(code, 'Claude');
      expect(info.code).toBe(code);
      expect(info.title).not.toContain('NAME');
      expect(info.body).not.toContain('NAME');
      expect(info.title).not.toContain('Router');
      expect(info.body).not.toContain('Router');
    }
  });

  it('matches all Box 1 2.13 shortcuts and ignores plain typing', () => {
    expect(matchShortcut({ type: 'keyDown', key: 'a' })).toBeNull();
    expect(matchShortcut({ type: 'keyDown', key: '1', control: true })).toBe('platform-1');
    expect(matchShortcut({ type: 'keyDown', key: 'Tab', control: true })).toBe('next-platform');
    expect(matchShortcut({ type: 'keyDown', key: 'Tab', control: true, shift: true })).toBe('previous-platform');
    expect(matchShortcut({ type: 'keyDown', key: 'w', control: true })).toBe('close-platform');
    expect(matchShortcut({ type: 'keyDown', key: 'r', control: true })).toBe('reload');
    expect(matchShortcut({ type: 'keyDown', key: 'F5' })).toBe('reload');
    expect(matchShortcut({ type: 'keyDown', key: 'h', control: true })).toBe('home');
    expect(matchShortcut({ type: 'keyDown', key: ',', control: true })).toBe('settings');
    expect(matchShortcut({ type: 'keyDown', key: 'b', control: true })).toBe('toggle-sidebar');
    expect(matchShortcut({ type: 'keyDown', key: 'P', control: true, shift: true })).toBe('profile-menu');
    expect(matchShortcut({ type: 'keyDown', key: '+', control: true, shift: true })).toBe('zoom-in');
    expect(matchShortcut({ type: 'keyDown', key: '-', control: true })).toBe('zoom-out');
    expect(matchShortcut({ type: 'keyDown', key: '0', control: true })).toBe('zoom-reset');
    expect(matchShortcut({ type: 'keyDown', key: 'F11' })).toBe('fullscreen');
    expect(matchShortcut({ type: 'keyDown', key: 'Escape' })).toBe('escape');
  });

  it('restores valid window bounds and falls back when monitor is disconnected', () => {
    const displays = [{ x: 0, y: 0, width: 1920, height: 1080 }];
    expect(pickWindowBounds({ x: 100, y: 100, width: 1200, height: 700, maximised: false }, displays))
      .toEqual({ x: 100, y: 100, width: 1200, height: 700, centred: false, maximised: false });
    expect(pickWindowBounds({ x: 3000, y: 100, width: 1200, height: 700, maximised: false }, displays).centred).toBe(true);
  });

  it('meets at least 4.5:1 contrast for text and muted text in both themes (A-L6, R-UI-07)', () => {
    expect(contrastRatio('#EDEDEF', '#0E0E10')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#8C8C94', '#0E0E10')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#EDEDEF', '#151517')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#8C8C94', '#151517')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#131315', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#6B6B73', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#131315', '#F6F6F7')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#6B6B73', '#F6F6F7')).toBeGreaterThanOrEqual(4.5);
  });
});
