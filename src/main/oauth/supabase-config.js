 // Supabase project configuration for Desk Hub authentication.
// Uses Project URL + Publishable Key only (never service_role or Google Client Secret).

const fs = require('fs');
const path = require('path');

const DEFAULT_SUPABASE_URL = 'https://eghxravovsozsrbqluwk.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_kdKz8qbmJqAK0wvAgu_oHA_mp7i8SgR';
const CONFIG_FILENAME = 'supabase-config.json';

function createSupabaseConfig({ settingsDir = null, env = process.env, isPackaged = false, fsImpl = fs } = {}) {
  const filePath = settingsDir ? path.join(settingsDir, CONFIG_FILENAME) : null;

  function readFileConfig() {
    if (!filePath || !fsImpl.existsSync(filePath)) return {};
    try {
      const raw = fsImpl.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function resolveTestUrl() {
    if (isPackaged) return null;
    const raw = env.DESKHUB_TEST_SUPABASE_URL;
    if (!raw || typeof raw !== 'string') return null;
    try {
      const u = new URL(raw);
      if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return u.origin;
    } catch {}
    return null;
  }

  function getConfig() {
    const fileCfg = readFileConfig();
    const testUrl = resolveTestUrl();
    const supabaseUrl = testUrl
      || (typeof env.DESKHUB_SUPABASE_URL === 'string' && env.DESKHUB_SUPABASE_URL.trim())
      || (typeof fileCfg.supabaseUrl === 'string' && fileCfg.supabaseUrl.trim())
      || DEFAULT_SUPABASE_URL;

    const publishableKey =
      (typeof env.DESKHUB_SUPABASE_PUBLISHABLE_KEY === 'string' && env.DESKHUB_SUPABASE_PUBLISHABLE_KEY.trim())
      || (typeof fileCfg.publishableKey === 'string' && fileCfg.publishableKey.trim())
      || DEFAULT_SUPABASE_PUBLISHABLE_KEY;

    return {
      configured: Boolean(supabaseUrl && publishableKey),
      supabaseUrl,
      publishableKey,
      isTestOverride: Boolean(testUrl),
    };
  }

  function safeDescribe() {
    const cfg = getConfig();
    return {
      configured: cfg.configured,
      supabaseUrl: cfg.supabaseUrl,
      isTestOverride: cfg.isTestOverride,
      provider: 'supabase-google',
    };
  }

  return {
    getConfig,
    safeDescribe,
  };
}

module.exports = {
  DEFAULT_SUPABASE_URL,
  DEFAULT_SUPABASE_PUBLISHABLE_KEY,
  createSupabaseConfig,
};
