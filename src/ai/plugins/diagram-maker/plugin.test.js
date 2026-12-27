'use strict';

const mod = require('./index');

async function verifyPlugin() {
  if (mod.manifest.id !== 'diagram-maker' || mod.manifest.type !== 'model-tool') {
    throw new Error('Invalid manifest for diagram-maker');
  }
  const testRes = await mod.selfTest();
  if (!testRes.ok) throw new Error(`diagram-maker selfTest failed: ${testRes.reason}`);
  const tools = mod.createTools();
  if (!Array.isArray(tools) || tools[0].id !== 'plugin_diagram_maker') {
    throw new Error('Invalid tool definition for diagram-maker');
  }
  return { id: mod.manifest.id, ok: true };
}

module.exports = { verifyPlugin };
