// AES-256-GCM authenticated encryption envelope with OS-protected data key (spec 14 §4, §6).
// Envelope shape: { v: 1, alg: "A256GCM", iv: base64, tag: base64, ct: base64 }.
// Uses Node's built-in crypto module and Electron safeStorage (DPAPI on Windows).
// Fails closed if safeStorage encryption is unavailable — never falls back to plaintext.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { readJson, writeJsonAtomic } = require('./json-store');

const ALG = 'A256GCM';
const NODE_ALG = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const ENVELOPE_VERSION = 1;

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function timingSafeEqualString(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function encryptWithKey(keyBuf, plaintextStr) {
  if (!Buffer.isBuffer(keyBuf) || keyBuf.length !== KEY_BYTES) {
    throw new Error('Invalid AES-256 key length');
  }
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(NODE_ALG, keyBuf, iv, { authTagLength: TAG_BYTES });
  const ct = Buffer.concat([cipher.update(String(plaintextStr), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: ENVELOPE_VERSION,
    alg: ALG,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ct: ct.toString('base64'),
  };
}

function decryptWithKey(keyBuf, envelope) {
  if (!Buffer.isBuffer(keyBuf) || keyBuf.length !== KEY_BYTES) {
    throw new Error('Invalid AES-256 key length');
  }
  if (!envelope || typeof envelope !== 'object') {
    throw new Error('Invalid envelope');
  }
  if (envelope.v !== ENVELOPE_VERSION || envelope.alg !== ALG) {
    throw new Error('Unsupported envelope version or algorithm');
  }
  if (typeof envelope.iv !== 'string' || typeof envelope.tag !== 'string' || typeof envelope.ct !== 'string') {
    throw new Error('Malformed envelope fields');
  }
  const iv = Buffer.from(envelope.iv, 'base64');
  const tag = Buffer.from(envelope.tag, 'base64');
  const ct = Buffer.from(envelope.ct, 'base64');
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
    throw new Error('Invalid IV or tag length');
  }
  const decipher = crypto.createDecipheriv(NODE_ALG, keyBuf, iv, { authTagLength: TAG_BYTES });
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(ct), decipher.final()]);
  return plain.toString('utf8');
}

function createProtectedKeyStore({ keyFilePath, safeStorage, fsImpl = fs }) {
  function ensureAvailable() {
    return Boolean(safeStorage && typeof safeStorage.isEncryptionAvailable === 'function' && safeStorage.isEncryptionAvailable());
  }

  function getOrCreateKey() {
    if (!ensureAvailable()) {
      return { ok: false, errorCode: 'E-SEC-UNAVAILABLE' };
    }
    const existing = readJson(keyFilePath, fsImpl);
    if (existing.ok && existing.data && typeof existing.data.wrappedKey === 'string') {
      try {
        const wrapped = Buffer.from(existing.data.wrappedKey, 'base64');
        const hexKey = safeStorage.decryptString(wrapped);
        const keyBuf = Buffer.from(hexKey, 'hex');
        if (keyBuf.length === KEY_BYTES) {
          return { ok: true, key: keyBuf };
        }
      } catch {
        return { ok: false, errorCode: 'E-SEC-KEY-UNREADABLE' };
      }
    }
    const freshKey = crypto.randomBytes(KEY_BYTES);
    const wrapped = safeStorage.encryptString(freshKey.toString('hex'));
    fsImpl.mkdirSync(path.dirname(keyFilePath), { recursive: true });
    writeJsonAtomic(keyFilePath, { v: ENVELOPE_VERSION, wrappedKey: wrapped.toString('base64') }, fsImpl);
    return { ok: true, key: freshKey };
  }

  function readExistingKey() {
    if (!ensureAvailable()) {
      return { ok: false, errorCode: 'E-SEC-UNAVAILABLE' };
    }
    const existing = readJson(keyFilePath, fsImpl);
    if (!existing.ok || !existing.data || typeof existing.data.wrappedKey !== 'string') {
      return { ok: false, errorCode: 'E-SEC-KEY-MISSING' };
    }
    try {
      const wrapped = Buffer.from(existing.data.wrappedKey, 'base64');
      const hexKey = safeStorage.decryptString(wrapped);
      const keyBuf = Buffer.from(hexKey, 'hex');
      if (keyBuf.length !== KEY_BYTES) return { ok: false, errorCode: 'E-SEC-KEY-INVALID' };
      return { ok: true, key: keyBuf };
    } catch {
      return { ok: false, errorCode: 'E-SEC-KEY-UNREADABLE' };
    }
  }

  return {
    isAvailable: ensureAvailable,
    getOrCreateKey,
    readExistingKey,
    encryptJson(obj) {
      const keyRes = getOrCreateKey();
      if (!keyRes.ok) return keyRes;
      try {
        return { ok: true, envelope: encryptWithKey(keyRes.key, JSON.stringify(obj)) };
      } catch {
        return { ok: false, errorCode: 'E-SEC-ENCRYPT-FAILED' };
      }
    },
    decryptJson(envelope) {
      const keyRes = readExistingKey();
      if (!keyRes.ok) return keyRes;
      try {
        const str = decryptWithKey(keyRes.key, envelope);
        return { ok: true, data: JSON.parse(str) };
      } catch {
        return { ok: false, errorCode: 'E-SEC-DECRYPT-FAILED' };
      }
    },
  };
}

module.exports = {
  ALG,
  ENVELOPE_VERSION,
  KEY_BYTES,
  IV_BYTES,
  TAG_BYTES,
  sha256Hex,
  timingSafeEqualString,
  encryptWithKey,
  decryptWithKey,
  createProtectedKeyStore,
};
