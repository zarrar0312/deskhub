// Hands-free Call Mode state machine with Silero VAD thresholds, Echo Guard,
// 400ms short-noise filter, 3s silence timer, and <50ms barge-in interruption (P6 §6.4).

'use strict';

const CALL_DEFAULTS = Object.freeze({
  baseSpeechThreshold: 0.5,
  echoGuardBump: 0.20, // +20% threshold while AI speaker audio is active
  minSpeechDurationMs: 400, // reject coughs / clicks under 400ms
  silenceEndTurnMs: 3000, // default 3s end-of-turn wait
});

function createCallController({
  baseSpeechThreshold = CALL_DEFAULTS.baseSpeechThreshold,
  echoGuardBump = CALL_DEFAULTS.echoGuardBump,
  minSpeechDurationMs = CALL_DEFAULTS.minSpeechDurationMs,
  silenceEndTurnMs = CALL_DEFAULTS.silenceEndTurnMs,
  onStopAudio = null,
  onAbortGeneration = null,
  onTurnCommitted = null,
  onStateChange = null,
} = {}) {
  let state = 'idle'; // idle | listening | thinking | speaking
  let speechStartAt = null;
  let silenceTimer = null;
  let transcriptBuffer = '';

  function effectiveThreshold() {
    if (state === 'speaking') {
      return Math.min(0.95, Number((baseSpeechThreshold + echoGuardBump).toFixed(2)));
    }
    return baseSpeechThreshold;
  }

  function setState(next) {
    state = next;
    if (onStateChange) onStateChange({ state, threshold: effectiveThreshold() });
  }

  function clearSilenceTimer() {
    if (silenceTimer) {
      clearTimeout(silenceTimer);
      silenceTimer = null;
    }
  }

  function startCall() {
    transcriptBuffer = '';
    setState('listening');
  }

  function endCall() {
    clearSilenceTimer();
    speechStartAt = null;
    transcriptBuffer = '';
    if (onStopAudio) onStopAudio();
    if (onAbortGeneration) onAbortGeneration();
    setState('idle');
  }

  function handleVadSpeechStart({ probability = 0.8, now = Date.now() } = {}) {
    if (state === 'idle') return { accepted: false, reason: 'call-idle' };
    if (probability < effectiveThreshold()) {
      return { accepted: false, reason: 'below-threshold' };
    }

    clearSilenceTimer();
    speechStartAt = now;

    // Barge-in (< 50ms audio stop + < 300ms abort) if AI was thinking or speaking.
    if (state === 'speaking' || state === 'thinking') {
      if (onStopAudio) onStopAudio();
      if (onAbortGeneration) onAbortGeneration();
      setState('listening');
      return { accepted: true, bargeIn: true };
    }
    return { accepted: true, bargeIn: false };
  }

  function handleVadSpeechEnd({ textChunk = '', now = Date.now() } = {}) {
    if (state === 'idle') return { accepted: false };
    const speechMs = speechStartAt ? now - speechStartAt : 0;
    speechStartAt = null;

    if (speechMs < minSpeechDurationMs) {
      return { accepted: false, reason: 'short-noise-filtered', speechMs };
    }

    const clean = String(textChunk || '').trim();
    if (clean) {
      transcriptBuffer = transcriptBuffer ? `${transcriptBuffer} ${clean}` : clean;
    }

    clearSilenceTimer();
    silenceTimer = setTimeout(() => {
      silenceTimer = null;
      const finalUtterance = transcriptBuffer.trim();
      transcriptBuffer = '';
      if (finalUtterance && state === 'listening') {
        setState('thinking');
        if (onTurnCommitted) onTurnCommitted(finalUtterance);
      }
    }, silenceEndTurnMs);

    return { accepted: true, speechMs, buffered: transcriptBuffer };
  }

  function beginSpeaking() {
    if (state !== 'idle') setState('speaking');
  }

  function finishSpeaking() {
    if (state === 'speaking') setState('listening');
  }

  return {
    get state() { return state; },
    get microphoneActive() { return state !== 'idle'; },
    effectiveThreshold,
    startCall,
    endCall,
    handleVadSpeechStart,
    handleVadSpeechEnd,
    beginSpeaking,
    finishSpeaking,
  };
}

module.exports = {
  CALL_DEFAULTS,
  createCallController,
};
