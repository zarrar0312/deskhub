// Page 5 Plugins Registry & Lifecycle Manager (08-page5-plugins STEP 2).
// One registry across all 10 local built-in plugins; never runs npm on user machines.
// Persists { id, installed, enabled, version, settings, lastError } in AppData plugins-state.json.

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const VALID_STATES = new Set(['not_installed', 'installed-on', 'installed-off', 'working', 'failed']);

function atomicWriteJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function discoverBuiltInPlugins(baseDir = __dirname) {
  const entries = [];
  for (const dirent of fs.readdirSync(baseDir, { withFileTypes: true })) {
    if (!dirent.isDirectory()) continue;
    const folder = path.join(baseDir, dirent.name);
    const manifestPath = path.join(folder, 'manifest.json');
    const codePath = path.join(folder, 'index.js');
    if (!fs.existsSync(manifestPath) || !fs.existsSync(codePath)) continue;
    const mod = require(codePath);
    if (!mod || !mod.manifest || typeof mod.selfTest !== 'function') continue;
    entries.push({
      manifest: mod.manifest,
      selfTest: mod.selfTest,
      createTools: typeof mod.createTools === 'function' ? mod.createTools : () => [],
      folder,
    });
  }
  entries.sort((a, b) => (a.manifest.order || 99) - (b.manifest.order || 99));
  return entries;
}

function createPluginManager({
  userDataDir,
  plugins = null,
  pluginEnv = {},
  toolRegistry = null,
  logger = null,
  emit = () => {},
} = {}) {
  if (!userDataDir) throw new Error('createPluginManager requires userDataDir');

  const pluginDefs = Array.isArray(plugins) ? plugins : discoverBuiltInPlugins();
  const byId = new Map(pluginDefs.map((p) => [p.manifest.id, p]));
  const statePath = path.join(userDataDir, 'plugins-state.json');

  let persisted = { schemaVersion: 1, plugins: {} };
  let loaded = false;
  let boundRegistry = toolRegistry;
  let envRef = pluginEnv;

  // Live runtime states and active job handles per plugin ID
  const runtimeState = new Map(); // id -> { state, lastError, registeredToolIds: [] }
  const activeJobs = new Map(); // id -> Map(token -> cancelFn)
  let nextJobSeq = 1;

  function ensureLoaded() {
    if (loaded) return;
    loaded = true;
    if (!fs.existsSync(statePath)) return;
    try {
      const raw = JSON.parse(fs.readFileSync(statePath, 'utf8'));
      if (raw && typeof raw === 'object' && raw.plugins && typeof raw.plugins === 'object' && !Array.isArray(raw.plugins)) {
        const clean = {};
        for (const [id, rec] of Object.entries(raw.plugins)) {
          if (!byId.has(id) || !rec || typeof rec !== 'object') continue;
          clean[id] = {
            id,
            installed: Boolean(rec.installed),
            enabled: Boolean(rec.enabled),
            version: String(rec.version || byId.get(id).manifest.version || '1.0.0'),
            settings: rec.settings && typeof rec.settings === 'object' && !Array.isArray(rec.settings) ? rec.settings : {},
            lastError: rec.lastError ? String(rec.lastError) : '',
          };
        }
        persisted = { schemaVersion: 1, plugins: clean };
        return;
      }
      throw new Error('Unexpected plugins-state structure');
    } catch (err) {
      if (logger) logger.warn('plugins.state.corrupt', { reason: err?.message }, 'corrupt plugins state backed up, restoring defaults');
      try {
        fs.renameSync(statePath, `${statePath}.corrupt.${Date.now()}`);
      } catch {}
      persisted = { schemaVersion: 1, plugins: {} };
    }
  }

  function saveState() {
    atomicWriteJson(statePath, persisted);
  }

  function getRt(id) {
    if (!runtimeState.has(id)) {
      const rec = persisted.plugins[id];
      const initial = !rec || !rec.installed
        ? 'not_installed'
        : (rec.enabled ? (rec.lastError ? 'failed' : 'installed-on') : 'installed-off');
      runtimeState.set(id, { state: initial, lastError: rec?.lastError || '', registeredToolIds: [] });
    }
    return runtimeState.get(id);
  }

  function emitChange(id) {
    try {
      emit('aiStream', { kind: 'pluginsState', pluginId: id });
    } catch {}
  }

  function unregisterPluginTools(id) {
    const rt = getRt(id);
    if (boundRegistry && typeof boundRegistry.unregister === 'function') {
      for (const toolId of rt.registeredToolIds) {
        boundRegistry.unregister(toolId);
      }
    }
    const def = byId.get(id);
    if (boundRegistry && def && typeof def.createTools === 'function') {
      for (const tool of def.createTools(envRef) || []) {
        if (tool && tool.id) boundRegistry.unregister(tool.id);
      }
    }
    rt.registeredToolIds = [];
  }

  function registerPluginTools(id) {
    const def = byId.get(id);
    const rt = getRt(id);
    if (!def || def.manifest.type !== 'model-tool' || typeof def.createTools !== 'function') {
      rt.registeredToolIds = [];
      return [];
    }
    const tools = def.createTools(envRef) || [];
    const ids = [];
    if (boundRegistry && typeof boundRegistry.register === 'function') {
      for (const tool of tools) {
        if (boundRegistry.has && boundRegistry.has(tool.id)) {
          boundRegistry.unregister(tool.id);
        }
        boundRegistry.register(tool);
        ids.push(tool.id);
      }
    } else {
      for (const tool of tools) ids.push(tool.id);
    }
    rt.registeredToolIds = ids;
    return ids;
  }

  function attachToolRegistry(registry, envOverrides = null) {
    ensureLoaded();
    boundRegistry = registry;
    if (envOverrides) envRef = { ...envRef, ...envOverrides };
    for (const def of pluginDefs) {
      const id = def.manifest.id;
      const rt = getRt(id);
      const rec = persisted.plugins[id];
      if (rec?.installed && rec?.enabled && rt.state === 'working') {
        registerPluginTools(id);
      }
    }
  }

  async function runSelfTestAndActivate(id) {
    const def = byId.get(id);
    const rec = persisted.plugins[id];
    const rt = getRt(id);
    if (!def || !rec || !rec.installed) return { ok: false, error: 'Plugin is not installed.' };

    if (!rec.enabled) {
      unregisterPluginTools(id);
      rt.state = 'installed-off';
      rt.lastError = '';
      rec.lastError = '';
      saveState();
      emitChange(id);
      return { ok: true, id, state: 'installed-off' };
    }

    rt.state = 'installed-on';
    emitChange(id);

    try {
      const check = await def.selfTest(envRef);
      if (!check || !check.ok) {
        const reason = check?.reason || 'Self-test did not pass.';
        unregisterPluginTools(id);
        rt.state = 'failed';
        rt.lastError = reason;
        rec.lastError = reason;
        saveState();
        emitChange(id);
        return { ok: false, id, state: 'failed', error: reason };
      }
      registerPluginTools(id);
      rt.state = 'working';
      rt.lastError = '';
      rec.lastError = '';
      saveState();
      emitChange(id);
      return { ok: true, id, state: 'working', toolIds: rt.registeredToolIds.slice() };
    } catch (err) {
      const reason = err?.message || 'Plugin self-test failed.';
      unregisterPluginTools(id);
      rt.state = 'failed';
      rt.lastError = reason;
      rec.lastError = reason;
      saveState();
      emitChange(id);
      return { ok: false, id, state: 'failed', error: reason };
    }
  }

  async function reconcileStartup() {
    ensureLoaded();
    const results = [];
    for (const def of pluginDefs) {
      const id = def.manifest.id;
      const rec = persisted.plugins[id];
      if (!rec || !rec.installed) {
        const rt = getRt(id);
        rt.state = 'not_installed';
        continue;
      }
      if (!rec.enabled) {
        unregisterPluginTools(id);
        getRt(id).state = 'installed-off';
        continue;
      }
      results.push(await runSelfTestAndActivate(id));
    }
    return results;
  }

  async function addPlugin(id) {
    ensureLoaded();
    const def = byId.get(id);
    if (!def) return { ok: false, error: `Unknown plugin: ${id}` };
    const existing = persisted.plugins[id];
    persisted.plugins[id] = {
      id,
      installed: true,
      enabled: true,
      version: def.manifest.version,
      settings: existing?.settings && typeof existing.settings === 'object' ? existing.settings : {},
      lastError: '',
    };
    saveState();
    return runSelfTestAndActivate(id);
  }

  async function setEnabled(id, enabled) {
    ensureLoaded();
    const rec = persisted.plugins[id];
    if (!rec || !rec.installed) {
      return { ok: false, error: 'Add this plugin first.' };
    }
    rec.enabled = Boolean(enabled);
    if (!rec.enabled) {
      rec.lastError = '';
      unregisterPluginTools(id);
      const rt = getRt(id);
      rt.state = 'installed-off';
      rt.lastError = '';
      saveState();
      emitChange(id);
      return { ok: true, id, state: 'installed-off' };
    }
    saveState();
    return runSelfTestAndActivate(id);
  }

  async function retryPlugin(id) {
    ensureLoaded();
    const rec = persisted.plugins[id];
    if (!rec || !rec.installed) return addPlugin(id);
    rec.enabled = true;
    saveState();
    return runSelfTestAndActivate(id);
  }

  function updateSettings(id, settingsPatch = {}) {
    ensureLoaded();
    const rec = persisted.plugins[id];
    if (!rec || !rec.installed) return { ok: false, error: 'Add this plugin first.' };
    rec.settings = { ...(rec.settings || {}), ...(settingsPatch && typeof settingsPatch === 'object' ? settingsPatch : {}) };
    saveState();
    emitChange(id);
    return { ok: true, settings: rec.settings };
  }

  function beginWork(id, cancelFn = null) {
    if (!activeJobs.has(id)) activeJobs.set(id, new Map());
    const jobs = activeJobs.get(id);
    const token = `job_${nextJobSeq++}`;
    jobs.set(token, typeof cancelFn === 'function' ? cancelFn : () => {});
    emitChange(id);
    return {
      token,
      end: () => {
        const cur = activeJobs.get(id);
        if (cur) {
          cur.delete(token);
          if (cur.size === 0) activeJobs.delete(id);
          emitChange(id);
        }
      },
    };
  }

  function getActiveWorkCount(id) {
    return activeJobs.get(id)?.size || 0;
  }

  async function deletePlugin(id, { cancelActive = false } = {}) {
    ensureLoaded();
    const rec = persisted.plugins[id];
    if (!rec || !rec.installed) {
      return { ok: true, deleted: id, alreadyRemoved: true };
    }

    const activeCount = getActiveWorkCount(id);
    if (activeCount > 0 && !cancelActive) {
      return {
        ok: false,
        inUse: true,
        activeCount,
        error: `${byId.get(id)?.manifest?.name || id} is currently running. Cancel its active work before deleting?`,
      };
    }

    if (activeCount > 0) {
      const jobs = activeJobs.get(id);
      if (jobs) {
        for (const cancelFn of jobs.values()) {
          try { await cancelFn(); } catch {}
        }
        jobs.clear();
        activeJobs.delete(id);
      }
    }

    unregisterPluginTools(id);
    delete persisted.plugins[id];
    saveState();

    const rt = getRt(id);
    rt.state = 'not_installed';
    rt.lastError = '';
    rt.registeredToolIds = [];
    emitChange(id);
    return { ok: true, deleted: id, state: 'not_installed' };
  }

  function listPluginsState() {
    ensureLoaded();
    return pluginDefs.map((def) => {
      const m = def.manifest;
      const rec = persisted.plugins[m.id] || null;
      const rt = getRt(m.id);
      const state = !rec || !rec.installed
        ? 'not_installed'
        : (VALID_STATES.has(rt.state) ? rt.state : (rec.enabled ? 'installed-on' : 'installed-off'));
      const tools = typeof def.createTools === 'function'
        ? (def.createTools(envRef) || []).map((t) => ({
            id: t.id,
            name: t.name,
            description: t.description,
            safetyLevel: t.safetyLevel,
          }))
        : [];
      return {
        ...m,
        installed: Boolean(rec?.installed),
        enabled: Boolean(rec?.enabled),
        settings: rec?.settings || {},
        state,
        lastError: rt.lastError || rec?.lastError || '',
        inUse: getActiveWorkCount(m.id) > 0,
        activeWorkCount: getActiveWorkCount(m.id),
        tools,
      };
    });
  }

  function listPickerGroups() {
    ensureLoaded();
    const groups = [];
    for (const def of pluginDefs) {
      const m = def.manifest;
      if (m.type !== 'model-tool') continue;
      const rec = persisted.plugins[m.id];
      const rt = getRt(m.id);
      if (!rec || !rec.installed || !rec.enabled || rt.state !== 'working') continue;
      const tools = typeof def.createTools === 'function' ? (def.createTools(envRef) || []) : [];
      if (tools.length === 0) continue;
      groups.push({
        serverId: `plugin:${m.id}`,
        serverName: `${m.name} (Plugin)`,
        state: 'working',
        tools: tools.map((t) => ({
          key: t.id,
          name: t.name,
          description: t.description,
          safetyLevel: t.safetyLevel || 'read-only',
        })),
      });
    }
    return groups;
  }

  return {
    listPluginsState,
    listPickerGroups,
    attachToolRegistry,
    reconcileStartup,
    addPlugin,
    setEnabled,
    retryPlugin,
    updateSettings,
    beginWork,
    getActiveWorkCount,
    deletePlugin,
  };
}

module.exports = {
  VALID_STATES,
  discoverBuiltInPlugins,
  createPluginManager,
};
