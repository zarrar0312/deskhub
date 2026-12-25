// Opt-in structured auth diagnostic tracer (DESKHUB_TRACE=1 -> userData/logs/auth-trace.log).
// Never writes tokens, authorization codes, code verifiers, cookies, passwords, or URL `part` params.

'use strict';

const fs = require('fs');
const path = require('path');

const REDACTED_KEYS = new Set([
  'code',
  'code_verifier',
  'code_challenge',
  'state',
  'nonce',
  'access_token',
  'refresh_token',
  'id_token',
  'token',
  'part',
  'password',
  'cookie',
  'authorization',
]);

let resolvedLogPath = null;

function setAuthTraceDir(logsDir) {
  if (!logsDir) return;
  try {
    fs.mkdirSync(logsDir, { recursive: true });
    resolvedLogPath = path.join(logsDir, 'auth-trace.log');
  } catch {}
}

function sanitizeValue(key, val) {
  if (REDACTED_KEYS.has(String(key || '').toLowerCase())) return '[REDACTED]';
  if (val && typeof val === 'object' && !Array.isArray(val)) return sanitizeObject(val);
  return val;
}

function sanitizeObject(obj) {
  if (!obj || typeof obj !== 'object') return {};
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] = sanitizeValue(k, v);
  }
  return out;
}

function safeUrlMeta(rawUrl) {
  try {
    const u = new URL(String(rawUrl || ''));
    return {
      scheme: u.protocol,
      host: u.host,
      path: u.pathname,
      queryKeys: [...u.searchParams.keys()],
    };
  } catch {
    return { scheme: '', host: '', path: '', queryKeys: [] };
  }
}

function traceAuth(stage, data = {}) {
  if (process.env.DESKHUB_TRACE !== '1') return;
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    stage,
    ...sanitizeObject(data),
  });
  try {
    console.log(`[DESKHUB_TRACE][${stage}]`, line);
  } catch {}
  if (resolvedLogPath) {
    try {
      fs.appendFileSync(resolvedLogPath, `${line}\n`, 'utf8');
    } catch {}
  }
}

module.exports = {
  setAuthTraceDir,
  safeUrlMeta,
  traceAuth,
};
