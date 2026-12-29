// Encrypted multi-account SessionVault (spec 14 §4, §6 & spec 16 §4).
// Stores { userId, email, displayName, avatarPath, session: { access_token, refresh_token, expires_at } }
// inside an AES-256-GCM envelope whose data key is protected by Electron safeStorage.
// Never leaks tokens to the renderer or logs; masks emails as a***@domain.com.

const fs = require('fs');
const path = require('path');
const { readJson, writeJsonAtomic } = require('./json-store');
const { createProtectedKeyStore } = require('./crypto-envelope');

const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB (spec 14 §7)

function maskEmail(email) {
  const s = String(email || '').trim();
  const at = s.indexOf('@');
  if (at <= 0) return '***';
  return `${s.charAt(0)}***${s.slice(at)}`;
}

function detectImageMagic(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

function readAvatarAsDataUrl(avatarPath, fsImpl = fs) {
  if (!avatarPath || typeof avatarPath !== 'string') return null;
  try {
    if (!fsImpl.existsSync(avatarPath)) return null;
    const buf = fsImpl.readFileSync(avatarPath);
    return `data:image/png;base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

function createSessionVault({ settingsDir, userDataDir, safeStorage, logger, fsImpl = fs }) {
  const vaultPath = path.join(settingsDir, 'session-vault.enc.json');
  const keyFilePath = path.join(settingsDir, 'session-vault.key.json');
  const avatarsDir = path.join(userDataDir || settingsDir, 'avatars');
  const keyStore = createProtectedKeyStore({ keyFilePath, safeStorage, fsImpl });

  let state = { activeUserId: null, entries: {} };
  let unavailable = false;

  function load() {
    if (!keyStore.isAvailable()) {
      unavailable = true;
      if (logger) logger.warn('vault.load', { reason: 'safeStorage-unavailable' }, 'encryption unavailable; failing closed');
      return { ok: false, errorCode: 'E-SEC-UNAVAILABLE' };
    }
    unavailable = false;
    const raw = readJson(vaultPath, fsImpl);
    if (!raw.ok) {
      state = { activeUserId: null, entries: {} };
      return { ok: true, empty: true };
    }
    const dec = keyStore.decryptJson(raw.data);
    if (!dec.ok || !dec.data || typeof dec.data !== 'object') {
      if (logger) logger.warn('vault.decrypt', { code: dec.errorCode }, 'vault unreadable or tampered');
      state = { activeUserId: null, entries: {} };
      return { ok: false, errorCode: dec.errorCode || 'E-SEC-DECRYPT-FAILED' };
    }
    const entries = dec.data.entries && typeof dec.data.entries === 'object' ? dec.data.entries : {};
    const activeUserId = typeof dec.data.activeUserId === 'string' && entries[dec.data.activeUserId]
      ? dec.data.activeUserId
      : (Object.keys(entries)[0] || null);
    state = { activeUserId, entries };
    return { ok: true };
  }

  function persist() {
    if (!keyStore.isAvailable()) {
      unavailable = true;
      return { ok: false, errorCode: 'E-SEC-UNAVAILABLE' };
    }
    const enc = keyStore.encryptJson(state);
    if (!enc.ok) return enc;
    try {
      fsImpl.mkdirSync(path.dirname(vaultPath), { recursive: true });
      writeJsonAtomic(vaultPath, enc.envelope, fsImpl);
      return { ok: true };
    } catch {
      return { ok: false, errorCode: 'E-DISK-001' };
    }
  }

  function upsertSession({ userId, email, displayName, avatarPath = null, session = null, needsReauth = false, makeActive = true }) {
    if (!userId || typeof userId !== 'string') return { ok: false, errorCode: 'E-APP-002' };
    const existing = state.entries[userId];
    const nextEntry = {
      userId,
      email: typeof email === 'string' ? email : (existing ? existing.email : ''),
      displayName: typeof displayName === 'string' && displayName.trim()
        ? displayName.trim()
        : (existing ? existing.displayName : String(email || '').split('@')[0] || 'Account'),
      avatarPath: avatarPath !== null ? avatarPath : (existing ? existing.avatarPath : null),
      needsReauth: Boolean(needsReauth),
      session: session && session.access_token && session.refresh_token
        ? {
          access_token: String(session.access_token),
          refresh_token: String(session.refresh_token),
          expires_at: session.expires_at ?? null,
        }
        : (existing ? existing.session : null),
    };
    state.entries[userId] = nextEntry;
    if (makeActive || !state.activeUserId) state.activeUserId = userId;
    const saved = persist();
    if (logger && saved.ok) {
      logger.info('vault.upsert', { email: maskEmail(nextEntry.email) }, 'ok');
    }
    return saved;
  }

  function getEntryWithSession(userId) {
    const e = state.entries[userId];
    if (!e) return null;
    return {
      ...e,
      session: e.session ? { ...e.session } : null,
    };
  }

  function setActive(userId) {
    if (!state.entries[userId]) return { ok: false, errorCode: 'E-APP-002' };
    state.activeUserId = userId;
    return persist();
  }

  function markNeedsReauth(userId, value = true) {
    const entry = state.entries[userId];
    if (!entry) return { ok: false, errorCode: 'E-APP-002' };
    entry.needsReauth = Boolean(value);
    return persist();
  }

  function remove(userId) {
    if (!state.entries[userId]) return { ok: true, nextActiveUserId: state.activeUserId };
    delete state.entries[userId];
    const remaining = Object.keys(state.entries);
    if (state.activeUserId === userId) {
      state.activeUserId = remaining[0] || null;
    }
    const saved = persist();
    return { ok: saved.ok, errorCode: saved.errorCode, nextActiveUserId: state.activeUserId };
  }

  function saveAvatar(userId, filePath, nativeImage) {
    if (!state.entries[userId]) return { ok: false, reason: 'No active account.' };
    if (!filePath || typeof filePath !== 'string') return { ok: false, reason: 'No file selected.' };
    let stat;
    try {
      stat = fsImpl.statSync(filePath);
    } catch {
      return { ok: false, reason: 'Could not read that file.' };
    }
    if (!stat.isFile() || stat.size === 0) {
      return { ok: false, reason: 'Selected file is empty.' };
    }
    if (stat.size > MAX_AVATAR_BYTES) {
      return { ok: false, reason: 'Image must be 5 MB or smaller.' };
    }
    let buf;
    try {
      buf = fsImpl.readFileSync(filePath);
    } catch {
      return { ok: false, reason: 'Could not read that file.' };
    }
    if (!detectImageMagic(buf)) {
      return { ok: false, reason: 'Unsupported image format. Choose a PNG, JPG, or WebP file.' };
    }
    const img = nativeImage.createFromBuffer(buf);
    if (!img || img.isEmpty()) {
      return { ok: false, reason: 'Could not decode that image.' };
    }
    const { width, height } = img.getSize();
    if (!width || !height) {
      return { ok: false, reason: 'Could not determine image dimensions.' };
    }
    const side = Math.min(width, height);
    const x = Math.floor((width - side) / 2);
    const y = Math.floor((height - side) / 2);
    const cropped = img.crop({ x, y, width: side, height: side });
    const resized = cropped.resize({ width: 256, height: 256, quality: 'best' });
    const pngBuf = resized.toPNG();

    fsImpl.mkdirSync(avatarsDir, { recursive: true });
    const safeId = userId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const outPath = path.join(avatarsDir, `${safeId}.png`);
    fsImpl.writeFileSync(outPath, pngBuf);

    state.entries[userId].avatarPath = outPath;
    persist();
    return {
      ok: true,
      avatarPath: outPath,
      avatarUrl: `data:image/png;base64,${pngBuf.toString('base64')}`,
    };
  }

  // Strictly strips access_token / refresh_token before returning to renderer.
  function listPublicAccounts() {
    return Object.values(state.entries).map((entry) => ({
      id: entry.userId,
      email: entry.email,
      displayName: entry.displayName,
      avatarUrl: readAvatarAsDataUrl(entry.avatarPath, fsImpl),
      needsReauth: Boolean(entry.needsReauth),
      current: entry.userId === state.activeUserId,
    }));
  }

  return {
    load,
    isUnavailable: () => unavailable,
    upsertSession,
    getEntryWithSession,
    setActive,
    markNeedsReauth,
    remove,
    saveAvatar,
    listPublicAccounts,
    getActiveUserId: () => state.activeUserId,
    vaultPath,
    avatarsDir,
  };
}

module.exports = {
  MAX_AVATAR_BYTES,
  maskEmail,
  detectImageMagic,
  readAvatarAsDataUrl,
  createSessionVault,
};
