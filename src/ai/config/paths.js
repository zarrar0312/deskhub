// Resolves and creates Desk Hub's private AI directory tree under %APPDATA%\DeskHub\ai.
// Calls fs/path/os only. Called by engine, gateway, model manager, memory, work, and tests.

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

function resolveDefaultAiRoot({ env = process.env, appDataDir = null } = {}) {
  if (env.DESKHUB_AI_ROOT && env.DESKHUB_AI_ROOT.trim()) {
    return path.resolve(env.DESKHUB_AI_ROOT.trim());
  }
  const baseAppData = appDataDir || env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  return path.join(baseAppData, 'DeskHub', 'ai');
}

function getAiPaths({ aiRoot = null, modelsRoot = null, env = process.env, appDataDir = null } = {}) {
  const root = aiRoot ? path.resolve(aiRoot) : resolveDefaultAiRoot({ env, appDataDir });
  const resolvedModelsRoot = modelsRoot && String(modelsRoot).trim()
    ? path.resolve(String(modelsRoot).trim())
    : path.join(root, 'models');

  const ollamaDir = path.join(root, 'engine', 'ollama');
  const dataDir = path.join(root, 'data');

  return Object.freeze({
    root,
    engineDir: path.join(root, 'engine'),
    ollamaDir,
    ollamaExe: path.join(ollamaDir, 'ollama.exe'),
    ollamaZipStaging: path.join(ollamaDir, '.staging'),
    modelsDir: resolvedModelsRoot,
    runtimeDir: path.join(root, 'runtime'),
    owuiDir: path.join(root, 'runtime', 'owui'),
    binDir: path.join(root, 'bin'),
    whisperDir: path.join(root, 'bin', 'whisper'),
    kokoroDir: path.join(root, 'bin', 'kokoro'),
    opencodeDir: path.join(root, 'bin', 'opencode'),
    ffmpegDir: path.join(root, 'bin', 'ffmpeg'),
    dataDir,
    sqlitePath: path.join(dataDir, 'deskhub-ai.sqlite'),
    catalogPath: path.join(dataDir, 'catalog.json'),
    catalogLockPath: path.join(dataDir, 'catalog.lock.json'),
    runtimeJsonPath: path.join(dataDir, 'runtime.json'),
    memoryDir: path.join(dataDir, 'memory'),
    exportsDir: path.join(dataDir, 'exports'),
    downloadsCacheDir: path.join(dataDir, 'downloads-cache'),
    checkpointsDir: path.join(root, 'checkpoints'),
    logsDir: path.join(root, 'logs'),
    ollamaLogPath: path.join(root, 'logs', 'ollama.log'),
  });
}

function ensureAiTree(options = {}) {
  const paths = getAiPaths(options);
  const dirs = [
    paths.root,
    paths.engineDir,
    paths.ollamaDir,
    paths.modelsDir,
    paths.runtimeDir,
    paths.owuiDir,
    paths.binDir,
    paths.whisperDir,
    paths.kokoroDir,
    paths.opencodeDir,
    paths.ffmpegDir,
    paths.dataDir,
    paths.memoryDir,
    paths.exportsDir,
    paths.downloadsCacheDir,
    paths.checkpointsDir,
    paths.logsDir,
  ];
  for (const dir of dirs) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return paths;
}

module.exports = {
  resolveDefaultAiRoot,
  getAiPaths,
  ensureAiTree,
};
