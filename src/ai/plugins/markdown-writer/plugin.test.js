'use strict';

const mod = require('./index');

async function verifyPlugin() {
  if (mod.manifest.id !== 'markdown-writer' || mod.manifest.type !== 'model-tool') {
    throw new Error('Invalid manifest for markdown-writer');
  }
  const testRes = await mod.selfTest();
  if (!testRes.ok) throw new Error(`markdown-writer selfTest failed: ${testRes.reason}`);
  const tools = mod.createTools();
  if (!Array.isArray(tools) || tools[0].id !== 'plugin_markdown_writer') {
    throw new Error('Invalid tool definition for markdown-writer');
  }
  return { id: mod.manifest.id, ok: true };
}

module.exports = { verifyPlugin };
