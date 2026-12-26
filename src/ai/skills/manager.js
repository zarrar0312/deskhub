// Skills Manager & Per-Project Skill Picker (07-skills.md).
// Enforces Apache-2.0 catalogue (no docx/pdf/pptx/xlsx), zip-slip & symlink guards,
// SKILL.md preview before install, progressive prompt disclosure, and no auto-script execution.

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { getSkillCapForModel } = require('../config/model-tool-caps');

const VALID_SKILL_STATES = new Set(['not_installed', 'installed', 'enabled', 'failed']);
const STOP_WORDS = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'about', 'what', 'when', 'how', 'can', 'help', 'make', 'build', 'use', 'using', 'please']);

function atomicWriteJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function loadSkillsCatalog() {
  const p = path.join(__dirname, 'catalog.skills.json');
  const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
  return Array.isArray(raw.skills) ? raw.skills : [];
}

function parseSkillFrontmatter(mdText) {
  const text = String(mdText || '');
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) {
    return { ok: false, error: 'SKILL.md is missing YAML frontmatter (--- name / description ---).' };
  }
  const block = match[1];
  const fields = {};
  for (const line of block.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    if (key) fields[key] = val;
  }
  if (!fields.name || !fields.description) {
    return { ok: false, error: 'SKILL.md must include both "name" and "description".' };
  }
  const safeName = fields.name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!safeName) {
    return { ok: false, error: 'Skill name contains no valid filename characters.' };
  }
  return {
    ok: true,
    name: safeName,
    rawName: fields.name,
    description: fields.description,
    content: text,
  };
}

function assertSafeRelativeEntry(entryPath) {
  const normalized = String(entryPath || '').replace(/\\/g, '/');
  if (!normalized || normalized.includes('\0')) {
    throw new Error('Invalid empty or null-byte path inside skill archive.');
  }
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) {
    throw new Error(`Unsafe absolute path rejected: ${normalized}`);
  }
  const parts = normalized.split('/').filter(Boolean);
  if (parts.some((p) => p === '..' || p === '.')) {
    throw new Error(`Unsafe path traversal rejected: ${normalized}`);
  }
  return parts.join('/');
}

function readZipEntriesSafe(zipPath) {
  const buf = fs.readFileSync(zipPath);
  // Find End of Central Directory (PK\x05\x06)
  let eocdOffset = -1;
  for (let i = Math.max(0, buf.length - 65557); i <= buf.length - 22; i += 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('File is not a valid ZIP archive.');
  }

  const cdCount = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const entries = [];
  let cursor = cdOffset;

  for (let i = 0; i < cdCount; i += 1) {
    if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error('Corrupt ZIP central directory.');
    }
    const compression = buf.readUInt16LE(cursor + 10);
    const compressedSize = buf.readUInt32LE(cursor + 20);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const extAttrs = buf.readUInt32LE(cursor + 38);
    const localHeaderOffset = buf.readUInt32LE(cursor + 42);
    const rawName = buf.toString('utf8', cursor + 46, cursor + 46 + nameLen);
    cursor += 46 + nameLen + extraLen + commentLen;

    // Unix symlink attribute check ((extAttrs >>> 16) & 0o170000) === 0o120000
    const unixMode = (extAttrs >>> 16) & 0o170000;
    if (unixMode === 0o120000) {
      throw new Error(`Symlinks are not allowed in skills: ${rawName}`);
    }

    if (rawName.endsWith('/')) continue;
    const safeRel = assertSafeRelativeEntry(rawName);

    if (localHeaderOffset + 30 > buf.length || buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error(`Corrupt local header for ${safeRel}`);
    }
    const lNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const lExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    const compData = buf.subarray(dataStart, dataStart + compressedSize);

    let data;
    if (compression === 0) data = compData;
    else if (compression === 8) data = zlib.inflateRawSync(compData);
    else throw new Error(`Unsupported ZIP compression method (${compression}) for ${safeRel}`);

    entries.push({ path: safeRel, data });
  }
  return entries;
}

function readLocalFolderSafe(folderPath) {
  const rootStat = fs.lstatSync(folderPath);
  if (rootStat.isSymbolicLink()) {
    throw new Error('Symlink skill folders are not allowed.');
  }
  if (!rootStat.isDirectory()) {
    throw new Error('Selected skill path is not a folder.');
  }
  const entries = [];
  const walk = (cur, relPrefix) => {
    for (const dirent of fs.readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, dirent.name);
      const st = fs.lstatSync(full);
      if (st.isSymbolicLink() || dirent.isSymbolicLink()) {
        throw new Error(`Symlinks are not allowed in skills (${dirent.name}).`);
      }
      const rel = relPrefix ? `${relPrefix}/${dirent.name}` : dirent.name;
      assertSafeRelativeEntry(rel);
      if (st.isDirectory()) walk(full, rel);
      else if (st.isFile()) entries.push({ path: rel, data: fs.readFileSync(full) });
    }
  };
  walk(folderPath, '');
  return entries;
}

function stripSingleTopFolder(entries) {
  if (entries.length === 0) return entries;
  const hasRootSkill = entries.some((e) => e.path.toLowerCase() === 'skill.md');
  if (hasRootSkill) return entries;
  const firstSegs = new Set(entries.map((e) => e.path.split('/')[0]));
  if (firstSegs.size === 1) {
    const prefix = `${[...firstSegs][0]}/`;
    return entries.map((e) => ({ ...e, path: e.path.slice(prefix.length) })).filter((e) => e.path);
  }
  return entries;
}

function createSkillsManager({
  userDataDir,
  catalog = null,
  logger = null,
  emit = () => {},
} = {}) {
  if (!userDataDir) throw new Error('createSkillsManager requires userDataDir');

  const catalogSkills = catalog || loadSkillsCatalog();
  const catalogByName = new Map(catalogSkills.map((s) => [s.name, s]));
  const skillsDir = path.join(userDataDir, 'skills');
  const statePath = path.join(userDataDir, 'skills-state.json');
  const pickerPath = path.join(userDataDir, 'skills-picker.json');

  let state = { schemaVersion: 1, installed: {} };
  let pickerState = { schemaVersion: 1, projects: {} };
  let loaded = false;

  function ensureLoaded() {
    if (loaded) return;
    fs.mkdirSync(skillsDir, { recursive: true });
    if (fs.existsSync(statePath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(statePath, 'utf8'));
        if (raw && typeof raw.installed === 'object' && raw.installed !== null) {
          state = { schemaVersion: 1, installed: raw.installed };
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

  function saveState() {
    atomicWriteJson(statePath, state);
  }

  function savePicker() {
    atomicWriteJson(pickerPath, pickerState);
  }

  function emitUpdate(name = null) {
    try {
      emit('aiStream', { kind: 'skillsState', skillName: name });
    } catch {}
  }

  function previewCatalogSkill(name) {
    ensureLoaded();
    const item = catalogByName.get(name);
    if (item) {
      const parsed = parseSkillFrontmatter(item.skillMd);
      if (!parsed.ok) return parsed;
      return {
        ok: true,
        name: parsed.name,
        title: item.title || parsed.name,
        description: parsed.description,
        licence: item.licence,
        skillMd: item.skillMd,
        scripts: [],
        assumesCloudTools: Boolean(item.assumesCloudTools),
        note: item.note || '',
      };
    }
    const rec = state.installed[name];
    const mdFile = rec ? path.join(rec.dir || path.join(skillsDir, name), 'SKILL.md') : null;
    if (rec && mdFile && fs.existsSync(mdFile)) {
      const mdText = fs.readFileSync(mdFile, 'utf8');
      return {
        ok: true,
        name: rec.name,
        title: rec.title || rec.name,
        description: rec.description,
        licence: rec.licence || 'Local',
        skillMd: mdText,
        scripts: rec.scripts || [],
        assumesCloudTools: false,
        note: '',
      };
    }
    return { ok: false, error: 'Skill not found in catalogue.' };
  }

  function previewLocalSource(sourcePath) {
    try {
      const resolved = path.resolve(String(sourcePath || '').trim());
      if (!fs.existsSync(resolved)) return { ok: false, error: 'Selected file or folder does not exist.' };
      const st = fs.lstatSync(resolved);
      if (st.isSymbolicLink()) return { ok: false, error: 'Symlinks are not allowed.' };

      const rawEntries = st.isDirectory()
        ? readLocalFolderSafe(resolved)
        : /\.zip$/i.test(resolved)
          ? readZipEntriesSafe(resolved)
          : (() => { throw new Error('Select a skill folder or .zip file.'); })();

      const entries = stripSingleTopFolder(rawEntries);
      const skillEntry = entries.find((e) => e.path.toLowerCase() === 'skill.md');
      if (!skillEntry) {
        return { ok: false, error: 'SKILL.md was not found in the selected skill.' };
      }
      const mdText = skillEntry.data.toString('utf8');
      const parsed = parseSkillFrontmatter(mdText);
      if (!parsed.ok) return parsed;

      const scripts = entries
        .filter((e) => /^scripts\//i.test(e.path) || /\.(sh|ps1|py|js|bat|cmd)$/i.test(e.path))
        .map((e) => e.path);

      return {
        ok: true,
        sourcePath: resolved,
        name: parsed.name,
        description: parsed.description,
        skillMd: mdText,
        scripts,
        entries,
      };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Could not inspect skill.' };
    }
  }

  function installFromCatalog(name, { enable = true } = {}) {
    ensureLoaded();
    const item = catalogByName.get(name);
    if (!item) return { ok: false, error: 'Skill is not in the catalogue.' };
    const parsed = parseSkillFrontmatter(item.skillMd);
    if (!parsed.ok) return parsed;

    const targetDir = path.join(skillsDir, parsed.name);
    fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(path.join(targetDir, 'SKILL.md'), item.skillMd, 'utf8');

    state.installed[parsed.name] = {
      name: parsed.name,
      title: item.title || parsed.name,
      description: parsed.description,
      licence: item.licence || 'Apache-2.0',
      source: 'catalogue',
      dir: targetDir,
      scripts: [],
      enabled: Boolean(enable),
      state: enable ? 'enabled' : 'installed',
      error: '',
      installedAt: new Date().toISOString(),
    };
    saveState();
    emitUpdate(parsed.name);
    return { ok: true, skill: state.installed[parsed.name] };
  }

  function installFromLocal(sourcePath, { enable = true } = {}) {
    ensureLoaded();
    const preview = previewLocalSource(sourcePath);
    if (!preview.ok) return preview;

    const targetDir = path.resolve(skillsDir, preview.name);
    const baseRoot = path.resolve(skillsDir);
    if (!targetDir.startsWith(`${baseRoot}${path.sep}`)) {
      return { ok: false, error: 'Skill folder path escapes userData/skills.' };
    }

    fs.rmSync(targetDir, { recursive: true, force: true });
    fs.mkdirSync(targetDir, { recursive: true });

    for (const entry of preview.entries) {
      const dest = path.resolve(targetDir, entry.path);
      if (!dest.startsWith(`${targetDir}${path.sep}`)) {
        fs.rmSync(targetDir, { recursive: true, force: true });
        return { ok: false, error: `Unsafe path rejected: ${entry.path}` };
      }
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, entry.data);
    }

    state.installed[preview.name] = {
      name: preview.name,
      title: preview.name,
      description: preview.description,
      licence: 'Local',
      source: 'local',
      dir: targetDir,
      scripts: preview.scripts,
      enabled: Boolean(enable),
      state: enable ? 'enabled' : 'installed',
      error: '',
      installedAt: new Date().toISOString(),
    };
    saveState();
    emitUpdate(preview.name);
    return { ok: true, skill: state.installed[preview.name] };
  }

  function setEnabled(name, enabled) {
    ensureLoaded();
    const rec = state.installed[name];
    if (!rec) return { ok: false, error: 'Skill is not installed.' };
    rec.enabled = Boolean(enabled);
    rec.state = rec.enabled ? 'enabled' : 'installed';
    saveState();
    emitUpdate(name);
    return { ok: true, skill: rec };
  }

  function deleteSkill(name) {
    ensureLoaded();
    const rec = state.installed[name];
    const targetDir = path.resolve(skillsDir, name);
    const baseRoot = path.resolve(skillsDir);
    if (targetDir.startsWith(`${baseRoot}${path.sep}`)) {
      fs.rmSync(targetDir, { recursive: true, force: true });
    }
    delete state.installed[name];
    saveState();
    for (const proj of Object.values(pickerState.projects || {})) {
      if (Array.isArray(proj.selectedSkills)) {
        proj.selectedSkills = proj.selectedSkills.filter((s) => s !== name);
      }
    }
    savePicker();
    emitUpdate(name);
    return { ok: true, deleted: name, hadRecord: Boolean(rec) };
  }

  function runSkillScript() {
    throw new Error('Skill scripts never run automatically. Explicit user execution is required.');
  }

  function listSkillsState() {
    ensureLoaded();
    const result = [];
    const seen = new Set();

    for (const item of catalogSkills) {
      seen.add(item.name);
      const rec = state.installed[item.name] || null;
      const status = !rec ? 'not_installed' : (VALID_SKILL_STATES.has(rec.state) ? rec.state : 'installed');
      result.push({
        name: item.name,
        title: item.title || item.name,
        description: rec?.description || item.description,
        licence: item.licence,
        assumesCloudTools: Boolean(item.assumesCloudTools),
        note: item.note || '',
        installed: Boolean(rec),
        enabled: Boolean(rec?.enabled),
        state: status,
        error: rec?.error || '',
        source: 'catalogue',
        scripts: rec?.scripts || [],
      });
    }

    for (const rec of Object.values(state.installed)) {
      if (!rec || seen.has(rec.name)) continue;
      result.push({
        name: rec.name,
        title: rec.title || rec.name,
        description: rec.description,
        licence: rec.licence || 'Local',
        assumesCloudTools: false,
        note: '',
        installed: true,
        enabled: Boolean(rec.enabled),
        state: VALID_SKILL_STATES.has(rec.state) ? rec.state : 'installed',
        error: rec.error || '',
        source: 'local',
        scripts: rec.scripts || [],
      });
    }

    return result;
  }

  function getSkillPickerState(projectId = 'default', modelTag = '') {
    ensureLoaded();
    const pid = String(projectId || 'default');
    const cap = getSkillCapForModel(modelTag);
    const enabledSkills = listSkillsState().filter((s) => s.installed && s.enabled);
    const enabledNames = new Set(enabledSkills.map((s) => s.name));
    const proj = pickerState.projects[pid] || { selectedSkills: [] };
    const selectedSkills = proj.selectedSkills.filter((n) => enabledNames.has(n));

    return {
      projectId: pid,
      modelTag,
      cap,
      selectedCount: selectedSkills.length,
      selectedSkills,
      overCap: selectedSkills.length > cap,
      excessCount: selectedSkills.length > cap ? selectedSkills.length - cap : 0,
      skills: enabledSkills.map((s) => ({
        name: s.name,
        title: s.title,
        description: s.description,
        selected: selectedSkills.includes(s.name),
      })),
    };
  }

  function setProjectSkillSelection(projectId = 'default', selectedNames = [], modelTag = '') {
    ensureLoaded();
    const pid = String(projectId || 'default');
    const cap = getSkillCapForModel(modelTag);
    const unique = [...new Set(Array.isArray(selectedNames) ? selectedNames : [])];
    if (unique.length > cap) {
      return {
        ok: false,
        overCap: true,
        cap,
        error: `This model supports up to ${cap} active skills. Uncheck ${unique.length - cap} first.`,
      };
    }
    pickerState.projects[pid] = {
      ...(pickerState.projects[pid] || {}),
      selectedSkills: unique,
    };
    savePicker();
    return { ok: true, state: getSkillPickerState(pid, modelTag) };
  }

  function getPromptSkillsContext(projectId = 'default', userPrompt = '') {
    ensureLoaded();
    const pid = String(projectId || 'default');
    const proj = pickerState.projects[pid];
    const enabledList = listSkillsState().filter((s) => s.installed && s.enabled);
    const activeSet = proj && Array.isArray(proj.selectedSkills) && proj.selectedSkills.length > 0
      ? new Set(proj.selectedSkills)
      : new Set(enabledList.map((s) => s.name));

    const summaries = enabledList
      .filter((s) => activeSet.has(s.name))
      .map((s) => ({ name: s.name, description: s.description }));

    const queryLower = String(userPrompt || '').toLowerCase();
    const loadedSkills = [];

    for (const summary of summaries) {
      const nameToken = summary.name.toLowerCase();
      const nameSpace = nameToken.replace(/-/g, ' ');
      const descKeywords = summary.description
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
      const matchedKeywords = descKeywords.filter((w) => queryLower.includes(w));

      const isTriggered = queryLower.includes(nameToken)
        || queryLower.includes(nameSpace)
        || matchedKeywords.length >= 2;

      if (isTriggered) {
        const mdPath = path.join(skillsDir, summary.name, 'SKILL.md');
        if (fs.existsSync(mdPath)) {
          const content = fs.readFileSync(mdPath, 'utf8');
          loadedSkills.push({ name: summary.name, content });
          if (logger && typeof logger.info === 'function') {
            logger.info('skills.loaded', { name: summary.name }, `[skills] Loaded full SKILL.md for ${summary.name}`);
          }
        }
      }
    }

    return { summaries, loadedSkills };
  }

  return {
    skillsDir,
    listSkillsState,
    previewCatalogSkill,
    previewLocalSource,
    installFromCatalog,
    installFromLocal,
    setEnabled,
    deleteSkill,
    runSkillScript,
    getSkillPickerState,
    setProjectSkillSelection,
    getPromptSkillsContext,
  };
}

module.exports = {
  loadSkillsCatalog,
  parseSkillFrontmatter,
  assertSafeRelativeEntry,
  readZipEntriesSafe,
  createSkillsManager,
};
