// Unit tests for json-store.js and app-paths.js (Stage 3 gate).
// Verifies atomic writes, simulated write interruption, backup naming, and root folder layout.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readJson, writeJsonAtomic, backupFile } from '../../src/main/json-store.js';
import { resolveRoot, ensureTree, ensureProfileFolder } from '../../src/main/app-paths.js';

let tempDir;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-json-'));
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('json-store', () => {
  it('writes and reads JSON atomically with 2-space indent', () => {
    const file = path.join(tempDir, 'sample.json');
    writeJsonAtomic(file, { schemaVersion: 1, value: 'ok' });
    const raw = fs.readFileSync(file, 'utf8');
    expect(raw).toContain('  "schemaVersion": 1');
    const result = readJson(file);
    expect(result.ok).toBe(true);
    expect(result.data).toEqual({ schemaVersion: 1, value: 'ok' });
  });

  it('keeps the original file intact if a write fails mid-way (A-D3)', () => {
    const file = path.join(tempDir, 'settings.json');
    writeJsonAtomic(file, { schemaVersion: 1, theme: 'dark' });

    const failingFs = {
      writeFileSync: () => {
        throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' });
      },
      renameSync: fs.renameSync,
      rmSync: fs.rmSync,
    };

    expect(() => writeJsonAtomic(file, { schemaVersion: 1, theme: 'light' }, failingFs)).toThrow('ENOSPC');
    const after = readJson(file);
    expect(after.ok).toBe(true);
    expect(after.data.theme).toBe('dark');
  });

  it('reports missing and invalid JSON cleanly', () => {
    expect(readJson(path.join(tempDir, 'nope.json'))).toEqual({ ok: false, reason: 'missing' });
    const broken = path.join(tempDir, 'broken.json');
    fs.writeFileSync(broken, '{ not valid json', 'utf8');
    const result = readJson(broken);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('invalid-json');
  });

  it('backs up files with YYYY-MM-DD-HHMM timestamp', () => {
    const src = path.join(tempDir, 'app-settings.json');
    const backups = path.join(tempDir, 'backups');
    fs.writeFileSync(src, '{"broken":true}', 'utf8');
    const now = new Date(2026, 10, 21, 10, 15, 0);
    const created = backupFile(src, backups, 'before-repair', now);
    expect(path.basename(created)).toBe('app-settings-before-repair-2026-11-21-1015.json');
    expect(fs.readFileSync(created, 'utf8')).toBe('{"broken":true}');
  });
});

describe('app-paths', () => {
  it('resolves dev, documents, and OneDrive fallback roots', () => {
    expect(resolveRoot({ isPackaged: false, projectDir: 'C:\\deskhub', documentsDir: 'C:\\Users\\A\\Documents', localAppDataDir: 'C:\\Local' }))
      .toEqual({ root: path.join('C:\\deskhub', 'dev-data'), reason: 'development' });

    expect(resolveRoot({ isPackaged: true, projectDir: 'C:\\deskhub', documentsDir: 'C:\\Users\\A\\Documents', localAppDataDir: 'C:\\Local' }))
      .toEqual({ root: path.join('C:\\Users\\A\\Documents', 'Deskhub'), reason: 'documents' });

    expect(resolveRoot({ isPackaged: true, projectDir: 'C:\\deskhub', documentsDir: 'C:\\Users\\A\\OneDrive\\Documents', localAppDataDir: 'C:\\Local' }))
      .toEqual({ root: path.join('C:\\Local', 'Deskhub'), reason: 'onedrive' });
  });

  it('creates exact folder tree with ABOUT-THIS-FOLDER.txt in every folder (A-D1)', () => {
    const root = path.join(tempDir, 'Deskhub');
    ensureTree(root);
    const expectedFolders = ['', 'settings', 'profiles', 'logs', 'saved-files', 'backups', 'app-internal'];
    for (const sub of expectedFolders) {
      const about = path.join(root, sub, 'ABOUT-THIS-FOLDER.txt');
      expect(fs.existsSync(about)).toBe(true);
      const text = fs.readFileSync(about, 'utf8');
      expect(text.length).toBeGreaterThan(20);
      expect(text).not.toContain('Router');
    }
    const profileDir = path.join(root, 'profiles', 'profile-1-me');
    ensureProfileFolder(profileDir);
    expect(fs.existsSync(path.join(profileDir, 'ABOUT-THIS-FOLDER.txt'))).toBe(true);
    expect(fs.existsSync(path.join(profileDir, 'logins-and-site-data'))).toBe(true);
  });
});
