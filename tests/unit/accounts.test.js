// Unit tests for account-manager.js (P1 gate: T-ACC-01..09).

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLogger } from '../../src/main/logger.js';
import { createAccountManager } from '../../src/main/account-manager.js';

let tempDir;
let settingsDir;
let containersDir;
let backupsDir;
let logger;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-acc-'));
  settingsDir = path.join(tempDir, 'settings');
  containersDir = path.join(tempDir, 'containers');
  backupsDir = path.join(tempDir, 'backups');
  fs.mkdirSync(settingsDir, { recursive: true });
  fs.mkdirSync(containersDir, { recursive: true });
  fs.mkdirSync(backupsDir, { recursive: true });
  logger = createLogger({ logsDir: path.join(tempDir, 'logs') });
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('account-manager (P1)', () => {
  it('enforces single-writer rule: refuses account creation without loginEvidence (T-ACC-01..04)', () => {
    const mgr = createAccountManager({ settingsDir, containersDir, backupsDir, logger });
    mgr.load();
    expect(mgr.list()).toEqual([]);

    const bad = mgr.createAccount({ email: 'a@gmail.com', nickname: 'User 1', loginEvidence: '' });
    expect(bad.ok).toBe(false);
    expect(bad.reason).toBe('missing-login-evidence');

    const noEmail = mgr.createAccount({ email: 'not-an-email', nickname: 'User 1', loginEvidence: 'google' });
    expect(noEmail.ok).toBe(false);
    expect(noEmail.reason).toBe('missing-email');
    expect(mgr.list()).toEqual([]);

    const good = mgr.createAccount({ email: 'a@gmail.com', loginEvidence: 'google' });
    expect(good.ok).toBe(true);
    expect(good.data.nickname).toBe('User 1');
    expect(good.data.email).toBe('a@gmail.com');
    expect(good.data.containerId).toMatch(/^c_[a-f0-9]{16}$/);
  });

  it('uses lowest-free default naming after deletions (T-ACC-07..09, B-04)', () => {
    const mgr = createAccountManager({ settingsDir, containersDir, backupsDir, logger });
    mgr.load();
    const u1 = mgr.createAccount({ email: '1@gmail.com', loginEvidence: 'google' }).data;
    const u2 = mgr.createAccount({ email: '2@gmail.com', loginEvidence: 'google' }).data;
    const u3 = mgr.createAccount({ email: '3@gmail.com', loginEvidence: 'google' }).data;
    const u4 = mgr.createAccount({ email: '4@gmail.com', loginEvidence: 'google' }).data;
    expect([u1.nickname, u2.nickname, u3.nickname, u4.nickname]).toEqual(['User 1', 'User 2', 'User 3', 'User 4']);

    mgr.removeAccount(u3.id);
    const next = mgr.createAccount({ email: 'new@gmail.com', loginEvidence: 'google' }).data;
    expect(next.nickname).toBe('User 3');
  });

  it('quarantines legacy profiles without login evidence during migration (04.2.2.2)', () => {
    fs.writeFileSync(path.join(settingsDir, 'profiles.json'), JSON.stringify({
      schemaVersion: 1,
      profiles: [
        { id: 'p_1', displayName: 'Me', folderName: 'profile-1-me' },
        { id: 'p_2', displayName: 'Mansoor', email: 'mansoor@gmail.com', folderName: 'profile-2-mansoor' },
      ],
    }), 'utf8');

    const mgr = createAccountManager({ settingsDir, containersDir, backupsDir, logger });
    mgr.load();
    expect(mgr.list().length).toBe(1);
    expect(mgr.list()[0].email).toBe('mansoor@gmail.com');
    expect(mgr.getQuarantine().length).toBe(1);
    expect(mgr.getQuarantine()[0].originalRecord.displayName).toBe('Me');
  });
});
