// Unit tests for DeskHub Home v2 stores, icon fetcher security, peek privacy, and helpers.

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHomeStore } from '../../src/main/home-store.js';
import { createPlatformIconFetcher, isPublicHttpsUrl, extractCandidateLinks } from '../../src/main/platform-icon-fetcher.js';
import { createPeekStore } from '../../src/main/peek-store.js';
import { computeGridGeometry, validateWebAddress, guessNameFromHost } from '../../src/renderer/utils/home-helpers.js';
import { rankAndFilterTools } from '../../src/renderer/state/platform-search.js';

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-home-test-'));
}

describe('home-store', () => {
  it('manages categories (add, rename, move, delete keeps cards)', () => {
    const dir = tmpDir();
    try {
      const store = createHomeStore({ settingsDir: dir });
      store.load();
      expect(store.addCategory('All').ok).toBe(false);
      expect(store.addCategory('Work').ok).toBe(true);
      expect(store.addCategory('work').ok).toBe(false); // case-insensitive dup
      store.updatePlatformMeta('claude', { category: 'Work' });
      expect(store.renameCategory('Work', 'Study').ok).toBe(true);
      expect(store.get().platformMeta.claude.category).toBe('Study');
      expect(store.moveCategory('Study', -1).ok).toBe(true);
      expect(store.deleteCategory('Study').ok).toBe(true);
      expect(store.get().categories).not.toContain('Study');
      expect(store.get().platformMeta.claude.category).toBeNull(); // card kept under All
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('keeps at most 5 distinct rewind arrangements and persists prefs/layouts/hidden', () => {
    const dir = tmpDir();
    try {
      const store = createHomeStore({ settingsDir: dir });
      store.load();
      for (let i = 1; i <= 7; i += 1) {
        store.pushRewindSnapshot({ panes: [{ platformId: `p${i}`, accountId: 'a1' }], direction: 'horizontal' });
      }
      expect(store.get().rewindHistory).toHaveLength(5);
      // Re-pushing p5 moves it to newest without exceeding 5 distinct
      store.pushRewindSnapshot({ panes: [{ platformId: 'p5', accountId: 'a1' }], direction: 'horizontal' });
      const rw = store.get().rewindHistory;
      expect(rw).toHaveLength(5);
      expect(rw[4].panes[0].platformId).toBe('p5');

      const saved = store.saveLayout({ name: 'Daily', panes: [{ platformId: 'claude', accountId: 'a1' }] });
      expect(saved.ok).toBe(true);
      expect(store.renameLayout(saved.layout.id, 'Morning').ok).toBe(true);
      expect(store.get().savedLayouts[0].name).toBe('Morning');
      store.setPrefs({ railPinned: true, viewMode: 'list' });
      store.setHidden('grok', true);

      const reloaded = createHomeStore({ settingsDir: dir });
      const state = reloaded.load();
      expect(state.prefs.railPinned).toBe(true);
      expect(state.prefs.viewMode).toBe('list');
      expect(state.hiddenBuiltIns).toContain('grok');
      expect(store.deleteLayout(saved.layout.id).ok).toBe(true);
      expect(store.get().savedLayouts).toHaveLength(0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('platform-icon-fetcher security & parsing', () => {
  it('refuses HTTP, localhost, and private IP addresses', async () => {
    expect(await isPublicHttpsUrl('http://example.com/icon.png')).toBeNull();
    expect(await isPublicHttpsUrl('https://localhost/icon.png')).toBeNull();
    expect(await isPublicHttpsUrl('https://127.0.0.1/icon.png')).toBeNull();
    expect(await isPublicHttpsUrl('https://192.168.1.5/icon.png')).toBeNull();
    expect(await isPublicHttpsUrl('https://10.0.0.1/icon.png')).toBeNull();
    expect(await isPublicHttpsUrl('https://172.16.0.1/icon.png')).toBeNull();
    expect(await isPublicHttpsUrl('https://169.254.169.254/latest')).toBeNull();
    expect(await isPublicHttpsUrl('file:///c:/windows/win.ini')).toBeNull();
    expect(await isPublicHttpsUrl('javascript:alert(1)')).toBeNull();
    expect(await isPublicHttpsUrl('https://93.184.216.34/favicon.svg')).not.toBeNull();
  });

  it('extracts and ranks SVG and PNG link icons properly', () => {
    const html = `
      <html><head>
        <link rel="icon" href="/small.png" sizes="32x32" />
        <link rel="apple-touch-icon" href="/apple.png" sizes="180x180" />
        <link rel="icon" href="/brand.svg" type="image/svg+xml" />
      </head></html>
    `;
    const { links } = extractCandidateLinks(html, 'https://example.com/app');
    expect(links[0].url).toBe('https://example.com/brand.svg');
    expect(links.some((c) => c.url === 'https://example.com/apple.png' && c.size === 180)).toBe(true);
  });

  it('ignores bundled hosts and returns empty cache cleanly', () => {
    const dir = tmpDir();
    try {
      const fetcher = createPlatformIconFetcher({ userDataDir: dir, bundledHosts: new Set(['claude.ai']) });
      expect(fetcher.listCached()).toEqual({});
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('peek-store privacy', () => {
  it('never captures Guest sessions or when previews are disabled, and clears folder cleanly', async () => {
    const dir = tmpDir();
    try {
      const peek = createPeekStore({ userDataDir: dir });
      let called = false;
      const fakeWc = { isDestroyed: () => false, capturePage: async () => { called = true; return null; } };
      await peek.capture({ webContents: fakeWc, platformId: 'claude', accountId: null, enabled: true });
      await peek.capture({ webContents: fakeWc, platformId: 'claude', accountId: 'a1', enabled: false });
      expect(called).toBe(false);
      expect(peek.get('claude', 'a1')).toBeNull();
      peek.clearAll();
      expect(peek.get('claude', 'a1')).toBeNull();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('home-helpers & search ranking', () => {
  it('computes exact design-window grid geometry at 1536 and 912', () => {
    const g1536 = computeGridGeometry(1536, false);
    expect(g1536.cols).toBe(6);
    expect(g1536.colWidth).toBe(1232);
    expect(g1536.colLeftWindow).toBe(152);
    expect(g1536.colRightWindow).toBe(1384);

    const g1536Pin = computeGridGeometry(1536, true);
    expect(g1536Pin.cols).toBe(6);
    expect(g1536Pin.colLeftWindow).toBe(260);
    expect(g1536Pin.colRightWindow).toBe(1492);

    const g912 = computeGridGeometry(912, false);
    expect(g912.cols).toBe(3);
    expect(g912.colWidth).toBe(608);
    expect(g912.colLeftWindow).toBe(152);
  });

  it('validates web addresses, guesses names, and matches 1-letter typo of Perplexity', () => {
    expect(validateWebAddress('notion.so').ok).toBe(true);
    expect(validateWebAddress('notion.so').url).toBe('https://notion.so/');
    expect(validateWebAddress('javascript:alert(1)').ok).toBe(false);
    expect(validateWebAddress('file:///etc/passwd').ok).toBe(false);
    expect(validateWebAddress('http://127.0.0.1:8080').ok).toBe(false);
    expect(guessNameFromHost('www.notion.so')).toBe('Notion');

    const items = [
      { id: 'chatgpt', name: 'ChatGPT', startUrl: 'https://chatgpt.com/' },
      { id: 'perplexity', name: 'Perplexity', startUrl: 'https://www.perplexity.ai/' },
      { id: 'claude', name: 'Claude', startUrl: 'https://claude.ai/' },
    ];
    const ranked = rankAndFilterTools(items, 'Perplexty');
    expect(ranked[0]?.id).toBe('perplexity');
  });
});

describe('packaged app.asar boundary', () => {
  it('never requires src/renderer files from src/main or src/preload', () => {
    const root = path.resolve(__dirname, '..', '..');
    for (const dir of ['src/main', 'src/preload', 'src/shared']) {
      const fullDir = path.join(root, dir);
      for (const f of fs.readdirSync(fullDir)) {
        if (!f.endsWith('.js')) continue;
        const code = fs.readFileSync(path.join(fullDir, f), 'utf8');
        expect(code, `${dir}/${f} must not require renderer/`).not.toMatch(/require\s*\([^)]*renderer[\\/]/);
      }
    }
    expect(fs.existsSync(path.join(root, 'src/shared/platform-icon-registry.json'))).toBe(true);
  });
});
