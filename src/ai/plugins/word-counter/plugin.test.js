'use strict';

const mod = require('./index');

async function verifyPlugin() {
  if (mod.manifest.id !== 'word-counter' || mod.manifest.type !== 'screen-only') {
    throw new Error('Invalid manifest for word-counter');
  }
  const testRes = await mod.selfTest();
  if (!testRes.ok) throw new Error(`word-counter selfTest failed: ${testRes.reason}`);
  if (mod.createTools().length !== 0) {
    throw new Error('word-counter must not register model tools');
  }
  return { id: mod.manifest.id, ok: true };
}

module.exports = { verifyPlugin };
