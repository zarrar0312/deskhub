// Data maintenance (Box 1 4.8): clear everything, leftover cleanup.
// Clearing logins and resetting settings live with the session manager and the
// settings store; this file holds the folder-level actions.

const fs = require('fs');
const path = require('path');

const RESET_MARKER = 'reset-pending.json';

// Chromium keeps files open while the app runs, so "clear everything" is done in two steps:
// leave a marker now, delete at the next start before anything is opened.
function requestClearEverything(root, confirmText, fsImpl = fs) {
  if (confirmText !== 'RESET') return { ok: false, errorCode: 'E-APP-002', reason: 'confirmation-text' };
  try {
    fsImpl.writeFileSync(path.join(root, RESET_MARKER), '{"reset":true}\n', 'utf8');
    return { ok: true };
  } catch (error) {
    return { ok: false, errorCode: 'E-DISK-001' };
  }
}

// Returns true when a reset was carried out.
function applyPendingReset(root, fsImpl = fs) {
  if (!fsImpl.existsSync(path.join(root, RESET_MARKER))) return false;
  for (const name of fsImpl.readdirSync(root)) {
    fsImpl.rmSync(path.join(root, name), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  return true;
}

// Removes profile folders that profiles.json no longer lists (for example a profile
// deleted while its files were still in use).
function sweepOrphanProfileFolders(profilesDir, knownFolderNames, fsImpl = fs) {
  const removed = [];
  let names = [];
  try {
    names = fsImpl.readdirSync(profilesDir, { withFileTypes: true });
  } catch (error) {
    return removed;
  }
  for (const item of names) {
    if (!item.isDirectory() || knownFolderNames.includes(item.name)) continue;
    try {
      fsImpl.rmSync(path.join(profilesDir, item.name), { recursive: true, force: true });
      removed.push(item.name);
    } catch (error) {
      // Left for the next start.
    }
  }
  return removed;
}

module.exports = { requestClearEverything, applyPendingReset, sweepOrphanProfileFolders, RESET_MARKER };
