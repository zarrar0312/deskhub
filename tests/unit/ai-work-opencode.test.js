// P8 Work Mode tests: Folder guard (roots, Windows, DeskHub, UNC, traversal), approvals, shadow-git checkpoints, undo/redo, OpenCode config.

import { describe, it, expect, afterEach } from 'vitest';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { validateWorkspaceFolder, assertPathInsideWorkspace } = require('../../src/ai/work/folder-guard');
const { createApprovalController } = require('../../src/ai/work/approvals');
const { createCheckpointSession } = require('../../src/ai/work/checkpoints');
const { createWorkService } = require('../../src/ai/work');
const { buildOpenCodeConfig } = require('../../src/ai/work/opencode-adapter');

const temps = [];
function makeTmpDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-p8-'));
  temps.push(dir);
  return dir;
}

afterEach(() => {
  while (temps.length > 0) {
    fs.rmSync(temps.pop(), { recursive: true, force: true });
  }
});

describe('P8 Work Mode, Folder Guard, Approvals & Checkpoints', () => {
  it('blocks drive roots, Windows system folders, UNC paths, DeskHub dirs, and .. escapes', () => {
    expect(validateWorkspaceFolder('C:\\').ok).toBe(false);
    expect(validateWorkspaceFolder('C:\\Windows\\System32').ok).toBe(false);
    expect(validateWorkspaceFolder('\\\\server\\share\\folder').ok).toBe(false);
    expect(validateWorkspaceFolder(path.join(os.homedir(), 'AppData', 'Roaming', 'DeskHub')).ok).toBe(false);

    const project = makeTmpDir();
    const check = validateWorkspaceFolder(project);
    expect(check.ok).toBe(true);
    expect(() => assertPathInsideWorkspace(project, '..\\outside.txt')).toThrow(/escapes/i);
    expect(assertPathInsideWorkspace(project, 'src/app.js')).toBe(path.join(project, 'src', 'app.js'));
  });

  it('requires explicit approval for writes, supports allow-task for same kind, and respects deny', async () => {
    const prompts = [];
    const ctrl = createApprovalController({
      onRequest: (req) => prompts.push(req),
    });

    const p1 = ctrl.checkOrAsk({ kind: 'write', title: 'Write a.txt', pathOrCmd: 'a.txt' });
    expect(ctrl.listPending().length).toBe(1);
    ctrl.resolveApproval(prompts[0].id, 'deny');
    expect((await p1).approved).toBe(false);

    const p2 = ctrl.checkOrAsk({ kind: 'write', title: 'Write b.txt', pathOrCmd: 'b.txt' });
    ctrl.resolveApproval(prompts[1].id, 'allow-task');
    expect((await p2).approved).toBe(true);

    // Subsequent write in same task auto-approved without queueing new prompt
    const p3 = await ctrl.checkOrAsk({ kind: 'write', title: 'Write c.txt', pathOrCmd: 'c.txt' });
    expect(p3.approved).toBe(true);
    expect(p3.sessionRule).toBe(true);

    // Exec still asks!
    const p4 = ctrl.checkOrAsk({ kind: 'exec', title: 'Run tests', pathOrCmd: 'npm test' });
    expect(ctrl.listPending().length).toBe(1);
    ctrl.resolveApproval(prompts[2].id, 'allow');
    expect((await p4).approved).toBe(true);
  });

  it('tracks +/- diffs and cleanly reverts single files, undoes runs, and redoes runs', () => {
    const aiRoot = makeTmpDir();
    const project = makeTmpDir();
    fs.writeFileSync(path.join(project, 'hello.txt'), 'line 1\nline 2\n', 'utf8');

    const svc = createWorkService({ aiRoot });
    expect(svc.setWorkspaceFolder(project).ok).toBe(true);

    const cp = svc.startTaskCheckpoint('task-1');
    fs.writeFileSync(path.join(project, 'hello.txt'), 'line 1\nline 2 changed\nline 3\n', 'utf8');
    fs.writeFileSync(path.join(project, 'added.txt'), 'brand new\n', 'utf8');
    const diff = cp.finish('update hello and add file');

    expect(diff.files.some((f) => f.path === 'hello.txt' && f.added >= 1)).toBe(true);
    expect(diff.files.some((f) => f.path === 'added.txt')).toBe(true);

    // Revert just added.txt
    cp.session.revertSingleFile('added.txt');
    expect(fs.existsSync(path.join(project, 'added.txt'))).toBe(false);
    expect(fs.readFileSync(path.join(project, 'hello.txt'), 'utf8')).toContain('line 3');

    // Undo whole run
    expect(svc.undoLastRun().ok).toBe(true);
    expect(fs.readFileSync(path.join(project, 'hello.txt'), 'utf8')).toBe('line 1\nline 2\n');

    // Redo whole run
    expect(svc.redoLastRun().ok).toBe(true);
    expect(fs.readFileSync(path.join(project, 'hello.txt'), 'utf8')).toContain('line 2 changed');
  });

  it('writes isolated OpenCode config pointed strictly at local 127.0.0.1 gateway with 32k ctx', () => {
    const cfg = buildOpenCodeConfig({
      gatewayBaseUrl: 'http://127.0.0.1:11501',
      bearerToken: 'secret-tok',
      modelRole: 'chat-default',
    });
    expect(cfg.autoupdate).toBe(false);
    expect(cfg.share).toBe('disabled');
    expect(cfg.provider['deskhub-local'].options.baseURL).toBe('http://127.0.0.1:11501/v1');
    expect(cfg.provider['deskhub-local'].models['chat-default'].limit.context).toBe(32768);
  });
});
