// Full-pane Phone-Style Call Screen (P11 Item D): STT -> LLM -> TTS loop driven by P6 state machine.

import React, { useEffect, useState } from 'react';

export const CALL_STATUS_LABELS = Object.freeze({
  idle: 'Ready',
  listening: 'Listening…',
  user_speaking: 'Listening…',
  waiting_end: 'Waiting to send…',
  thinking: 'Thinking…',
  ai_speaking: 'Speaking…',
  muted: 'Muted',
});

export function statusLabelForCallState(state, muted = false) {
  if (muted) return CALL_STATUS_LABELS.muted;
  return CALL_STATUS_LABELS[state] || CALL_STATUS_LABELS.listening;
}

export default function AiCallScreen({
  callState = 'listening',
  muted = false,
  speakEnabled = true,
  modelLabel = 'Qwen3 4B Fast',
  deviceLabel = 'Default Microphone',
  captions = [],
  audioLevel = 0.2,
  onToggleMute,
  onToggleSpeak,
  onOpenSettings,
  onEndCall,
}) {
  const [settingsTip, setSettingsTip] = useState(false);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onEndCall?.();
      } else if (e.code === 'Space' && !e.target.closest('button, input, textarea')) {
        e.preventDefault();
        onToggleMute?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onEndCall, onToggleMute]);

  const recentThree = captions.slice(-6); // max last 3 user+AI exchanges
  const statusText = statusLabelForCallState(callState, muted);
  const ringScale = muted ? 1 : 1 + Math.min(0.35, audioLevel * 0.45);

  return (
    <div className="ai-call-screen" data-testid="ai-call-screen">
      <div className="ai-call-top">
        <span className="ai-call-pill">{deviceLabel}</span>
        <button
          type="button"
          className="ai-call-pill"
          aria-label="Call settings"
          onClick={() => {
            setSettingsTip((v) => !v);
            onOpenSettings?.();
          }}
        >
          Settings
        </button>
      </div>

      {settingsTip && (
        <div className="muted" style={{ fontSize: 12, textAlign: 'center' }}>
          Echo cancellation on · Pause 3.0s · Short noise (&lt;400ms) ignored
        </div>
      )}

      <div className="ai-call-captions" aria-live="polite">
        {recentThree.length === 0 ? (
          <div className="ai-call-cap-line newest">Speak naturally — tap the microphone or press Space to mute.</div>
        ) : (
          recentThree.map((entry, idx) => {
            const ageClass = idx >= recentThree.length - 2 ? 'newest' : 'faded';
            return (
              <div key={entry.id || idx} className={`ai-call-cap-line ${ageClass}`}>
                <span className="ai-call-cap-role">{entry.role === 'user' ? 'You' : 'AI'}: </span>
                <span>{entry.content}</span>
              </div>
            );
          })
        )}
      </div>

      <div className="ai-call-status">{statusText}</div>

      <div className="ai-call-controls">
        <div className="ai-call-mic-wrap">
          <div
            className="ai-call-mic-ring"
            style={{ transform: `scale(${ringScale})`, opacity: muted ? 0.18 : 0.55 }}
          />
          <button
            type="button"
            className={`ai-call-mic-btn${muted ? ' muted' : ''}`}
            aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
            onClick={onToggleMute}
          >
            {muted ? 'Muted' : 'Mic On'}
          </button>
        </div>

        <div className="ai-call-bottom-row">
          <button type="button" className="ai-call-round-btn" disabled title="Attachments disabled during call" aria-label="Attach (disabled during call)">+</button>
          <button type="button" className="ai-call-pill" disabled title="Model selection locked during call" data-testid="call-model-pill">
            {modelLabel}
          </button>
          <button
            type="button"
            className={`ai-call-round-btn${speakEnabled ? ' active' : ''}`}
            aria-label={speakEnabled ? 'Turn speaker off' : 'Turn speaker on'}
            onClick={onToggleSpeak}
          >
            {speakEnabled ? 'Spk' : 'Off'}
          </button>
          <button
            type="button"
            className="ai-call-end-btn"
            aria-label="End call"
            onClick={onEndCall}
          >
            End
          </button>
        </div>
      </div>
    </div>
  );
}
