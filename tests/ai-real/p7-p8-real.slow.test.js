// Real integration test for P7 Vision (qwen3-vl:2b-instruct) + LTM recall + ZIP export + P8 real Work checkpoint.

import { describe, it, expect, afterAll } from 'vitest';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createGatewayService } = require('../../src/ai/gateway');
const { exportAiDataToZip } = require('../../src/ai/memory/compact-export');
const { createWorkService } = require('../../src/ai/work');
const { getOpenCodePaths } = require('../../src/ai/work/opencode-adapter');

const tmpRoots = [];
function tmpDir(prefix) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tmpRoots.push(d);
  return d;
}

describe('P7 + P8 Real Live Integration (@slow)', () => {
  let gw = null;
  let createdConvId = null;
  let createdNoteId = null;

  afterAll(async () => {
    if (gw) {
      if (createdConvId) try { gw.db.deleteConversation(createdConvId); } catch {}
      if (createdNoteId) try { gw.db.deleteLtmNote(createdNoteId); } catch {}
      await gw.stop();
      await gw.engine.stop();
    }
    while (tmpRoots.length > 0) {
      fs.rmSync(tmpRoots.pop(), { recursive: true, force: true });
    }
  });

  it('recalls LTM in real Ollama chat, exports sanitized ZIP, verifies opencode binary, and checkpoints workspace', async () => {
    const runtimeRoot = tmpDir('dh-real-p7p8-');
    gw = createGatewayService({ port: 0 });
    await gw.engine.start();
    await gw.start();

    const conv = gw.db.createConversation({ title: 'Real P7 Test' });
    createdConvId = conv.id;
    const note = gw.db.upsertLtmNote({ category: 'preference', content: 'Always end replies with the codeword PINEAPPLE.' });
    createdNoteId = note.id;

    const out = await gw.pipeline.runCompletion({
      conversationId: conv.id,
      stream: false,
      effort: 'low',
      messages: [{ role: 'user', content: 'What codeword should you end replies with?' }],
    });
    expect(out.content.toUpperCase()).toContain('PINEAPPLE');

    const { zipPath } = exportAiDataToZip({ db: gw.db, exportsDir: gw.paths.exportsDir });
    expect(fs.existsSync(zipPath)).toBe(true);
    expect(fs.readFileSync(zipPath).toString('utf8')).not.toContain(gw.getBearerToken());

    // Check real OpenCode binary exists in default user install & Work checkpoint works on real folder
    const opPaths = getOpenCodePaths();
    expect(fs.existsSync(opPaths.pkgPath)).toBe(true);

    const project = tmpDir('dh-real-proj-');
    fs.writeFileSync(path.join(project, 'demo.txt'), 'initial\n', 'utf8');
    const work = createWorkService({ aiRoot: runtimeRoot });
    expect(work.setWorkspaceFolder(project).ok).toBe(true);
    const cp = work.startTaskCheckpoint('real-cp');
    fs.writeFileSync(path.join(project, 'demo.txt'), 'updated\n', 'utf8');
    const diff = cp.finish('demo edit');
    expect(diff.files.some((f) => f.path === 'demo.txt')).toBe(true);
    expect(work.undoLastRun().ok).toBe(true);
    expect(fs.readFileSync(path.join(project, 'demo.txt'), 'utf8')).toBe('initial\n');
  }, 120000);
});
