// Single-writer Account Registry (04.2.2.2, 04.2.2.7, 04.3.4).
// Profiles do not exist in V1. Every account requires loginEvidence ('google' or platformId).
// Default nicknames use the lowest unused User N integer (B-04).

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { readJson, writeJsonAtomic, backupFile } = require('./json-store');

const NAME_PATTERN = /^[\p{L}\p{N} -]+$/u;

function lowestFreeNickname(accounts) {
  const taken = new Set(accounts.map((a) => a.nickname.toLowerCase()));
  for (let n = 1; n <= accounts.length + 1; n += 1) {
    const candidate = `User ${n}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return `User ${accounts.length + 1}`;
}

function validateNickname(nickname, accounts, ignoreId = null) {
  if (typeof nickname !== 'string') return 'bad-name';
  const trimmed = nickname.trim();
  if (trimmed.length < 1 || trimmed.length > 32) return 'bad-name';
  if (!NAME_PATTERN.test(trimmed)) return 'bad-name';
  const lower = trimmed.toLowerCase();
  if (accounts.some((a) => a.id !== ignoreId && a.nickname.toLowerCase() === lower)) return 'duplicate-name';
  return null;
}

function createAccountManager({ settingsDir, containersDir, backupsDir, logger, fsImpl = fs, now = () => new Date() }) {
  const accountsFile = path.join(settingsDir, 'accounts.json');
  const legacyProfilesFile = path.join(settingsDir, 'profiles.json');
  const quarantineFile = path.join(settingsDir, 'quarantine.json');
  let accounts = [];
  let quarantine = [];

  const save = () => {
    writeJsonAtomic(accountsFile, { schemaVersion: 1, accounts }, fsImpl);
  };

  const saveQuarantine = () => {
    if (quarantine.length > 0) writeJsonAtomic(quarantineFile, { schemaVersion: 1, records: quarantine }, fsImpl);
  };

  function isValidAccountRecord(a) {
    return Boolean(a && a.loginEvidence && a.containerId && typeof a.email === 'string' && a.email.includes('@'));
  }

  function load() {
    fsImpl.mkdirSync(containersDir, { recursive: true });
    const res = readJson(accountsFile, fsImpl);
    if (res.ok && Array.isArray(res.data.accounts)) {
      const valid = [];
      let quarantinedCount = 0;
      for (const a of res.data.accounts) {
        if (isValidAccountRecord(a)) valid.push(a);
        else if (a) {
          quarantine.push({ id: crypto.randomUUID(), originalRecord: a, reason: 'invalid-or-missing-email', movedAt: now().toISOString() });
          quarantinedCount += 1;
        }
      }
      accounts = valid;
      if (quarantinedCount > 0) {
        save();
        saveQuarantine();
      }
      logger.info('accounts.read', { count: accounts.length, quarantined: quarantinedCount }, 'ok');
      if (process.env.DESKHUB_TRACE === '1') {
        for (const a of accounts) {
          console.log('[DESKHUB_TRACE][a:storage]', JSON.stringify({ accountId: a.id, email: a.email, containerId: a.containerId }));
        }
      }
      return { events: [] };
    }

    // One-time migration from legacy profiles.json if present
    const legacy = readJson(legacyProfilesFile, fsImpl);
    if (legacy.ok && Array.isArray(legacy.data.profiles)) {
      try {
        backupFile(legacyProfilesFile, backupsDir, 'before-account-migration', now(), fsImpl);
      } catch (_) {}
      for (const p of legacy.data.profiles) {
        if (p && p.email && p.email.trim()) {
          accounts.push({
            id: crypto.randomUUID(),
            nickname: p.displayName || lowestFreeNickname(accounts),
            email: p.email.trim(),
            loginEvidence: 'google',
            containerId: p.folderName || crypto.randomUUID(),
            createdAt: p.createdAt || now().toISOString(),
            updatedAt: now().toISOString(),
          });
        } else if (p) {
          quarantine.push({ id: crypto.randomUUID(), originalRecord: p, reason: 'no-login-evidence', movedAt: now().toISOString() });
        }
      }
      save();
      saveQuarantine();
      logger.info('accounts.migrate', { migrated: accounts.length, quarantined: quarantine.length }, 'ok');
      return { events: [] };
    }

    accounts = [];
    save();
    return { events: [] };
  }

  function isValidEvidence(ev) {
    if (typeof ev === 'string') return Boolean(ev.trim());
    if (ev && typeof ev === 'object') {
      return Boolean(typeof ev.provider === 'string' && ev.provider.trim() && ev.emailVerified === true);
    }
    return false;
  }

  function normalizeEvidence(ev) {
    if (typeof ev === 'string') return { provider: ev.trim(), sub: null, emailVerified: true, method: 'legacy' };
    return {
      provider: String(ev.provider || 'google').trim(),
      sub: typeof ev.sub === 'string' ? ev.sub.trim() : null,
      emailVerified: Boolean(ev.emailVerified),
      method: typeof ev.method === 'string' ? ev.method : 'loopback',
      at: typeof ev.at === 'string' ? ev.at : now().toISOString(),
    };
  }

  // Single-writer rule (04.2.2.2, FB-03): refuses to create an account without loginEvidence AND a valid email.
  function createAccount({ email, nickname = '', loginEvidence, containerId = null }) {
    if (!isValidEvidence(loginEvidence)) {
      return { ok: false, errorCode: 'E-APP-002', reason: 'missing-login-evidence' };
    }
    if (!email || typeof email !== 'string' || !email.trim().includes('@')) {
      return { ok: false, errorCode: 'E-APP-002', reason: 'missing-email' };
    }
    const cleanEmail = email.trim();
    const normEvidence = normalizeEvidence(loginEvidence);

    const existing = accounts.find((a) => {
      if (a.email && a.email.toLowerCase() === cleanEmail.toLowerCase()) return true;
      if (normEvidence.sub && a.loginEvidence && typeof a.loginEvidence === 'object' && a.loginEvidence.sub === normEvidence.sub) {
        return true;
      }
      return false;
    });
    if (existing) {
      return {
        ok: false,
        errorCode: 'E-APP-002',
        reason: 'duplicate',
        existingAccount: { ...existing },
      };
    }

    let chosenName = nickname && nickname.trim() ? nickname.trim() : lowestFreeNickname(accounts);
    if (validateNickname(chosenName, accounts)) {
      if (nickname && nickname.trim()) {
        // Fall back to lowest free User N only when auto-suggested nickname collides; still reject explicit invalid names if caller expects validation
        const fallback = lowestFreeNickname(accounts);
        if (normEvidence.method !== 'legacy') {
          chosenName = fallback;
        } else {
          const problem = validateNickname(chosenName, accounts);
          return { ok: false, errorCode: 'E-APP-002', reason: problem };
        }
      } else {
        const problem = validateNickname(chosenName, accounts);
        if (problem) return { ok: false, errorCode: 'E-APP-002', reason: problem };
      }
    }

    const stamp = now().toISOString();
    const account = {
      id: crypto.randomUUID(),
      nickname: chosenName,
      email: cleanEmail,
      loginEvidence: typeof loginEvidence === 'string' ? loginEvidence.trim() : normEvidence,
      containerId: containerId || `c_${crypto.randomBytes(8).toString('hex')}`,
      createdAt: stamp,
      updatedAt: stamp,
    };
    accounts.push(account);
    save();
    logger.info('account.create', { containerId: account.containerId, provider: normEvidence.provider, method: normEvidence.method }, 'ok');
    return { ok: true, data: { ...account } };
  }

  function renameAccount(id, nickname) {
    const account = accounts.find((a) => a.id === id);
    if (!account) return { ok: false, errorCode: 'E-APP-002', reason: 'unknown-account' };
    const problem = validateNickname(nickname, accounts, id);
    if (problem) return { ok: false, errorCode: 'E-APP-002', reason: problem };
    account.nickname = nickname.trim();
    account.updatedAt = now().toISOString();
    save();
    logger.info('account.rename', { containerId: account.containerId }, 'ok');
    return { ok: true, data: { ...account } };
  }

  function removeAccount(id) {
    const account = accounts.find((a) => a.id === id);
    if (!account) return { ok: false, errorCode: 'E-APP-002', reason: 'unknown-account' };
    const folder = path.join(containersDir, account.containerId);
    try {
      fsImpl.rmSync(folder, { recursive: true, force: true });
    } catch (_) {}
    accounts = accounts.filter((a) => a.id !== id);
    save();
    logger.info('account.delete', { containerId: account.containerId }, 'ok');
    return { ok: true, data: { containerId: account.containerId } };
  }

  return {
    load,
    list: () => accounts.map((a) => ({ ...a })),
    get: (id) => accounts.find((a) => a.id === id) || null,
    getQuarantine: () => quarantine.map((q) => ({ ...q })),
    createAccount,
    renameAccount,
    removeAccount,
    containerFolderOf: (id) => {
      const a = accounts.find((item) => item.id === id);
      return a ? path.join(containersDir, a.containerId) : null;
    },
    lowestFreeNickname: () => lowestFreeNickname(accounts),
  };
}

module.exports = { createAccountManager, lowestFreeNickname, validateNickname };
