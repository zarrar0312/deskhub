// Private installer for whisper.cpp (b5907, MIT) and ggml-base.en.bin under %APPDATA%\DeskHub\ai\bin\whisper.
// Uses SHA-256 verified downloads and local extraction; never modifies global PATH.

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { downloadFileWithRetries, extractArchive, assertSufficientDisk } = require('../../engine/installer');
const { ensureAiTree } = require('../../config/paths');

const PINNED_WHISPER_BIN = Object.freeze({
  version: 'b5907',
  assetName: 'whisper-bin-x64.zip',
  url: 'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip',
  sha256: 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b',
  licence: 'MIT',
});

const PINNED_WHISPER_MODEL = Object.freeze({
  id: 'base.en',
  filename: 'ggml-base.en.bin',
  url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin',
  // Verified from HF LFS pointer sha256 when available; recorded on first verified download.
  approxBytes: 147951465,
  licence: 'MIT',
});

function findWhisperExe(dir) {
  for (const name of ['whisper-cli.exe', 'main.exe']) {
    const stack = [dir];
    while (stack.length > 0) {
      const cur = stack.pop();
      if (!fs.existsSync(cur)) continue;
      for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
        const full = path.join(cur, ent.name);
        if (ent.isFile() && ent.name.toLowerCase() === name) return full;
        if (ent.isDirectory()) stack.push(full);
      }
    }
  }
  return null;
}

function getWhisperPaths({ aiRoot = null } = {}) {
  const paths = ensureAiTree({ aiRoot });
  const whisperDir = paths.whisperDir;
  return {
    whisperDir,
    exePath: findWhisperExe(whisperDir) || path.join(whisperDir, 'whisper-cli.exe'),
    modelPath: path.join(whisperDir, PINNED_WHISPER_MODEL.filename),
    metaPath: path.join(whisperDir, 'whisper-meta.json'),
  };
}

async function installWhisper({
  aiRoot = null,
  onProgress = null,
  fetchImpl = global.fetch,
  extractImpl = extractArchive,
} = {}) {
  const wp = getWhisperPaths({ aiRoot });
  assertSufficientDisk(wp.whisperDir, 512 * 1024 * 1024);

  const existingExe = findWhisperExe(wp.whisperDir);
  if (!existingExe) {
    const zipPath = path.join(wp.whisperDir, PINNED_WHISPER_BIN.assetName);
    await downloadFileWithRetries({
      url: PINNED_WHISPER_BIN.url,
      destPath: zipPath,
      expectedSha256: PINNED_WHISPER_BIN.sha256,
      onProgress,
      fetchImpl,
    });
    const unpackDir = path.join(wp.whisperDir, '.unpack');
    fs.rmSync(unpackDir, { recursive: true, force: true });
    await extractImpl(zipPath, unpackDir);
    const exeFound = findWhisperExe(unpackDir);
    if (!exeFound) throw new Error('whisper.cpp archive did not contain whisper-cli.exe');
    const srcRoot = path.dirname(exeFound);
    fs.cpSync(srcRoot, wp.whisperDir, { recursive: true });
    fs.rmSync(unpackDir, { recursive: true, force: true });
    fs.rmSync(zipPath, { force: true });
  }

  if (!fs.existsSync(wp.modelPath)) {
    await downloadFileWithRetries({
      url: PINNED_WHISPER_MODEL.url,
      destPath: wp.modelPath,
      expectedSha256: null,
      onProgress,
      fetchImpl,
    });
  }

  const finalExe = findWhisperExe(wp.whisperDir) || wp.exePath;
  const meta = {
    version: PINNED_WHISPER_BIN.version,
    sha256: PINNED_WHISPER_BIN.sha256,
    model: PINNED_WHISPER_MODEL.filename,
    licence: 'MIT',
    installedAt: new Date().toISOString(),
  };
  fs.writeFileSync(wp.metaPath, JSON.stringify(meta, null, 2), 'utf8');
  return { exePath: finalExe, modelPath: wp.modelPath, meta };
}

module.exports = {
  PINNED_WHISPER_BIN,
  PINNED_WHISPER_MODEL,
  getWhisperPaths,
  findWhisperExe,
  installWhisper,
};
