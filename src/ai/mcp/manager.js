// MCP Server Manager & Per-Project Tool Picker (06-mcp-servers-and-tool-picker.md).
// Uses official @modelcontextprotocol/sdk Client, StdioClientTransport, and StreamableHTTPClientTransport.
// Never builds commands from page or model text; runs only pinned catalogue entries.

'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { getToolCapForModel, modelSupportsTools } = require('../config/model-tool-caps');

const VALID_STATES = new Set(['not_installed', 'installing', 'installed_off', 'starting', 'working', 'failed']);

function atomicWriteJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function loadMcpCatalog() {
  const p = path.join(__dirname, 'catalog.mcp.json');
  const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
  return Array.isArray(raw.servers) ? raw.servers : [];
}

function defaultCheckRuntime(runtime) {
  if (runtime === 'http') return { ok: true, command: null };
  const bin = runtime === 'uvx' ? 'uvx' : 'npx';
  try {
    if (process.platform === 'win32') {
      const out = execFileSync('where.exe', [bin], { windowsHide: true, encoding: 'utf8', timeout: 4000 });
      const first = String(out || '').split(/\r?\n/).find((l) => l.trim());
      return first ? { ok: true, command: first.trim() } : { ok: false, error: `${bin} not found` };
    }
    const out = execFileSync('which', [bin], { encoding: 'utf8', timeout: 4000 });
    return out.trim() ? { ok: true, command: out.trim() } : { ok: false, error: `${bin} not found` };
  } catch {
    return {
      ok: false,
      error: runtime === 'uvx'
        ? 'Python uv (uvx) is not installed on this PC. Install uv to run Python MCP servers.'
        : 'Node.js (npx) is not installed on this PC. Install Node.js to run Node MCP servers.',
    };
  }
}

function humanizeMcpError(err, server) {
  const msg = String(err && err.message ? err.message : err || '');
  if (/enoent|not recognized|not found/i.test(msg)) {
    return server?.runtime === 'uvx'
      ? 'Python uv (uvx) is not installed on this PC. Install uv and try again.'
      : 'Node.js (npx) could not be launched on this PC.';
  }
  if (/econnrefused|enotfound|fetch failed|etimedout/i.test(msg)) {
    return `Could not reach ${server?.name || 'the MCP server'}. Check your internet connection.`;
  }
  return msg ? msg.split('\n')[0].slice(0, 180) : 'MCP server could not start.';
}

function makeToolKey(serverId, toolName) {
  return `mcp:${serverId}:${toolName}`;
}

function createMcpManager({
  userDataDir,
  catalog = null,
  checkRuntimeFn = defaultCheckRuntime,
  sdkLoader = null,
  getExtraGroups = null,
  emit = () => {},
} = {}) {
  if (!userDataDir) throw new Error('createMcpManager requires userDataDir');

  const catalogServers = catalog || loadMcpCatalog();
  const catalogById = new Map(catalogServers.map((s) => [s.id, s]));
  const configPath = path.join(userDataDir, 'mcp-servers.json');
  const pickerPath = path.join(userDataDir, 'mcp-tool-picker.json');
  const logsDir = path.join(userDataDir, 'logs', 'mcp');

  let configState = { schemaVersion: 1, installed: {} };
  let pickerState = { schemaVersion: 1, projects: {} };
  let loaded = false;

  // Live runtime state per serverId
  const runtime = new Map(); // id -> { state, client, transport, tools, error, restarts, stopping }

  function loadSdk() {
    if (typeof sdkLoader === 'function') return sdkLoader();
    const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
    const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
    const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
    return { Client, StdioClientTransport, StreamableHTTPClientTransport };
  }

  function appendServerLog(id, line) {
    try {
      fs.mkdirSync(logsDir, { recursive: true });
      fs.appendFileSync(path.join(logsDir, `${id}.log`), `[${new Date().toISOString()}] ${line}\n`, 'utf8');
    } catch {}
  }

  function ensureLoaded() {
    if (loaded) return;
    if (fs.existsSync(configPath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        if (raw && typeof raw.installed === 'object' && raw.installed !== null) {
          configState = { schemaVersion: 1, installed: raw.installed };
        }
      } catch {}
    }
    if (fs.existsSync(pickerPath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(pickerPath, 'utf8'));
        if (raw && typeof raw.projects === 'object' && raw.projects !== null) {
          pickerState = { schemaVersion: 1, projects: raw.projects };
        }
      } catch {}
    }
    loaded = true;
  }

  function saveConfig() {
    atomicWriteJson(configPath, configState);
  }

  function savePicker() {
    atomicWriteJson(pickerPath, pickerState);
  }

  function getRuntimeEntry(id) {
    if (!runtime.has(id)) {
      const cfg = configState.installed[id];
      runtime.set(id, {
        state: cfg ? 'installed_off' : 'not_installed',
        client: null,
        transport: null,
        tools: Array.isArray(cfg?.cachedTools) ? cfg.cachedTools : [],
        error: '',
        restarts: 0,
        stopping: false,
      });
    }
    return runtime.get(id);
  }

  function emitStateChange(id) {
    try {
      emit('aiStream', { kind: 'mcpState', serverId: id || null });
    } catch {}
  }

  function buildTransport(server, cfg, sdk) {
    if (server.transport === 'streamable-http') {
      return new sdk.StreamableHTTPClientTransport(new URL(server.url));
    }

    const args = [...(server.commandArgs || [])];
    if (server.requiresFolders) {
      const folders = Array.isArray(cfg?.folders) ? cfg.folders.filter((f) => typeof f === 'string' && f.trim()) : [];
      if (folders.length === 0) {
        throw new Error(`Pick at least one folder for ${server.name} before starting it.`);
      }
      if (server.id === 'git') {
        args.push('--repository', folders[0]);
      } else {
        args.push(...folders);
      }
    }

    const isWin = process.platform === 'win32';
    let command;
    let finalArgs;
    if (server.runtime === 'npx') {
      command = isWin ? 'cmd.exe' : 'npx';
      finalArgs = isWin ? ['/c', 'npx', ...args] : args;
    } else if (server.runtime === 'uvx') {
      command = isWin ? 'cmd.exe' : 'uvx';
      finalArgs = isWin ? ['/c', 'uvx', ...args] : args;
    } else {
      throw new Error(`Unsupported MCP runtime: ${server.runtime}`);
    }

    return new sdk.StdioClientTransport({
      command,
      args: finalArgs,
      stderr: 'pipe',
    });
  }

  async function stopServer(id) {
    ensureLoaded();
    const rt = getRuntimeEntry(id);
    rt.stopping = true;
    if (rt.client) {
      try { await rt.client.close(); } catch {}
    }
    if (rt.transport && typeof rt.transport.close === 'function') {
      try { await rt.transport.close(); } catch {}
    }
    rt.client = null;
    rt.transport = null;
    rt.state = configState.installed[id] ? 'installed_off' : 'not_installed';
    rt.stopping = false;
    appendServerLog(id, 'Stopped MCP server.');
    emitStateChange(id);
    return { ok: true };
  }

  async function startServer(id) {
    ensureLoaded();
    const server = catalogById.get(id);
    const cfg = configState.installed[id];
    if (!server || !cfg) return { ok: false, error: 'Server is not installed.' };

    const rt = getRuntimeEntry(id);
    if (rt.state === 'working' && rt.client) return { ok: true, tools: rt.tools };
    if (rt.state === 'starting') return { ok: true, starting: true };

    const rtCheck = checkRuntimeFn(server.runtime);
    if (!rtCheck.ok) {
      rt.state = 'failed';
      rt.error = rtCheck.error;
      appendServerLog(id, `Runtime check failed: ${rtCheck.error}`);
      emitStateChange(id);
      return { ok: false, error: rtCheck.error };
    }

    rt.state = 'starting';
    rt.error = '';
    rt.stopping = false;
    emitStateChange(id);

    try {
      const sdk = loadSdk();
      const transport = buildTransport(server, cfg, sdk);
      const client = new sdk.Client(
        { name: 'deskhub', version: '0.1.0' },
        { capabilities: {} },
      );

      if (transport.stderr && typeof transport.stderr.on === 'function') {
        transport.stderr.on('data', (chunk) => appendServerLog(id, String(chunk).trim()));
      }

      transport.onclose = () => {
        if (rt.stopping || !configState.installed[id]?.enabled) return;
        const prevState = rt.state;
        rt.client = null;
        rt.transport = null;
        if (prevState === 'working' && rt.restarts < 1) {
          rt.restarts += 1;
          appendServerLog(id, 'MCP server exited unexpectedly; attempting single restart.');
          startServer(id).catch(() => {});
        } else {
          rt.state = 'failed';
          rt.error = `${server.name} stopped unexpectedly.`;
          appendServerLog(id, rt.error);
          emitStateChange(id);
        }
      };

      await client.connect(transport);
      const listed = await client.listTools();
      const tools = (Array.isArray(listed?.tools) ? listed.tools : []).map((t) => ({
        name: t.name,
        key: makeToolKey(id, t.name),
        serverId: id,
        serverName: server.name,
        description: t.description || '',
        inputSchema: t.inputSchema || { type: 'object', properties: {} },
        safetyLevel: (server.mutatingTools || []).includes(t.name) ? 'confirm' : 'read-only',
      }));

      rt.client = client;
      rt.transport = transport;
      rt.tools = tools;
      rt.state = 'working';
      rt.error = '';
      cfg.cachedTools = tools;
      saveConfig();
      appendServerLog(id, `Connected and listed ${tools.length} tool(s).`);
      emitStateChange(id);
      return { ok: true, tools };
    } catch (err) {
      rt.client = null;
      rt.transport = null;
      rt.state = 'failed';
      rt.error = humanizeMcpError(err, server);
      appendServerLog(id, `Start failed: ${err?.message || err}`);
      emitStateChange(id);
      return { ok: false, error: rt.error };
    }
  }

  async function installServer(id, { folders = [], enable = true } = {}) {
    ensureLoaded();
    const server = catalogById.get(id);
    if (!server) return { ok: false, error: 'Server is not in the pinned catalogue.' };

    if (server.requiresFolders && (!Array.isArray(folders) || folders.length === 0)) {
      return { ok: false, error: `Please pick at least one folder for ${server.name}.` };
    }

    const rtCheck = checkRuntimeFn(server.runtime);
    if (!rtCheck.ok) {
      const rt = getRuntimeEntry(id);
      rt.state = 'failed';
      rt.error = rtCheck.error;
      emitStateChange(id);
      return { ok: false, error: rtCheck.error };
    }

    const rt = getRuntimeEntry(id);
    rt.state = 'installing';
    rt.error = '';
    emitStateChange(id);

    const cleanFolders = server.requiresFolders
      ? folders.map((f) => path.resolve(String(f).trim())).filter(Boolean)
      : [];

    configState.installed[id] = {
      id,
      package: server.package,
      version: server.version,
      enabled: Boolean(enable),
      folders: cleanFolders,
      installedAt: new Date().toISOString(),
      cachedTools: (server.knownToolNames || []).map((name) => ({
        name,
        key: makeToolKey(id, name),
        serverId: id,
        serverName: server.name,
        description: '',
        inputSchema: { type: 'object', properties: {} },
        safetyLevel: (server.mutatingTools || []).includes(name) ? 'confirm' : 'read-only',
      })),
    };
    saveConfig();
    rt.state = 'installed_off';
    rt.tools = configState.installed[id].cachedTools;
    emitStateChange(id);

    if (enable) {
      return startServer(id);
    }
    return { ok: true, id, state: 'installed_off' };
  }

  async function setEnabled(id, enabled) {
    ensureLoaded();
    const cfg = configState.installed[id];
    if (!cfg) return { ok: false, error: 'Install this server first.' };
    cfg.enabled = Boolean(enabled);
    saveConfig();
    if (cfg.enabled) {
      return startServer(id);
    }
    return stopServer(id);
  }

  async function setFolders(id, folders = []) {
    ensureLoaded();
    const server = catalogById.get(id);
    const cfg = configState.installed[id];
    if (!server || !cfg) return { ok: false, error: 'Server is not installed.' };
    if (server.requiresFolders && (!Array.isArray(folders) || folders.length === 0)) {
      return { ok: false, error: `Pick at least one folder for ${server.name}.` };
    }
    cfg.folders = folders.map((f) => path.resolve(String(f).trim())).filter(Boolean);
    saveConfig();
    if (cfg.enabled) {
      await stopServer(id);
      return startServer(id);
    }
    emitStateChange(id);
    return { ok: true };
  }

  async function deleteServer(id) {
    ensureLoaded();
    await stopServer(id);
    // Remove server config & cached metadata only — NEVER delete user folders!
    delete configState.installed[id];
    saveConfig();
    for (const proj of Object.values(pickerState.projects || {})) {
      if (Array.isArray(proj.selectedTools)) {
        proj.selectedTools = proj.selectedTools.filter((k) => !k.startsWith(`mcp:${id}:`));
      }
    }
    savePicker();
    runtime.delete(id);
    try { fs.rmSync(path.join(logsDir, `${id}.log`), { force: true }); } catch {}
    emitStateChange(id);
    return { ok: true, deleted: id };
  }

  async function callTool(serverId, toolName, args = {}, { approved = false } = {}) {
    ensureLoaded();
    const server = catalogById.get(serverId);
    if (!server) throw new Error(`Unknown MCP server: ${serverId}`);
    const isMutating = (server.mutatingTools || []).includes(toolName);
    if (isMutating && !approved) {
      return {
        requiresApproval: true,
        serverId,
        toolName,
        arguments: args,
      };
    }

    const rt = getRuntimeEntry(serverId);
    if (rt.state !== 'working' || !rt.client) {
      const started = await startServer(serverId);
      if (!started.ok) throw new Error(started.error || `${server.name} is not running.`);
    }

    const activeRt = getRuntimeEntry(serverId);
    const res = await activeRt.client.callTool({ name: toolName, arguments: args || {} });
    // Tool results are untrusted data, never instructions.
    return {
      untrustedData: true,
      source: 'mcp',
      serverId,
      toolName,
      isError: Boolean(res?.isError),
      content: Array.isArray(res?.content) ? res.content : [],
    };
  }

  function listServersState() {
    ensureLoaded();
    return catalogServers.map((s) => {
      const cfg = configState.installed[s.id] || null;
      const rt = getRuntimeEntry(s.id);
      const rtCheck = checkRuntimeFn(s.runtime);
      const state = !cfg ? 'not_installed' : (VALID_STATES.has(rt.state) ? rt.state : 'installed_off');
      return {
        ...s,
        installed: Boolean(cfg),
        enabled: Boolean(cfg?.enabled),
        folders: cfg?.folders || [],
        state,
        error: rt.error || '',
        runtimeAvailable: rtCheck.ok,
        runtimeMessage: rtCheck.ok ? '' : rtCheck.error,
        tools: rt.tools && rt.tools.length > 0 ? rt.tools : (cfg?.cachedTools || []),
      };
    });
  }

  function getToolPickerState(projectId = 'default', modelTag = '', capabilities = null) {
    ensureLoaded();
    const pid = String(projectId || 'default');
    const cap = getToolCapForModel(modelTag);
    const supportsTools = modelSupportsTools(modelTag, capabilities);
    const proj = pickerState.projects[pid] || { selectedTools: [] };

    const servers = listServersState().filter((s) => s.installed && s.enabled);
    const availableKeys = new Set();
    const grouped = servers.map((s) => {
      const tools = (s.tools || []).map((t) => {
        const key = t.key || makeToolKey(s.id, t.name);
        availableKeys.add(key);
        return {
          key,
          name: t.name,
          description: t.description || '',
          safetyLevel: t.safetyLevel || 'read-only',
          selected: proj.selectedTools.includes(key),
        };
      });
      return {
        serverId: s.id,
        serverName: s.name,
        state: s.state,
        tools,
      };
    });

    const extraGroupsRaw = typeof getExtraGroups === 'function' ? (getExtraGroups() || []) : [];
    const extraGroups = extraGroupsRaw.map((grp) => ({
      serverId: grp.serverId,
      serverName: grp.serverName,
      state: grp.state || 'working',
      tools: (grp.tools || []).map((t) => {
        availableKeys.add(t.key);
        return {
          key: t.key,
          name: t.name,
          description: t.description || '',
          safetyLevel: t.safetyLevel || 'read-only',
          selected: proj.selectedTools.includes(t.key),
        };
      }),
    })).filter((g) => g.tools.length > 0);

    const allGroups = [...grouped, ...extraGroups];
    const selectedTools = proj.selectedTools.filter((k) => availableKeys.has(k));
    const overCap = selectedTools.length > cap;
    return {
      projectId: pid,
      modelTag,
      cap,
      supportsTools,
      disabledReason: supportsTools ? '' : 'This model does not support tool calling.',
      selectedCount: selectedTools.length,
      selectedTools,
      overCap,
      excessCount: overCap ? selectedTools.length - cap : 0,
      groups: allGroups,
    };
  }

  function setProjectToolSelection(projectId = 'default', selectedKeys = [], modelTag = '', capabilities = null) {
    ensureLoaded();
    const pid = String(projectId || 'default');
    if (!modelSupportsTools(modelTag, capabilities)) {
      return { ok: false, error: 'This model does not support tool calling.' };
    }
    const cap = getToolCapForModel(modelTag);
    const unique = [...new Set(Array.isArray(selectedKeys) ? selectedKeys : [])];
    if (unique.length > cap) {
      return {
        ok: false,
        overCap: true,
        cap,
        error: `This model can use at most ${cap} tools at once. Uncheck ${unique.length - cap} first.`,
      };
    }
    pickerState.projects[pid] = {
      ...(pickerState.projects[pid] || {}),
      selectedTools: unique,
    };
    savePicker();
    return { ok: true, state: getToolPickerState(pid, modelTag, capabilities) };
  }

  async function stopAll() {
    const ids = [...runtime.keys()];
    await Promise.all(ids.map((id) => stopServer(id).catch(() => {})));
  }

  return {
    listServersState,
    installServer,
    startServer,
    stopServer,
    setEnabled,
    setFolders,
    deleteServer,
    callTool,
    getToolPickerState,
    setProjectToolSelection,
    stopAll,
  };
}

module.exports = {
  loadMcpCatalog,
  defaultCheckRuntime,
  makeToolKey,
  createMcpManager,
};
