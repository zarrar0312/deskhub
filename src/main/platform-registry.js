// The list of platforms Deskhub can open (Box 1 file 06): default entries,
// validation, and loading of platforms.json. Nothing else hard-codes a platform.

const fs = require('fs');
const path = require('path');
const { FILES } = require('../shared/constants');
const { readJson, writeJsonAtomic, backupFile } = require('./json-store');

// Official addresses only (Box 1 6.2.1). Starting values, to be re-verified (6.2.2).
// authHosts hold only the identity providers a sign-in flow may need; kept minimal.
const GOOGLE_SIGN_IN = ['accounts.google.com', 'accounts.youtube.com', 'gds.google.com', 'myaccount.google.com'];
const APPLE_SIGN_IN = ['appleid.apple.com'];
const MICROSOFT_SIGN_IN = ['login.microsoftonline.com', 'login.live.com'];

const DEFAULT_PLATFORMS = [
  entry(1, 'chatgpt', 'ChatGPT', 'C', 'https://chatgpt.com/', ['chatgpt.com', 'openai.com'], [...GOOGLE_SIGN_IN, ...APPLE_SIGN_IN, ...MICROSOFT_SIGN_IN], 'https://chatgpt.com/', true),
  entry(2, 'claude', 'Claude', 'C', 'https://claude.ai/', ['claude.ai', 'anthropic.com'], [...GOOGLE_SIGN_IN], 'https://claude.ai/', true),
  entry(3, 'gemini', 'Gemini', 'G', 'https://gemini.google.com/', ['gemini.google.com', 'google.com'], [...GOOGLE_SIGN_IN], 'https://gemini.google.com/', true),
  entry(4, 'deepseek', 'DeepSeek', 'D', 'https://chat.deepseek.com/', ['deepseek.com'], [...GOOGLE_SIGN_IN], 'https://www.deepseek.com/', true),
  entry(5, 'grok', 'Grok', 'G', 'https://grok.com/', ['grok.com', 'x.ai'], [...GOOGLE_SIGN_IN, ...APPLE_SIGN_IN], 'https://grok.com/', true),
  entry(6, 'perplexity', 'Perplexity', 'P', 'https://www.perplexity.ai/', ['perplexity.ai'], [...GOOGLE_SIGN_IN, ...APPLE_SIGN_IN], 'https://www.perplexity.ai/', true),
  entry(7, 'kimi', 'Kimi', 'K', 'https://www.kimi.com/', ['kimi.com', 'moonshot.cn'], [...GOOGLE_SIGN_IN], 'https://www.kimi.com/', true),
  entry(8, 'lechat', 'Le Chat', 'L', 'https://chat.mistral.ai/', ['mistral.ai'], [...GOOGLE_SIGN_IN], 'https://mistral.ai/', false),
  entry(9, 'copilot', 'Microsoft Copilot', 'M', 'https://copilot.microsoft.com/', ['copilot.microsoft.com', 'microsoft.com'], [...MICROSOFT_SIGN_IN], 'https://copilot.microsoft.com/', false),
  entry(10, 'metaai', 'Meta AI', 'M', 'https://www.meta.ai/', ['meta.ai'], [], 'https://www.meta.ai/', false),
];

function entry(order, id, name, monogram, startUrl, allowedHosts, authHosts, officialSite, enabled) {
  return {
    id,
    name,
    monogram,
    startUrl,
    allowedHosts,
    authHosts,
    enabled,
    order,
    officialSite,
    notes: 'Starting value. Not yet re-verified against the platform owner. Sign-in inside Deskhub is untested.',
  };
}

function isHostName(value) {
  return typeof value === 'string' && /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(value);
}

// Returns an error text or null when the entry is acceptable (Box 1 6.2.5).
function validateEntry(candidate, seenIds) {
  if (!candidate || typeof candidate !== 'object') return 'entry is not an object';
  if (typeof candidate.id !== 'string' || !/^[a-z0-9-]+$/.test(candidate.id)) return 'bad id';
  if (seenIds.has(candidate.id)) return 'duplicate id';
  if (typeof candidate.name !== 'string' || candidate.name.length === 0) return 'bad name';
  if (typeof candidate.monogram !== 'string' || !/^[A-Z]$/.test(candidate.monogram)) return 'bad monogram';
  let start;
  try {
    start = new URL(candidate.startUrl);
  } catch (error) {
    return 'bad startUrl';
  }
  if (start.protocol !== 'https:') return 'startUrl is not https';
  if (!Array.isArray(candidate.allowedHosts) || candidate.allowedHosts.length === 0) return 'allowedHosts is empty';
  if (!candidate.allowedHosts.every(isHostName)) return 'bad allowedHosts';
  if (!Array.isArray(candidate.authHosts) || !candidate.authHosts.every(isHostName)) return 'bad authHosts';
  const startHost = start.hostname.toLowerCase();
  const inside = candidate.allowedHosts.some((host) => startHost === host || startHost.endsWith(`.${host}`));
  if (!inside) return 'startUrl host is not in allowedHosts';
  if (typeof candidate.enabled !== 'boolean') return 'bad enabled';
  if (!Number.isInteger(candidate.order)) return 'bad order';
  return null;
}

function validateRegistry(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.platforms) || data.platforms.length === 0) {
    return { ok: false, problems: ['platforms list missing or empty'] };
  }
  const seenIds = new Set();
  const problems = [];
  for (const candidate of data.platforms) {
    const problem = validateEntry(candidate, seenIds);
    if (problem) problems.push(`${candidate && candidate.id}: ${problem}`);
    else seenIds.add(candidate.id);
  }
  return { ok: problems.length === 0, problems };
}

function defaultRegistryFile() {
  return { schemaVersion: 1, platforms: JSON.parse(JSON.stringify(DEFAULT_PLATFORMS)) };
}

function createPlatformRegistry({ settingsDir, backupsDir, logger, fsImpl = fs, now = () => new Date() }) {
  const filePath = path.join(settingsDir, FILES.platforms);
  let platforms = [];

  function restoreDefaults(reason) {
    try {
      if (fsImpl.existsSync(filePath)) backupFile(filePath, backupsDir, 'before-repair', now(), fsImpl);
    } catch (error) {
      logger.warn('platforms.backup', { reason: error.code || 'unknown' }, 'failed');
    }
    const fresh = defaultRegistryFile();
    try {
      writeJsonAtomic(filePath, fresh, fsImpl);
    } catch (error) {
      logger.error('platforms.write', { code: 'E-DISK-001' }, 'failed');
    }
    platforms = fresh.platforms;
    logger.warn('platforms.repair', { code: 'E-DATA-004', reason }, 'standard list restored');
  }

  // Returns the banner codes to show.
  function load() {
    const result = readJson(filePath, fsImpl);
    if (!result.ok && result.reason === 'missing') {
      const fresh = defaultRegistryFile();
      try {
        writeJsonAtomic(filePath, fresh, fsImpl);
      } catch (error) {
        logger.error('platforms.write', { code: 'E-DISK-001' }, 'failed');
      }
      platforms = fresh.platforms;
      logger.info('platforms.read', {}, 'created defaults');
      return [];
    }
    if (!result.ok) {
      restoreDefaults(result.reason);
      return ['E-DATA-004'];
    }
    const check = validateRegistry(result.data);
    if (!check.ok) {
      logger.error('platforms.validate', { code: 'E-DATA-004', problems: check.problems.length }, 'rejected');
      restoreDefaults('invalid-entries');
      return ['E-DATA-004'];
    }
    platforms = result.data.platforms.slice().sort((a, b) => a.order - b.order);
    logger.info('platforms.read', { count: platforms.length }, 'ok');
    return [];
  }

  function addCustom(rawUrl, nickname) {
    let url;
    try {
      const trimmed = String(rawUrl || '').trim();
      if (!trimmed || trimmed.length > 2048) return { ok: false, reason: 'bad-url' };
      const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
      url = new URL(withScheme);
    } catch (_) {
      return { ok: false, reason: 'bad-url' };
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return { ok: false, reason: 'bad-scheme' };
    const host = url.hostname.toLowerCase();
    const isPrivate = host === 'localhost' || /^127\.|^10\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\./.test(host);
    if (isPrivate) return { ok: false, reason: 'private-host' };
    if (platforms.some((p) => { try { return new URL(p.startUrl).origin === url.origin; } catch (_) { return false; } })) {
      return { ok: false, reason: 'duplicate' };
    }
    const cleanName = (nickname && String(nickname).trim()) || host.replace(/^www\./, '');
    const id = `custom-${Date.now().toString(36)}`;
    const nextOrder = platforms.reduce((m, p) => Math.max(m, p.order || 0), 0) + 1;
    const rawFirst = cleanName.charAt(0).toUpperCase();
    const safeMonogram = /^[A-Z]$/.test(rawFirst) ? rawFirst : 'W';
    const item = entry(nextOrder, id, cleanName, safeMonogram, url.toString(), [host], [], url.origin, true);
    platforms.push(item);
    try {
      writeJsonAtomic(filePath, { schemaVersion: 1, platforms }, fsImpl);
    } catch (_) {}
    return { ok: true, data: item };
  }

  function renameById(id, rawName) {
    const target = platforms.find((p) => p.id === id);
    const clean = String(rawName || '').trim().slice(0, 48);
    if (!target || !clean) return { ok: false };
    target.name = clean;
    const rawFirst = clean.charAt(0).toUpperCase();
    if (/^[A-Z]$/.test(rawFirst)) target.monogram = rawFirst;
    try {
      writeJsonAtomic(filePath, { schemaVersion: 1, platforms }, fsImpl);
    } catch (_) {}
    return { ok: true, data: { ...target } };
  }

  function removeById(id) {
    const idx = platforms.findIndex((p) => p.id === id);
    if (idx === -1) return { ok: false };
    const [removed] = platforms.splice(idx, 1);
    try {
      writeJsonAtomic(filePath, { schemaVersion: 1, platforms }, fsImpl);
    } catch (_) {}
    return { ok: true, removed, isCustom: String(id).startsWith('custom-') };
  }

  function restoreEntry(saved) {
    if (!saved || typeof saved.id !== 'string') return { ok: false };
    if (platforms.some((p) => p.id === saved.id)) return { ok: true, data: saved };
    platforms.push(saved);
    platforms.sort((a, b) => (a.order || 0) - (b.order || 0));
    try {
      writeJsonAtomic(filePath, { schemaVersion: 1, platforms }, fsImpl);
    } catch (_) {}
    return { ok: true, data: saved };
  }

  return {
    load,
    list: () => platforms.filter((item) => item.enabled).map(({ notes, ...publicFields }) => publicFields),
    get: (id) => platforms.find((item) => item.id === id) || null,
    addCustom,
    renameById,
    removeById,
    restoreEntry,
  };
}

module.exports = { createPlatformRegistry, validateRegistry, validateEntry, DEFAULT_PLATFORMS, defaultRegistryFile };
