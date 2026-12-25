// Unit tests for profile-manager.js and data-maintenance.js (Stage 4 gate).

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLogger } from '../../src/main/logger.js';
import { createProfileManager } from '../../src/main/profile-manager.js';
import { requestClearEverything, applyPendingReset, sweepOrphanProfileFolders } from '../../src/main/data-maintenance.js';

let tempDir;
let settingsDir;
let profilesDir;
let backupsDir;
let logger;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-prof-'));
  settingsDir = path.join(tempDir, 'settings');
  profilesDir = path.join(tempDir, 'profiles');
  backupsDir = path.join(tempDir, 'backups');
  fs.mkdirSync(settingsDir, { recursive: true });
  fs.mkdirSync(profilesDir, { recursive: true });
  fs.mkdirSync(backupsDir, { recursive: true });
  logger = createLogger({ logsDir: path.join(tempDir, 'logs') });
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('profile-manager', () => {
  it('creates default profile Me on first run and enforces rules (1 to 8, unique names)', () => {
    const mgr = createProfileManager({ settingsDir, profilesDir, backupsDir, logger });
    expect(mgr.load()).toEqual({ newer: false, events: [] });
    expect(mgr.list().length).toBe(1);
    expect(mgr.list()[0].displayName).toBe('Me');
    expect(mgr.list()[0].folderName).toBe('profile-1-me');

    // Duplicate case-insensitive name rejected
    expect(mgr.create('me').ok).toBe(false);
    // Invalid characters rejected
    expect(mgr.create('Bad/Name!').ok).toBe(false);
    // Cannot delete last profile
    expect(mgr.remove(mgr.list()[0].id).ok).toBe(false);

    // Create up to 8 profiles
    for (let i = 2; i <= 8; i += 1) {
      expect(mgr.create(`User ${i}`).ok).toBe(true);
    }
    expect(mgr.list().length).toBe(8);
    expect(mgr.create('User 9').ok).toBe(true);

    // Renaming changes displayName only, not folderName
    const second = mgr.list()[1];
    expect(mgr.rename(second.id, 'Brother').ok).toBe(true);
    expect(mgr.get(second.id).displayName).toBe('Brother');
    expect(mgr.get(second.id).folderName).toBe('profile-2-user-2');

    // Deleting removes folder and entry
    const folder = mgr.folderOf(second.id);
    expect(fs.existsSync(folder)).toBe(true);
    expect(mgr.remove(second.id).ok).toBe(true);
    expect(fs.existsSync(folder)).toBe(false);
  });

  it('repairs corrupt profiles.json from existing profile folders and emits E-DATA-002', () => {
    const mgr1 = createProfileManager({ settingsDir, profilesDir, backupsDir, logger });
    mgr1.load();
    mgr1.create('Brother');
    fs.writeFileSync(path.join(settingsDir, 'profiles.json'), 'corrupted', 'utf8');

    const mgr2 = createProfileManager({ settingsDir, profilesDir, backupsDir, logger });
    const res = mgr2.load();
    expect(res.events).toEqual(['E-DATA-002']);
    expect(mgr2.list().length).toBe(2);
  });
});

describe('data-maintenance', () => {
  it('requires exact RESET confirmation and wipes root on next start', () => {
    expect(requestClearEverything(tempDir, 'reset').ok).toBe(false);
    expect(requestClearEverything(tempDir, 'RESET').ok).toBe(true);
    expect(applyPendingReset(tempDir)).toBe(true);
    expect(fs.readdirSync(tempDir)).toEqual([]);
  });

  it('sweeps orphan profile folders safely', () => {
    fs.mkdirSync(path.join(profilesDir, 'profile-1-me'));
    fs.mkdirSync(path.join(profilesDir, 'profile-99-orphan'));
    const removed = sweepOrphanProfileFolders(profilesDir, ['profile-1-me']);
    expect(removed).toEqual(['profile-99-orphan']);
    expect(fs.existsSync(path.join(profilesDir, 'profile-1-me'))).toBe(true);
    expect(fs.existsSync(path.join(profilesDir, 'profile-99-orphan'))).toBe(false);
  });
});
