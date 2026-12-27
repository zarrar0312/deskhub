'use strict';

const mammoth = require('mammoth');
const TurndownService = require('turndown');
const officeParser = require('officeparser');
const manifest = require('./manifest.json');

async function selfTest() {
  try {
    if (typeof mammoth?.convertToHtml !== 'function') {
      return { ok: false, reason: 'mammoth DOCX parser unavailable.' };
    }
    if (typeof officeParser?.parseOffice !== 'function') {
      return { ok: false, reason: 'officeparser PPTX/XLSX parser unavailable.' };
    }
    require.resolve('pdfjs-dist/legacy/build/pdf.mjs');
    const td = new TurndownService({ headingStyle: 'atx' });
    if (td.turndown('<h2>Hello</h2>') !== '## Hello') {
      return { ok: false, reason: 'Turndown HTML-to-Markdown self-test failed.' };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err?.message || 'Document parser self-test failed.' };
  }
}

function createTools() {
  return [
    {
      id: manifest.toolId,
      name: manifest.toolName,
      description: manifest.toolDescription,
      safetyLevel: manifest.safetyLevel,
      timeoutMs: 45000,
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['filePath'],
        properties: {
          filePath: { type: 'string', minLength: 1, maxLength: 1000 },
          maxChars: { type: 'integer', minimum: 500, maximum: 120000 },
        },
      },
      examples: [
        {
          userPrompt: 'Read the attached DOCX or PDF file into markdown',
          toolCall: {
            name: manifest.toolId,
            arguments: { filePath: 'report.pdf' },
          },
        },
      ],
      execute: async (args) => ({
        ok: true,
        pendingStep3: true,
        untrustedData: true,
        pluginId: manifest.id,
        filePath: args.filePath,
        message: 'Document to Markdown file reader will be enabled in STEP 3.',
      }),
    },
  ];
}

module.exports = { manifest, selfTest, createTools };
