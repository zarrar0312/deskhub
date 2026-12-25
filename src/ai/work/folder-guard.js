// Workspace folder boundary guard & traversal blocker for Desk Hub Work Mode (P8 §8.2).
// Blocks Windows system roots, Desk Hub data roots, UNC network paths, and symlink escapes.

'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function normalizeWin(p) {
  return path.resolve(p).replace(/[\\/]+$/, '').toLowerCase();
}

function getBlockedSystemFolders(env = process.env) {
  const blocked = new Set();
  const sysDrive = (env.SystemDrive || 'C:').replace(/[\\/]+$/, '');
  blocked.add(normalizeWin(`${sysDrive}\\`));
  blocked.add(normalizeWin(env.SystemRoot || `${sysDrive}\\Windows`));
  blocked.add(normalizeWin(env.ProgramFiles || `${sysDrive}\\Program Files`));
  blocked.add(normalizeWin(env['ProgramFiles(x86)'] || `${sysDrive}\\Program Files (x86)`));
  blocked.add(normalizeWin(env.ProgramData || `${sysDrive}\\ProgramData`));
  blocked.add(normalizeWin(os.homedir()));
  if (env.APPDATA) blocked.add(normalizeWin(path.join(env.APPDATA, 'DeskHub')));
  if (env.LOCALAPPDATA) blocked.add(normalizeWin(path.join(env.LOCALAPPDATA, 'Deskhub')));
  return blocked;
}

function validateWorkspaceFolder(folderPath, env = process.env) {
  if (!folderPath || typeof folderPath !== 'string') {
    return { ok: false, reason: 'Please choose a project folder first.' };
  }
  const trimmed = folderPath.trim();
  if (trimmed.startsWith('\\\\') || trimmed.startsWith('//')) {
    return { ok: false, reason: 'Network UNC folders are not allowed for local Work Mode.' };
  }
  const resolved = path.resolve(trimmed);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    return { ok: false, reason: 'The selected workspace folder does not exist.' };
  }

  const real = fs.realpathSync(resolved);
  const norm = normalizeWin(real);
  const blocked = getBlockedSystemFolders(env);

  const homeNorm = normalizeWin(os.homedir());
  for (const b of blocked) {
    if (norm === b || (b !== homeNorm && !/^[a-z]:$/i.test(b) && norm.startsWith(`${b}\\`))) {
      return { ok: false, reason: 'System folders, home root, and Desk Hub internals cannot be used as a Work Mode folder.' };
    }
  }
  // Also reject drive roots like D:\ directly
  if (/^[a-z]:$/i.test(norm)) {
    return { ok: false, reason: 'Please pick a specific project subfolder rather than an entire drive.' };
  }
  return { ok: true, workspaceDir: real };
}

function assertPathInsideWorkspace(workspaceDir, candidatePath) {
  const baseReal = fs.realpathSync(path.resolve(workspaceDir));
  const resolvedTarget = path.resolve(baseReal, String(candidatePath || ''));

  let checkReal = resolvedTarget;
  if (fs.existsSync(resolvedTarget)) {
    checkReal = fs.realpathSync(resolvedTarget);
  } else {
    const parent = path.dirname(resolvedTarget);
    if (fs.existsSync(parent)) {
      checkReal = path.join(fs.realpathSync(parent), path.basename(resolvedTarget));
    }
  }

  const rel = path.relative(baseReal, checkReal);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    const err = new Error('Access denied: path escapes the chosen workspace folder.');
    err.code = 'WORKSPACE_ESCAPE';
    throw err;
  }
  return checkReal;
}

module.exports = {
  validateWorkspaceFolder,
  assertPathInsideWorkspace,
};
