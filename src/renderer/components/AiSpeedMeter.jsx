// Fixed Corner Live Speed Meter + Expanded Details Modal (P11 Item E).

import React, { useEffect, useState } from 'react';

export function computeLiveSpeed({
  isStreaming = false,
  startedAt = null,
  streamChunks = 0,
  finalEvalCount = null,
  finalEvalDurationNs = null,
  finalWallMs = null,
  nowMs = Date.now(),
}) {
  if (!startedAt && finalEvalCount === null) {
    return { tokens: 0, elapsedSec: 0, tokPerSec: 0, isFinal: false };
  }
  if (!isStreaming && finalEvalCount !== null) {
    const tokens = Number(finalEvalCount) || 0;
    const wallSec = Math.max(0.01, (Number(finalWallMs) || 100) / 1000);
    const evalSec = finalEvalDurationNs > 0 ? finalEvalDurationNs / 1e9 : wallSec;
    const tokPerSec = evalSec > 0 ? Number((tokens / evalSec).toFixed(1)) : 0;
    return { tokens, elapsedSec: Number(wallSec.toFixed(1)), tokPerSec, isFinal: true };
  }
  const elapsedSec = startedAt ? Math.max(0.1, (nowMs - startedAt) / 1000) : 0.1;
  const tokPerSec = elapsedSec > 0 ? Number((streamChunks / elapsedSec).toFixed(1)) : 0;
  return {
    tokens: streamChunks,
    elapsedSec: Number(elapsedSec.toFixed(1)),
    tokPerSec,
    isFinal: false,
  };
}

export default function AiSpeedMeter({
  stats,
  modelName = 'Qwen3 4B Fast',
  contextUsed = 0,
  contextLimit = 8192,
  chatTotalTokens = 0,
  chatTotalSeconds = 0,
}) {
  const [expanded, setExpanded] = useState(false);
  const [tickNow, setTickNow] = useState(() => Date.now());

  useEffect(() => {
    if (!stats?.isStreaming) return undefined;
    const iv = setInterval(() => setTickNow(Date.now()), 100);
    return () => clearInterval(iv);
  }, [stats?.isStreaming]);

  useEffect(() => {
    if (!expanded) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setExpanded(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  const live = computeLiveSpeed({ ...(stats || {}), nowMs: tickNow });

  return (
    <>
      <button
        type="button"
        className="ai-speed-meter"
        data-testid="ai-speed-meter"
        aria-label="Live generation speed meter"
        onClick={() => setExpanded(true)}
      >
        <div className="ai-speed-tile">
          <span className="ai-speed-val">{live.tokens}</span>
          <span className="ai-speed-lbl">Tokens</span>
        </div>
        <div className="ai-speed-tile">
          <span className="ai-speed-val">{live.elapsedSec.toFixed(1)}s</span>
          <span className="ai-speed-lbl">Time</span>
        </div>
        <div className="ai-speed-tile">
          <span className="ai-speed-val">{live.tokPerSec.toFixed(1)}</span>
          <span className="ai-speed-lbl">Avg tok/s</span>
        </div>
      </button>

      {expanded && (
        <div className="scrim" role="presentation" onClick={() => setExpanded(false)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label="Generation Metrics" onClick={(e) => e.stopPropagation()} style={{ width: '28%', minWidth: 300, maxWidth: 420 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h2 className="dialog-title" style={{ margin: 0 }}>Speed &amp; Context</h2>
              <button type="button" className="icon-button" aria-label="Close" onClick={() => setExpanded(false)}>×</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
              <div><strong>Model:</strong> {modelName}</div>
              <div><strong>Context window:</strong> {contextUsed} / {contextLimit} tokens</div>
              <div><strong>Chat total generated:</strong> {chatTotalTokens} tokens</div>
              <div><strong>Chat total time:</strong> {chatTotalSeconds.toFixed(1)} s</div>
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 6, marginTop: 4 }}>
                <strong>Last answer ({live.isFinal ? 'final exact' : 'live'}):</strong> {live.tokens} tok · {live.elapsedSec.toFixed(1)} s · {live.tokPerSec.toFixed(1)} tok/s
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
