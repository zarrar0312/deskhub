// Reads, validates, repairs and saves app-settings.json (Box 1 4.5.1, 4.8, file 05).
// It does not apply settings to windows; callers do that.

const fs = require('fs');
const path = require('path');
const { DEFAULT_SETTINGS, FILES, LIMITS, SETTING_LIMITS } = require('../shared/constants');
const { isValidSavedCombo } = require('../shared/shortcut-registry');
const { readJson, writeJsonAtomic, backupFile } = require('./json-store');

const isBool = (value) => typeof value === 'boolean';
const isOneOf = (list) => (value) => list.includes(value);
const isNullableNumber = (value) => value === null || (typeof value === 'number' && Number.isFinite(value));
const isPositiveInt = (value) => Number.isInteger(value) && value > 0;
const isShortcutsMap = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.values(value).every((v) => v === null || typeof v === 'string');
};

const VALIDATORS = {
  'appearance.theme': isOneOf(SETTING_LIMITS.theme),
  'appearance.accent': isOneOf(SETTING_LIMITS.accent),
  'appearance.fontSize': isOneOf(SETTING_LIMITS.fontSize),
  'appearance.reduceMotion': isBool,
  'layout.sidebarCollapsed': isBool,
  'layout.hintDismissed': isBool,
  'startup.screen': isOneOf(SETTING_LIMITS.startupScreen),
  'startup.reopenPlatforms': isBool,
  'memory.maxOpenPlatforms': (v) => Number.isInteger(v) && v >= LIMITS.maxOpenPlatformsMin && v <= LIMITS.maxOpenPlatformsMax,
  'memory.sleepAfterMinutes': isOneOf(SETTING_LIMITS.sleepAfterMinutes),
  'profiles.askAtStartup': isBool,
  'profiles.lastProfileId': (v) => v === null || (typeof v === 'string' && /^p_[a-z0-9]{8}$/.test(v)),
  'auth.defaultMethod': isOneOf(SETTING_LIMITS.authMethod),
  'auth.lastMethod': isOneOf(SETTING_LIMITS.authMethod),
  'shortcuts': isShortcutsMap,
  'privacy.allowMicrophone': isBool,
  'privacy.showPagePreviews': isBool,
  'system.keepScreenAwake': isBool,
  'system.language': isOneOf(['en']),
  'window.x': isNullableNumber,
  'window.y': isNullableNumber,
  'window.width': isPositiveInt,
  'window.height': isPositiveInt,
  'window.maximised': isBool,
};

// Keys the shell may change through the bridge. Window state is main-only.
const SHELL_WRITABLE_KEYS = Object.keys(VALIDATORS).filter((key) => !key.startsWith('window.'));

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function fillDefaults(candidate, defaults) {
  const result = { ...candidate };
  for (const [key, value] of Object.entries(defaults)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const current = candidate[key];
      result[key] = fillDefaults(current && typeof current === 'object' ? current : {}, value);
    } else if (!(key in candidate)) {
      result[key] = value;
    }
  }
  return result;
}

function getAt(object, dottedKey) {
  return dottedKey.split('.').reduce((node, part) => (node ? node[part] : undefined), object);
}

function setAt(object, dottedKey, value) {
  const parts = dottedKey.split('.');
  const last = parts.pop();
  const parent = parts.reduce((node, part) => node[part], object);
  parent[last] = value;
}

function isValidSettings(candidate) {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return false;
  return Object.entries(VALIDATORS).every(([key, validate]) => {
    const value = getAt(candidate, key);
    return value === undefined || validate(value);
  });
}

function createSettingsStore({ settingsDir, backupsDir, logger, fsImpl = fs, now = () => new Date() }) {
  const filePath = path.join(settingsDir, FILES.settings);
  let current = clone(DEFAULT_SETTINGS);
  let saveFailed = false;

  function persist() {
    try {
      writeJsonAtomic(filePath, current, fsImpl);
      saveFailed = false;
      logger.info('settings.write', {}, 'ok');
      return { ok: true };
    } catch (error) {
      saveFailed = true;
      logger.error('settings.write', { code: 'E-DISK-001', reason: error.code || 'unknown' }, 'failed');
      return { ok: false, errorCode: 'E-DISK-001' };
    }
  }

  function repairWithDefaults(reason) {
    try {
      if (fsImpl.existsSync(filePath)) backupFile(filePath, backupsDir, 'before-repair', now(), fsImpl);
    } catch (error) {
      logger.warn('settings.backup', { reason: error.code || 'unknown' }, 'failed');
    }
    current = clone(DEFAULT_SETTINGS);
    persist();
    logger.warn('settings.repair', { code: 'E-DATA-001', reason }, 'defaults restored');
  }

  // Returns { newer, events } where events lists banner codes to show.
  function load() {
    const events = [];
    const result = readJson(filePath, fsImpl);
    if (!result.ok && result.reason === 'missing') {
      current = clone(DEFAULT_SETTINGS);
      persist();
      logger.info('settings.read', {}, 'created defaults');
      return { newer: false, events };
    }
    if (!result.ok || !isValidSettings(result.data)) {
      repairWithDefaults(result.ok ? 'invalid-values' : result.reason);
      events.push('E-DATA-001');
      return { newer: false, events };
    }
    const version = result.data.schemaVersion;
    if (Number.isInteger(version) && version > DEFAULT_SETTINGS.schemaVersion) {
      logger.error('settings.read', { code: 'E-DATA-003', found: version }, 'newer schema, not opened');
      return { newer: true, events };
    }
    if (version === undefined || !Number.isInteger(version) || version < 1) {
      repairWithDefaults('bad-schema-version');
      events.push('E-DATA-001');
      return { newer: false, events };
    }
    current = fillDefaults(clone(result.data), clone(DEFAULT_SETTINGS));
    if (current.shortcuts && typeof current.shortcuts === 'object') {
      const cleaned = {};
      for (const [id, combo] of Object.entries(current.shortcuts)) {
        if (typeof combo === 'string' && isValidSavedCombo(combo)) cleaned[id] = combo;
      }
      current.shortcuts = cleaned;
    }
    logger.info('settings.read', {}, 'ok');
    return { newer: false, events };
  }

  function set(key, value) {
    if (!SHELL_WRITABLE_KEYS.includes(key)) return { ok: false, errorCode: 'E-APP-002' };
    if (!VALIDATORS[key](value)) return { ok: false, errorCode: 'E-APP-002' };
    setAt(current, key, value);
    const saved = persist();
    // Read-only mode: the value stays active for this run even if saving failed.
    return { ok: true, saved: saved.ok, errorCode: saved.ok ? undefined : saved.errorCode };
  }

  function setWindowState(state) {
    for (const [key, value] of Object.entries(state)) {
      if (VALIDATORS[`window.${key}`] && VALIDATORS[`window.${key}`](value)) current.window[key] = value;
    }
    return persist();
  }

  function setInternal(key, value) {
    if (!VALIDATORS[key] || !VALIDATORS[key](value)) return { ok: false };
    setAt(current, key, value);
    return persist();
  }

  function resetToDefaults() {
    const keepWindow = current.window;
    const keepProfiles = current.profiles;
    current = clone(DEFAULT_SETTINGS);
    current.window = keepWindow;
    current.profiles.lastProfileId = keepProfiles.lastProfileId;
    logger.info('settings.reset', {}, 'ok');
    return persist();
  }

  return {
    load,
    get: () => clone(current),
    set,
    setInternal,
    setWindowState,
    resetToDefaults,
    retrySave: persist,
    hasSaveFailed: () => saveFailed,
  };
}

module.exports = { createSettingsStore, isValidSettings, SHELL_WRITABLE_KEYS };
