// Main-process singleton Supabase Auth client with atomic file-backed session & PKCE storage.
// Keeps tokens and code_verifier out of renderer/localStorage and persists sessions across restarts.

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { writeJsonAtomic, readJson } = require('../json-store');

function createFileStorage(filePath, fsImpl = fs) {
  const loadCache = () => {
    const loaded = readJson(filePath, fsImpl);
    if (loaded.ok && loaded.data && typeof loaded.data === 'object' && !Array.isArray(loaded.data)) {
      return { ...loaded.data };
    }
    return {};
  };

  let cache = loadCache();

  const flush = () => {
    try {
      fsImpl.mkdirSync(path.dirname(filePath), { recursive: true });
      writeJsonAtomic(filePath, cache, fsImpl);
    } catch {}
  };

  return {
    getItem(key) {
      cache = loadCache();
      return Object.prototype.hasOwnProperty.call(cache, key) ? cache[key] : null;
    },
    setItem(key, value) {
      cache = loadCache();
      cache[key] = value;
      flush();
    },
    removeItem(key) {
      cache = loadCache();
      delete cache[key];
      flush();
    },
  };
}

function createSupabaseAuthClient({ configProvider, settingsDir, logger, fsImpl = fs, fetchImpl = undefined }) {
  const cfg = configProvider.getConfig();
  const storageFile = path.join(settingsDir, 'supabase-auth.json');
  const storage = createFileStorage(storageFile, fsImpl);

  const clientOptions = {
    auth: {
      flowType: 'pkce',
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      storage,
    },
  };
  if (fetchImpl) clientOptions.global = { fetch: fetchImpl };

  const client = createClient(cfg.supabaseUrl, cfg.publishableKey, clientOptions);

  async function getSessionSummary() {
    try {
      const { data, error } = await client.auth.getSession();
      if (error || !data || !data.session || !data.session.user) {
        return { authenticated: false, user: null };
      }
      const u = data.session.user;
      return {
        authenticated: true,
        user: {
          id: u.id,
          email: u.email || '',
          name: (u.user_metadata && (u.user_metadata.full_name || u.user_metadata.name)) || '',
        },
      };
    } catch (err) {
      if (logger) logger.warn('supabase.getSession', { reason: 'error' }, 'failed to read session');
      return { authenticated: false, user: null };
    }
  }

  async function signOut() {
    try {
      await client.auth.signOut();
      if (logger) logger.info('supabase.signOut', {}, 'signed out');
      return { ok: true };
    } catch (err) {
      if (logger) logger.warn('supabase.signOut', { reason: 'error' }, 'signOut failed');
      return { ok: false };
    }
  }

  return {
    client,
    getSessionSummary,
    signOut,
    onAuthStateChange: (cb) => client.auth.onAuthStateChange(cb),
    storageFile,
  };
}

module.exports = {
  createFileStorage,
  createSupabaseAuthClient,
};
