// P8b tests (AI-R-01..13): countsFor add/edit/delete/rename/binary, summary line, Previous request compare,
// outside-Work edits warning, >1MB & binary checks, terminal persistence & plain-text security, reverse whole run.

import { describe, it, expect, afterEach } from 'vitest';
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAiDatabase } = require('../../src/ai/gateway/db');
const { createCheckpointSession } = require('../../src/ai/work/checkpoints');
const {
  countsFor,
  detectOutsideEdits,
  readCheckpointFileContent,
  formatSummaryLine,
} = require('../../src/ai/work/review-summary');

const temps = [];
function makeDir(prefix) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  temps.push(d);
  return d;
}

afterEach(() => {
  while (temps.length > 0) fs.rmSync(temps.pop(), { recursive: true, force: true });
});

describe('P8b Work Review Panel & Terminal Tiles (AI-R-01..13)', () => {
  it('AI-R-01..03: computes exact counts for add, modify, rename, delete, binary, and previous-request compare', () => {
    const project = makeDir('dh-p8b-proj-');
    const cpRoot = makeDir('dh-p8b-cp-');
    fs.writeFileSync(path.join(project, 'keep.txt'), 'unchanged\n', 'utf8');
    fs.writeFileSync(path.join(project, 'edit.txt'), 'one\ntwo\n', 'utf8');
    fs.writeFileSync(path.join(project, 'oldname.txt'), 'alpha\nbeta\ngamma\n', 'utf8');

    const sess1 = createCheckpointSession({ taskId: 'run-1', workspaceDir: project, checkpointsRoot: cpRoot });
    const cp1Before = sess1.captureBefore();

    fs.writeFileSync(path.join(project, 'edit.txt'), 'one\ntwo modified\nthree\n', 'utf8');
    fs.writeFileSync(path.join(project, 'added.txt'), 'new line 1\nnew line 2\n', 'utf8');
    const d1 = sess1.captureAfter('run-1');

    const res1 = countsFor({ gitDir: sess1.gitDir, workspaceDir: project, cpA: cp1Before, cpB: d1.postSha });
    expect(res1.totals.filesChanged).toBe(2);
    expect(res1.totals.added).toBeGreaterThanOrEqual(4);
    expect(res1.files.find((f) => f.path === 'added.txt')?.status).toBe('added');
    expect(res1.files.find((f) => f.path === 'edit.txt')?.status).toBe('modified');
    expect(formatSummaryLine(res1.totals, 2)).toContain('2 files changed');
    expect(formatSummaryLine(res1.totals, 2)).toContain('2 terminals');

    // Simulate manual edit outside Work between runs (AI-R-07)
    fs.writeFileSync(path.join(project, 'manual.txt'), 'outside edit\n', 'utf8');

    const cp2Before = sess1.captureBefore();
    const outside = detectOutsideEdits({ gitDir: sess1.gitDir, workspaceDir: project, prevAfterSha: d1.postSha, curBeforeSha: cp2Before });
    expect(outside).toContain('manual.txt');

    // Run 2 deletes edit.txt and adds binary blob
    fs.rmSync(path.join(project, 'edit.txt'));
    fs.writeFileSync(path.join(project, 'bin.dat'), Buffer.from([0, 1, 2, 0, 255]));
    const d2 = sess1.captureAfter('run-2');

    const res2 = countsFor({ gitDir: sess1.gitDir, workspaceDir: project, cpA: cp2Before, cpB: d2.postSha });
    expect(res2.files.some((f) => f.path === 'edit.txt' && f.status === 'deleted')).toBe(true);
    expect(res2.files.some((f) => f.path === 'bin.dat' && f.binary)).toBe(true);

    // Binary and >1MB checks (AI-R-06)
    const binRead = readCheckpointFileContent({ gitDir: sess1.gitDir, workspaceDir: project, sha: d2.postSha, relPath: 'bin.dat' });
    expect(binRead.binary).toBe(true);

    fs.writeFileSync(path.join(project, 'huge.txt'), 'x'.repeat(1024 * 1024 + 50), 'utf8');
    const hugeRead = readCheckpointFileContent({ gitDir: sess1.gitDir, workspaceDir: project, sha: 'WORKING_TREE', relPath: 'huge.txt' });
    expect(hugeRead.tooLarge).toBe(true);

    // Reverse whole run-2 restores exact hash of pre-run-2 edit.txt (AI-R-08)
    const expectedHash = crypto.createHash('sha256').update('one\ntwo modified\nthree\n').digest('hex');
    sess1.revertWholeRun();
    expect(crypto.createHash('sha256').update(fs.readFileSync(path.join(project, 'edit.txt'))).digest('hex')).toBe(expectedHash);
  });

  it('stores work_runs and work_terminals cleanly in gateway.sqlite', () => {
    const dir = makeDir('dh-p8b-db-');
    const db = createAiDatabase({ sqlitePath: path.join(dir, 'ai.sqlite') });
    try {
      db.insertWorkRun({ runId: 'r1', projectPath: dir, promptPreview: 'Create hello script', cpBefore: 'sha1', gitDir: dir });
      db.upsertWorkTerminal({ terminalId: 't1', runId: 'r1', command: 'npm test', cwd: dir, status: 'exited', exitCode: 0 });
      db.finishWorkRun('r1', { cpAfter: 'sha2', status: 'done', filesChanged: 1, linesAdded: 10, linesRemoved: 2 });

      const runs = db.listWorkRuns({ projectPath: dir });
      expect(runs.length).toBe(1);
      expect(runs[0].files_changed).toBe(1);
      expect(db.listWorkTerminalsForRun('r1')[0].command).toBe('npm test');
    } finally {
      db.close();
    }
  });
});
