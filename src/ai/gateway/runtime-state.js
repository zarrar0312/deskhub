// Ephemeral per-run gateway runtime state (bearer token + bound loopback ports).
// Stored only in %APPDATA%\DeskHub\ai\data\runtime.json; never logged or committed.

'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

function generateBearerToken() {
  return crypto.randomBytes(32).toString('hex');
}

function writeRuntimeState(runtimeJsonPath, state) {
  fs.mkdirSync(path.dirname(runtimeJsonPath), { recursive: true });
  const tmpPath = `${runtimeJsonPath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpPath, runtimeJsonPath);
  return state;
}

function readRuntimeState(runtimeJsonPath) {
  if (!runtimeJsonPath || !fs.existsSync(runtimeJsonPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(runtimeJsonPath, 'utf8'));
  } catch {
    return null;
  }
}

function clearRuntimeState(runtimeJsonPath) {
  if (!runtimeJsonPath) return;
  try {
    fs.rmSync(runtimeJsonPath, { force: true });
  } catch {
    // Ignore cleanup errors on shutdown.
  }
}

module.exports = {
  generateBearerToken,
  writeRuntimeState,
  readRuntimeState,
  clearRuntimeState,
};
