'use strict';

const manifest = require('./manifest.json');

async function selfTest() {
  if (typeof setTimeout !== 'function' || typeof Date.now !== 'function') {
    return { ok: false, reason: 'Runtime clock/timer APIs unavailable.' };
  }
  return { ok: true };
}

module.exports = { manifest, selfTest, createTools: () => [] };
