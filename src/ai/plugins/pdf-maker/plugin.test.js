'use strict';

const mod = require('./index');

async function verifyPlugin() {
  if (mod.manifest.id !== 'pdf-maker' || mod.manifest.type !== 'model-tool') {
    throw new Error('Invalid manifest for pdf-maker');
  }
  const testRes = await mod.selfTest();
  if (!testRes.ok) throw new Error(`pdf-maker selfTest failed: ${testRes.reason}`);
  const tools = mod.createTools();
  if (!Array.isArray(tools) || tools[0].id !== 'plugin_pdf_maker') {
    throw new Error('Invalid tool definition for pdf-maker');
  }
  return { id: mod.manifest.id, ok: true };
}

module.exports = { verifyPlugin };
