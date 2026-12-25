// Local SQLite store (WAL + FTS5) for conversations, messages, tool calls, LTM, artifacts, usage.
// Uses built-in node:sqlite (verified on Host Node 26.13 and Electron Node 24.22).

'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const CURRENT_SCHEMA_VERSION = 1;

function newId(prefix) {
  return `${prefix}_${crypto.randomUUID()}`;
}

function nowIso() {
  return new Date().toISOString();
}

function createBackupSnapshot(dbPath) {
  if (!dbPath || dbPath === ':memory:' || !fs.existsSync(dbPath)) return null;
  const bakPath = `${dbPath}.${Date.now()}.bak`;
  fs.copyFileSync(dbPath, bakPath);
  return bakPath;
}

function runMigrations(db, dbPath) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const row = db.prepare('SELECT COALESCE(MAX(version), 0) AS v FROM schema_migrations').get();
  const existingVersion = row ? Number(row.v) : 0;
  if (existingVersion >= CURRENT_SCHEMA_VERSION) return;

  if (existingVersion > 0) {
    createBackupSnapshot(dbPath);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      title_version INTEGER NOT NULL DEFAULT 1,
      pinned INTEGER NOT NULL DEFAULT 0,
      mode TEXT NOT NULL DEFAULT 'chat',
      model_role TEXT NOT NULL DEFAULT 'chat-default',
      effort TEXT NOT NULL DEFAULT 'medium',
      workspace_dir TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      tool_calls_json TEXT,
      attachments_json TEXT,
      meta_json TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at);

    CREATE TABLE IF NOT EXISTS tool_calls (
      id TEXT PRIMARY KEY,
      conversation_id TEXT REFERENCES conversations(id) ON DELETE SET NULL,
      message_id TEXT,
      tool_id TEXT NOT NULL,
      args_json TEXT,
      result_json TEXT,
      ok INTEGER NOT NULL,
      duration_ms INTEGER,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tool_calls_conv ON tool_calls(conversation_id, created_at);

    CREATE TABLE IF NOT EXISTS ltm_notes (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL DEFAULT 'fact',
      content TEXT NOT NULL,
      source_conversation_id TEXT,
      pinned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS ltm_fts USING fts5(
      id UNINDEXED,
      content,
      tokenize = 'porter unicode61'
    );

    CREATE TABLE IF NOT EXISTS artifacts (
      id TEXT PRIMARY KEY,
      conversation_id TEXT REFERENCES conversations(id) ON DELETE SET NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      file_path TEXT,
      mime_type TEXT,
      bytes INTEGER,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_artifacts_conv ON artifacts(conversation_id, created_at);

    CREATE TABLE IF NOT EXISTS usage_events (
      id TEXT PRIMARY KEY,
      conversation_id TEXT,
      model_role TEXT,
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      completion_tokens INTEGER NOT NULL DEFAULT 0,
      cached_tokens INTEGER NOT NULL DEFAULT 0,
      ttft_ms INTEGER,
      duration_ms INTEGER,
      created_at TEXT NOT NULL
    );
  `);

  db.prepare('INSERT OR REPLACE INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
    CURRENT_SCHEMA_VERSION,
    nowIso(),
  );
}

function sanitizeFtsQuery(raw) {
  const tokens = String(raw || '')
    .replace(/[^\p{L}\p{N}_ ]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return null;
  return tokens.map((t) => `"${t}"`).join(' OR ');
}

function createAiDatabase({ sqlitePath }) {
  if (sqlitePath !== ':memory:') {
    fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });
  }
  const db = new DatabaseSync(sqlitePath);
  runMigrations(db, sqlitePath);
  try {
    db.exec('ALTER TABLE conversations ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0');
  } catch {}
  db.exec(`
    CREATE TABLE IF NOT EXISTS work_runs (
      run_id TEXT PRIMARY KEY,
      thread_id TEXT,
      project_path TEXT NOT NULL,
      prompt_preview TEXT NOT NULL,
      cp_before TEXT,
      cp_after TEXT,
      git_dir TEXT,
      status TEXT NOT NULL DEFAULT 'running',
      started_at TEXT NOT NULL,
      ended_at TEXT,
      files_changed INTEGER NOT NULL DEFAULT 0,
      lines_added INTEGER NOT NULL DEFAULT 0,
      lines_removed INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_work_runs_project ON work_runs(project_path, started_at);

    CREATE TABLE IF NOT EXISTS work_terminals (
      terminal_id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL REFERENCES work_runs(run_id) ON DELETE CASCADE,
      command TEXT NOT NULL,
      cwd TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'running',
      exit_code INTEGER,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      output_path TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_work_terms_run ON work_terminals(run_id, started_at);
  `);

  function createConversation({
    id = newId('conv'),
    title = 'New chat',
    mode = 'chat',
    modelRole = 'chat-default',
    effort = 'medium',
    workspaceDir = null,
  } = {}) {
    const ts = nowIso();
    db.prepare(
      `INSERT INTO conversations (id, title, title_version, mode, model_role, effort, workspace_dir, created_at, updated_at)
       VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?)`,
    ).run(id, title, mode, modelRole, effort, workspaceDir, ts, ts);
    return getConversation(id);
  }

  function getConversation(id) {
    return db.prepare('SELECT * FROM conversations WHERE id = ?').get(id) || null;
  }

  function listConversations({ mode = null, limit = 100 } = {}) {
    if (mode) {
      return db.prepare('SELECT * FROM conversations WHERE mode = ? ORDER BY pinned DESC, updated_at DESC LIMIT ?').all(mode, limit);
    }
    return db.prepare('SELECT * FROM conversations ORDER BY pinned DESC, updated_at DESC LIMIT ?').all(limit);
  }

  function pinConversation(id, pinned = true) {
    const res = db
      .prepare('UPDATE conversations SET pinned = ?, updated_at = ? WHERE id = ?')
      .run(pinned ? 1 : 0, nowIso(), id);
    return res.changes > 0 ? getConversation(id) : null;
  }

  function updateConversationTitle(id, title, { expectedVersion = null } = {}) {
    const current = getConversation(id);
    if (!current) return { ok: false, reason: 'not-found' };
    if (expectedVersion !== null && current.title_version !== expectedVersion) {
      return { ok: false, reason: 'version-conflict', current };
    }
    const ts = nowIso();
    const res = db
      .prepare('UPDATE conversations SET title = ?, title_version = title_version + 1, updated_at = ? WHERE id = ? AND title_version = ?')
      .run(String(title || '').trim() || 'Untitled chat', ts, id, current.title_version);
    if (res.changes === 0) return { ok: false, reason: 'version-conflict' };
    return { ok: true, conversation: getConversation(id) };
  }

  function deleteConversation(id) {
    const res = db.prepare('DELETE FROM conversations WHERE id = ?').run(id);
    return res.changes > 0;
  }

  function updateConversationModel(id, modelRole) {
    const clean = String(modelRole || '').trim() || 'chat-default';
    const res = db
      .prepare('UPDATE conversations SET model_role = ?, updated_at = ? WHERE id = ?')
      .run(clean, nowIso(), id);
    return res.changes > 0 ? getConversation(id) : null;
  }

  function addMessage({
    id = newId('msg'),
    conversationId,
    role,
    content,
    toolCalls = null,
    attachments = null,
    meta = null,
  }) {
    const ts = nowIso();
    db.prepare(
      `INSERT INTO messages (id, conversation_id, role, content, tool_calls_json, attachments_json, meta_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      conversationId,
      role,
      String(content || ''),
      toolCalls ? JSON.stringify(toolCalls) : null,
      attachments ? JSON.stringify(attachments) : null,
      meta ? JSON.stringify(meta) : null,
      ts,
    );
    db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(ts, conversationId);
    return db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
  }

  function listMessages(conversationId, { limit = 500 } = {}) {
    return db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC LIMIT ?').all(conversationId, limit);
  }

  function recordToolCall({ id = newId('tc'), conversationId = null, messageId = null, toolId, args = null, result = null, ok = true, durationMs = 0 }) {
    const ts = nowIso();
    db.prepare(
      `INSERT INTO tool_calls (id, conversation_id, message_id, tool_id, args_json, result_json, ok, duration_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      conversationId,
      messageId,
      toolId,
      args ? JSON.stringify(args) : null,
      result !== null && result !== undefined ? JSON.stringify(result) : null,
      ok ? 1 : 0,
      durationMs,
      ts,
    );
    return id;
  }

  function upsertLtmNote({ id = newId('ltm'), category = 'fact', content, sourceConversationId = null, pinned = false }) {
    const ts = nowIso();
    const existing = db.prepare('SELECT id FROM ltm_notes WHERE id = ?').get(id);
    if (existing) {
      db.prepare('UPDATE ltm_notes SET category = ?, content = ?, pinned = ?, updated_at = ? WHERE id = ?').run(
        category,
        content,
        pinned ? 1 : 0,
        ts,
        id,
      );
      db.prepare('DELETE FROM ltm_fts WHERE id = ?').run(id);
    } else {
      db.prepare(
        `INSERT INTO ltm_notes (id, category, content, source_conversation_id, pinned, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(id, category, content, sourceConversationId, pinned ? 1 : 0, ts, ts);
    }
    db.prepare('INSERT INTO ltm_fts (id, content) VALUES (?, ?)').run(id, content);
    return db.prepare('SELECT * FROM ltm_notes WHERE id = ?').get(id);
  }

  function listLtmNotes({ limit = 200 } = {}) {
    return db.prepare('SELECT * FROM ltm_notes ORDER BY pinned DESC, updated_at DESC LIMIT ?').all(limit);
  }

  function searchLtmNotes({ query, limit = 5 } = {}) {
    const ftsQuery = sanitizeFtsQuery(query);
    if (!ftsQuery) return listLtmNotes({ limit });
    return db
      .prepare(
        `SELECT n.*, bm25(ltm_fts) AS rank
         FROM ltm_fts
         JOIN ltm_notes n ON n.id = ltm_fts.id
         WHERE ltm_fts MATCH ?
         ORDER BY n.pinned DESC, rank ASC
         LIMIT ?`,
      )
      .all(ftsQuery, limit);
  }

  function deleteLtmNote(id) {
    db.prepare('DELETE FROM ltm_fts WHERE id = ?').run(id);
    const res = db.prepare('DELETE FROM ltm_notes WHERE id = ?').run(id);
    return res.changes > 0;
  }

  function addArtifact({ id = newId('art'), conversationId = null, kind, title, filePath = null, mimeType = null, bytes = 0 }) {
    const ts = nowIso();
    db.prepare(
      `INSERT INTO artifacts (id, conversation_id, kind, title, file_path, mime_type, bytes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, conversationId, kind, title, filePath, mimeType, bytes, ts);
    return db.prepare('SELECT * FROM artifacts WHERE id = ?').get(id);
  }

  function listArtifacts({ limit = 50 } = {}) {
    return db.prepare('SELECT * FROM artifacts ORDER BY created_at DESC LIMIT ?').all(limit);
  }

  function deleteArtifact(id) {
    const res = db.prepare('DELETE FROM artifacts WHERE id = ?').run(id);
    return res.changes > 0;
  }

  function recordUsage({ id = newId('use'), conversationId = null, modelRole = 'chat-default', promptTokens = 0, completionTokens = 0, cachedTokens = 0, ttftMs = null, durationMs = null }) {
    const ts = nowIso();
    db.prepare(
      `INSERT INTO usage_events (id, conversation_id, model_role, prompt_tokens, completion_tokens, cached_tokens, ttft_ms, duration_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, conversationId, modelRole, promptTokens, completionTokens, cachedTokens, ttftMs, durationMs, ts);
    return id;
  }

  function listUsage({ limit = 100 } = {}) {
    return db.prepare('SELECT * FROM usage_events ORDER BY created_at DESC LIMIT ?').all(limit);
  }

  function insertWorkRun({ runId = newId('run'), threadId = null, projectPath, promptPreview = '', cpBefore = null, gitDir = null }) {
    const ts = nowIso();
    db.prepare(
      `INSERT INTO work_runs (run_id, thread_id, project_path, prompt_preview, cp_before, git_dir, status, started_at)
       VALUES (?, ?, ?, ?, ?, ?, 'running', ?)`,
    ).run(runId, threadId, projectPath, String(promptPreview || '').slice(0, 60), cpBefore, gitDir, ts);
    return getWorkRun(runId);
  }

  function finishWorkRun(runId, { cpAfter = null, status = 'done', filesChanged = 0, linesAdded = 0, linesRemoved = 0 } = {}) {
    db.prepare(
      `UPDATE work_runs SET cp_after = ?, status = ?, ended_at = ?, files_changed = ?, lines_added = ?, lines_removed = ? WHERE run_id = ?`,
    ).run(cpAfter, status, nowIso(), filesChanged, linesAdded, linesRemoved, runId);
    return getWorkRun(runId);
  }

  function getWorkRun(runId) {
    return db.prepare('SELECT * FROM work_runs WHERE run_id = ?').get(runId) || null;
  }

  function listWorkRuns({ projectPath = null, limit = 50 } = {}) {
    if (projectPath) {
      return db.prepare('SELECT * FROM work_runs WHERE project_path = ? ORDER BY started_at DESC LIMIT ?').all(projectPath, limit);
    }
    return db.prepare('SELECT * FROM work_runs ORDER BY started_at DESC LIMIT ?').all(limit);
  }

  function upsertWorkTerminal({ terminalId = newId('term'), runId, command, cwd, status = 'running', exitCode = null, startedAt = nowIso(), endedAt = null, outputPath = null }) {
    const existing = db.prepare('SELECT terminal_id FROM work_terminals WHERE terminal_id = ?').get(terminalId);
    if (existing) {
      db.prepare('UPDATE work_terminals SET status = ?, exit_code = ?, ended_at = ?, output_path = COALESCE(?, output_path) WHERE terminal_id = ?')
        .run(status, exitCode, endedAt, outputPath, terminalId);
    } else {
      db.prepare(
        `INSERT INTO work_terminals (terminal_id, run_id, command, cwd, status, exit_code, started_at, ended_at, output_path)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(terminalId, runId, command, cwd, status, exitCode, startedAt, endedAt, outputPath);
    }
    return db.prepare('SELECT * FROM work_terminals WHERE terminal_id = ?').get(terminalId);
  }

  function listWorkTerminalsForRun(runId) {
    return db.prepare('SELECT * FROM work_terminals WHERE run_id = ? ORDER BY started_at ASC').all(runId);
  }

  function deleteAllData() {
    db.exec(`
      DELETE FROM work_terminals;
      DELETE FROM work_runs;
      DELETE FROM usage_events;
      DELETE FROM artifacts;
      DELETE FROM ltm_fts;
      DELETE FROM ltm_notes;
      DELETE FROM tool_calls;
      DELETE FROM messages;
      DELETE FROM conversations;
    `);
  }

  function close() {
    db.close();
  }

  return {
    sqlitePath,
    getSchemaVersion: () => CURRENT_SCHEMA_VERSION,
    createConversation,
    getConversation,
    listConversations,
    pinConversation,
    updateConversationTitle,
    updateConversationModel,
    deleteConversation,
    addMessage,
    listMessages,
    recordToolCall,
    upsertLtmNote,
    listLtmNotes,
    searchLtmNotes,
    deleteLtmNote,
    addArtifact,
    listArtifacts,
    deleteArtifact,
    recordUsage,
    listUsage,
    insertWorkRun,
    finishWorkRun,
    getWorkRun,
    listWorkRuns,
    upsertWorkTerminal,
    listWorkTerminalsForRun,
    deleteAllData,
    close,
  };
}

module.exports = {
  CURRENT_SCHEMA_VERSION,
  createAiDatabase,
  sanitizeFtsQuery,
};
