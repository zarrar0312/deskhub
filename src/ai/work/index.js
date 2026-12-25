// Coordinates Work Mode tasks: folder guard, approval gating, shadow-git checkpoints, undo/redo, and OpenCode.

'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { ensureAiTree } = require('../config/paths');
const { validateWorkspaceFolder, assertPathInsideWorkspace } = require('./folder-guard');
const { createApprovalController } = require('./approvals');
const { createCheckpointSession } = require('./checkpoints');
const { createOpenCodeAdapter } = require('./opencode-adapter');

function createWorkService({ aiRoot = null, onApprovalRequest = null } = {}) {
  const paths = ensureAiTree({ aiRoot });
  const approvals = createApprovalController({ onRequest: onApprovalRequest });
  const adapter = createOpenCodeAdapter({ aiRoot: paths.root });
  const undoStack = [];
  const redoStack = [];
  let currentWorkspaceDir = null;
  let activeTaskAbort = null;

  function setWorkspaceFolder(folderPath) {
    const check = validateWorkspaceFolder(folderPath);
    if (!check.ok) return check;
    currentWorkspaceDir = check.workspaceDir;
    return { ok: true, workspaceDir: currentWorkspaceDir };
  }

  function startTaskCheckpoint(taskId = `task_${crypto.randomUUID()}`) {
    if (!currentWorkspaceDir) throw new Error('Choose a project folder before running a Work task.');
    const session = createCheckpointSession({
      taskId,
      workspaceDir: currentWorkspaceDir,
      checkpointsRoot: paths.checkpointsDir,
    });
    session.captureBefore();
    return {
      taskId,
      session,
      finish(label = 'work') {
        const diff = session.captureAfter(label);
        undoStack.push({ taskId, session, diff });
        redoStack.length = 0;
        return diff;
      },
    };
  }

  async function applySafeFileEdit({ taskCheckpoint, relPath, nextContent }) {
    if (!currentWorkspaceDir) throw new Error('Workspace folder not selected.');
    const target = assertPathInsideWorkspace(currentWorkspaceDir, relPath);
    const gate = await approvals.checkOrAsk({
      kind: 'write',
      title: `Update ${relPath}`,
      pathOrCmd: target,
    });
    if (!gate.approved) {
      return { applied: false, reason: 'approval-denied', relPath };
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, nextContent, 'utf8');
    return { applied: true, path: target, relPath };
  }

  function undoLastRun() {
    const entry = undoStack.pop();
    if (!entry) return { ok: false, reason: 'nothing-to-undo' };
    const res = entry.session.revertWholeRun();
    redoStack.push(entry);
    return { ok: true, taskId: entry.taskId, ...res };
  }

  function redoLastRun() {
    const entry = redoStack.pop();
    if (!entry) return { ok: false, reason: 'nothing-to-redo' };
    const res = entry.session.reapplyWholeRun();
    undoStack.push(entry);
    return { ok: true, taskId: entry.taskId, ...res };
  }

  function stopActiveTask() {
    if (activeTaskAbort) {
      activeTaskAbort.abort();
      activeTaskAbort = null;
      return true;
    }
    return false;
  }

  return {
    get workspaceDir() { return currentWorkspaceDir; },
    approvals,
    adapter,
    setWorkspaceFolder,
    startTaskCheckpoint,
    applySafeFileEdit,
    undoLastRun,
    redoLastRun,
    stopActiveTask,
    get undoCount() { return undoStack.length; },
    get redoCount() { return redoStack.length; },
  };
}

module.exports = {
  createWorkService,
};
