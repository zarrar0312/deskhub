// Private Ollama engine installer: disk check, verified SHA-256 download, and extraction.
// Calls Node fs/crypto/http/child_process only. Never modifies system PATH or global OLLAMA_* env.

'use strict';

const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { ENGINE_LIMITS } = require('../config/limits');
const { ensureAiTree } = require('../config/paths');

const PINNED_OLLAMA = Object.freeze({
  version: 'v0.40.22',
  semver: '0.40.22',
  assetName: 'ollama-windows-amd64.zip',
  url: 'https://github.com/ollama/ollama/releases/download/v0.40.22/ollama-windows-amd64.zip',
  sha256: '8c07d3b7cdc20d8d5a5e129b44f2001e1bd55a06623c448ddcfa91673103f0a8',
  expectedSizeBytes: 1771674009,
  licence: 'MIT',
});

function checkFreeDiskBytes(targetDir) {
  const probeDir = fs.existsSync(targetDir) ? targetDir : path.parse(path.resolve(targetDir)).root;
  const stats = fs.statfsSync(probeDir);
  return Number(stats.bavail) * Number(stats.bsize);
}

function assertSufficientDisk(targetDir, minBytes = ENGINE_LIMITS.minFreeDiskBytes) {
  const freeBytes = checkFreeDiskBytes(targetDir);
  if (freeBytes < minBytes) {
    const freeGb = (freeBytes / (1024 ** 3)).toFixed(2);
    const needGb = (minBytes / (1024 ** 3)).toFixed(1);
    const err = new Error(`Not enough free disk space (${freeGb} GiB available, need at least ${needGb} GiB).`);
    err.code = 'LOW_DISK';
    throw err;
  }
  return freeBytes;
}

function hashFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const rs = fs.createReadStream(filePath);
    rs.on('data', (chunk) => hash.update(chunk));
    rs.on('error', reject);
    rs.on('end', () => resolve(hash.digest('hex').toLowerCase()));
  });
}

async function downloadFileWithRetries({
  url,
  destPath,
  expectedSha256,
  onProgress = null,
  maxRetries = ENGINE_LIMITS.downloadMaxRetries,
  backoffBaseMs = ENGINE_LIMITS.downloadBackoffBaseMs,
  fetchImpl = global.fetch,
}) {
  const partPath = `${destPath}.part`;
  let lastError = null;

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    try {
      const res = await fetchImpl(url, { redirect: 'follow' });
      if (!res || !res.ok) {
        throw new Error(`Download failed with HTTP ${res ? res.status : 'unknown'}`);
      }
      const totalBytes = Number(res.headers && res.headers.get ? res.headers.get('content-length') : 0) || 0;
      let downloadedBytes = 0;
      const hash = crypto.createHash('sha256');
      const ws = fs.createWriteStream(partPath);

      const nodeStream = typeof res.body?.getReader === 'function'
        ? Readable.fromWeb(res.body)
        : res.body;

      nodeStream.on('data', (chunk) => {
        downloadedBytes += chunk.length;
        hash.update(chunk);
        if (onProgress) {
          onProgress({
            stage: 'downloading',
            attempt,
            downloadedBytes,
            totalBytes,
            percent: totalBytes > 0 ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)) : null,
          });
        }
      });

      await pipeline(nodeStream, ws);
      const actualSha = hash.digest('hex').toLowerCase();

      if (expectedSha256 && actualSha !== expectedSha256.toLowerCase()) {
        fs.rmSync(partPath, { force: true });
        const err = new Error(`SHA-256 verification failed (expected ${expectedSha256}, got ${actualSha}).`);
        err.code = 'SHA256_MISMATCH';
        throw err;
      }

      fs.renameSync(partPath, destPath);
      return { destPath, sha256: actualSha, bytes: downloadedBytes };
    } catch (err) {
      fs.rmSync(partPath, { force: true });
      lastError = err;
      if (err.code === 'SHA256_MISMATCH' || attempt >= maxRetries) break;
      const waitMs = backoffBaseMs * (2 ** (attempt - 1));
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }

  throw lastError;
}

function findFileRecursive(dir, targetName) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isFile() && entry.name.toLowerCase() === targetName.toLowerCase()) {
      return full;
    }
    if (entry.isDirectory()) {
      const nested = findFileRecursive(full, targetName);
      if (nested) return nested;
    }
  }
  return null;
}

function extractArchive(zipPath, destDir) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(destDir, { recursive: true });
    // Built-in Windows bsdtar (tar.exe) unpacks multi-GB zips much faster than Expand-Archive.
    execFile('tar.exe', ['-xf', zipPath, '-C', destDir], { windowsHide: true }, (tarErr) => {
      if (!tarErr) return resolve(destDir);
      execFile(
        'powershell.exe',
        ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${destDir.replace(/'/g, "''")}' -Force`],
        { windowsHide: true },
        (psErr) => (psErr ? reject(psErr) : resolve(destDir)),
      );
    });
  });
}

function verifyOllamaBinary(ollamaExe) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(ollamaExe)) {
      return reject(new Error(`Ollama binary missing at ${ollamaExe}`));
    }
    execFile(ollamaExe, ['--version'], { windowsHide: true, timeout: 10000 }, (err, stdout, stderr) => {
      if (err) return reject(err);
      resolve(String(stdout || stderr || '').trim());
    });
  });
}

function readInstallMeta(ollamaDir) {
  const metaPath = path.join(ollamaDir, 'install-meta.json');
  if (!fs.existsSync(metaPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  } catch {
    return null;
  }
}

async function installOllama({
  aiRoot = null,
  modelsRoot = null,
  pinned = PINNED_OLLAMA,
  minFreeDiskBytes = ENGINE_LIMITS.minFreeDiskBytes,
  onProgress = null,
  fetchImpl = global.fetch,
  extractImpl = extractArchive,
  verifyImpl = verifyOllamaBinary,
  force = false,
} = {}) {
  const paths = ensureAiTree({ aiRoot, modelsRoot });
  const existingMeta = readInstallMeta(paths.ollamaDir);

  if (!force && fs.existsSync(paths.ollamaExe) && existingMeta && existingMeta.sha256 === pinned.sha256) {
    try {
      const versionOutput = await verifyImpl(paths.ollamaExe);
      return { alreadyInstalled: true, versionOutput, exePath: paths.ollamaExe, meta: existingMeta };
    } catch {
      // Binary damaged or unreadable; fall through and reinstall cleanly.
    }
  }

  assertSufficientDisk(paths.ollamaDir, minFreeDiskBytes);

  fs.mkdirSync(paths.ollamaZipStaging, { recursive: true });
  const zipPath = path.join(paths.ollamaZipStaging, pinned.assetName);

  await downloadFileWithRetries({
    url: pinned.url,
    destPath: zipPath,
    expectedSha256: pinned.sha256,
    onProgress,
    fetchImpl,
  });

  if (onProgress) onProgress({ stage: 'extracting', percent: null });
  const unpackDir = path.join(paths.ollamaZipStaging, 'unpacked');
  fs.rmSync(unpackDir, { recursive: true, force: true });
  await extractImpl(zipPath, unpackDir);

  const locatedExe = findFileRecursive(unpackDir, 'ollama.exe');
  if (!locatedExe) {
    throw new Error('Downloaded archive did not contain ollama.exe');
  }
  const sourceRoot = path.dirname(locatedExe);
  for (const entry of fs.readdirSync(sourceRoot, { withFileTypes: true })) {
    const src = path.join(sourceRoot, entry.name);
    const dst = path.join(paths.ollamaDir, entry.name);
    fs.rmSync(dst, { recursive: true, force: true });
    fs.cpSync(src, dst, { recursive: true });
  }

  const versionOutput = await verifyImpl(paths.ollamaExe);
  const meta = {
    version: pinned.version,
    assetName: pinned.assetName,
    url: pinned.url,
    sha256: pinned.sha256,
    licence: pinned.licence,
    installedAt: new Date().toISOString(),
    versionOutput,
  };
  fs.writeFileSync(path.join(paths.ollamaDir, 'install-meta.json'), JSON.stringify(meta, null, 2), 'utf8');
  fs.rmSync(paths.ollamaZipStaging, { recursive: true, force: true });

  if (onProgress) onProgress({ stage: 'ready', percent: 100 });
  return { alreadyInstalled: false, versionOutput, exePath: paths.ollamaExe, meta };
}

module.exports = {
  PINNED_OLLAMA,
  checkFreeDiskBytes,
  assertSufficientDisk,
  hashFileSha256,
  downloadFileWithRetries,
  extractArchive,
  verifyOllamaBinary,
  readInstallMeta,
  installOllama,
};
