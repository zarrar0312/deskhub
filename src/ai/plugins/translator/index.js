'use strict';

const manifest = require('./manifest.json');

async function selfTest(env = {}) {
  if (typeof env.checkLocalModel === 'function') {
    const res = await env.checkLocalModel();
    if (!res || !res.ok) {
      return { ok: false, reason: res?.reason || 'No installed local AI model found for translation.' };
    }
    return { ok: true, modelLicence: res.licence || 'Apache-2.0' };
  }
  return { ok: true, modelLicence: 'Apache-2.0 (depends on selected model)' };
}

module.exports = { manifest, selfTest, createTools: () => [] };
