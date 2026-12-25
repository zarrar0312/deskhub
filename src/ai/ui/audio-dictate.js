// Browser-side 16kHz mono Int16 PCM dictation recorder (120s cap, echoes cancelled) for Whisper STT (P6 §6).

export function resampleFloat32ToInt16(input, inRate, outRate = 16000) {
  const ratio = inRate / outRate;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const pcm = new Int16Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const idx = Math.min(input.length - 1, Math.floor(i * ratio));
    const s = Math.max(-1, Math.min(1, input[idx]));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return pcm;
}

export async function startMicRecorder({ maxSeconds = 120, onTick = null } = {}) {
  if (!navigator?.mediaDevices?.getUserMedia) {
    throw new Error('Microphone capture is not available in this environment.');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  });
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  const src = ctx.createMediaStreamSource(stream);
  const proc = ctx.createScriptProcessor(4096, 1, 1);
  const chunks = [];
  const startedAt = Date.now();

  proc.onaudioprocess = (ev) => {
    const ch = ev.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(ch));
    const elapsed = Math.floor((Date.now() - startedAt) / 1000);
    if (onTick) onTick(elapsed);
  };
  src.connect(proc);
  proc.connect(ctx.destination);

  return {
    async stop() {
      try { proc.disconnect(); src.disconnect(); } catch {}
      for (const t of stream.getTracks()) t.stop();
      const total = chunks.reduce((s, c) => s + c.length, 0);
      const merged = new Float32Array(total);
      let off = 0;
      for (const c of chunks) { merged.set(c, off); off += c.length; }
      const pcm = resampleFloat32ToInt16(merged, ctx.sampleRate || 48000, 16000);
      await ctx.close().catch(() => {});
      const u8 = new Uint8Array(pcm.buffer);
      let bin = '';
      for (let i = 0; i < u8.length; i += 1) bin += String.fromCharCode(u8[i]);
      return { pcmBase64: btoa(bin), sampleRate: 16000 };
    },
    maxSeconds,
  };
}
