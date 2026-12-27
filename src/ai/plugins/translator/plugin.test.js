'use strict';

const mod = require('./index');

async function verifyPlugin() {
  if (mod.manifest.id !== 'translator' || mod.manifest.type !== 'screen-model') {
    throw new Error('Invalid manifest for translator');
  }
  const testRes = await mod.selfTest();
  if (!testRes.ok) throw new Error(`translator selfTest failed: ${testRes.reason}`);
  if (mod.createTools().length !== 0) {
    throw new Error('translator screen+model plugin must not register extra tool slots');
  }
  return { id: mod.manifest.id, ok: true };
}

module.exports = { verifyPlugin };
