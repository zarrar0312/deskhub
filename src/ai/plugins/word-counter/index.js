'use strict';

const manifest = require('./manifest.json');

async function selfTest() {
  try {
    if (typeof Intl === 'undefined' || typeof Intl.Segmenter !== 'function') {
      return { ok: false, reason: 'Intl.Segmenter is unavailable in this runtime.' };
    }
    const seg = new Intl.Segmenter('hi', { granularity: 'word' });
    const words = [...seg.segment('Hello नमस्ते दुनिया')].filter((s) => s.isWordLike);
    if (words.length !== 3) {
      return { ok: false, reason: `Expected 3 segmented words, got ${words.length}.` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err?.message || 'Word counter self-test failed.' };
  }
}

module.exports = { manifest, selfTest, createTools: () => [] };
