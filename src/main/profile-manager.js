// Profiles (Box 1 file 03): create, rename, delete, list, select, and keep
// profiles.json and each profile-info.json correct. It does not touch sessions;
// the session manager does that.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { LIMITS, FILES, FOLDERS } = require('../shared/constants');
const { readJson, writeJsonAtomic, backupFile } = require('./json-store');
const { ensureProfileFolder } = require('./app-paths');

const NAME_PATTERN = /^[\p{L}\p{N} -]+$/u;

function generateId(randomBytes = crypto.randomBytes) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = randomBytes(8);
  let id = 'p_';
  for (let index = 0; index < 8; index += 1) id += alphabet[bytes[index] % alphabet.length];
  return id;
}

function makeSlug(name) {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
}

function validateName(name, existingProfiles, ignoreId) {
  if (typeof name !== 'string') return 'bad-name';
  const trimmed = name.trim();
  if (trimmed.length < LIMITS.profileNameMin || trimmed.length > LIMITS.profileNameMax) return 'bad-name';
  if (!NAME_PATTERN.test(trimmed)) return 'bad-name';
  const lower = trimmed.toLowerCase();
  if (existingProfiles.some((profile) => profile.id !== ignoreId && profile.displayName.toLowerCase() === lower)) return 'duplicate-name';
  return null;
}

function createProfileManager({ settingsDir, profilesDir, backupsDir, logger, fsImpl = fs, now = () => new Date(), randomBytes = crypto.randomBytes }) {
  const filePath = path.join(settingsDir, FILES.profiles);
  let state = { schemaVersion: 1, nextNumber: 1, profiles: [] };

  const isoNow = () => now().toISOString();
  const folderOf = (profile) => path.join(profilesDir, profile.folderName);
  const infoPathOf = (profile) => path.join(folderOf(profile), FILES.profileInfo);

  function save() {
    try {
      writeJsonAtomic(filePath, state, fsImpl);
      return { ok: true };
    } catch (error) {
      logger.error('profile.save', { code: 'E-DISK-001' }, 'failed');
      return { ok: false, errorCode: 'E-DISK-001' };
    }
  }

  function writeInfo(profile, extra = {}) {
    const existing = readJson(infoPathOf(profile), fsImpl);
    const previous = existing.ok ? existing.data : {};
    const info = {
      schemaVersion: 1,
      ...previous,
      id: profile.id,
      displayName: profile.displayName,
      createdAt: profile.createdAt,
      lastUsedAt: profile.lastUsedAt,
      openPlatforms: previous.openPlatforms || [],
      zoomLevels: previous.zoomLevels || {},
      ...extra,
    };
    try {
      ensureProfileFolder(folderOf(profile), fsImpl);
      writeJsonAtomic(infoPathOf(profile), info, fsImpl);
    } catch (error) {
      logger.error('profile.info-write', { profile: profile.folderName, code: 'E-DISK-001' }, 'failed');
    }
    return info;
  }

  function buildProfile(displayName) {
    const number = state.nextNumber;
    state.nextNumber += 1;
    const slug = makeSlug(displayName);
    const taken = (name) => state.profiles.some((profile) => profile.folderName === name) || fsImpl.existsSync(path.join(profilesDir, name));
    let folderName = slug ? `profile-${number}-${slug}` : `profile-${number}`;
    if (taken(folderName)) folderName = `profile-${number}`;
    const stamp = isoNow();
    return {
      id: generateId(randomBytes),
      displayName,
      initial: displayName.charAt(0).toUpperCase(),
      folderName,
      createdAt: stamp,
      lastUsedAt: stamp,
    };
  }

  function createFirstProfile() {
    const profile = buildProfile('Me');
    state.profiles.push(profile);
    writeInfo(profile);
    save();
    logger.info('profile.create', { profile: profile.folderName }, 'ok');
    return profile;
  }

  // Rebuilds the list from the profile-info.json files that still exist (a "safe copy").
  function rebuildFromFolders() {
    const rebuilt = [];
    let names = [];
    try {
      names = fsImpl.readdirSync(profilesDir);
    } catch (error) {
      names = [];
    }
    for (const name of names) {
      const info = readJson(path.join(profilesDir, name, FILES.profileInfo), fsImpl);
      if (!info.ok || typeof info.data.id !== 'string' || typeof info.data.displayName !== 'string') continue;
      rebuilt.push({
        id: info.data.id,
        displayName: info.data.displayName,
        initial: info.data.displayName.charAt(0).toUpperCase(),
        folderName: name,
        createdAt: info.data.createdAt || isoNow(),
        lastUsedAt: info.data.lastUsedAt || isoNow(),
      });
    }
    return rebuilt;
  }

  function isValidFile(data) {
    return data && Array.isArray(data.profiles) && data.profiles.length > 0 && data.profiles.length <= LIMITS.maxProfiles &&
      data.profiles.every((profile) => profile && /^p_[a-z0-9]{8}$/.test(profile.id) && typeof profile.displayName === 'string' &&
        typeof profile.folderName === 'string' && /^profile-[a-z0-9-]+$/.test(profile.folderName));
  }

  // Returns { newer, events }.
  function load() {
    const events = [];
    fsImpl.mkdirSync(profilesDir, { recursive: true });
    const result = readJson(filePath, fsImpl);
    if (!result.ok && result.reason === 'missing') {
      createFirstProfile();
      return { newer: false, events };
    }
    if (result.ok && Number.isInteger(result.data.schemaVersion) && result.data.schemaVersion > 1) {
      logger.error('profiles.read', { code: 'E-DATA-003' }, 'newer schema, not opened');
      return { newer: true, events };
    }
    if (!result.ok || !isValidFile(result.data)) {
      try {
        if (fsImpl.existsSync(filePath)) backupFile(filePath, backupsDir, 'before-repair', now(), fsImpl);
      } catch (error) {
        logger.warn('profiles.backup', {}, 'failed');
      }
      const rebuilt = rebuildFromFolders();
      state = { schemaVersion: 1, nextNumber: 1, profiles: rebuilt.slice(0, LIMITS.maxProfiles) };
      const highest = state.profiles.reduce((max, profile) => Math.max(max, Number((/^profile-(\d+)/.exec(profile.folderName) || [0, 0])[1])), 0);
      state.nextNumber = highest + 1;
      if (state.profiles.length === 0) createFirstProfile();
      else save();
      events.push('E-DATA-002');
      logger.warn('profiles.repair', { code: 'E-DATA-002', recovered: state.profiles.length }, 'repaired');
      return { newer: false, events };
    }
    state = { nextNumber: 1, ...result.data, schemaVersion: 1 };
    const highest = state.profiles.reduce((max, profile) => Math.max(max, Number((/^profile-(\d+)/.exec(profile.folderName) || [0, 0])[1])), 0);
    state.nextNumber = Math.max(state.nextNumber, highest + 1);
    for (const profile of state.profiles) {
      const info = readJson(infoPathOf(profile), fsImpl);
      if (!info.ok) {
        writeInfo(profile);
        events.push('E-DATA-002');
        logger.warn('profile.info-repair', { code: 'E-DATA-002', profile: profile.folderName }, 'recreated');
      }
    }
    logger.info('profiles.read', { count: state.profiles.length }, 'ok');
    return { newer: false, events };
  }

  const list = () => state.profiles.map((profile) => ({ ...profile }));
  const get = (id) => state.profiles.find((profile) => profile.id === id) || null;

  function create(name, email = '') {
    if (state.profiles.length >= LIMITS.maxProfiles) return { ok: false, errorCode: 'E-APP-002', reason: 'max-profiles' };
    const finalName = name && String(name).trim() ? String(name).trim() : `User ${state.nextNumber}`;
    const problem = validateName(finalName, state.profiles);
    if (problem) return { ok: false, errorCode: 'E-APP-002', reason: problem };
    const profile = buildProfile(finalName);
    profile.email = typeof email === 'string' ? email.trim() : '';
    state.profiles.push(profile);
    writeInfo(profile);
    const saved = save();
    logger.info('profile.create', { profile: profile.folderName }, saved.ok ? 'ok' : 'not saved');
    return { ok: true, data: { ...profile } };
  }

  function rename(id, name) {
    const profile = get(id);
    if (!profile) return { ok: false, errorCode: 'E-APP-002', reason: 'unknown-profile' };
    const problem = validateName(name, state.profiles, id);
    if (problem) return { ok: false, errorCode: 'E-APP-002', reason: problem };
    profile.displayName = name.trim();
    profile.initial = profile.displayName.charAt(0).toUpperCase();
    writeInfo(profile);
    save();
    logger.info('profile.rename', { profile: profile.folderName }, 'ok');
    return { ok: true, data: { ...profile } };
  }

  // The caller must already have closed the profile's views and cleared its session.
  function remove(id) {
    const profile = get(id);
    if (!profile) return { ok: false, errorCode: 'E-APP-002', reason: 'unknown-profile' };
    if (state.profiles.length <= LIMITS.minProfiles) return { ok: false, errorCode: 'E-APP-002', reason: 'last-profile' };
    try {
      fsImpl.rmSync(folderOf(profile), { recursive: true, force: true });
    } catch (error) {
      logger.error('profile.delete', { profile: profile.folderName, reason: error.code || 'unknown' }, 'folder not removed');
    }
    state.profiles = state.profiles.filter((item) => item.id !== id);
    save();
    logger.info('profile.delete', { profile: profile.folderName }, 'ok');
    const mostRecent = state.profiles.slice().sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt))[0];
    return { ok: true, data: { nextProfileId: mostRecent.id } };
  }

  function select(id) {
    const profile = get(id);
    if (!profile) return { ok: false, errorCode: 'E-APP-002', reason: 'unknown-profile' };
    profile.lastUsedAt = isoNow();
    ensureProfileFolder(folderOf(profile), fsImpl);
    writeInfo(profile);
    save();
    logger.info('profile.select', { profile: profile.folderName }, 'ok');
    return { ok: true, data: { ...profile } };
  }

  function readInfo(id) {
    const profile = get(id);
    if (!profile) return null;
    const info = readJson(infoPathOf(profile), fsImpl);
    return info.ok ? info.data : writeInfo(profile);
  }

  function updateInfo(id, patch) {
    const profile = get(id);
    if (!profile) return;
    writeInfo(profile, patch);
  }

  const sessionFolderOf = (id) => {
    const profile = get(id);
    return profile ? path.join(folderOf(profile), FOLDERS.sessionStore) : null;
  };

  return { load, list, get, create, rename, remove, select, readInfo, updateInfo, sessionFolderOf, folderOf: (id) => (get(id) ? folderOf(get(id)) : null) };
}

module.exports = { createProfileManager, validateName, makeSlug, generateId };
