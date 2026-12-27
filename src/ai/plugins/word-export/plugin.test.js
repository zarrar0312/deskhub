'use strict';

const mod = require('./index');

async function verifyPlugin() {
  if (mod.manifest.id !== 'word-export' || mod.manifest.type !== 'model-tool') {
    throw new Error('Invalid manifest for word-export');
  }
  const testRes = await mod.selfTest();
  if (!testRes.ok) throw new Error(`word-export selfTest failed: ${testRes.reason}`);
  const tools = mod.createTools();
  if (!Array.isArray(tools) || tools[0].id !== 'plugin_word_export') {
    throw new Error('Invalid tool definition for word-export');
  }
  return { id: mod.manifest.id, ok: true };
}

module.exports = { verifyPlugin };
