'use strict';

const mod = require('./index');

async function verifyPlugin() {
  if (mod.manifest.id !== 'spreadsheet-maker' || mod.manifest.type !== 'model-tool') {
    throw new Error('Invalid manifest for spreadsheet-maker');
  }
  const testRes = await mod.selfTest();
  if (!testRes.ok) throw new Error(`spreadsheet-maker selfTest failed: ${testRes.reason}`);
  const tools = mod.createTools();
  if (!Array.isArray(tools) || tools[0].id !== 'plugin_spreadsheet_maker') {
    throw new Error('Invalid tool definition for spreadsheet-maker');
  }
  return { id: mod.manifest.id, ok: true };
}

module.exports = { verifyPlugin };
