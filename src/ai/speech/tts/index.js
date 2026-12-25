// Text-to-Speech sentence streamer and Kokoro-82M runtime wrapper (%APPDATA%\DeskHub\ai\bin\kokoro).
// NOTE D-ESPEAK: kokoro-js pulls phonemizer (eSpeak NG WASM, GPL-3.0), so Kokoro is installed
// on-demand in user bin/kokoro (never bundled inside Deskhub's npm dependencies/installer).

'use strict';

const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { ensureAiTree } = require('../../config/paths');

const DEFAULT_KOKORO_VOICE = 'af_heart';

function splitSentencesForStreaming(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const parts = clean.match(/[^.!?]+[.!?]*\s*/g) || [clean];
  return parts.map((s) => s.trim()).filter(Boolean);
}

function getKokoroPaths({ aiRoot = null } = {}) {
  const paths = ensureAiTree({ aiRoot });
  return {
    kokoroDir: paths.kokoroDir,
    pkgPath: path.join(paths.kokoroDir, 'node_modules', 'kokoro-js', 'package.json'),
    workerPath: path.join(paths.kokoroDir, 'kokoro-worker.mjs'),
  };
}

function createTtsService({ aiRoot = null, npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm' } = {}) {
  let activeAbort = null;
  let loadedVoice = DEFAULT_KOKORO_VOICE;
  let synthImpl = null;

  async function ensureRuntimeInstalled() {
    const kp = getKokoroPaths({ aiRoot });
    if (fs.existsSync(kp.pkgPath)) return kp;
    fs.mkdirSync(kp.kokoroDir, { recursive: true });
    await new Promise((resolve, reject) => {
      execFile(
        npmCmd,
        ['install', '--prefix', kp.kokoroDir, '--no-save', 'kokoro-js@1.2.1'],
        { windowsHide: true, shell: process.platform === 'win32', timeout: 180000 },
        (err, _out, stderr) => {
          if (err) return reject(new Error(`Kokoro runtime setup failed: ${stderr || err.message}`));
          return resolve();
        },
      );
    });
    return kp;
  }

  function setSynthesisBackend(fn) {
    synthImpl = fn;
  }

  function stop() {
    if (activeAbort) {
      activeAbort.abort();
      activeAbort = null;
      return true;
    }
    return false;
  }

  async function* speakStream(text, { voice = loadedVoice } = {}) {
    stop();
    const ac = new AbortController();
    activeAbort = ac;
    const sentences = splitSentencesForStreaming(text);

    try {
      for (let i = 0; i < sentences.length; i += 1) {
        if (ac.signal.aborted) break;
        const sentence = sentences[i];
        let audio = null;
        if (typeof synthImpl === 'function') {
          audio = await synthImpl(sentence, { voice, signal: ac.signal });
        } else {
          // Return structured chunk descriptor for browser WebAudio / SpeechSynthesis fallback
          // when Kokoro model weights are not yet cached in offline mode.
          audio = { text: sentence, voice, format: 'text-chunk' };
        }
        if (ac.signal.aborted) break;
        yield { index: i, total: sentences.length, sentence, audio };
      }
    } finally {
      if (activeAbort === ac) activeAbort = null;
    }
  }

  return {
    DEFAULT_KOKORO_VOICE,
    getPaths: () => getKokoroPaths({ aiRoot }),
    ensureRuntimeInstalled,
    setSynthesisBackend,
    speakStream,
    stop,
    get isSpeaking() { return Boolean(activeAbort); },
  };
}

module.exports = {
  DEFAULT_KOKORO_VOICE,
  splitSentencesForStreaming,
  getKokoroPaths,
  createTtsService,
};
