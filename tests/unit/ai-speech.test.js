// Tests AI-V-01..15: STT WAV & 120s dictation cap, Kokoro TTS sentence streaming, Call Mode VAD/Echo/Barge-in.

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sttMod from '../../src/ai/speech/stt/index.js';
import ttsMod from '../../src/ai/speech/tts/index.js';
import callMod from '../../src/ai/speech/call/call-controller.js';

const { writePcm16Wav, estimateWavDurationSec, createSttService } = sttMod;
const { splitSentencesForStreaming, createTtsService } = ttsMod;
const { createCallController } = callMod;

describe('AI-V-01..06: Whisper STT encapsulation and caps', () => {
  it('writes valid 16kHz mono PCM WAV and rejects dictation clips over 120s', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-stt-'));
    try {
      const whisperDir = path.join(tmpDir, 'bin', 'whisper');
      fs.mkdirSync(whisperDir, { recursive: true });
      fs.writeFileSync(path.join(whisperDir, 'whisper-cli.exe'), 'stub');
      fs.writeFileSync(path.join(whisperDir, 'ggml-base.en.bin'), 'stub');

      // 125 seconds @ 16kHz 16-bit mono = 125 * 32000 bytes
      const tooLongPcm = Buffer.alloc(125 * 32000);
      const longWav = writePcm16Wav(tooLongPcm, 16000, path.join(tmpDir, 'long.wav'));
      expect(estimateWavDurationSec(longWav)).toBeCloseTo(125, 0);

      const stt = createSttService({
        aiRoot: tmpDir,
        execFileImpl: (_exe, _args, _opts, cb) => cb(null, 'hello', ''),
      });
      await expect(stt.transcribeWavFile(longWav, { dictation: true })).rejects.toThrow(/120 seconds/i);

      // 2-second clip passes cleanly
      const shortWav = writePcm16Wav(Buffer.alloc(2 * 32000), 16000, path.join(tmpDir, 'short.wav'));
      const res = await stt.transcribeWavFile(shortWav, { dictation: true });
      expect(res.text).toBe('hello');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('AI-V-07..09: Kokoro TTS sentence streaming & instant stop', () => {
  it('splits sentences cleanly and cancels mid-stream cleanly via stop()', async () => {
    expect(splitSentencesForStreaming('First sentence. Second sentence! Third?')).toEqual([
      'First sentence.',
      'Second sentence!',
      'Third?',
    ]);

    const tts = createTtsService();
    tts.setSynthesisBackend(async (sentence, { signal }) => {
      if (sentence.includes('Second')) {
        tts.stop();
        expect(signal.aborted).toBe(true);
      }
      return { sentence, bytes: 100 };
    });

    const out = [];
    for await (const chunk of tts.speakStream('First sentence. Second sentence. Third sentence.')) {
      out.push(chunk);
    }
    expect(out).toHaveLength(1);
    expect(out[0].sentence).toBe('First sentence.');
  });
});

describe('AI-V-10..15: Call mode VAD threshold, Echo Guard, 400ms filter, 3s silence, barge-in', () => {
  it('enforces idle privacy, Echo Guard +20% threshold, 400ms noise filter, and <50ms barge-in', async () => {
    let stopAudioCalls = 0;
    let abortCalls = 0;
    const committed = [];

    const call = createCallController({
      baseSpeechThreshold: 0.5,
      echoGuardBump: 0.2,
      minSpeechDurationMs: 400,
      silenceEndTurnMs: 50,
      onStopAudio: () => { stopAudioCalls += 1; },
      onAbortGeneration: () => { abortCalls += 1; },
      onTurnCommitted: (text) => committed.push(text),
    });

    // AI-V-15: microphone is inactive in idle
    expect(call.microphoneActive).toBe(false);
    expect(call.handleVadSpeechStart({ probability: 0.9 }).accepted).toBe(false);

    call.startCall();
    expect(call.microphoneActive).toBe(true);

    // 400ms short noise filter rejects brief burst (120ms)
    call.handleVadSpeechStart({ probability: 0.85, now: 1000 });
    const shortEnd = call.handleVadSpeechEnd({ textChunk: 'cough', now: 1120 });
    expect(shortEnd.accepted).toBe(false);
    expect(shortEnd.reason).toBe('short-noise-filtered');

    // Valid speech (>= 400ms) commits after silence timer
    call.handleVadSpeechStart({ probability: 0.85, now: 2000 });
    const goodEnd = call.handleVadSpeechEnd({ textChunk: 'Check my time', now: 2600 });
    expect(goodEnd.accepted).toBe(true);
    await new Promise((r) => setTimeout(r, 90));
    expect(committed).toEqual(['Check my time']);

    // Echo guard raises threshold to 0.70 while speaking; 0.60 speaker bleed is rejected
    call.beginSpeaking();
    expect(call.effectiveThreshold()).toBe(0.7);
    expect(call.handleVadSpeechStart({ probability: 0.6, now: 3000 }).accepted).toBe(false);

    // Strong real user barge-in (0.85 >= 0.70) stops audio & aborts LLM immediately
    const t0 = Date.now();
    const barge = call.handleVadSpeechStart({ probability: 0.85, now: 3100 });
    const elapsed = Date.now() - t0;
    expect(barge.bargeIn).toBe(true);
    expect(stopAudioCalls).toBe(1);
    expect(abortCalls).toBe(1);
    expect(elapsed).toBeLessThan(50);

    call.endCall();
    expect(call.microphoneActive).toBe(false);
  });
});
