'use strict';

const writeXlsxFile = require('write-excel-file/node');
const manifest = require('./manifest.json');

async function selfTest() {
  try {
    const data = [
      [{ value: 'Item', fontWeight: 'bold' }, { value: 'Amount', fontWeight: 'bold' }],
      [{ type: String, value: 'Check' }, { type: Number, value: 42.5 }],
    ];
    const buf = await writeXlsxFile(data).toBuffer();
    if (!Buffer.isBuffer(buf) || buf.length < 100 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
      return { ok: false, reason: 'write-excel-file did not produce a valid XLSX buffer.' };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err?.message || 'write-excel-file self-test failed.' };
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
        required: ['title', 'sheets'],
        properties: {
          title: { type: 'string', minLength: 1, maxLength: 160 },
          sheets: {
            type: 'array',
            minItems: 1,
            maxItems: 12,
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['name', 'rows'],
              properties: {
                name: { type: 'string', minLength: 1, maxLength: 31 },
                rows: {
                  type: 'array',
                  items: {
                    type: 'array',
                    items: { type: ['string', 'number', 'boolean', 'null'] },
                  },
                },
              },
            },
          },
        },
      },
      examples: [
        {
          userPrompt: 'Make an expense spreadsheet',
          toolCall: {
            name: manifest.toolId,
            arguments: {
              title: 'Expenses',
              sheets: [{ name: 'Sheet1', rows: [['Item', 'Cost'], ['Hosting', 20]] }],
            },
          },
        },
      ],
      execute: async (args) => ({
        ok: true,
        pendingStep3: true,
        pluginId: manifest.id,
        title: args.title,
        message: 'Spreadsheet maker .xlsx export will be enabled in STEP 3.',
      }),
    },
  ];
}

module.exports = { manifest, selfTest, createTools };
