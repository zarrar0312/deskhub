import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  encryptWithKey,
  decryptWithKey,
  createProtectedKeyStore,
  sha256Hex,
  timingSafeEqualString,
} from '../../src/main/crypto-envelope.js';
import {
  validateNotification,
  mergeNotifications,
  compareSemver,
  sanitizeHttpsUrl,
  createNotificationsService,
  MAX_ITEMS,
} from '../../src/main/notifications-service.js';
import {
  maskEmail,
  detectImageMagic,
  createSessionVault,
  MAX_AVATAR_BYTES,
} from '../../src/main/session-vault.js';
import { computePillMetrics } from '../../src/renderer/components/ProfilePill.jsx';
import { ratio } from '../../scripts/contrast-check.mjs';

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-p1-'));
}

function makeFakeSafeStorage(available = true) {
  const prefix = 'FAKEENC:';
  return {
    isEncryptionAvailable: () => available,
    encryptString: (str) => Buffer.from(`${prefix}${str}`, 'utf8'),
    decryptString: (buf) => {
      const s = buf.toString('utf8');
      if (!s.startsWith(prefix)) throw new Error('bad ciphertext');
      return s.slice(prefix.length);
    },
  };
}

describe('Phase 1 contrast & pill geometry', () => {
  it('passes WCAG 2.2 AA contrast thresholds for adjusted light text-muted and accent tokens', () => {
    expect(ratio('#6E6E6E', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(ratio('#6E6E6E', '#FAFAFA')).toBeGreaterThanOrEqual(4.5);
    expect(ratio('#6E6E6E', '#F5F5F5')).toBeGreaterThanOrEqual(4.5);
    expect(ratio('#1565C0', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(ratio('#0A0A0A', '#3B9EFF')).toBeGreaterThanOrEqual(4.5);
    expect(ratio('#E5484D', '#FFFFFF')).toBeGreaterThanOrEqual(3.0);
    expect(ratio('#E5484D', '#0A0A0A')).toBeGreaterThanOrEqual(3.0);
    expect(ratio('#8A8A8A', '#171717')).toBeGreaterThanOrEqual(4.5);
  });

  it('computes reserved pill width and marquee duration accurately', () => {
    const shortName = computePillMetrics(52); // e.g. "Mansoor"
    expect(shortName.reservedWidth).toBe(104); // 52 + 52
    expect(shortName.overflows).toBe(false);

    const longName = computePillMetrics(368);
    expect(longName.reservedWidth).toBe(220); // capped at 220
    expect(longName.overflows).toBe(true);
    expect(longName.shiftPx).toBe(400); // 368 + 32
    expect(longName.durationSec).toBe(10); // 400 / 40px/s
  });
});

describe('Phase 1 notifications validation, merge, cap, and semver', () => {
  it('validates notification records, rejects malformed entries, maps unknown types, strips non-HTTPS URLs', () => {
    const nowIso = new Date('2026-12-29T10:00:00.000Z').toISOString();
    expect(validateNotification(null)).toBeNull();
    expect(validateNotification({ id: '', title: 'x', createdAt: nowIso })).toBeNull();
    expect(validateNotification({ id: '1', title: 'A'.repeat(81), createdAt: nowIso })).toBeNull();
    expect(validateNotification({ id: '1', title: 'Bad date', createdAt: 'nope' })).toBeNull();

    const ok = validateNotification({
      id: '  n-1  ',
      type: 'weird',
      title: '  <script>alert(1)</script>   Hello  ',
      body: 'Line1\n\n  Line2',
      createdAt: nowIso,
      url: 'javascript:alert(1)',
    });
    expect(ok).not.toBeNull();
    expect(ok.id).toBe('n-1');
    expect(ok.type).toBe('info');
    expect(ok.title).toBe('<script>alert(1)</script> Hello');
    expect(ok.body).toBe('Line1 Line2');
    expect(ok.url).toBeNull();

    expect(sanitizeHttpsUrl('https://example.com/release')).toBe('https://example.com/release');
    expect(sanitizeHttpsUrl('http://example.com/release')).toBeNull();
  });

  it('merges by id preserving local readAt, drops expired, and caps newest 100', () => {
    const nowMs = Date.parse('2026-12-29T12:00:00.000Z');
    const existing = [
      {
        id: 'keep-read',
        type: 'info',
        title: 'Old title',
        body: 'Old body',
        createdAt: new Date(nowMs - 60000).toISOString(),
        expiresAt: null,
        url: null,
        readAt: new Date(nowMs - 30000).toISOString(),
      },
      {
        id: 'expired-item',
        type: 'info',
        title: 'Expired',
        body: '',
        createdAt: new Date(nowMs - 120000).toISOString(),
        expiresAt: new Date(nowMs - 1000).toISOString(),
        url: null,
        readAt: null,
      },
    ];
    const incoming = [
      {
        id: 'keep-read',
        type: 'app-update',
        title: 'Updated title',
        body: 'Updated body',
        createdAt: new Date(nowMs - 60000).toISOString(),
        expiresAt: null,
        url: 'https://example.com',
        readAt: null,
      },
      ...Array.from({ length: 115 }, (_, i) => ({
        id: `n-${i}`,
        type: 'info',
        title: `Item ${i}`,
        body: '',
        createdAt: new Date(nowMs - (i + 1) * 1000).toISOString(),
        expiresAt: null,
        url: null,
      })),
    ];

    const merged = mergeNotifications(existing, incoming, nowMs);
    expect(merged.length).toBe(MAX_ITEMS);
    expect(merged.find((m) => m.id === 'expired-item')).toBeUndefined();
    const kept = merged.find((m) => m.id === 'keep-read');
    expect(kept.title).toBe('Updated title');
    expect(kept.type).toBe('app-update');
    expect(kept.readAt).toBe(existing[0].readAt);
  });

  it('compares semantic versions properly', () => {
    expect(compareSemver('0.1.9', '0.1.10')).toBe(-1);
    expect(compareSemver('v2.0.0', '1.9.9')).toBe(1);
    expect(compareSemver('1.0.0-alpha', '1.0.0')).toBe(-1);
    expect(compareSemver('1.2.3', '1.2.3')).toBe(0);
  });

  it('handles offline / failing fetches silently and keeps cached notifications', async () => {
    const dir = makeTempDir();
    try {
      let shouldFail = false;
      const svc = createNotificationsService({
        settingsDir: dir,
        endpointUrl: 'https://example.com/feed.json',
        fetchImpl: async () => {
          if (shouldFail) throw new Error('offline');
          return {
            ok: true,
            status: 200,
            headers: { get: () => '"v1"' },
            json: async () => [{
              id: 'cached-1',
              type: 'info',
              title: 'Cached item',
              body: 'Works offline',
              createdAt: '2026-12-29T10:00:00.000Z',
            }],
          };
        },
      });
      await svc.refresh();
      const first = svc.getState();
      expect(first.items.length).toBe(1);
      expect(first.lastCheckedAt).not.toBeNull();

      shouldFail = true;
      const afterFail = await svc.refresh();
      expect(afterFail.items.length).toBe(1);
      expect(afterFail.lastCheckedAt).toBe(first.lastCheckedAt);
      svc.stopSchedule();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('Phase 1 crypto envelope & SessionVault', () => {
  it('round-trips AES-256-GCM envelope and rejects tampered ciphertext or tag', () => {
    const key = crypto.randomBytes(32);
    const payload = JSON.stringify({ token: 'synthetic-test-token-value', count: 2 });
    const env = encryptWithKey(key, payload);
    expect(env.v).toBe(1);
    expect(env.alg).toBe('A256GCM');
    expect(Buffer.from(env.iv, 'base64').length).toBe(12);
    expect(Buffer.from(env.tag, 'base64').length).toBe(16);

    expect(decryptWithKey(key, env)).toBe(payload);

    // Tamper 1 byte of ciphertext
    const ctBuf = Buffer.from(env.ct, 'base64');
    ctBuf[0] ^= 0xff;
    expect(() => decryptWithKey(key, { ...env, ct: ctBuf.toString('base64') })).toThrow();

    // Tamper 1 byte of auth tag
    const tagBuf = Buffer.from(env.tag, 'base64');
    tagBuf[0] ^= 0x01;
    expect(() => decryptWithKey(key, { ...env, tag: tagBuf.toString('base64') })).toThrow();

    // Unsupported version
    expect(() => decryptWithKey(key, { ...env, v: 2 })).toThrow();
  });

  it('fails closed when safeStorage is unavailable', () => {
    const dir = makeTempDir();
    try {
      const store = createProtectedKeyStore({
        keyFilePath: path.join(dir, 'key.json'),
        safeStorage: makeFakeSafeStorage(false),
      });
      const res = store.encryptJson({ a: 1 });
      expect(res.ok).toBe(false);
      expect(res.errorCode).toBe('E-SEC-UNAVAILABLE');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('computes SHA-256 and performs timing-safe equality checks', () => {
    const h = sha256Hex('deskhub');
    expect(h).toHaveLength(64);
    expect(timingSafeEqualString(h, h)).toBe(true);
    expect(timingSafeEqualString(h, `${h.slice(0, -1)}0`)).toBe(false);
  });

  it('manages multi-account SessionVault securely, masks emails, and checks avatar magic bytes', () => {
    expect(maskEmail('alice@example.com')).toBe('a***@example.com');
    expect(maskEmail('bad')).toBe('***');

    expect(detectImageMagic(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('png');
    expect(detectImageMagic(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('jpeg');
    expect(detectImageMagic(Buffer.from('RIFF\x00\x00\x00\x00WEBP', 'binary'))).toBe('webp');
    expect(detectImageMagic(Buffer.from('not really a png file', 'utf8'))).toBeNull();

    const dir = makeTempDir();
    try {
      const vault = createSessionVault({
        settingsDir: dir,
        userDataDir: dir,
        safeStorage: makeFakeSafeStorage(true),
      });
      expect(vault.load().ok).toBe(true);

      vault.upsertSession({
        userId: 'u1',
        email: 'first@example.com',
        displayName: 'First User',
        session: { access_token: 'tok-1', refresh_token: 'ref-1', expires_at: 999999 },
      });
      vault.upsertSession({
        userId: 'u2',
        email: 'second@example.com',
        displayName: 'Second User',
        session: { access_token: 'tok-2', refresh_token: 'ref-2', expires_at: 999999 },
      });

      // Tokens must NEVER exist in plaintext on disk
      const diskText = fs.readFileSync(vault.vaultPath, 'utf8');
      expect(diskText).not.toContain('tok-1');
      expect(diskText).not.toContain('ref-2');
      expect(diskText).toContain('"alg": "A256GCM"');

      // Tokens must NEVER appear in public account list returned to renderer
      const pub = vault.listPublicAccounts();
      expect(pub.length).toBe(2);
      expect(JSON.stringify(pub)).not.toContain('tok-1');
      expect(pub.find((a) => a.id === 'u2').current).toBe(true);

      // Logout current removes only u2 and promotes u1
      const rem = vault.remove('u2');
      expect(rem.nextActiveUserId).toBe('u1');
      const after = vault.listPublicAccounts();
      expect(after.length).toBe(1);
      expect(after[0].id).toBe('u1');
      expect(after[0].current).toBe(true);

      // Reject spoofed .txt avatar and >5MB avatar
      const fakeTxt = path.join(dir, 'spoof.png');
      fs.writeFileSync(fakeTxt, 'plain text disguised as png');
      expect(vault.saveAvatar('u1', fakeTxt, {}).ok).toBe(false);

      const bigFile = path.join(dir, 'huge.png');
      const header = Buffer.alloc(MAX_AVATAR_BYTES + 10);
      header[0] = 0x89; header[1] = 0x50; header[2] = 0x4e; header[3] = 0x47;
      fs.writeFileSync(bigFile, header);
      expect(vault.saveAvatar('u1', bigFile, {}).ok).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
