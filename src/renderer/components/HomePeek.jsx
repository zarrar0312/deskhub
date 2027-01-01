// Spec 05 Feature 10: Peek preview (500ms rest ring + 320x232 snapshot panel).
// Never appears for unopened cards or Guest. Flips left if tight. Space pins open.

import React, { useEffect } from 'react';
import { formatRelativeLong } from '../utils/home-helpers.js';

export function PeekRing({ x, y }) {
  return (
    <svg
      className="dh-peek-ring"
      width="34"
      height="34"
      viewBox="0 0 34 34"
      style={{ left: `${x - 17}px`, top: `${y - 17}px` }}
      aria-hidden="true"
    >
      <circle cx="17" cy="17" r="15" fill="none" stroke="rgba(14,165,233,0.18)" strokeWidth="2" />
      <circle
        className="dh-peek-ring-progress"
        cx="17"
        cy="17"
        r="15"
        fill="none"
        stroke="var(--sky)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="94.25"
        strokeDashoffset="94.25"
        transform="rotate(-90 17 17)"
      />
    </svg>
  );
}

export default function HomePeek({
  peekData, // { platform, accountLabel, cardRect, dataUrl, savedAt, pinned }
  onEnterPanel,
  onLeavePanel,
  onOpenFromPeek,
  onClose,
}) {
  useEffect(() => {
    if (!peekData?.pinned) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); onClose?.(); } };
    const onDown = (e) => { if (!e.target.closest('.dh-peek-panel')) onClose?.(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown, true);
    };
  }, [peekData?.pinned, onClose]);

  if (!peekData || !peekData.dataUrl || !peekData.cardRect) return null;
  const W = 320;
  const H = 232;
  const rect = peekData.cardRect;
  let left = rect.right + 24;
  if (left + W > window.innerWidth - 8) {
    left = rect.left - W - 24;
  }
  left = Math.max(8, Math.min(window.innerWidth - W - 8, left));
  let top = Math.round(rect.top + rect.height / 2 - H / 2);
  top = Math.max(8, Math.min(window.innerHeight - H - 8, top));

  return (
    <div
      className={`dh-peek-panel${peekData.pinned ? ' pinned' : ''}`}
      style={{ left: `${left}px`, top: `${top}px` }}
      data-testid="dh-peek-panel"
      onPointerEnter={onEnterPanel}
      onPointerLeave={onLeavePanel}
    >
      <button
        type="button"
        className="dh-peek-img-btn"
        aria-label={`Open ${peekData.platform.name}`}
        onClick={() => onOpenFromPeek?.(peekData.platform)}
      >
        <img src={peekData.dataUrl} alt="" className="dh-peek-img" draggable="false" />
      </button>
      <div className="dh-peek-footer">
        <div className="dh-peek-meta">
          <div className="dh-peek-title">{peekData.platform.name} · {peekData.accountLabel}</div>
          <div className="dh-peek-sub">Where you left it, {formatRelativeLong(peekData.savedAt) || 'recently'}</div>
        </div>
        <span className="dh-peek-keycap" aria-hidden="true">Space</span>
      </div>
    </div>
  );
}
