// Work Mode per-request diff counting, binary/size checks, outside-edit detection & summary formatting (P8b).

'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { assertPathInsideWorkspace } = require('./folder-guard');

const MAX_PREVIEW_BYTES = 1024 * 1024; // 1 MB (P8b §6)
const GIT_TIMEOUT_MS = 30000;

function runGitSafe(gitDir, workTree, args) {
  const full = ['-c', 'core.autocrlf=false', `--git-dir=${gitDir}`, `--work-tree=${workTree}`, ...args];
  const opts = { windowsHide: true, encoding: 'utf8', timeout: GIT_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024 };
  try {
    return execFileSync('git', full, opts);
  } catch (err) {
    if (err && err.code === 'ETIMEDOUT') {
      // Retry once on timeout (P8b §9)
      return execFileSync('git', full, opts);
    }
    throw err;
  }
}

function normalizeStatusCode(code) {
  const c = String(code || '').trim().toUpperCase();
  if (c.startsWith('A')) return 'added';
  if (c.startsWith('D')) return 'deleted';
  if (c.startsWith('R')) return 'renamed';
  return 'modified';
}

function parseDiffNumstatWithStatus(nameStatusRaw, numstatRaw) {
  const statusMap = new Map();
  const renameMap = new Map();

  for (const line of String(nameStatusRaw || '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cols = line.split('\t');
    const st = normalizeStatusCode(cols[0]);
    if (st === 'renamed' && cols.length >= 3) {
      statusMap.set(cols[2], 'renamed');
      renameMap.set(cols[2], cols[1]);
    } else if (cols[1]) {
      statusMap.set(cols[1], st);
    }
  }

  const files = [];
  let addedTotal = 0;
  let removedTotal = 0;

  for (const line of String(numstatRaw || '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cols = line.split('\t');
    const binary = cols[0] === '-' || cols[1] === '-';
    const added = binary ? 0 : Number(cols[0] || 0);
    const removed = binary ? 0 : Number(cols[1] || 0);
    let filePath = cols[2] || '';
    if (cols.length >= 4 && cols[3]) {
      // -M rename numstat outputs: add \t del \t old \t new (or `{old => new}`)
      filePath = cols[3];
    } else if (filePath.includes(' => ')) {
      const m = filePath.match(/^(.*)\{(.*) => (.*)\}(.*)$/) || filePath.match(/^(.*) => (.*)$/);
      if (m && m.length === 5) filePath = `${m[1]}${m[3]}${m[4]}`.replace(/\/+/g, '/');
      else if (m && m.length === 3) filePath = m[2];
    }

    addedTotal += added;
    removedTotal += removed;
    files.push({
      path: filePath,
      oldPath: renameMap.get(filePath) || null,
      status: statusMap.get(filePath) || 'modified',
      added,
      removed,
      binary,
    });
  }

  return {
    files,
    totals: {
      filesChanged: files.length,
      added: addedTotal,
      removed: removedTotal,
    },
  };
}

function countsFor({ gitDir, workspaceDir, cpA, cpB = null } = {}) {
  const argsSuffix = cpB ? [cpA, cpB] : [cpA];
  const nameStatus = runGitSafe(gitDir, workspaceDir, ['diff', '--name-status', '-M', ...argsSuffix]);
  const numstat = runGitSafe(gitDir, workspaceDir, ['diff', '--numstat', '-M', ...argsSuffix]);
  return parseDiffNumstatWithStatus(nameStatus, numstat);
}

function detectOutsideEdits({ gitDir, workspaceDir, prevAfterSha, curBeforeSha } = {}) {
  if (!gitDir || !prevAfterSha || !curBeforeSha || prevAfterSha === curBeforeSha) return [];
  try {
    const raw = runGitSafe(gitDir, workspaceDir, ['diff', '--name-only', prevAfterSha, curBeforeSha]);
    return raw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

function readCheckpointFileContent({ gitDir, workspaceDir, sha, relPath, maxBytes = MAX_PREVIEW_BYTES } = {}) {
  if (!sha || !relPath) return { ok: true, content: '', binary: false, tooLarge: false, missing: true };
  if (sha === 'WORKING_TREE') {
    const safeAbs = assertPathInsideWorkspace(workspaceDir, relPath);
    if (!fs.existsSync(safeAbs)) return { ok: true, content: '', binary: false, tooLarge: false, missing: true };
    const sizeBytes = fs.statSync(safeAbs).size;
    if (sizeBytes > maxBytes) return { ok: true, content: '', binary: false, tooLarge: true, sizeBytes };
    const buf = fs.readFileSync(safeAbs);
    const isBinary = buf.includes(0);
    return isBinary
      ? { ok: true, content: '', binary: true, tooLarge: false, sizeBytes }
      : { ok: true, content: buf.toString('utf8'), binary: false, tooLarge: false, sizeBytes };
  }

  try {
    const cleanRel = relPath.replace(/\\/g, '/');
    const sizeRaw = runGitSafe(gitDir, workspaceDir, ['cat-file', '-s', `${sha}:${cleanRel}`]).trim();
    const sizeBytes = Number(sizeRaw || 0);
    if (sizeBytes > maxBytes) return { ok: true, content: '', binary: false, tooLarge: true, sizeBytes };
    const buf = execFileSync('git', [`--git-dir=${gitDir}`, 'show', `${sha}:${cleanRel}`], {
      windowsHide: true,
      timeout: GIT_TIMEOUT_MS,
      maxBuffer: maxBytes + 65536,
    });
    const isBinary = buf.includes(0);
    return isBinary
      ? { ok: true, content: '', binary: true, tooLarge: false, sizeBytes }
      : { ok: true, content: buf.toString('utf8'), binary: false, tooLarge: false, sizeBytes };
  } catch {
    return { ok: true, content: '', binary: false, tooLarge: false, missing: true };
  }
}

function formatSummaryLine(totals = { filesChanged: 0, added: 0, removed: 0 }, terminalCount = 0) {
  const n = Number(totals.filesChanged || 0);
  const a = Number(totals.added || 0);
  const r = Number(totals.removed || 0);
  const filePart = n === 0 ? 'No files changed' : `${n} ${n === 1 ? 'file' : 'files'} changed +${a} \u2212${r}`;
  if (terminalCount > 0) {
    return `${filePart} \u00b7 ${terminalCount} ${terminalCount === 1 ? 'terminal' : 'terminals'}`;
  }
  return filePart;
}

module.exports = {
  MAX_PREVIEW_BYTES,
  parseDiffNumstatWithStatus,
  countsFor,
  detectOutsideEdits,
  readCheckpointFileContent,
  formatSummaryLine,
};
