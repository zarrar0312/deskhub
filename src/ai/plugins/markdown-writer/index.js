'use strict';

const MarkdownIt = require('markdown-it');
const manifest = require('./manifest.json');

async function selfTest() {
  try {
    const md = new MarkdownIt({ html: false, linkify: true });
    const rendered = md.render('# Desk Hub\n\n- **Ready**');
    if (!rendered.includes('<h1>Desk Hub</h1>') || !rendered.includes('<strong>Ready</strong>')) {
      return { ok: false, reason: 'Markdown preview renderer returned unexpected output.' };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err?.message || 'Could not initialize markdown-it.' };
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
        required: ['title', 'markdown'],
        properties: {
          title: { type: 'string', minLength: 1, maxLength: 160 },
          markdown: { type: 'string', minLength: 1, maxLength: 200000 },
        },
      },
      examples: [
        {
          userPrompt: 'Write a markdown summary of my notes',
          toolCall: {
            name: manifest.toolId,
            arguments: { title: 'Notes Summary', markdown: '# Notes Summary\n\n- Key point 1' },
          },
        },
      ],
      execute: async (args) => ({
        ok: true,
        pendingStep3: true,
        pluginId: manifest.id,
        title: args.title,
        message: 'Markdown writer file card export will be enabled in STEP 3.',
      }),
    },
  ];
}

module.exports = { manifest, selfTest, createTools };
