// OpenCode harness adapter (opencode-ai@1.19.6, MIT) installed privately in %APPDATA%\DeskHub\ai\bin\opencode.
// Routes all OpenCode model requests strictly through Desk Hub's 127.0.0.1:11501 gateway with 32k context.

'use strict';

const { execFile, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { ensureAiTree } = require('../config/paths');
const { CONTEXT_WINDOWS } = require('../config/limits');

const PINNED_OPENCODE = Object.freeze({
  packageName: 'opencode-ai',
  version: '1.19.6',
  licence: 'MIT',
});

function getOpenCodePaths({ aiRoot = null } = {}) {
  const paths = ensureAiTree({ aiRoot });
  const binDir = paths.opencodeDir;
  const cmd = path.join(binDir, 'node_modules', '.bin', process.platform === 'win32' ? 'opencode.cmd' : 'opencode');
  return {
    opencodeDir: binDir,
    pkgPath: path.join(binDir, 'node_modules', 'opencode-ai', 'package.json'),
    binPath: cmd,
  };
}

function buildOpenCodeConfig({ gatewayBaseUrl, bearerToken, modelRole = 'chat-default', numCtx = CONTEXT_WINDOWS.workModeNumCtx }) {
  return {
    $schema: 'https://opencode.ai/config.json',
    provider: {
      'deskhub-local': {
        npm: '@ai-sdk/openai-compatible',
        name: 'Desk Hub Local AI',
        options: {
          baseURL: `${gatewayBaseUrl.replace(/\/+$/, '')}/v1`,
          apiKey: bearerToken,
        },
        models: {
          [modelRole]: {
            name: 'Desk Hub Local',
            limit: { context: numCtx, output: 4096 },
          },
        },
      },
    },
    model: `deskhub-local/${modelRole}`,
    autoupdate: false,
    share: 'disabled',
  };
}

function createOpenCodeAdapter({
  aiRoot = null,
  npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm',
  spawnImpl = spawn,
} = {}) {
  async function ensureInstalled() {
    const op = getOpenCodePaths({ aiRoot });
    if (fs.existsSync(op.pkgPath) || fs.existsSync(op.binPath)) return op;
    fs.mkdirSync(op.opencodeDir, { recursive: true });
    await new Promise((resolve, reject) => {
      execFile(
        npmCmd,
        ['install', '--prefix', op.opencodeDir, '--no-save', `${PINNED_OPENCODE.packageName}@${PINNED_OPENCODE.version}`],
        { windowsHide: true, shell: process.platform === 'win32', timeout: 180000 },
        (err, _out, stderr) => {
          if (err) return reject(new Error(`OpenCode install failed: ${stderr || err.message}`));
          return resolve();
        },
      );
    });
    return op;
  }

  function writeIsolatedConfig({ workspaceDir, gatewayBaseUrl, bearerToken, modelRole = 'chat-default' }) {
    const op = getOpenCodePaths({ aiRoot });
    const cfgDir = path.join(op.opencodeDir, 'configs');
    fs.mkdirSync(cfgDir, { recursive: true });
    const cfgPath = path.join(cfgDir, `opencode-${Date.now()}.json`);
    const cfg = buildOpenCodeConfig({ gatewayBaseUrl, bearerToken, modelRole });
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2), 'utf8');
    return { cfgPath, workspaceDir };
  }

  function runHeadless({ workspaceDir, prompt, gatewayBaseUrl, bearerToken, modelRole = 'chat-default', onOutput = null, signal = null }) {
    const op = getOpenCodePaths({ aiRoot });
    const { cfgPath } = writeIsolatedConfig({ workspaceDir, gatewayBaseUrl, bearerToken, modelRole });

    return new Promise((resolve, reject) => {
      if (!fs.existsSync(op.binPath)) {
        return reject(new Error('OpenCode CLI is not installed yet.'));
      }
      const proc = spawnImpl(op.binPath, ['run', prompt], {
        cwd: workspaceDir,
        windowsHide: true,
        shell: process.platform === 'win32',
        env: {
          ...process.env,
          OPENCODE_CONFIG: cfgPath,
          DO_NOT_TRACK: '1',
          OPENCODE_DISABLE_AUTOUPDATE: '1',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let stdout = '';
      let stderr = '';
      if (proc.stdout) proc.stdout.on('data', (c) => { const s = c.toString(); stdout += s; if (onOutput) onOutput(s); });
      if (proc.stderr) proc.stderr.on('data', (c) => { const s = c.toString(); stderr += s; if (onOutput) onOutput(s); });

      const onAbort = () => {
        try { proc.kill('SIGTERM'); } catch {}
      };
      if (signal) {
        if (signal.aborted) onAbort();
        else signal.addEventListener('abort', onAbort, { once: true });
      }

      proc.on('error', (err) => {
        try { fs.rmSync(cfgPath, { force: true }); } catch {}
        reject(err);
      });
      proc.on('close', (code) => {
        if (signal) signal.removeEventListener('abort', onAbort);
        try { fs.rmSync(cfgPath, { force: true }); } catch {}
        resolve({ code, stdout, stderr });
      });
    });
  }

  return {
    PINNED_OPENCODE,
    getPaths: () => getOpenCodePaths({ aiRoot }),
    ensureInstalled,
    writeIsolatedConfig,
    runHeadless,
  };
}

module.exports = {
  PINNED_OPENCODE,
  getOpenCodePaths,
  buildOpenCodeConfig,
  createOpenCodeAdapter,
};
