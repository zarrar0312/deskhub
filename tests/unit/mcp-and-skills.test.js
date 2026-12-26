// Tests 06-mcp-servers-and-tool-picker & 07-skills:
// Pinned MCP catalogue, official MCP SDK client connect/tools/call/crash/delete,
// per-project Tool Picker + model caps, Apache-2.0 skills, zip-slip/symlink guards, progressive SKILL.md load.

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import capsMod from '../../src/ai/config/model-tool-caps.js';
import mcpMod from '../../src/ai/mcp/manager.js';
import skillsMod from '../../src/ai/skills/manager.js';
import promptMod from '../../src/ai/gateway/prompt-builder.js';

const { getToolCapForModel, getSkillCapForModel, modelSupportsTools } = capsMod;
const { loadMcpCatalog, createMcpManager, makeToolKey } = mcpMod;
const { loadSkillsCatalog, createSkillsManager } = skillsMod;
const { buildSixBlockMessages } = promptMod;

function buildTestZip(entries) {
  // Minimal valid stored (compression=0) ZIP builder for testing zip-slip & valid imports
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8');
    const dataBuf = Buffer.from(e.content || '');
    const extAttrs = e.isSymlink ? (0o120777 << 16) : 0;

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);

    locals.push(local, dataBuf);

    const cd = Buffer.alloc(46 + nameBuf.length);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(0x031e, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0, 10);
    cd.writeUInt32LE(dataBuf.length, 20);
    cd.writeUInt32LE(dataBuf.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(extAttrs >>> 0, 38);
    cd.writeUInt32LE(offset, 42);
    nameBuf.copy(cd, 46);

    centrals.push(cd);
    offset += local.length + dataBuf.length;
  }

  const cdBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...locals, cdBuf, eocd]);
}

describe('06-mcp-servers-and-tool-picker & 07-skills', () => {
  it('06: enforces exact model caps (4/5/10) and tool support detection', () => {
    expect(getToolCapForModel('qwen3.5:2b')).toBe(4);
    expect(getToolCapForModel('phi4-mini')).toBe(4);
    expect(getToolCapForModel('qwen3.5:9b')).toBe(5);
    expect(getToolCapForModel('granite4.2:8b')).toBe(5);
    expect(getToolCapForModel('qwen3.5:35b')).toBe(10);
    expect(getToolCapForModel('devstral-small-2:24b')).toBe(10);
    expect(getToolCapForModel('unknown:model')).toBe(4);

    expect(getSkillCapForModel('qwen3.5:2b')).toBe(3);
    expect(getSkillCapForModel('qwen3.5:9b')).toBe(5);

    expect(modelSupportsTools('qwen3.5:2b', ['completion', 'tools'])).toBe(true);
    expect(modelSupportsTools('qwen3-vl:2b-instruct', ['completion', 'vision'])).toBe(false);
  });

  it('06: manages MCP lifecycle, SDK connect/listTools/callTool, folder scoping, crash failure, cap overflow, and safe delete', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-mcp-'));
    const userFolder = path.join(tmp, 'user-project');
    fs.mkdirSync(userFolder, { recursive: true });
    fs.writeFileSync(path.join(userFolder, 'hello.txt'), 'world', 'utf8');

    const spawnedTransports = [];
    const fakeSdkLoader = () => ({
      Client: class FakeClient {
        async connect(t) { this.t = t; spawnedTransports.push(t); }
        async listTools() {
          return {
            tools: [
              { name: 'read_text_file', description: 'Read text file' },
              { name: 'write_file', description: 'Write text file' },
              { name: 'list_directory', description: 'List dir' },
              { name: 'search_files', description: 'Search files' },
              { name: 'get_file_info', description: 'File info' },
            ],
          };
        }
        async callTool({ name, arguments: args }) {
          return { isError: false, content: [{ type: 'text', text: `called ${name} on ${args.path}` }] };
        }
        async close() {}
      },
      StdioClientTransport: class FakeStdio {
        constructor(opts) { this.opts = opts; this.closed = false; }
        async close() { this.closed = true; }
      },
      StreamableHTTPClientTransport: class FakeHttp {
        constructor(url) { this.url = url; }
        async close() {}
      },
    });

    try {
      const cat = loadMcpCatalog();
      expect(cat).toHaveLength(10);

      const mgr = createMcpManager({
        userDataDir: tmp,
        checkRuntimeFn: (rt) => (rt === 'uvx' ? { ok: false, error: 'uv missing' } : { ok: true, command: 'npx' }),
        sdkLoader: fakeSdkLoader,
      });

      // Requires folder for filesystem
      const noFolder = await mgr.installServer('filesystem', { folders: [] });
      expect(noFolder.ok).toBe(false);

      // Missing uvx shows clear runtime error
      const uvErr = await mgr.installServer('time');
      expect(uvErr.ok).toBe(false);
      expect(uvErr.error).toContain('uv missing');

      // Install filesystem with user folder -> working after connect + listTools
      const okInst = await mgr.installServer('filesystem', { folders: [userFolder], enable: true });
      expect(okInst.ok).toBe(true);
      expect(mgr.listServersState().find((s) => s.id === 'filesystem').state).toBe('working');

      // Read-only call returns untrustedData wrapper; mutating write_file requires approval
      const readRes = await mgr.callTool('filesystem', 'read_text_file', { path: path.join(userFolder, 'hello.txt') });
      expect(readRes.untrustedData).toBe(true);
      const mutBlocked = await mgr.callTool('filesystem', 'write_file', { path: 'x.txt' }, { approved: false });
      expect(mutBlocked.requiresApproval).toBe(true);

      // Simulate unexpected exit: 1 auto-restart, then failed if closed again
      const t0 = spawnedTransports[0];
      t0.onclose();
      await new Promise((r) => setTimeout(r, 20));
      expect(spawnedTransports.length).toBe(2);
      spawnedTransports[1].onclose();
      expect(mgr.listServersState().find((s) => s.id === 'filesystem').state).toBe('failed');

      // Recover & test per-project Tool Picker + model cap switching
      await mgr.startServer('filesystem');
      const keys5 = ['read_text_file', 'write_file', 'list_directory', 'search_files', 'get_file_info'].map((n) => makeToolKey('filesystem', n));
      const setOk5 = mgr.setProjectToolSelection('proj-1', keys5, 'qwen3.5:9b');
      expect(setOk5.ok).toBe(true);
      expect(setOk5.state.selectedCount).toBe(5);

      const blockedSmall = mgr.setProjectToolSelection('proj-1', keys5, 'qwen3.5:2b');
      expect(blockedSmall.ok).toBe(false);
      expect(blockedSmall.overCap).toBe(true);

      const switchState = mgr.getToolPickerState('proj-1', 'qwen3.5:2b');
      expect(switchState.overCap).toBe(true);
      expect(switchState.excessCount).toBe(1);

      // Disable & Delete -> stops server, removes config, NEVER deletes userFolder!
      await mgr.setEnabled('filesystem', false);
      expect(mgr.listServersState().find((s) => s.id === 'filesystem').state).toBe('installed_off');

      await mgr.deleteServer('filesystem');
      expect(mgr.listServersState().find((s) => s.id === 'filesystem').installed).toBe(false);
      expect(fs.existsSync(path.join(userFolder, 'hello.txt'))).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('07: excludes docx/pdf/pptx/xlsx, blocks zip-slip & symlinks, loads full SKILL.md only on matching questions', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-skills-'));
    try {
      const cat = loadSkillsCatalog();
      const names = cat.map((s) => s.name);
      expect(cat).toHaveLength(10);
      for (const banned of ['docx', 'pdf', 'pptx', 'xlsx']) {
        expect(names).not.toContain(banned);
      }

      const logEvents = [];
      const mgr = createSkillsManager({
        userDataDir: tmp,
        logger: { info: (_t, data, msg) => logEvents.push({ data, msg }) },
      });

      // Preview before install + install catalogue skill
      const preview = mgr.previewCatalogSkill('frontend-design');
      expect(preview.ok).toBe(true);
      expect(preview.skillMd).toContain('Frontend Design');

      const inst = mgr.installFromCatalog('frontend-design', { enable: true });
      expect(inst.ok).toBe(true);
      expect(fs.existsSync(path.join(tmp, 'skills', 'frontend-design', 'SKILL.md'))).toBe(true);

      // Progressive disclosure: unrelated question does NOT load full SKILL.md
      const unrelated = mgr.getPromptSkillsContext('default', 'What is the capital of France?');
      expect(unrelated.summaries).toEqual([
        { name: 'frontend-design', description: expect.stringContaining('UI layouts') },
      ]);
      expect(unrelated.loadedSkills).toHaveLength(0);

      // Matching question loads full SKILL.md & logs it
      const matched = mgr.getPromptSkillsContext('default', 'Help me with frontend design typography and accessible components');
      expect(matched.loadedSkills).toHaveLength(1);
      expect(matched.loadedSkills[0].name).toBe('frontend-design');
      expect(logEvents.some((e) => e.msg.includes('Loaded full SKILL.md for frontend-design'))).toBe(true);

      const promptMsgs = buildSixBlockMessages({
        messages: [{ role: 'user', content: 'test' }],
        skillSummaries: matched.summaries,
        loadedSkills: matched.loadedSkills,
      });
      expect(promptMsgs.some((m) => m.role === 'system' && m.content.includes('Enabled skills'))).toBe(true);

      // Scripts never auto-run
      expect(() => mgr.runSkillScript()).toThrow(/never run automatically/i);

      // Zip-slip attack rejected
      const badZip = path.join(tmp, 'evil.zip');
      fs.writeFileSync(badZip, buildTestZip([
        { name: '../outside.txt', content: 'pwn' },
        { name: 'SKILL.md', content: '---\nname: evil\ndescription: bad\n---\nhi' },
      ]));
      const badRes = mgr.installFromLocal(badZip);
      expect(badRes.ok).toBe(false);
      expect(badRes.error).toMatch(/traversal|Unsafe/i);

      // Symlink in ZIP rejected
      const symZip = path.join(tmp, 'sym.zip');
      fs.writeFileSync(symZip, buildTestZip([
        { name: 'SKILL.md', content: '---\nname: sym\ndescription: sym\n---\n', isSymlink: true },
      ]));
      expect(mgr.installFromLocal(symZip).ok).toBe(false);

      // Valid local ZIP installs & deletes cleanly
      const goodZip = path.join(tmp, 'good.zip');
      fs.writeFileSync(goodZip, buildTestZip([
        { name: 'my-local/SKILL.md', content: '---\nname: my-local\ndescription: Custom local helper.\n---\n# My Local' },
        { name: 'my-local/scripts/run.js', content: 'console.log(1)' },
      ]));
      const goodRes = mgr.installFromLocal(goodZip);
      expect(goodRes.ok).toBe(true);
      expect(goodRes.skill.scripts).toContain('scripts/run.js');

      // Skill picker cap (3 for small model)
      const capCheck = mgr.setProjectSkillSelection('default', ['a', 'b', 'c', 'd'], 'qwen3.5:2b');
      expect(capCheck.ok).toBe(false);
      expect(capCheck.overCap).toBe(true);

      mgr.deleteSkill('my-local');
      expect(fs.existsSync(path.join(tmp, 'skills', 'my-local'))).toBe(false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
