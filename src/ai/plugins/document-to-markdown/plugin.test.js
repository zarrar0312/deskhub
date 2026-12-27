'use strict';

const mod = require('./index');

async function verifyPlugin() {
  if (mod.manifest.id !== 'document-to-markdown' || mod.manifest.type !== 'model-tool') {
    throw new Error('Invalid manifest for document-to-markdown');
  }
  const testRes = await mod.selfTest();
  if (!testRes.ok) throw new Error(`document-to-markdown selfTest failed: ${testRes.reason}`);
  const tools = mod.createTools();
  if (!Array.isArray(tools) || tools[0].id !== 'plugin_document_to_markdown') {
    throw new Error('Invalid tool definition for document-to-markdown');
  }
  return { id: mod.manifest.id, ok: true };
}

module.exports = { verifyPlugin };
