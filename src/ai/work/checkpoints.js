// Shadow-Git checkpoint engine stored outside the user's repo (%APPDATA%\DeskHub\ai\checkpoints).
// Never modifies the project's own .git history; computes exact +/- diff counts and single-file/full-run undo/redo.

'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { assertPathInsideWorkspace } = require('./folder-guard');

function runGit(gitDir, workTree, args) {
  return execFileSync('git', ['-c', 'core.autocrlf=false', `--git-dir=${gitDir}`, `--work-tree=${workTree}`, ...args], {
    windowsHide: true,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'DeskHub Work',
      GIT_AUTHOR_EMAIL: 'local@deskhub.internal',
      GIT_COMMITTER_NAME: 'DeskHub Work',
      GIT_COMMITTER_EMAIL: 'local@deskhub.internal',
    },
  }).trim();
}

function parseNumstat(raw) {
  const lines = String(raw || '').split(/\r?\n/).filter(Boolean);
  return lines.map((line) => {
    const parts = line.split('\t');
    const added = parts[0] === '-' ? 0 : Number(parts[0] || 0);
    const deleted = parts[1] === '-' ? 0 : Number(parts[1] || 0);
    const file = parts[2] || '';
    return {
      path: file,
      added,
      deleted,
      binary: parts[0] === '-' || parts[1] === '-',
    };
  });
}

function createCheckpointSession({ taskId, workspaceDir, checkpointsRoot }) {
  const gitDir = path.join(checkpointsRoot, taskId, 'shadow.git');
  fs.mkdirSync(gitDir, { recursive: true });
  let preSha = null;
  let postSha = null;

  function initShadowRepo() {
    if (!fs.existsSync(path.join(gitDir, 'HEAD'))) {
      execFileSync('git', ['init', '--bare', gitDir], { windowsHide: true, encoding: 'utf8' });
    }
    const excludeFile = path.join(gitDir, 'info', 'exclude');
    fs.mkdirSync(path.dirname(excludeFile), { recursive: true });
    fs.writeFileSync(excludeFile, '.git/\nnode_modules/\n.cache/\ndist/\nrelease/\n', 'utf8');
  }

  function snapshot(message) {
    initShadowRepo();
    runGit(gitDir, workspaceDir, ['add', '-A']);
    try {
      runGit(gitDir, workspaceDir, ['commit', '--allow-empty', '-m', message]);
    } catch {
      runGit(gitDir, workspaceDir, ['commit', '--allow-empty', '-m', message]);
    }
    return runGit(gitDir, workspaceDir, ['rev-parse', 'HEAD']);
  }

  function captureBefore() {
    preSha = snapshot(`pre:${taskId}`);
    return preSha;
  }

  function captureAfter(label = 'after') {
    if (!preSha) preSha = captureBefore();
    postSha = snapshot(`${label}:${taskId}`);
    const numstat = runGit(gitDir, workspaceDir, ['diff', '--numstat', preSha, postSha]);
    const files = parseNumstat(numstat).map((item) => {
      let patch = '';
      try {
        patch = runGit(gitDir, workspaceDir, ['diff', preSha, postSha, '--', item.path]);
      } catch {}
      return { ...item, patch };
    });
    return { preSha, postSha, files };
  }

  function revertSingleFile(relPath) {
    if (!preSha) throw new Error('No pre-task checkpoint available.');
    const safeAbs = assertPathInsideWorkspace(workspaceDir, relPath);
    const cleanRel = path.relative(workspaceDir, safeAbs).replace(/\\/g, '/');

    let existedBefore = true;
    try {
      runGit(gitDir, workspaceDir, ['cat-file', '-e', `${preSha}:${cleanRel}`]);
    } catch {
      existedBefore = false;
    }

    if (existedBefore) {
      runGit(gitDir, workspaceDir, ['checkout', preSha, '--', cleanRel]);
    } else if (fs.existsSync(safeAbs)) {
      fs.rmSync(safeAbs, { force: true });
    }
    return { reverted: cleanRel, existedBefore };
  }

  function revertWholeRun() {
    if (!preSha) throw new Error('No pre-task checkpoint available.');
    // Remove files newly introduced between preSha and current postSha, and restore preSha files.
    const ref = postSha || 'HEAD';
    const diffNames = runGit(gitDir, workspaceDir, ['diff', '--name-status', preSha, ref]).split(/\r?\n/).filter(Boolean);
    for (const line of diffNames) {
      const [status, p1, p2] = line.split('\t');
      if (!p1) continue;
      if (status.startsWith('A')) {
        fs.rmSync(assertPathInsideWorkspace(workspaceDir, p1), { force: true });
      } else if (status.startsWith('R') && p2) {
        fs.rmSync(assertPathInsideWorkspace(workspaceDir, p2), { force: true });
        runGit(gitDir, workspaceDir, ['checkout', preSha, '--', p1]);
      } else {
        runGit(gitDir, workspaceDir, ['checkout', preSha, '--', p1]);
      }
    }
    return { restoredCommit: preSha };
  }

  function reapplyWholeRun() {
    if (!postSha) throw new Error('No post-task checkpoint to redo.');
    runGit(gitDir, workspaceDir, ['checkout', postSha, '--', '.']);
    return { appliedCommit: postSha };
  }

  return {
    gitDir,
    get preSha() { return preSha; },
    get postSha() { return postSha; },
    captureBefore,
    captureAfter,
    revertSingleFile,
    revertWholeRun,
    reapplyWholeRun,
  };
}

module.exports = {
  parseNumstat,
  createCheckpointSession,
};
