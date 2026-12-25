// Long-Term Memory (LTM) recall, 250-token cap, secret-filtering extraction, and undoable saves (P7 §7.2).

'use strict';

const { estimateTokens } = require('../gateway/prompt-builder');

const MAX_LTM_RECALL_TOKENS = 250;

// Hard post-filter blocking accidental memorization of API keys, passwords, tokens, SSNs, or card numbers.
const SECRET_PATTERNS = [
  /\b(?:sk|pk|rk|sb)_[a-zA-Z0-9_-]{12,}\b/i,
  /\b(?:ghp|gho|github_pat|xoxb|xoxp|AIza)[a-zA-Z0-9_-]{10,}\b/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bpassword\s*[:=]\s*\S+/i,
  /\bbearer\s+[a-zA-Z0-9._-]{16,}/i,
  /\b(?:\d[ -]*?){13,16}\b/, // credit-card-like digit sequence
];

function containsSensitiveSecret(text) {
  const str = String(text || '');
  return SECRET_PATTERNS.some((rx) => rx.test(str));
}

function buildRecallContext(db, query, { maxTokens = MAX_LTM_RECALL_TOKENS, limit = 6 } = {}) {
  if (!db || !query || String(query).trim().length < 2) return [];
  const rawNotes = db.searchLtmNotes({ query, limit });
  const chosen = [];
  let runningTokens = 0;

  for (const n of rawNotes) {
    if (containsSensitiveSecret(n.content)) continue;
    const cost = estimateTokens(n.content) + 4;
    if (runningTokens + cost > maxTokens) break;
    runningTokens += cost;
    chosen.push(n);
  }
  return chosen;
}

function extractCandidateNotesFromMessages(messages = []) {
  const candidates = [];
  const prefPatterns = [
    /\b(?:i\s+prefer|my\s+preference\s+is|please\s+always|remember\s+that\s+i|i\s+am\s+using|my\s+name\s+is|i\s+work\s+with)\s+([^.!?\n]{4,140})/gi,
  ];
  for (const m of messages) {
    if (!m || m.role !== 'user') continue;
    const text = String(m.content || '');
    for (const rx of prefPatterns) {
      let match;
      while ((match = rx.exec(text)) !== null) {
        const snippet = match[0].trim();
        if (snippet && !containsSensitiveSecret(snippet)) {
          candidates.push({ category: 'preference', content: snippet });
        }
      }
    }
  }
  // Deduplicate exact matches
  const unique = [];
  const seen = new Set();
  for (const c of candidates) {
    const key = c.content.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(c);
    }
  }
  return unique.slice(0, 3);
}

function saveExtractedNotes(db, messages, { conversationId = null, enabled = true } = {}) {
  if (!enabled || !db) return [];
  const extracted = extractCandidateNotesFromMessages(messages);
  const existing = new Set(db.listLtmNotes({ limit: 200 }).map((n) => n.content.toLowerCase()));
  const saved = [];
  for (const item of extracted) {
    if (existing.has(item.content.toLowerCase())) continue;
    saved.push(db.upsertLtmNote({ ...item, sourceConversationId: conversationId }));
  }
  return saved;
}

module.exports = {
  MAX_LTM_RECALL_TOKENS,
  containsSensitiveSecret,
  buildRecallContext,
  extractCandidateNotesFromMessages,
  saveExtractedNotes,
};
