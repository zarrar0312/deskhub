// Local Speech-to-Text runner using whisper.cpp CLI (`120s` dictation cap + 10-min background file chunks).
// Runs locally at BELOW_NORMAL priority for audio files to keep Desk Hub UI responsive.

'use strict';

const { execFile } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { computeDefaultThreads } = require('../../config/limits');
const { getWhisperPaths, installWhisper } = require('./installer');

const MAX_DICTATION_SECONDS = 120;
const CHUNK_SECONDS_FILE = 600; // 10 minutes per background chunk (P6 §6.2)

function writePcm16Wav(pcmInt16Buffer, sampleRate = 16000, destPath) {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = pcmInt16Buffer.length;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  fs.writeFileSync(destPath, Buffer.concat([header, pcmInt16Buffer]));
  return destPath;
}

function estimateWavDurationSec(wavPath) {
  try {
    const buf = fs.readFileSync(wavPath);
    if (buf.length < 44) return 0;
    const byteRate = buf.readUInt32LE(28);
    if (!byteRate) return 0;
    return (buf.length - 44) / byteRate;
  } catch {
    return 0;
  }
}

function createSttService({ aiRoot = null, execFileImpl = execFile } = {}) {
  function runWhisperCli({ exePath, modelPath, wavPath, threads = computeDefaultThreads(), language = 'en', belowNormal = false }) {
    return new Promise((resolve, reject) => {
      const t0 = Date.now();
      const args = [
        '-m', modelPath,
        '-f', wavPath,
        '-t', String(threads),
        '-l', language,
        '--no-timestamps',
        '-nt',
      ];

      const proc = execFileImpl(exePath, args, { windowsHide: true, timeout: 120000 }, (err, stdout, stderr) => {
        const elapsedMs = Date.now() - t0;
        if (err) {
          return reject(new Error(`whisper.cpp failed: ${err.message} ${String(stderr || '').slice(-120)}`));
        }
        const text = String(stdout || '').trim();
        const audioSec = estimateWavDurationSec(wavPath);
        const rtf = audioSec > 0 ? Number(((elapsedMs / 1000) / audioSec).toFixed(3)) : null;
        return resolve({ text, elapsedMs, audioSec: Number(audioSec.toFixed(2)), rtf });
      });

      if (belowNormal && proc && proc.pid) {
        try { os.setPriority(proc.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
      }
    });
  }

  async function transcribeWavFile(wavPath, { language = 'en', dictation = true, belowNormal = false } = {}) {
    const wp = getWhisperPaths({ aiRoot });
    if (!fs.existsSync(wp.exePath) || !fs.existsSync(wp.modelPath)) {
      await installWhisper({ aiRoot });
    }
    const fresh = getWhisperPaths({ aiRoot });
    if (dictation) {
      const dur = estimateWavDurationSec(wavPath);
      if (dur > MAX_DICTATION_SECONDS + 1) {
        const err = new Error(`Dictation clips are capped at ${MAX_DICTATION_SECONDS} seconds.`);
        err.code = 'DICTATION_TOO_LONG';
        throw err;
      }
    }
    return runWhisperCli({
      exePath: fresh.exePath,
      modelPath: fresh.modelPath,
      wavPath,
      language,
      belowNormal,
    });
  }

  async function transcribeAudioChunks(chunkWavPaths, { language = 'en', onChunkDone = null, signal = null } = {}) {
    const results = [];
    for (let i = 0; i < chunkWavPaths.length; i += 1) {
      if (signal && signal.aborted) {
        const err = new Error('Transcription cancelled.');
        err.name = 'AbortError';
        throw err;
      }
      const res = await transcribeWavFile(chunkWavPaths[i], {
        language,
        dictation: false,
        belowNormal: true,
      });
      results.push(res);
      if (onChunkDone) onChunkDone({ index: i, total: chunkWavPaths.length, text: res.text });
    }
    return {
      text: results.map((r) => r.text).filter(Boolean).join(' '),
      chunks: results.length,
    };
  }

  return {
    getPaths: () => getWhisperPaths({ aiRoot }),
    install: (opts) => installWhisper({ aiRoot, ...opts }),
    transcribeWavFile,
    transcribeAudioChunks,
  };
}

module.exports = {
  MAX_DICTATION_SECONDS,
  CHUNK_SECONDS_FILE,
  writePcm16Wav,
  estimateWavDurationSec,
  createSttService,
};
