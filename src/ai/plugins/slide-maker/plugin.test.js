'use strict';

const mod = require('./index');

async function verifyPlugin() {
  if (mod.manifest.id !== 'slide-maker' || mod.manifest.type !== 'model-tool') {
    throw new Error('Invalid manifest for slide-maker');
  }
  const testRes = await mod.selfTest();
  if (!testRes.ok) throw new Error(`slide-maker selfTest failed: ${testRes.reason}`);
  const tools = mod.createTools();
  if (!Array.isArray(tools) || tools[0].id !== 'plugin_slide_maker') {
    throw new Error('Invalid tool definition for slide-maker');
  }
  return { id: mod.manifest.id, ok: true };
}

module.exports = { verifyPlugin };
