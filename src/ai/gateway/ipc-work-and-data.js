// Electron IPC handlers for P7 Vision/Compaction/Export, P8 Work Mode (OpenCode), and P9 Local Tools & Capture.

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { inspectImageWithVision } = require('../vision');
const { compactConversation, exportAiDataToZip } = require('../memory/compact-export');
const { resolveTagForRole, loadCatalog } = require('../models/catalog');
const { assertPathInsideWorkspace } = require('../work/folder-guard');
const { countsFor, detectOutsideEdits, readCheckpointFileContent, formatSummaryLine } = require('../work/review-summary');
const { LOCAL_TOOL_ENTRIES, THIS_COMPUTER_FOLDER } = require('./local-tools-catalog');

const IGNORED_WORK_NAMES = new Set(['.git', 'node_modules', '.cache', 'dist', 'release']);
function isSensitiveOrIgnored(name) {
  const lower = String(name || '').toLowerCase();
  return (
    IGNORED_WORK_NAMES.has(lower) ||
    lower === '.env' ||
    lower.startsWith('.env.') ||
    lower.includes('secret') ||
    lower.endsWith('.pem') ||
    lower.endsWith('.key')
  );
}

function listWorkspaceFilesShallow(dir, baseDir, out = [], depth = 0) {
  if (depth > 3 || out.length >= 250) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (isSensitiveOrIgnored(ent.name)) continue;
    const full = path.join(dir, ent.name);
    const rel = path.relative(baseDir, full).replace(/\\/g, '/');
    if (ent.isDirectory()) {
      listWorkspaceFilesShallow(full, baseDir, out, depth + 1);
    } else if (ent.isFile()) {
      out.push({ path: rel, size: fs.statSync(full).size });
    }
    if (out.length >= 250) break;
  }
  return out;
}

function registerWorkAndDataHandlers({
  handle,
  ok,
  fail,
  ensureStarted,
  getWorkService,
  library = null,
  emit = null,
}) {
  let latestCheckpoint = null;

  handle('ai:visionInspect', async (payload = {}) => {
    const gw = await ensureStarted();
    const res = await inspectImageWithVision({
      engineClient: gw.engine.client,
      imageInput: payload.imageInput || payload.imagePath || payload.base64,
      prompt: payload.prompt || 'Describe this image concisely.',
    });
    return ok(res);
  });

  handle('ai:compactConversation', async (payload = {}) => {
    const gw = await ensureStarted();
    const cat = loadCatalog();
    const modelTag = resolveTagForRole('chat-default', cat);
    const res = await compactConversation({
      db: gw.db,
      engineClient: gw.engine.client,
      conversationId: payload.conversationId,
      modelTag,
    });
    return ok(res);
  });

  handle('ai:exportData', async (payload = {}) => {
    const gw = await ensureStarted();
    const res = exportAiDataToZip({
      db: gw.db,
      exportsDir: gw.paths.exportsDir,
      filename: payload.filename || null,
    });
    return ok(res);
  });

  handle('ai:deleteAllData', async () => {
    const gw = await ensureStarted();
    gw.db.deleteAllData();
    return ok({ wiped: true });
  });

  handle('ai:conversationPin', async (payload = {}) => {
    const gw = await ensureStarted();
    const updated = gw.db.pinConversation(payload.id, payload.pinned !== false);
    return updated ? ok({ conversation: updated }) : fail('E-APP-002');
  });

  handle('ai:captureChat', async (payload = {}) => {
    if (!library || typeof library.addCapture !== 'function') {
      return { ok: false, error: 'Desk Hub Library is unavailable.' };
    }
    const gw = await ensureStarted();
    const conv = gw.db.getConversation(payload.conversationId);
    if (!conv) return fail('E-APP-002');
    const msgs = gw.db.listMessages(conv.id);
    const markdown = [
      `# ${conv.title || 'Local AI Chat'}`,
      '',
      `- Account: This computer`,
      `- Platform: Local AI`,
      `- Exported: ${new Date().toISOString()}`,
      '',
      ...msgs.map((m) => `### ${m.role === 'user' ? 'You' : 'Local AI'}\n\n${m.content}`),
    ].join('\n\n');

    const row = library.addCapture({
      accountId: 'this-computer',
      platformId: 'Local AI',
      title: conv.title || 'Local AI Chat',
      sourceUrl: 'http://127.0.0.1:11501',
      markdown,
    });
    return ok({ row });
  });

  handle('ai:workStatus', async () => {
    const work = getWorkService();
    return ok({
      workspaceDir: work.workspaceDir,
      undoCount: work.undoCount,
      redoCount: work.redoCount,
      pendingApprovals: work.approvals.listPending(),
      lastDiff: latestCheckpoint?.lastDiff || null,
    });
  });

  handle('ai:workSetFolder', async (folderPath) => {
    const work = getWorkService();
    const res = work.setWorkspaceFolder(folderPath);
    return res.ok ? ok(res) : { ok: false, error: res.reason };
  });

  handle('ai:workListFiles', async () => {
    const work = getWorkService();
    if (!work.workspaceDir) return ok({ files: [] });
    return ok({ files: listWorkspaceFilesShallow(work.workspaceDir, work.workspaceDir) });
  });

  handle('ai:workReadFile', async (relPath) => {
    const work = getWorkService();
    if (!work.workspaceDir) return { ok: false, error: 'Select a project folder first.' };
    if (isSensitiveOrIgnored(path.basename(String(relPath || '')))) {
      return { ok: false, error: 'This file is hidden by security ignore rules.' };
    }
    const safeAbs = assertPathInsideWorkspace(work.workspaceDir, relPath);
    const stat = fs.statSync(safeAbs);
    const maxBytes = 200 * 1024;
    const raw = fs.readFileSync(safeAbs, 'utf8').slice(0, maxBytes);
    return ok({ path: relPath, content: raw, truncated: stat.size > maxBytes });
  });

  handle('ai:workRunTask', async (payload = {}) => {
    const gw = await ensureStarted();
    const work = getWorkService();
    if (!work.workspaceDir) return { ok: false, error: 'Select a project folder before running a Work task.' };
    const prompt = String(payload.prompt || '').trim();
    if (!prompt) return fail('E-APP-002');

    const cp = work.startTaskCheckpoint();
    const runId = cp.taskId;
    const preSha = cp.session.preSha;
    gw.db.insertWorkRun({
      runId,
      threadId: payload.threadId || 'default',
      projectPath: work.workspaceDir,
      promptPreview: prompt.slice(0, 60),
      cpBefore: preSha,
      gitDir: cp.session.gitDir,
    });

    const termDir = path.join(path.dirname(cp.session.gitDir), 'terminals');
    fs.mkdirSync(termDir, { recursive: true });
    const termId = `term_${Date.now().toString(36)}`;
    const termOutPath = path.join(termDir, `${termId}.log`);
    gw.db.upsertWorkTerminal({
      terminalId: termId,
      runId,
      command: `opencode run "${prompt.slice(0, 80)}"`,
      cwd: work.workspaceDir,
      status: 'running',
      outputPath: termOutPath,
    });

    await work.adapter.ensureInstalled();

    let output = '';
    try {
      const gwInfo = gw.status();
      const res = await work.adapter.runHeadless({
        workspaceDir: work.workspaceDir,
        prompt,
        gatewayBaseUrl: gwInfo.baseUrl,
        bearerToken: gw.getBearerToken(),
        modelRole: payload.modelRole || 'chat-default',
        onOutput: (chunk) => {
          output += chunk;
          if (emit) emit('aiStream', { kind: 'work-output', runId, terminalId: termId, chunk });
        },
      });
      output = res.stdout || output;
      fs.writeFileSync(termOutPath, String(output).slice(0, 1024 * 1024), 'utf8');
      gw.db.upsertWorkTerminal({
        terminalId: termId,
        runId,
        command: `opencode run "${prompt.slice(0, 80)}"`,
        cwd: work.workspaceDir,
        status: res.code === 0 ? 'exited' : 'exited',
        exitCode: res.code ?? 0,
        endedAt: new Date().toISOString(),
        outputPath: termOutPath,
      });

      const diff = cp.finish(prompt.slice(0, 60));
      const computed = countsFor({ gitDir: cp.session.gitDir, workspaceDir: work.workspaceDir, cpA: preSha, cpB: diff.postSha });
      gw.db.finishWorkRun(runId, {
        cpAfter: diff.postSha,
        status: res.code === 0 ? 'done' : 'error',
        filesChanged: computed.totals.filesChanged,
        linesAdded: computed.totals.added,
        linesRemoved: computed.totals.removed,
      });
      latestCheckpoint = { runId, session: cp.session, lastDiff: diff };
      return ok({ runId, output, exitCode: res.code, diff, counts: computed, workspaceDir: work.workspaceDir });
    } catch (err) {
      fs.writeFileSync(termOutPath, String(output || err.message).slice(0, 1024 * 1024), 'utf8');
      gw.db.upsertWorkTerminal({
        terminalId: termId,
        runId,
        command: `opencode run "${prompt.slice(0, 80)}"`,
        cwd: work.workspaceDir,
        status: 'exited',
        exitCode: 1,
        endedAt: new Date().toISOString(),
        outputPath: termOutPath,
      });
      const diff = cp.finish('work-error');
      const computed = countsFor({ gitDir: cp.session.gitDir, workspaceDir: work.workspaceDir, cpA: preSha, cpB: diff.postSha });
      gw.db.finishWorkRun(runId, {
        cpAfter: diff.postSha,
        status: 'error',
        filesChanged: computed.totals.filesChanged,
        linesAdded: computed.totals.added,
        linesRemoved: computed.totals.removed,
      });
      latestCheckpoint = { runId, session: cp.session, lastDiff: diff };
      return { ok: false, runId, error: err.message || 'Work task failed.', diff, counts: computed };
    }
  });

  handle('ai:workRunsList', async () => {
    const gw = await ensureStarted();
    const work = getWorkService();
    const runs = gw.db.listWorkRuns({ projectPath: work.workspaceDir || null, limit: 30 }).map((r) => {
      const terms = gw.db.listWorkTerminalsForRun(r.run_id).map((t) => {
        let outputPreview = '';
        if (t.output_path && fs.existsSync(t.output_path)) {
          outputPreview = fs.readFileSync(t.output_path, 'utf8').slice(0, 20 * 1024);
        }
        return { ...t, outputPreview };
      });
      return {
        ...r,
        terminals: terms,
        summaryText: formatSummaryLine(
          { filesChanged: r.files_changed, added: r.lines_added, removed: r.lines_removed },
          terms.length,
        ),
      };
    });
    return ok({ runs });
  });

  handle('ai:workReviewDiff', async (payload = {}) => {
    const gw = await ensureStarted();
    const work = getWorkService();
    const runs = gw.db.listWorkRuns({ projectPath: work.workspaceDir || null, limit: 50 });
    const curRun = payload.runId ? gw.db.getWorkRun(payload.runId) : runs[0];
    if (!curRun) return { ok: false, error: 'Run not found.' };

    const curIdx = runs.findIndex((r) => r.run_id === curRun.run_id);
    const prevRun = curIdx >= 0 && curIdx + 1 < runs.length ? runs[curIdx + 1] : null;
    const compareMode = payload.compareMode === 'previous' && prevRun ? 'previous' : 'current';
    const targetRun = compareMode === 'previous' ? prevRun : curRun;

    const cpA = targetRun.cp_before;
    const cpB = targetRun.cp_after || 'WORKING_TREE';
    const counts = countsFor({
      gitDir: targetRun.git_dir,
      workspaceDir: targetRun.project_path,
      cpA,
      cpB: cpB === 'WORKING_TREE' ? null : cpB,
    });
    const outsideEdits = prevRun
      ? detectOutsideEdits({
          gitDir: curRun.git_dir,
          workspaceDir: curRun.project_path,
          prevAfterSha: prevRun.cp_after,
          curBeforeSha: curRun.cp_before,
        })
      : [];

    let fileDiff = null;
    if (payload.relPath) {
      const before = readCheckpointFileContent({ gitDir: targetRun.git_dir, workspaceDir: targetRun.project_path, sha: cpA, relPath: payload.relPath });
      const after = readCheckpointFileContent({ gitDir: targetRun.git_dir, workspaceDir: targetRun.project_path, sha: cpB, relPath: payload.relPath });
      fileDiff = { relPath: payload.relPath, before, after };
    }

    return ok({
      run: curRun,
      compareMode,
      hasPreviousRun: Boolean(prevRun),
      previousRunId: prevRun?.run_id || null,
      counts,
      outsideEdits,
      fileDiff,
    });
  });

  handle('ai:workOpenExternal', async (relPath) => {
    const work = getWorkService();
    if (!work.workspaceDir) return { ok: false, error: 'Select a project folder first.' };
    const safeAbs = assertPathInsideWorkspace(work.workspaceDir, relPath);
    try {
      const { shell } = require('electron');
      if (shell && typeof shell.openPath === 'function') await shell.openPath(safeAbs);
    } catch {}
    return ok({ opened: safeAbs });
  });

  handle('ai:workRevertRun', async (runId) => {
    const gw = await ensureStarted();
    const run = runId ? gw.db.getWorkRun(runId) : null;
    if (run && run.cp_before && run.git_dir) {
      const { createCheckpointSession } = require('../work/checkpoints');
      const sess = createCheckpointSession({ taskId: run.run_id, workspaceDir: run.project_path, checkpointsRoot: path.dirname(path.dirname(run.git_dir)) });
      // Checkout exact cp_before directly via work service undo or git reset of run
      const diffRes = require('../work/review-summary').countsFor({ gitDir: run.git_dir, workspaceDir: run.project_path, cpA: run.cp_before, cpB: run.cp_after });
      for (const f of diffRes.files) {
        if (f.status === 'added') fs.rmSync(assertPathInsideWorkspace(run.project_path, f.path), { force: true });
        else require('node:child_process').execFileSync('git', ['-c', 'core.autocrlf=false', `--git-dir=${run.git_dir}`, `--work-tree=${run.project_path}`, 'checkout', run.cp_before, '--', f.path], { windowsHide: true });
      }
      return ok({ restoredCommit: run.cp_before });
    }
    return ok(getWorkService().undoLastRun());
  });

  handle('ai:workStopTerminal', async (payload = {}) => {
    const gw = await ensureStarted();
    const work = getWorkService();
    const stopped = work.stopActiveTask();
    if (payload.terminalId) {
      gw.db.upsertWorkTerminal({
        terminalId: payload.terminalId,
        runId: payload.runId || '',
        command: payload.command || '',
        cwd: work.workspaceDir || '',
        status: 'stopped',
        endedAt: new Date().toISOString(),
      });
    }
    return ok({ stopped });
  });

  handle('ai:workApprove', async (payload = {}) => {
    const work = getWorkService();
    const resolved = work.approvals.resolveApproval(payload.id, payload.choice || 'deny');
    return ok({ resolved });
  });

  handle('ai:workUndo', async () => ok(getWorkService().undoLastRun()));
  handle('ai:workRedo', async () => ok(getWorkService().redoLastRun()));

  handle('ai:workRevertFile', async (relPath) => {
    if (!latestCheckpoint?.session) return { ok: false, error: 'No checkpoint available.' };
    return ok(latestCheckpoint.session.revertSingleFile(relPath));
  });

  handle('ai:localToolsList', async () => {
    return ok({
      entries: LOCAL_TOOL_ENTRIES,
      folder: THIS_COMPUTER_FOLDER,
    });
  });
}

module.exports = {
  registerWorkAndDataHandlers,
};
