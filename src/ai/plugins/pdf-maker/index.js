'use strict';

const MarkdownIt = require('markdown-it');
const manifest = require('./manifest.json');

async function selfTest(env = {}) {
  try {
    const md = new MarkdownIt({ html: false });
    const sample = md.render('# रिपोर्ट / Report\n\n```js\nconst ok = true;\n```');
    if (!sample.includes('रिपोर्ट') || !sample.includes('<pre><code')) {
      return { ok: false, reason: 'Unicode or code formatting check failed for PDF preparation.' };
    }
    if (typeof env.printToPdfFn === 'function') {
      return { ok: true };
    }
    if (typeof env.hasElectronPrintToPdf === 'boolean' && !env.hasElectronPrintToPdf) {
      return { ok: false, reason: 'Electron printToPDF backend is unavailable.' };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err?.message || 'PDF maker self-test failed.' };
  }
}

function createTools() {
  return [
    {
      id: manifest.toolId,
      name: manifest.toolName,
      description: manifest.toolDescription,
      safetyLevel: manifest.safetyLevel,
      timeoutMs: 30000,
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
          userPrompt: 'Save this answer as a PDF',
          toolCall: {
            name: manifest.toolId,
            arguments: { title: 'Answer PDF', markdown: '# Summary\n\nDetails here.' },
          },
        },
      ],
      execute: async (args) => ({
        ok: true,
        pendingStep3: true,
        pluginId: manifest.id,
        title: args.title,
        message: 'PDF export handler will be enabled in STEP 3.',
      }),
    },
  ];
}

module.exports = { manifest, selfTest, createTools };
