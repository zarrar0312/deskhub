// Safe atomic relocation of Desk Hub's private AI models directory across drives/folders (P4 §4.3).
// Stops engine before copying, verifies sizes + file counts, and preserves source on error.

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { checkFreeDiskBytes } = require('../engine/installer');

function getDirectoryStats(dirPath) {
  if (!dirPath || !fs.existsSync(dirPath)) return { files: 0, totalBytes: 0 };
  let files = 0;
  let totalBytes = 0;
  const walk = (cur) => {
    for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        files += 1;
        totalBytes += fs.statSync(full).size;
      }
    }
  };
  walk(dirPath);
  return { files, totalBytes };
}

async function moveModelsFolder({
  sourceDir,
  targetDir,
  engine = null,
  onPersistPath = null,
  headroomBytes = 512 * 1024 * 1024,
} = {}) {
  const src = path.resolve(sourceDir);
  const dst = path.resolve(targetDir);

  if (src.toLowerCase() === dst.toLowerCase()) {
    return { moved: false, reason: 'same-folder', path: dst };
  }
  if (dst.toLowerCase().startsWith(`${src.toLowerCase()}${path.sep}`)) {
    throw new Error('Destination folder cannot be inside the current models folder.');
  }

  const stats = getDirectoryStats(src);
  fs.mkdirSync(dst, { recursive: true });
  const freeBytes = checkFreeDiskBytes(dst);
  if (freeBytes < stats.totalBytes + headroomBytes) {
    throw new Error('The chosen folder does not have enough free space to move your AI models safely.');
  }

  if (engine && typeof engine.stop === 'function') {
    await engine.stop();
  }

  const stagingDst = path.join(dst, `.move-staging-${Date.now()}`);
  fs.mkdirSync(stagingDst, { recursive: true });

  try {
    if (fs.existsSync(src)) {
      fs.cpSync(src, stagingDst, { recursive: true });
    }
    const stagedStats = getDirectoryStats(stagingDst);
    if (stagedStats.files !== stats.files || stagedStats.totalBytes !== stats.totalBytes) {
      throw new Error('Verification failed after copying model files; keeping original folder intact.');
    }

    for (const entry of fs.readdirSync(stagingDst, { withFileTypes: true })) {
      const from = path.join(stagingDst, entry.name);
      const to = path.join(dst, entry.name);
      fs.rmSync(to, { recursive: true, force: true });
      fs.renameSync(from, to);
    }
    fs.rmSync(stagingDst, { recursive: true, force: true });

    if (typeof onPersistPath === 'function') {
      await onPersistPath(dst);
    }

    if (fs.existsSync(src)) {
      fs.rmSync(src, { recursive: true, force: true });
    }

    return {
      moved: true,
      from: src,
      to: dst,
      files: stats.files,
      totalBytes: stats.totalBytes,
    };
  } catch (err) {
    fs.rmSync(stagingDst, { recursive: true, force: true });
    throw err;
  }
}

module.exports = {
  getDirectoryStats,
  moveModelsFolder,
};
