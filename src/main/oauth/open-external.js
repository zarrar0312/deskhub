// Single wrapper for opening external URLs in the OS default browser.
// Enforces URL scheme & host allowlists, never builds shell command strings,
// and redacts sensitive parameters before optional debug logging.

const REDACT_PARAMS = new Set([
  'code',
  'part',
  'code_challenge',
  'state',
  'nonce',
  'access_token',
  'id_token',
  'login_hint',
  'client_secret',
]);

const DEFAULT_OAUTH_HOSTS = ['supabase.co', 'accounts.google.com'];

function redactUrlForLog(rawUrl) {
  let url;
  try {
    url = new URL(String(rawUrl));
  } catch {
    return { valid: false, scheme: '', host: '', path: '', params: {} };
  }
  const params = {};
  for (const [key, value] of url.searchParams.entries()) {
    params[key] = REDACT_PARAMS.has(key.toLowerCase()) ? '[REDACTED]' : value;
  }
  return {
    valid: true,
    scheme: url.protocol.replace(/:$/, ''),
    host: url.hostname.toLowerCase(),
    path: url.pathname,
    params,
  };
}

function hostAllowed(host, allowedHosts) {
  const lower = String(host || '').toLowerCase().replace(/\.+$/, '');
  return allowedHosts.some((entry) => {
    const clean = String(entry || '').toLowerCase().replace(/\.+$/, '');
    return lower === clean || lower.endsWith(`.${clean}`);
  });
}

function validateExternalUrl(rawUrl, { mode = 'general', allowedHosts = DEFAULT_OAUTH_HOSTS, allowHttpTest = false } = {}) {
  let url;
  try {
    url = new URL(String(rawUrl));
  } catch {
    return { ok: false, reason: 'invalid-url' };
  }
  const protocol = url.protocol.toLowerCase();
  if (mode === 'oauth') {
    const isTestLoopback = allowHttpTest && protocol === 'http:' && (url.hostname === '127.0.0.1' || url.hostname === 'localhost');
    if (protocol !== 'https:' && !isTestLoopback) {
      return { ok: false, reason: 'scheme-not-https' };
    }
    if (!isTestLoopback && !hostAllowed(url.hostname, allowedHosts)) {
      return { ok: false, reason: 'host-not-allowed' };
    }
    return { ok: true, url: url.toString() };
  }

  if (protocol === 'https:' || protocol === 'http:' || protocol === 'mailto:') {
    return { ok: true, url: url.toString() };
  }
  return { ok: false, reason: 'scheme-not-allowed' };
}

async function openExternalSafe({ shell, url, caller = 'unknown', mode = 'general', allowedHosts = DEFAULT_OAUTH_HOSTS, allowHttpTest = false, logger = null, debug = false }) {
  const checked = validateExternalUrl(url, { mode, allowedHosts, allowHttpTest });
  if (debug && logger) {
    logger.info('external.open', { caller, mode, allowed: checked.ok, reason: checked.reason || 'ok', ...redactUrlForLog(url) }, checked.ok ? 'opening external URL' : 'rejected external URL');
  }
  if (!checked.ok) {
    return { ok: false, reason: checked.reason };
  }
  if (!shell || typeof shell.openExternal !== 'function') {
    return { ok: false, reason: 'no-shell-openExternal' };
  }
  try {
    await shell.openExternal(checked.url);
    return { ok: true, url: checked.url };
  } catch (error) {
    if (logger) logger.warn('external.open', { caller, reason: error && error.message ? 'open-failed' : 'open-failed' }, 'shell.openExternal failed');
    return { ok: false, reason: 'open-external-failed' };
  }
}

module.exports = {
  REDACT_PARAMS,
  DEFAULT_OAUTH_HOSTS,
  redactUrlForLog,
  validateExternalUrl,
  openExternalSafe,
};
