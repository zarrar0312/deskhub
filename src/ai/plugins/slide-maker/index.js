'use strict';

const PptxGenJS = require('pptxgenjs');
const manifest = require('./manifest.json');

async function selfTest() {
  try {
    const pres = new PptxGenJS();
    const slide = pres.addSlide();
    slide.addText('Desk Hub Self Test', { x: 0.5, y: 0.5, fontSize: 18 });
    const out = await pres.write({ outputType: 'nodebuffer' });
    if (!Buffer.isBuffer(out) || out.length < 100 || out[0] !== 0x50 || out[1] !== 0x4b) {
      return { ok: false, reason: 'pptxgenjs did not emit a valid PPTX archive buffer.' };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err?.message || 'pptxgenjs self-test failed.' };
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
        required: ['title', 'slides'],
        properties: {
          title: { type: 'string', minLength: 1, maxLength: 160 },
          slides: {
            type: 'array',
            minItems: 1,
            maxItems: 40,
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['heading', 'bullets'],
              properties: {
                heading: { type: 'string', minLength: 1, maxLength: 140 },
                bullets: { type: 'array', items: { type: 'string', maxLength: 400 } },
                notes: { type: 'string', maxLength: 2000 },
              },
            },
          },
        },
      },
      examples: [
        {
          userPrompt: 'Make a 2-slide deck about quarterly goals',
          toolCall: {
            name: manifest.toolId,
            arguments: {
              title: 'Quarterly Goals',
              slides: [{ heading: 'Overview', bullets: ['Ship reliability', 'Measure quality'] }],
            },
          },
        },
      ],
      execute: async (args) => ({
        ok: true,
        pendingStep3: true,
        pluginId: manifest.id,
        title: args.title,
        message: 'Slide maker .pptx export will be enabled in STEP 3.',
      }),
    },
  ];
}

module.exports = { manifest, selfTest, createTools };
