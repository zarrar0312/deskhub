'use strict';

const path = require('node:path');
const fs = require('node:fs');
const manifest = require('./manifest.json');

async function selfTest() {
  try {
    const pkgPath = require.resolve('mermaid/package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const entry = path.join(path.dirname(pkgPath), pkg.main || 'dist/mermaid.core.mjs');
    if (!fs.existsSync(entry) && !fs.existsSync(require.resolve('mermaid'))) {
      return { ok: false, reason: 'Mermaid local bundle is missing from node_modules.' };
    }
    return { ok: true, libraryVersion: pkg.version };
  } catch (err) {
    return { ok: false, reason: err?.message || 'Could not resolve offline Mermaid package.' };
  }
}

function createTools() {
  return [
    {
      id: manifest.toolId,
      name: manifest.toolName,
      description: manifest.toolDescription,
      safetyLevel: manifest.safetyLevel,
      timeoutMs: 15000,
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'diagramType', 'code'],
        properties: {
          title: { type: 'string', minLength: 1, maxLength: 120 },
          diagramType: { type: 'string', enum: ['flowchart', 'sequence', 'class', 'state', 'er', 'gantt', 'pie'] },
          code: { type: 'string', minLength: 5, maxLength: 32000 },
        },
      },
      examples: [
        {
          userPrompt: 'Draw a flowchart of user login',
          toolCall: {
            name: manifest.toolId,
            arguments: { title: 'Login Flow', diagramType: 'flowchart', code: 'flowchart LR\nA[Start]-->B[Signed in]' },
          },
        },
      ],
      execute: async (args) => ({
        ok: true,
        pendingStep3: true,
        pluginId: manifest.id,
        title: args.title,
        message: 'Mermaid strict diagram renderer will be enabled in STEP 3.',
      }),
    },
  ];
}

module.exports = { manifest, selfTest, createTools };
