'use strict';

const { Document, Packer, Paragraph, HeadingLevel } = require('docx');
const manifest = require('./manifest.json');

async function selfTest() {
  try {
    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({ text: 'Desk Hub Test', heading: HeadingLevel.HEADING_1 }),
            new Paragraph('Verified offline Word document export.'),
          ],
        },
      ],
    });
    const buf = await Packer.toBuffer(doc);
    if (!Buffer.isBuffer(buf) || buf.length < 100 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
      return { ok: false, reason: 'docx Packer did not emit a valid DOCX archive buffer.' };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err?.message || 'docx self-test failed.' };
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
        required: ['title', 'blocks'],
        properties: {
          title: { type: 'string', minLength: 1, maxLength: 160 },
          blocks: {
            type: 'array',
            minItems: 1,
            items: {
              type: 'object',
              required: ['kind'],
              properties: {
                kind: { type: 'string', enum: ['heading', 'paragraph', 'list', 'table'] },
                text: { type: 'string' },
                level: { type: 'integer', minimum: 1, maximum: 4 },
                items: { type: 'array', items: { type: 'string' } },
                rows: { type: 'array', items: { type: 'array', items: { type: 'string' } } },
              },
            },
          },
        },
      },
      examples: [
        {
          userPrompt: 'Export this outline as a Word document',
          toolCall: {
            name: manifest.toolId,
            arguments: {
              title: 'Project Plan',
              blocks: [{ kind: 'heading', level: 1, text: 'Project Plan' }, { kind: 'paragraph', text: 'Phase 1 goals.' }],
            },
          },
        },
      ],
      execute: async (args) => ({
        ok: true,
        pendingStep3: true,
        pluginId: manifest.id,
        title: args.title,
        message: 'Word (.docx) export handler will be enabled in STEP 3.',
      }),
    },
  ];
}

module.exports = { manifest, selfTest, createTools };
