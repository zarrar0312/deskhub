// Side-by-side Read-Only xterm.js Terminal Tiles (P8b §7): lazy-loaded, untrusted plain text only.

import React, { useEffect, useRef, useState } from 'react';

function XtermTile({ term, onStop }) {
  const hostRef = useRef(null);
  const [showFull, setShowFull] = useState(false);

  useEffect(() => {
    let instance = null;
    let cancelled = false;
    const rawText = String(term.outputPreview || '').slice(0, 20 * 1024);

    import('@xterm/xterm').then(({ Terminal }) => {
      if (cancelled || !hostRef.current) return;
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      instance = new Terminal({
        disableStdin: true,
        convertEol: true,
        scrollback: 2000,
        rows: 10,
        cols: 60,
        theme: isDark
          ? { background: '#141417', foreground: '#e8e8ea' }
          : { background: '#f8fafc', foreground: '#0f172a', cursor: '#1d63ed' },
      });
      instance.open(hostRef.current);
      // Plain text only via terminal.write — never HTML or Markdown (AI-R-10).
      instance.write(rawText.replace(/\r?\n/g, '\r\n'));
    }).catch(() => {});

    return () => {
      cancelled = true;
      try { instance?.dispose(); } catch {}
    };
  }, [term.outputPreview]);

  const statusText =
    term.status === 'running'
      ? 'running'
      : term.status === 'timed_out'
        ? 'stopped after 60 s'
        : term.status === 'denied'
          ? 'not allowed'
          : term.exit_code && term.exit_code !== 0
            ? `finished with error code ${term.exit_code}`
            : 'finished';

  return (
    <div className="ai-term-tile" data-testid="work-terminal-tile">
      <div className="ai-term-head">
        <code className="ai-term-cmd">{term.command}</code>
        <span className={`ai-term-status ${term.status}`}>{statusText}</span>
        {term.status === 'running' && (
          <button type="button" className="button danger" style={{ height: 20, padding: '0 6px', fontSize: 11 }} onClick={() => onStop?.(term)}>
            Stop
          </button>
        )}
      </div>
      <div ref={hostRef} className="ai-term-xterm" aria-label={`Terminal output for ${term.command}`}>
        {/* Plain-text accessible mirror for tests & quick screen readers */}
        <pre className="sr-only">{String(term.outputPreview || '')}</pre>
      </div>
      {term.output_path && (
        <div className="ai-term-foot">
          <button type="button" className="button" style={{ height: 20, padding: '0 6px', fontSize: 11 }} onClick={() => setShowFull((v) => !v)}>
            {showFull ? 'Hide raw log' : 'Show full log'}
          </button>
        </div>
      )}
      {showFull && <pre className="ai-work-log" style={{ maxHeight: 160 }}>{String(term.outputPreview || '')}</pre>}
    </div>
  );
}

export default function WorkTerminals({ terminals = [], onStop }) {
  const [showAll, setShowAll] = useState(false);

  const sorted = [...terminals].sort((a, b) => {
    if (a.status === 'running' && b.status !== 'running') return -1;
    if (b.status === 'running' && a.status !== 'running') return 1;
    return 0;
  });

  const visible = showAll ? sorted : sorted.slice(0, 4);
  const hiddenCount = Math.max(0, sorted.length - visible.length);

  if (sorted.length === 0) {
    return <div className="muted" style={{ padding: 14, fontSize: 13 }}>No commands ran in this request.</div>;
  }

  return (
    <div className="ai-term-wrap">
      <div className="ai-term-grid">
        {visible.map((t) => <XtermTile key={t.terminal_id} term={t} onStop={onStop} />)}
      </div>
      {hiddenCount > 0 && (
        <button type="button" className="button" style={{ marginTop: 8 }} onClick={() => setShowAll(true)}>
          +{hiddenCount} more
        </button>
      )}
    </div>
  );
}
