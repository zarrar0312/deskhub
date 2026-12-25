// Unit tests for settings-store.js and platform-registry.js (Stage 3 gate, A-D2).

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLogger } from '../../src/main/logger.js';
import { createSettingsStore } from '../../src/main/settings-store.js';
import { createPlatformRegistry, validateEntry } from '../../src/main/platform-registry.js';

let tempDir;
let settingsDir;
let backupsDir;
let logger;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-stores-'));
  settingsDir = path.join(tempDir, 'settings');
  backupsDir = path.join(tempDir, 'backups');
  fs.mkdirSync(settingsDir, { recursive: true });
  fs.mkdirSync(backupsDir, { recursive: true });
  logger = createLogger({ logsDir: path.join(tempDir, 'logs') });
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('settings-store', () => {
  it('creates default settings on first run and persists valid updates', () => {
    const store = createSettingsStore({ settingsDir, backupsDir, logger });
    const res = store.load();
    expect(res).toEqual({ newer: false, events: [] });
    expect(store.get().appearance.theme).toBe('system');
    expect(store.set('appearance.theme', 'dark').ok).toBe(true);
    expect(store.set('appearance.theme', 'neon').ok).toBe(false);

    const store2 = createSettingsStore({ settingsDir, backupsDir, logger });
    store2.load();
    expect(store2.get().appearance.theme).toBe('dark');
  });

  it('repairs corrupt settings, creates a backup, and emits E-DATA-001 (A-D2)', () => {
    fs.writeFileSync(path.join(settingsDir, 'app-settings.json'), '{ broken json', 'utf8');
    const store = createSettingsStore({ settingsDir, backupsDir, logger });
    const res = store.load();
    expect(res.newer).toBe(false);
    expect(res.events).toEqual(['E-DATA-001']);
    expect(store.get().appearance.theme).toBe('system');
    const backups = fs.readdirSync(backupsDir);
    expect(backups.length).toBe(1);
    expect(backups[0]).toMatch(/^app-settings-before-repair-/);
  });

  it('fills missing keys silently and preserves unknown keys', () => {
    fs.writeFileSync(
      path.join(settingsDir, 'app-settings.json'),
      JSON.stringify({ schemaVersion: 1, appearance: { theme: 'light' }, futureKey: 'keep-me' }),
      'utf8',
    );
    const store = createSettingsStore({ settingsDir, backupsDir, logger });
    const res = store.load();
    expect(res.events).toEqual([]);
    expect(store.get().appearance.theme).toBe('light');
    expect(store.get().appearance.accent).toBe('mono');
    expect(store.get().futureKey).toBe('keep-me');
  });

  it('refuses to open a newer schemaVersion and signals E-DATA-003', () => {
    fs.writeFileSync(path.join(settingsDir, 'app-settings.json'), JSON.stringify({ schemaVersion: 99 }), 'utf8');
    const store = createSettingsStore({ settingsDir, backupsDir, logger });
    const res = store.load();
    expect(res.newer).toBe(true);
  });
});

describe('platform-registry', () => {
  it('ships 7 enabled platforms by default and 3 disabled optional platforms', () => {
    const reg = createPlatformRegistry({ settingsDir, backupsDir, logger });
    expect(reg.load()).toEqual([]);
    const enabled = reg.list();
    expect(enabled.length).toBe(7);
    expect(enabled.map((p) => p.id)).toEqual(['chatgpt', 'claude', 'gemini', 'deepseek', 'grok', 'perplexity', 'kimi']);
    expect(reg.get('lechat').enabled).toBe(false);
    expect(reg.get('copilot').enabled).toBe(false);
    expect(reg.get('metaai').enabled).toBe(false);
  });

  it('rejects bad entries per Box 1 6.2.5', () => {
    const valid = {
      id: 'test',
      name: 'Test',
      monogram: 'T',
      startUrl: 'https://test.example.com/',
      allowedHosts: ['example.com'],
      authHosts: [],
      enabled: true,
      order: 1,
    };
    expect(validateEntry(valid, new Set())).toBeNull();
    expect(validateEntry({ ...valid, startUrl: 'http://test.example.com/' }, new Set())).toBe('startUrl is not https');
    expect(validateEntry(valid, new Set(['test']))).toBe('duplicate id');
    expect(validateEntry({ ...valid, allowedHosts: [] }, new Set())).toBe('allowedHosts is empty');
    expect(validateEntry({ ...valid, allowedHosts: ['other.com'] }, new Set())).toBe('startUrl host is not in allowedHosts');
  });

  it('restores defaults and emits E-DATA-004 when platforms.json is corrupt', () => {
    fs.writeFileSync(path.join(settingsDir, 'platforms.json'), 'not json', 'utf8');
    const reg = createPlatformRegistry({ settingsDir, backupsDir, logger });
    expect(reg.load()).toEqual(['E-DATA-004']);
    expect(reg.list().length).toBe(7);
    expect(fs.readdirSync(backupsDir).length).toBe(1);
  });
});
