// Spec 04: DeskHub Search Bar v2 (features 4 to 8).
// - Fixed 560 x 56 at top: 60px centered on the window. NEVER enlarges.
// - Priority if several modes apply: Undo -> Selection -> Search.
// - Zero blue, zero glow, zero outline. Mirror layer keeps caret within 1px and supports Hindi/IME.
// - Empty <SearchLoader loading={loading} /> placeholder preserved for owner's morph loader.

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import SearchLoader from './SearchLoader.jsx';
import SpecIcon from './SpecIcon.jsx';
import PlatformLogo from './PlatformLogo.jsx';
import { computeGridGeometry } from '../utils/home-helpers.js';

const PLACEHOLDER_CYCLE = ['Claude', 'ChatGPT', 'Press Ctrl+K'];
const TYPE_MS = 70;
const HOLD_MS = 1800;
const DELETE_MS = 35;
const GAP_MS = 400;

const TARGET_WIDTH = 560;
const MIN_WIDTH = 300;
const CLEAR_PULSE_MS = 100;
const GLIDE_DURATION_MS = 100;
const UNDO_DURATION_MS = 6000;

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

function computeBarWidth(railPinned = false) {
  if (typeof window === 'undefined') return TARGET_WIDTH;
  const winWidth = window.innerWidth;
  const centre = winWidth / 2;

  const geom = computeGridGeometry(winWidth, railPinned);
  const leftObstacle = geom.panelLeft;
  const geomBellLeft = geom.colRightWindow - 72;

  const bell = document.querySelector('[data-testid="dh-home-bell"]');
  const domBellLeft = bell ? bell.getBoundingClientRect().left : geomBellLeft;
  const rightObstacle = Math.min(geomBellLeft, domBellLeft > 0 ? domBellLeft : geomBellLeft);

  const halfClear = Math.max(0, Math.min(centre - leftObstacle, rightObstacle - centre));
  const safeMax = Math.max(0, Math.floor(2 * halfClear - 32));
  const ninetyPct = Math.floor(winWidth * 0.9);
  const cap = Math.min(TARGET_WIDTH, ninetyPct, safeMax);
  return Math.max(Math.min(MIN_WIDTH, winWidth - 32), cap);
}

function computeStableChars(prev, value, prevChars, seqRef) {
  let prefixLen = 0;
  const maxPrefix = Math.min(prev.length, value.length, prevChars.length);
  while (prefixLen < maxPrefix && prev[prefixLen] === value[prefixLen]) prefixLen += 1;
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
    for (let i = tailStart; i < prevChars.length; i += 1) next.push(prevChars[i]);
  }
  return next;
}

export default function PrecisionSearchBar({
  value = '',
  onChange,
  onClear,
  onOpenTopMatch,
  onFocusCards,
  onAskOnce,
  askCandidates = [],
  askPairIds = [],
  onChangeAskPair,
  fetchedIcons = {},
  matchCount = 0,
  loading = false,
  inputRefExternal = null,
  railPinned = false,
  // Feature 8: Selection mode
  selectedCount = 0,
  categories = [],
  onSelectionOpenSideBySide,
  onSelectionMove,
  onSelectionRemove,
  onSelectionClear,
  // Feature 8: Undo mode
  undoState = null,
  onUndo,
  onUndoExpire,
}) {
  const internalInputRef = useRef(null);
  const inputRef = inputRefExternal || internalInputRef;
  const barRef = useRef(null);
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
  const [barWidth, setBarWidth] = useState(() => computeBarWidth(railPinned));
  const [askPickerSlot, setAskPickerSlot] = useState(null); // 0 | 1 | null
  const [moveOpen, setMoveOpen] = useState(false);

  // Undo countdown progress (pause on hover)
  const [undoRatio, setUndoRatio] = useState(1);
  const [undoPaused, setUndoPaused] = useState(false);
  const undoRemainingRef = useRef(UNDO_DURATION_MS);
  const undoLastTickRef = useRef(0);

  // Priority: Undo -> Selection -> Search
  const mode = undoState ? 'undo' : (selectedCount > 0 ? 'selection' : 'search');
  const isAskOnce = mode === 'search' && value.includes(' ') && value.trim().length > 0 && askCandidates.length >= 2;

  useEffect(() => {
    if (!undoState) {
      undoRemainingRef.current = UNDO_DURATION_MS;
      setUndoRatio(1);
      setUndoPaused(false);
      return undefined;
    }
    undoRemainingRef.current = UNDO_DURATION_MS;
    undoLastTickRef.current = performance.now();
    setUndoRatio(1);
    return undefined;
  }, [undoState?.token]);

  useEffect(() => {
    if (!undoState || undoPaused) return undefined;
    undoLastTickRef.current = performance.now();
    let rafId = 0;
    const step = (now) => {
      const dt = Math.max(0, now - undoLastTickRef.current);
      undoLastTickRef.current = now;
      undoRemainingRef.current = Math.max(0, undoRemainingRef.current - dt);
      const ratio = undoRemainingRef.current / UNDO_DURATION_MS;
      setUndoRatio(ratio);
      if (undoRemainingRef.current <= 0) {
        onUndoExpire?.();
        return;
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [undoState?.token, undoPaused, onUndoExpire]);

  // Close popovers on outside click
  useEffect(() => {
    if (askPickerSlot === null && !moveOpen) return undefined;
    const onDown = (e) => {
      if (!barRef.current?.contains(e.target)) {
        setAskPickerSlot(null);
        setMoveOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setAskPickerSlot(null);
        setMoveOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [askPickerSlot, moveOpen]);

  // Mirror tokens computed synchronously so deleted letters vanish in exact same frame as caret.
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
    const next = computeStableChars(prevValueRef.current, value, charsCacheRef.current, seqRef);
    renderedChars = next;
    charsCacheRef.current = next;
    prevValueRef.current = value;
  }

  const updateBarWidth = useCallback(() => {
    setBarWidth(computeBarWidth(railPinned));
  }, [railPinned]);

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
      const panel = document.querySelector('.dh-white-panel');
      const bell = document.querySelector('[data-testid="dh-home-bell"]');
      if (panel) ro.observe(panel);
      if (bell) ro.observe(bell);
    }
    return () => {
      window.removeEventListener('resize', onResize);
      if (ro) ro.disconnect();
    };
  }, [updateBarWidth, railPinned]);

  const pulseCaretSolid = useCallback(() => {
    setCaretSolid(true);
    if (caretIdleTimerRef.current) clearTimeout(caretIdleTimerRef.current);
    caretIdleTimerRef.current = setTimeout(() => setCaretSolid(false), 530);
  }, []);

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
    if (mirror) mirror.scrollLeft = input.scrollLeft;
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

    let fromX = caretTargetXRef.current;
    if (caretAnimRef.current) {
      const fieldLeft = field.getBoundingClientRect().left;
      fromX = caret.getBoundingClientRect().left - fieldLeft;
    }
    cancelCaretAnim();

    const targetTransform = `translate3d(${nextX}px, -50%, 0)`;
    caretTargetXRef.current = nextX;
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
        { duration: GLIDE_DURATION_MS, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
      );
      caretAnimRef.current = anim;
      anim.onfinish = () => { if (caretAnimRef.current === anim) caretAnimRef.current = null; };
      anim.oncancel = () => { if (caretAnimRef.current === anim) caretAnimRef.current = null; };
    }
  }, [inputRef, value, composing, cancelCaretAnim]);

  useLayoutEffect(() => {
    if (!value && mirrorRef.current && typeof mirrorRef.current.getAnimations === 'function') {
      mirrorRef.current.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    }
  }, [value]);

  useLayoutEffect(() => {
    if (mode !== 'search') return;
    const snap = forceSnapRef.current;
    forceSnapRef.current = false;
    positionCaret(snap);
  }, [value, focused, barWidth, composing, mode, isAskOnce, positionCaret]);

  useEffect(() => {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      let alive = true;
      document.fonts.ready.then(() => { if (alive) positionCaret(true); }).catch(() => {});
      return () => { alive = false; };
    }
    return undefined;
  }, [positionCaret]);

  // Feature 4: auto-typing placeholder
  useEffect(() => {
    if (mode !== 'search' || focused || value.length > 0) {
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
  }, [mode, focused, value]);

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

  // Resolve the 2 Ask-once AI platforms
  const askItems = [0, 1].map((slot) => {
    const id = askPairIds[slot];
    return askCandidates.find((c) => c.id === id) || askCandidates[slot] || askCandidates[0] || null;
  });

  const getHost = (plat) => {
    try { return new URL(plat?.startUrl || '').hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; }
  };

  const canOpenSideBySide = selectedCount >= 2 && selectedCount <= 3;

  return (
    <div
      ref={barRef}
      className={`dh-search-v2 mode-${mode}${focused && mode === 'search' ? ' focused' : ''}${composing ? ' composing' : ''}`}
      data-testid="toolbox-search-bar"
      style={{ width: `${barWidth}px` }}
      onPointerEnter={() => { if (mode === 'undo') setUndoPaused(true); }}
      onPointerLeave={() => { if (mode === 'undo') setUndoPaused(false); }}
      onClick={(e) => {
        if (mode === 'search' && !e.target.closest('button, .dh-search-v2-popover')) {
          inputRef.current?.focus();
        }
      }}
    >
      {mode === 'undo' && (
        <>
          <span className="dh-search-v2-icon" aria-hidden="true">
            <SpecIcon name="trash" size={20} />
          </span>
          <span className="dh-search-v2-undo-label" data-testid="dh-undo-label">
            {undoState.label}
          </span>
          <div className="dh-search-v2-undo-right">
            <span className="dh-search-v2-keycap dh-search-v2-undo-keycap" aria-hidden="true">Ctrl Z</span>
            <button
              type="button"
              className="dh-search-v2-btn ink dh-search-v2-btn-undo"
              data-testid="dh-undo-btn"
              onClick={onUndo}
            >
              Undo
            </button>
          </div>
          <div className="dh-search-v2-undo-track" aria-hidden="true">
            <div
              className="dh-search-v2-undo-fill"
              style={{ transform: `scaleX(${Math.max(0, Math.min(1, undoRatio))})` }}
            />
          </div>
        </>
      )}

      {mode === 'selection' && (
        <>
          <span className="dh-search-v2-icon sky" aria-hidden="true">
            <SpecIcon name="check" size={20} />
          </span>
          <span className="dh-search-v2-sel-label" data-testid="dh-selection-label">
            {selectedCount} selected
          </span>
          <div className="dh-search-v2-sel-actions">
            <button
              type="button"
              className="dh-search-v2-btn ink dh-search-v2-btn-pair"
              disabled={!canOpenSideBySide}
              data-testid="dh-sel-pair"
              onClick={onSelectionOpenSideBySide}
            >
              Open side by side
            </button>
            <button
              type="button"
              className="dh-search-v2-btn soft dh-search-v2-btn-move"
              data-testid="dh-sel-move"
              onClick={() => setMoveOpen((v) => !v)}
            >
              Move
            </button>
            <button
              type="button"
              className="dh-search-v2-btn danger dh-search-v2-btn-remove"
              data-testid="dh-sel-remove"
              onClick={onSelectionRemove}
            >
              Remove
            </button>
          </div>
          {moveOpen && (
            <div className="dh-search-v2-popover" style={{ right: '96px' }} role="menu" aria-label="Move selected cards">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="menuitem"
                  className="dh-search-v2-pop-item"
                  onClick={() => {
                    setMoveOpen(false);
                    onSelectionMove?.(cat);
                  }}
                >
                  <SpecIcon name="folder" size={16} />
                  <span>{cat}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {mode === 'search' && (
        <>
          <span className="dh-search-v2-icon" aria-hidden="true">
            <SpecIcon name="search" size={20} />
          </span>

          <div ref={fieldRef} className="dh-search-v2-field">
            {value ? (
              <div ref={mirrorRef} className="dh-search-v2-mirror" aria-hidden="true">
                {renderedChars.map((item) => (
                  <span
                    key={item.id}
                    className={item.animate ? 'dh-search-v2-char animate' : 'dh-search-v2-char'}
                  >
                    {item.ch === ' ' ? '\u00A0' : item.ch}
                  </span>
                ))}
              </div>
            ) : (!focused && (
              <div className="dh-search-v2-placeholder" aria-hidden="true" data-testid="toolbox-search-demo">
                {placeholderText}
              </div>
            ))}

            {focused && !composing && (
              <span
                ref={caretRef}
                className={`dh-search-v2-caret${caretSolid ? ' solid' : ' blink'}`}
                data-testid="toolbox-search-caret"
                aria-hidden="true"
              />
            )}

            <input
              ref={inputRef}
              type="text"
              className="dh-search-v2-input"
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
                  if (askPickerSlot !== null) {
                    setAskPickerSlot(null);
                  } else if (value) {
                    onClear?.();
                  } else if (selectedCount > 0) {
                    onSelectionClear?.();
                  } else {
                    inputRef.current?.blur();
                  }
                } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && value.trim()) {
                  e.preventDefault();
                  const ids = askItems.map((i) => i?.id).filter(Boolean);
                  onAskOnce?.(value.trim(), ids);
                } else if (e.key === 'Enter' && value.trim() && matchCount > 0) {
                  e.preventDefault();
                  onOpenTopMatch?.();
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  onFocusCards?.();
                }
              }}
            />
          </div>

          <SearchLoader loading={loading} />

          {isAskOnce && (
            <div className="dh-search-v2-ask" data-testid="dh-search-ask-once">
              {askItems.map((item, slot) => (
                item ? (
                  <button
                    key={`ask-slot-${slot}`}
                    type="button"
                    className="dh-search-v2-ask-tile-btn"
                    aria-label={`Ask AI ${slot + 1}: ${item.name}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setAskPickerSlot((prev) => (prev === slot ? null : slot));
                    }}
                  >
                    <PlatformLogo
                      platform={item}
                      fetchedIconUrl={fetchedIcons[getHost(item)] || null}
                      tileSize={24}
                    />
                  </button>
                ) : null
              ))}
              <span className="dh-search-v2-keycap dh-search-v2-ask-keycap" aria-hidden="true">Ctrl ↵</span>
            </div>
          )}

          {value.length > 0 && (
            <button
              type="button"
              className={`dh-search-v2-clear${clearing ? ' pulsing' : ''}`}
              aria-label="Clear search"
              data-testid="dh-search-clear"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClearClick}
            >
              <SpecIcon name="x" size={16} />
            </button>
          )}

          {askPickerSlot !== null && (
            <div className="dh-search-v2-popover" style={{ right: '48px' }} role="menu" aria-label="Choose AI platform">
              {askCandidates.map((cand) => {
                const chosen = askItems[askPickerSlot]?.id === cand.id;
                return (
                  <button
                    key={cand.id}
                    type="button"
                    role="menuitem"
                    className={`dh-search-v2-pop-item${chosen ? ' active' : ''}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      const next = [askItems[0]?.id, askItems[1]?.id];
                      next[askPickerSlot] = cand.id;
                      onChangeAskPair?.(next.filter(Boolean));
                      setAskPickerSlot(null);
                    }}
                  >
                    <PlatformLogo
                      platform={cand}
                      fetchedIconUrl={fetchedIcons[getHost(cand)] || null}
                      tileSize={20}
                    />
                    <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cand.name}</span>
                    {chosen && <SpecIcon name="check" size={14} />}
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
