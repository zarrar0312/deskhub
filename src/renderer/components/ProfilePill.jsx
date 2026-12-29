// Avatar-to-pill expanding profile control with reserved width and marquee (spec 10).

import React, { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';

const EXPAND_INTENT_MS = 80;
const COLLAPSE_INTENT_MS = 150;
const EXPAND_ANIM_MS = 200;
const MARQUEE_START_DELAY_MS = 500;
const MARQUEE_SPEED_PX_PER_SEC = 40;
const MARQUEE_GAP_PX = 32;
const PILL_MAX_W = 220;
const PILL_CHROME_W = 52; // 1 + 12 + 8 + 30 + 1
const TEXT_VIEWPORT_MAX = PILL_MAX_W - PILL_CHROME_W; // 168px

function storageKey(name) {
  return `deskhub-pill-w:${name}`;
}

function readCachedWidth(name) {
  try {
    const raw = window.localStorage.getItem(storageKey(name));
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 32 && n <= PILL_MAX_W) return n;
  } catch {}
  // Sensible immediate estimate before fonts finish measuring.
  return Math.min(Math.ceil(name.length * 7.5) + PILL_CHROME_W, PILL_MAX_W);
}

function writeCachedWidth(name, width) {
  try {
    window.localStorage.setItem(storageKey(name), String(width));
  } catch {}
}

export function computePillMetrics(textWidth) {
  const safeTextW = Math.max(0, Number(textWidth) || 0);
  const reservedWidth = Math.min(Math.ceil(safeTextW) + PILL_CHROME_W, PILL_MAX_W);
  const overflows = safeTextW > TEXT_VIEWPORT_MAX;
  const shiftPx = safeTextW + MARQUEE_GAP_PX;
  const durationSec = shiftPx / MARQUEE_SPEED_PX_PER_SEC;
  return { reservedWidth, overflows, shiftPx, durationSec };
}

const ProfilePill = forwardRef(function ProfilePill(
  {
    displayName = 'Guest',
    avatarUrl = null,
    dropdownOpen = false,
    controlsId,
    blocked = false,
    onToggle,
  },
  ref,
) {
  const slotRef = useRef(null);
  const btnRef = useRef(null);
  const measureRef = useRef(null);
  const enterTimerRef = useRef(null);
  const leaveTimerRef = useRef(null);
  const marqueeTimerRef = useRef(null);

  const safeName = String(displayName || 'Guest').trim() || 'Guest';
  const initial = safeName.charAt(0).toUpperCase();

  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [marqueeActive, setMarqueeActive] = useState(false);
  const [metrics, setMetrics] = useState(() => ({
    reservedWidth: readCachedWidth(safeName),
    overflows: false,
    shiftPx: 0,
    durationSec: 4,
  }));

  useImperativeHandle(ref, () => ({
    focus: () => btnRef.current?.focus(),
    getBoundingClientRect: () => btnRef.current?.getBoundingClientRect(),
    getSlotRect: () => slotRef.current?.getBoundingClientRect(),
  }));

  // Measure username width after fonts load and whenever username changes (spec 10 §4).
  useLayoutEffect(() => {
    let cancelled = false;
    const measure = () => {
      if (cancelled || !measureRef.current) return;
      const w = measureRef.current.getBoundingClientRect().width;
      const next = computePillMetrics(w);
      setMetrics(next);
      writeCachedWidth(safeName, next.reservedWidth);
    };
    measure();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(measure).catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [safeName]);

  const expanded = !blocked && (dropdownOpen || hovered || focused);

  // Start marquee 500ms after the 200ms expansion finishes; stop & reset on collapse.
  useEffect(() => {
    if (marqueeTimerRef.current) {
      clearTimeout(marqueeTimerRef.current);
      marqueeTimerRef.current = null;
    }
    if (expanded && metrics.overflows) {
      marqueeTimerRef.current = setTimeout(() => {
        setMarqueeActive(true);
      }, EXPAND_ANIM_MS + MARQUEE_START_DELAY_MS);
    } else {
      setMarqueeActive(false);
    }
    return () => {
      if (marqueeTimerRef.current) {
        clearTimeout(marqueeTimerRef.current);
        marqueeTimerRef.current = null;
      }
    };
  }, [expanded, metrics.overflows]);

  useEffect(() => () => {
    if (enterTimerRef.current) clearTimeout(enterTimerRef.current);
    if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    if (marqueeTimerRef.current) clearTimeout(marqueeTimerRef.current);
  }, []);

  const handlePointerEnter = () => {
    if (blocked) return;
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    if (enterTimerRef.current) return;
    enterTimerRef.current = setTimeout(() => {
      enterTimerRef.current = null;
      setHovered(true);
    }, EXPAND_INTENT_MS);
  };

  const handlePointerLeave = () => {
    if (enterTimerRef.current) {
      clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
    if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    leaveTimerRef.current = setTimeout(() => {
      leaveTimerRef.current = null;
      setHovered(false);
    }, COLLAPSE_INTENT_MS);
  };

  const handleFocus = (e) => {
    if (blocked) return;
    if (e.currentTarget.matches(':focus-visible')) {
      setFocused(true);
    }
  };

  const handleBlur = () => {
    setFocused(false);
  };

  return (
    <>
      <div
        ref={slotRef}
        className="p1-profile-slot"
        data-p1=""
        data-expanded={expanded ? 'true' : 'false'}
        data-testid="p1-profile-slot"
        style={{ '--pill-reserved-w': `${metrics.reservedWidth}px` }}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
      >
        <button
          ref={btnRef}
          type="button"
          className="p1-profile-pill"
          aria-expanded={dropdownOpen ? 'true' : 'false'}
          aria-controls={controlsId}
          aria-label={`Account: ${safeName}`}
          title={safeName}
          data-testid="p1-profile-pill"
          onFocus={handleFocus}
          onBlur={handleBlur}
          onClick={() => onToggle && onToggle()}
        >
          <span className="p1-pill-text-wrap" aria-hidden="true">
            <span
              className="p1-pill-viewport"
              data-overflow={metrics.overflows ? 'true' : 'false'}
              data-testid="p1-pill-viewport"
            >
              {metrics.overflows ? (
                <span
                  className="p1-pill-track"
                  data-marquee-active={marqueeActive ? 'true' : 'false'}
                  data-testid="p1-pill-track"
                  style={{
                    '--marquee-shift': `${metrics.shiftPx}px`,
                    '--marquee-dur': `${metrics.durationSec.toFixed(2)}s`,
                  }}
                >
                  <span dir="auto">{safeName}</span>
                  <span dir="auto" aria-hidden="true">{safeName}</span>
                </span>
              ) : (
                <span className="p1-pill-name" dir="auto" data-testid="p1-pill-name">
                  {safeName}
                </span>
              )}
            </span>
          </span>

          <span className="p1-avatar-circle" aria-hidden="true">
            {avatarUrl ? (
              <img className="p1-avatar-img" src={avatarUrl} alt="" />
            ) : (
              initial
            )}
          </span>
        </button>
      </div>

      <span ref={measureRef} className="p1-pill-measure" dir="auto" aria-hidden="true">
        {safeName}
      </span>
    </>
  );
});

export default ProfilePill;
