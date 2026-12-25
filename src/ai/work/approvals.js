// Action approval controller for Work Mode: YOLO is OFF by default; read-only auto-runs,
// file writes and shell commands require explicit user confirmation (P8 §8.3).

'use strict';

const crypto = require('node:crypto');

function createApprovalController({ onRequest = null } = {}) {
  const pending = new Map();
  let sessionAllowWrites = false;

  function classifyAction(action = {}) {
    const kind = String(action.kind || '').toLowerCase();
    if (['read', 'list', 'grep', 'search', 'status', 'diff'].includes(kind)) return 'read';
    if (['write', 'edit', 'patch', 'create', 'delete', 'mkdir'].includes(kind)) return 'write';
    return 'shell';
  }

  async function checkOrAsk(action) {
    const tier = classifyAction(action);
    if (tier === 'read') return { approved: true, auto: true };
    if (tier === 'write' && sessionAllowWrites) return { approved: true, auto: true, sessionRule: true };

    const id = `apr_${crypto.randomUUID()}`;
    return new Promise((resolve) => {
      const entry = {
        id,
        tier,
        title: action.title || (tier === 'shell' ? 'Run command' : 'Modify file'),
        detail: action.detail || '',
        pathOrCmd: action.pathOrCmd || '',
        createdAt: Date.now(),
        resolve,
      };
      pending.set(id, entry);
      if (typeof onRequest === 'function') {
        onRequest({
          id: entry.id,
          tier: entry.tier,
          title: entry.title,
          detail: entry.detail,
          pathOrCmd: entry.pathOrCmd,
        });
      }
    });
  }

  function decide(id, { approved = false, allowWritesForTask = false } = {}) {
    const entry = pending.get(id);
    if (!entry) return false;
    pending.delete(id);
    if (approved && allowWritesForTask && entry.tier === 'write') {
      sessionAllowWrites = true;
    }
    entry.resolve({ approved: Boolean(approved), auto: false });
    return true;
  }

  function resolveApproval(id, choice = 'deny') {
    if (choice === 'allow-task') return decide(id, { approved: true, allowWritesForTask: true });
    if (choice === 'allow') return decide(id, { approved: true });
    return decide(id, { approved: false });
  }

  function resetTaskPolicy() {
    sessionAllowWrites = false;
    for (const entry of pending.values()) {
      entry.resolve({ approved: false, cancelled: true });
    }
    pending.clear();
  }

  function listPending() {
    return [...pending.values()].map(({ resolve: _r, ...rest }) => rest);
  }

  return {
    classifyAction,
    checkOrAsk,
    decide,
    resolveApproval,
    resetTaskPolicy,
    listPending,
    get sessionAllowWrites() { return sessionAllowWrites; },
  };
}

module.exports = {
  createApprovalController,
};
