// Spec 12 (owner-locked fixed size, pure white light surface, proportional X, interruptible/snapping caret).
// - Fixed relative to the whole window (left: 50%, translateX(-50%)); does not shift when sidebar toggles.
// - Fixed size: 620px wide (capped to avoid overlap), 48px tall, 16px radius. NEVER enlarges/zooms on focus.
// - Inter Regular 400 bundled locally (SIL OFL-1.1). Zero blue, zero glow, zero dropdown.
// - Auto-typing placeholder: "Claude" -> "ChatGPT" -> "Press Ctrl+K" (70 / 1800 / 35 / 400 ms).
// - Direct DOM caret controlled via Web Animations API (cancel-on-every-change, never queued):
//   * Single-char changes >= 100ms apart glide 100ms using transform only.
//   * Changes < 100ms apart (held Backspace, fast typing, key repeat), Ctrl+Backspace, select-all delete,
//     paste, cut, multi-char replace, scroll, resize, or IME snap in the exact same frame (0px drift).
//   * Deleted letters vanish instantly; clearing cancels all running animations.
// - Empty <SearchLoader loading={loading} /> placeholder only.

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import SearchLoader from './SearchLoader.jsx';

const PLACEHOLDER_CYCLE = ['Claude', 'ChatGPT', 'Press Ctrl+K'];
const TYPE_MS = 70;
const HOLD_MS = 1800;
const DELETE_MS = 35;
const GAP_MS = 400;

const TARGET_WIDTH = 620;
const CLEAR_PULSE_MS = 100;
const GLIDE_DURATION_MS = 100;
const SNAP_INPUT_TYPES = new Set([
  'deleteWordBackward',
  'deleteWordForward',
  'deleteSoftLineBackward',
  'deleteHardLineBackward',
  'deleteByCut',
  'insertFromPaste',
  'insertFromDrop',
  'historyUndo',
  'historyRedo',
]);

function isReducedMotion() {
  if (typeof document !== 'undefined' && document.documentElement.getAttribute('data-reduce-motion') === 'true') {
    return true;
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return true;
  }
  return false;
}

function computeBarWidth() {
  if (typeof window === 'undefined') return TARGET_WIDTH;
  const winWidth = window.innerWidth;
  const centre = winWidth / 2;

  const sidebar = document.querySelector('.sidebar');
  const leftObstacle = sidebar ? Math.max(0, sidebar.getBoundingClientRect().right) : 0;

  const rightControls = document.querySelector('.strip.strip-home .host-badge');
  const rightObstacle = rightControls ? rightControls.getBoundingClientRect().left : winWidth - 24;

  const halfClear = Math.max(0, Math.min(centre - leftObstacle, rightObstacle - centre));
  const safeMax = Math.max(0, Math.floor(2 * halfClear - 32));
  return Math.max(160, Math.min(TARGET_WIDTH, safeMax));
}

function computeStableChars(prev, value, prevChars, seqRef) {
  let prefixLen = 0;
  const maxPrefix = Math.min(prev.length, value.length, prevChars.length);
  while (prefixLen < maxPrefix && prev[prefixLen] === value[prefixLen]) {
    prefixLen += 1;
  }
  let suffixLen = 0;
  const maxSuffix = Math.min(
    prev.length - prefixLen,
    value.length - prefixLen,
    prevChars.length - prefixLen,
  );
  while (
    suffixLen < maxSuffix
    && prev[prev.length - 1 - suffixLen] === value[value.length - 1 - suffixLen]
  ) {
    suffixLen += 1;
  }
  const next = prevChars.slice(0, prefixLen);
  for (let i = prefixLen; i < value.length - suffixLen; i += 1) {
    seqRef.current += 1;
    next.push({ id: `c_${seqRef.current}`, ch: value[i], animate: true });
  }
  if (suffixLen > 0) {
    const tailStart = prevChars.length - suffixLen;
    for (let i = tailStart; i < prevChars.length; i += 1) {
      next.push(prevChars[i]);
    }
  }
  return next;
}

export default function PrecisionSearchBar({
  value = '',
  onChange,
  onClear,
  onOpenTopMatch,
  matchCount = 0,
  loading = false,
  inputRefExternal = null,
  sidebarCollapsed = false,
}) {
  const internalInputRef = useRef(null);
  const inputRef = inputRefExternal || internalInputRef;
  const mirrorRef = useRef(null);
  const caretRef = useRef(null);
  const fieldRef = useRef(null);
  const caretAnimRef = useRef(null);
  const caretTargetXRef = useRef(0);
  const clearTimerRef = useRef(null);
  const caretIdleTimerRef = useRef(null);
  const seqRef = useRef(0);
  const prevValueRef = useRef(value);
  const lastEditAtRef = useRef(0);
  const forceSnapRef = useRef(true);
  const lastInputTypeRef = useRef('');
  const charsCacheRef = useRef([]);

  const [focused, setFocused] = useState(false);
  const [composing, setComposing] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [placeholderText, setPlaceholderText] = useState('');
  const [caretSolid, setCaretSolid] = useState(true);
  const [barWidth, setBarWidth] = useState(() => computeBarWidth());

  // Compute mirror tokens synchronously during render so deleted letters vanish in the exact same frame as caret!
  let renderedChars = charsCacheRef.current;
  if (!value) {
    renderedChars = [];
    charsCacheRef.current = [];
    prevValueRef.current = '';
  } else if (composing) {
    renderedChars = Array.from(value).map((ch, idx) => ({ id: `ime_${idx}_${ch}`, ch, animate: false }));
    charsCacheRef.current = renderedChars;
    prevValueRef.current = value;
  } else if (value !== prevValueRef.current) {
    const prev = prevValueRef.current;
    const next = computeStableChars(prev, value, charsCacheRef.current, seqRef);
    renderedChars = next;
    charsCacheRef.current = next;
    prevValueRef.current = value;
  }

  const isActive = focused || value.length > 0;

  const updateBarWidth = useCallback(() => {
    setBarWidth(computeBarWidth());
  }, []);

  useLayoutEffect(() => {
    updateBarWidth();
    const onResize = () => {
      forceSnapRef.current = true;
      updateBarWidth();
    };
    window.addEventListener('resize', onResize);

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(onResize);
      const sidebar = document.querySelector('.sidebar');
      const rightControls = document.querySelector('.strip.strip-home .host-badge');
      if (sidebar) ro.observe(sidebar);
      if (rightControls) ro.observe(rightControls);
    }

    return () => {
      window.removeEventListener('resize', onResize);
      if (ro) ro.disconnect();
    };
  }, [updateBarWidth, sidebarCollapsed]);

  const pulseCaretSolid = useCallback(() => {
    setCaretSolid(true);
    if (caretIdleTimerRef.current) clearTimeout(caretIdleTimerRef.current);
    caretIdleTimerRef.current = setTimeout(() => setCaretSolid(false), 530);
  }, []);

  // Cancel any running Web Animation on the caret immediately (never queue animations).
  const cancelCaretAnim = useCallback(() => {
    if (caretAnimRef.current) {
      caretAnimRef.current.cancel();
      caretAnimRef.current = null;
    }
  }, []);

  const positionCaret = useCallback((shouldSnap) => {
    const input = inputRef.current;
    const mirror = mirrorRef.current;
    const caret = caretRef.current;
    const field = fieldRef.current;
    if (!input) return;

    if (mirror) {
      mirror.scrollLeft = input.scrollLeft;
    }
    if (!caret || !field) return;

    let nextX = 0;
    if (mirror && value) {
      const pos = Math.max(0, Math.min(value.length, input.selectionStart ?? value.length));
      const mirrorRect = mirror.getBoundingClientRect();
      const spans = mirror.children;
      if (pos === 0 || spans.length === 0) {
        nextX = -input.scrollLeft;
      } else if (pos < spans.length) {
        nextX = spans[pos].getBoundingClientRect().left - mirrorRect.left;
      } else {
        nextX = spans[spans.length - 1].getBoundingClientRect().right - mirrorRect.left;
      }
      nextX = Math.max(0, Math.min(mirrorRect.width || 0, nextX));
    }

    // Read live visual X before canceling any in-flight glide so an interrupted glide restarts from its exact spot.
    let fromX = caretTargetXRef.current;
    if (caretAnimRef.current) {
      const fieldLeft = field.getBoundingClientRect().left;
      fromX = caret.getBoundingClientRect().left - fieldLeft;
    }
    cancelCaretAnim();

    const targetTransform = `translate3d(${nextX}px, -50%, 0)`;
    caretTargetXRef.current = nextX;
    // Always commit the final inline transform first so canceling never pops backward.
    caret.style.transform = targetTransform;

    const snap = shouldSnap
      || composing
      || isReducedMotion()
      || Math.abs(nextX - fromX) < 0.5
      || typeof caret.animate !== 'function';

    if (!snap) {
      const anim = caret.animate(
        [
          { transform: `translate3d(${fromX}px, -50%, 0)` },
          { transform: targetTransform },
        ],
        {
          duration: GLIDE_DURATION_MS,
          easing: 'cubic-bezier(0.2, 0, 0, 1)',
        },
      );
      caretAnimRef.current = anim;
      anim.onfinish = () => {
        if (caretAnimRef.current === anim) caretAnimRef.current = null;
      };
      anim.oncancel = () => {
        if (caretAnimRef.current === anim) caretAnimRef.current = null;
      };
    }
  }, [inputRef, value, composing, cancelCaretAnim]);

  // Cancel all letter animations whenever the field is cleared.
  useLayoutEffect(() => {
    if (!value && mirrorRef.current && typeof mirrorRef.current.getAnimations === 'function') {
      mirrorRef.current.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    }
  }, [value]);

  // Position caret synchronously in the EXACT SAME frame as DOM text updates (before paint).
  useLayoutEffect(() => {
    const snap = forceSnapRef.current;
    forceSnapRef.current = false;
    positionCaret(snap);
  }, [value, focused, barWidth, composing, positionCaret]);

  useEffect(() => {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      let alive = true;
      document.fonts.ready.then(() => {
        if (alive) positionCaret(true);
      }).catch(() => {});
      return () => { alive = false; };
    }
    return undefined;
  }, [positionCaret]);

  // Auto-typing placeholder: "Claude" -> "ChatGPT" -> "Press Ctrl+K" (stops on focus/text, pauses when hidden)
  useEffect(() => {
    if (focused || value.length > 0) {
      setPlaceholderText('');
      return undefined;
    }
    if (isReducedMotion()) {
      setPlaceholderText(PLACEHOLDER_CYCLE[0]);
      return undefined;
    }

    let wordIdx = 0;
    let charIdx = 0;
    let deleting = false;
    let timer = null;
    let cancelled = false;

    const schedule = (ms) => {
      if (cancelled || document.hidden) return;
      timer = setTimeout(tick, ms);
    };

    const tick = () => {
      if (cancelled || document.hidden) return;
      const target = PLACEHOLDER_CYCLE[wordIdx % PLACEHOLDER_CYCLE.length];
      if (!deleting) {
        charIdx += 1;
        setPlaceholderText(target.slice(0, charIdx));
        if (charIdx >= target.length) {
          deleting = true;
          schedule(HOLD_MS);
        } else {
          schedule(TYPE_MS);
        }
      } else {
        charIdx -= 1;
        setPlaceholderText(target.slice(0, Math.max(0, charIdx)));
        if (charIdx <= 0) {
          deleting = false;
          wordIdx = (wordIdx + 1) % PLACEHOLDER_CYCLE.length;
          schedule(GAP_MS);
        } else {
          schedule(DELETE_MS);
        }
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        if (timer) clearTimeout(timer);
        timer = null;
      } else if (!cancelled && !timer) {
        schedule(GAP_MS);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    schedule(GAP_MS);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (timer) clearTimeout(timer);
    };
  }, [focused, value]);

  useEffect(() => () => {
    cancelCaretAnim();
    if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
    if (caretIdleTimerRef.current) clearTimeout(caretIdleTimerRef.current);
  }, [cancelCaretAnim]);

  const handleClearClick = (e) => {
    e.stopPropagation();
    if (clearing) return;
    setClearing(true);
    forceSnapRef.current = true;
    lastEditAtRef.current = 0;
    if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
    clearTimerRef.current = setTimeout(() => {
      setClearing(false);
      onClear?.();
      inputRef.current?.focus();
    }, CLEAR_PULSE_MS);
  };

  return (
    <div
      className={`dh-search-bar${isActive ? ' active' : ''}${focused ? ' focused' : ''}${composing ? ' composing' : ''}`}
      data-testid="toolbox-search-bar"
      style={{ width: `${barWidth}px` }}
      onClick={() => inputRef.current?.focus()}
    >
      <span className="dh-search-icon" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9" cy="9" r="5.75" />
          <path d="m13.5 13.5 3.5 3.5" />
        </svg>
      </span>

      <div ref={fieldRef} className="dh-search-field">
        {value ? (
          <div ref={mirrorRef} className="dh-search-mirror" aria-hidden="true">
            {renderedChars.map((item) => (
              <span
                key={item.id}
                className={item.animate ? 'dh-search-char animate' : 'dh-search-char'}
              >
                {item.ch === ' ' ? '\u00A0' : item.ch}
              </span>
            ))}
          </div>
        ) : (!focused && (
          <div className="dh-search-placeholder" aria-hidden="true" data-testid="toolbox-search-demo">
            {placeholderText}
          </div>
        ))}

        {focused && !composing && (
          <span
            ref={caretRef}
            className={`dh-search-caret${caretSolid ? ' solid' : ' blink'}`}
            data-testid="toolbox-search-caret"
            aria-hidden="true"
          />
        )}

        <input
          ref={inputRef}
          type="text"
          className="dh-search-input"
          data-testid="toolbox-search-input"
          aria-label="Search"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onFocus={() => {
            forceSnapRef.current = true;
            setFocused(true);
            pulseCaretSolid();
          }}
          onBlur={() => {
            cancelCaretAnim();
            setFocused(false);
            setComposing(false);
          }}
          onCompositionStart={() => {
            forceSnapRef.current = true;
            setComposing(true);
          }}
          onCompositionEnd={(e) => {
            forceSnapRef.current = true;
            setComposing(false);
            onChange?.(e.target.value);
          }}
          onPaste={() => {
            forceSnapRef.current = true;
          }}
          onScroll={() => positionCaret(true)}
          onSelect={() => {
            const now = performance.now();
            positionCaret(now - lastEditAtRef.current < 100);
            pulseCaretSolid();
          }}
          onClick={() => {
            positionCaret(true);
            pulseCaretSolid();
          }}
          onKeyUp={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
              const now = performance.now();
              positionCaret(e.repeat || e.ctrlKey || now - lastEditAtRef.current < 100);
              lastEditAtRef.current = now;
              pulseCaretSolid();
            }
          }}
          onChange={(e) => {
            const now = performance.now();
            const dt = now - lastEditAtRef.current;
            const inputType = e.nativeEvent?.inputType || lastInputTypeRef.current || '';
            const deltaLen = Math.abs(e.target.value.length - value.length);
            const shouldSnap =
              dt < 100
              || SNAP_INPUT_TYPES.has(inputType)
              || deltaLen > 1
              || composing;

            lastEditAtRef.current = now;
            lastInputTypeRef.current = '';
            forceSnapRef.current = forceSnapRef.current || shouldSnap;
            onChange?.(e.target.value);
            pulseCaretSolid();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && e.ctrlKey) {
              lastInputTypeRef.current = 'deleteWordBackward';
              forceSnapRef.current = true;
            } else if (e.repeat) {
              forceSnapRef.current = true;
            } else if (e.key === 'Escape') {
              e.preventDefault();
              forceSnapRef.current = true;
              lastEditAtRef.current = 0;
              if (value) {
                onClear?.();
              } else {
                inputRef.current?.blur();
              }
            } else if (e.key === 'Enter' && value.trim() && matchCount > 0) {
              e.preventDefault();
              onOpenTopMatch?.();
            }
          }}
        />
      </div>

      <SearchLoader loading={loading} />

      {value.length > 0 && (
        <button
          type="button"
          className={`dh-search-clear${clearing ? ' pulsing' : ''}`}
          aria-label="Clear search"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleClearClick}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            <path d="M3.25 3.25l9.5 9.5M12.75 3.25l-9.5 9.5" />
          </svg>
        </button>
      )}
    </div>
  );
}
