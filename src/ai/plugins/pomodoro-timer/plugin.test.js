'use strict';

const mod = require('./index');

async function verifyPlugin() {
  if (mod.manifest.id !== 'pomodoro-timer' || mod.manifest.type !== 'screen-only') {
    throw new Error('Invalid manifest for pomodoro-timer');
  }
  const testRes = await mod.selfTest();
  if (!testRes.ok) throw new Error(`pomodoro-timer selfTest failed: ${testRes.reason}`);
  if (mod.createTools().length !== 0) {
    throw new Error('pomodoro-timer must not register model tools');
  }
  return { id: mod.manifest.id, ok: true };
}

module.exports = { verifyPlugin };
