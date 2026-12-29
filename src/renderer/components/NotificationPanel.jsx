// Centered modal notification panel with one-at-a-time hover-revealed carousel (spec 09).
// Uses state machine closed -> entering -> open -> closing -> closed (spec 07 §4).
// Renders all notification text strictly as plain text (never HTML).

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  X,
  CaretLeft,
  CaretRight,
  ArrowCircleUp,
  Info,
  WarningCircle,
  DownloadSimple,
} from '@phosphor-icons/react';
import IconButton from './IconButton.jsx';

const CLOSE_FALLBACK_MS = 200; // --dur-close (160ms) + 40ms
const READ_AFTER_MS = 1000;

const TYPE_ICONS = {
  'app-update': ArrowCircleUp,
  info: Info,
  warning: WarningCircle,
  download: DownloadSimple,
};

function formatLastChecked(iso) {
  if (!iso) return 'Not checked yet';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return 'Not checked yet';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `Last checked ${hh}:${mm}`;
}

function formatRelativeTime(iso) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const diffSec = Math.round((ms - Date.now()) / 1000);
  const abs = Math.abs(diffSec);
  const rtf = typeof Intl !== 'undefined' && Intl.RelativeTimeFormat
    ? new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
    : null;
  if (!rtf) return new Date(ms).toLocaleString();
  if (abs < 60) return rtf.format(diffSec, 'second');
  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, 'minute');
  const diffHr = Math.round(diffMin / 60);
  if (Math.abs(diffHr) < 24) return rtf.format(diffHr, 'hour');
  const diffDay = Math.round(diffHr / 24);
  if (Math.abs(diffDay) < 30) return rtf.format(diffDay, 'day');
  const diffMon = Math.round(diffDay / 30);
  return rtf.format(diffMon, 'month');
}

function formatBadgeCount(count) {
  if (count <= 0) return null;
  return count > 99 ? '99+' : String(count);
}

function getFocusable(root) {
  if (!root) return [];
  return [...root.querySelectorAll('button:not([disabled]):not([aria-disabled="true"]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.closest('[inert]') && el.offsetParent !== null);
}

export default function NotificationPanel({
  open,
  items = [],
  unreadCount = 0,
  lastCheckedAt = null,
  loading = false,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onOpenUrl,
  returnFocusRef,
}) {
  const titleId = useId();
  const panelRef = useRef(null);
  const scrimPressedRef = useRef(false);
  const closeTimerRef = useRef(null);
  const [phase, setPhase] = useState('closed'); // closed | entering | open | closing
  const [index, setIndex] = useState(0);
  const [announcement, setAnnouncement] = useState('');
  const [userNavigated, setUserNavigated] = useState(false);

  const safeItems = useMemo(() => (Array.isArray(items) ? items : []), [items]);
  const badgeText = formatBadgeCount(unreadCount);

  // Pick initial slide on open: first unread, else newest (index 0).
  useEffect(() => {
    if (open) {
      const firstUnread = safeItems.findIndex((item) => !item.readAt);
      setIndex(firstUnread >= 0 ? firstUnread : 0);
      setUserNavigated(false);
      setAnnouncement('');
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Clamp index if items shrink.
  useEffect(() => {
    if (safeItems.length === 0) setIndex(0);
    else if (index >= safeItems.length) setIndex(safeItems.length - 1);
  }, [safeItems.length, index]);

  // Open/close transition state machine (spec 07 §4).
  useEffect(() => {
    if (open) {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setPhase('entering');
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setPhase('open');
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }
    if (phase === 'open' || phase === 'entering') {
      setPhase('closing');
      closeTimerRef.current = setTimeout(() => {
        closeTimerRef.current = null;
        setPhase('closed');
      }, CLOSE_FALLBACK_MS);
    }
    return undefined;
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
  }, []);

  // Mark app root behind modal inert while open (spec 09 §7).
  useEffect(() => {
    const appShell = document.getElementById('deskhub-app-shell');
    if (!appShell) return undefined;
    if (phase !== 'closed') {
      appShell.setAttribute('inert', '');
      return () => appShell.removeAttribute('inert');
    }
    appShell.removeAttribute('inert');
    return undefined;
  }, [phase]);

  // Move focus into panel on open; return focus to trigger on close.
  const wasMountedRef = useRef(false);
  useEffect(() => {
    if (phase === 'open' && !wasMountedRef.current) {
      wasMountedRef.current = true;
      panelRef.current?.focus();
    } else if (phase === 'closed' && wasMountedRef.current) {
      wasMountedRef.current = false;
      returnFocusRef?.current?.focus();
    }
  }, [phase, returnFocusRef]);

  // Mark current visible slide read after 1000ms (spec 09 N-13).
  useEffect(() => {
    if (phase !== 'open' || safeItems.length === 0) return undefined;
    const current = safeItems[index];
    if (!current || current.readAt || typeof onMarkRead !== 'function') return undefined;
    const t = setTimeout(() => onMarkRead(current.id), READ_AFTER_MS);
    return () => clearTimeout(t);
  }, [phase, index, safeItems, onMarkRead]);

  // Announce slide change only when triggered by the user.
  useEffect(() => {
    if (phase === 'open' && userNavigated && safeItems[index]) {
      setAnnouncement(`Notification ${index + 1} of ${safeItems.length}: ${safeItems[index].title}`);
    }
  }, [phase, userNavigated, index, safeItems]);

  const goToSlide = useCallback((nextIdx) => {
    const clamped = Math.max(0, Math.min(safeItems.length - 1, nextIdx));
    if (clamped !== index) {
      setUserNavigated(true);
      setIndex(clamped);
    }
  }, [safeItems.length, index]);

  // Keyboard handling: Escape to close, Tab focus trap inside panel.
  useEffect(() => {
    if (phase === 'closed' || phase === 'closing') return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (onClose) onClose();
        return;
      }
      if (e.key === 'Tab') {
        const focusable = getFocusable(panelRef.current);
        if (focusable.length === 0) {
          e.preventDefault();
          panelRef.current?.focus();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [phase, onClose]);

  if (phase === 'closed') return null;

  const isAnimating = phase === 'entering' || phase === 'closing';
  const showCarouselControls = safeItems.length > 1;

  const handlePanelTransitionEnd = (e) => {
    if (e.target === panelRef.current && phase === 'closing' && e.propertyName === 'opacity') {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setPhase('closed');
    }
  };

  const handleCarouselKeyDown = (e) => {
    if (!showCarouselControls) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goToSlide(index - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goToSlide(index + 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      goToSlide(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      goToSlide(safeItems.length - 1);
    }
  };

  return (
    <div
      className="p1-notif-scrim"
      data-p1=""
      data-state={phase}
      data-testid="p1-notif-scrim"
      onPointerDown={(e) => {
        scrimPressedRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && scrimPressedRef.current && onClose) {
          onClose();
        }
        scrimPressedRef.current = false;
      }}
    >
      <div
        ref={panelRef}
        className="p1-notif-panel"
        data-state={phase}
        data-animating={isAnimating ? 'true' : 'false'}
        data-testid="p1-notif-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onTransitionEnd={handlePanelTransitionEnd}
      >
        <header className="p1-notif-header">
          <div className="p1-notif-title-group">
            <h2 id={titleId} className="p1-notif-title">Notifications</h2>
            {badgeText && (
              <span className="p1-notif-badge" data-testid="p1-notif-badge" aria-label={`${unreadCount} unread`}>
                {badgeText}
              </span>
            )}
          </div>
          <IconButton label="Close notifications" data-testid="p1-notif-close" onClick={onClose}>
            <X size={20} weight="regular" aria-hidden="true" />
          </IconButton>
        </header>

        <div className="p1-notif-body">
          {loading && safeItems.length === 0 ? (
            <div className="p1-notif-state" data-testid="p1-notif-loading">
              <p className="p1-notif-state-body">Checking for updates</p>
            </div>
          ) : safeItems.length === 0 ? (
            <div className="p1-notif-state" data-testid="p1-notif-empty">
              <p className="p1-notif-state-title">You&apos;re all caught up</p>
              <p className="p1-notif-state-body">New updates will appear here.</p>
            </div>
          ) : (
            <section
              className="p1-carousel"
              role="region"
              aria-roledescription="carousel"
              aria-label="Notifications"
              tabIndex={0}
              onKeyDown={handleCarouselKeyDown}
            >
              <div className="p1-carousel-viewport">
                <div
                  className="p1-carousel-track"
                  style={{ '--i': index }}
                  data-testid="p1-carousel-track"
                >
                  {safeItems.map((item, slideIdx) => {
                    const IconComp = TYPE_ICONS[item.type] || Info;
                    const isOffscreen = slideIdx !== index;
                    const absoluteTime = Number.isFinite(Date.parse(item.createdAt))
                      ? new Date(item.createdAt).toLocaleString()
                      : item.createdAt;
                    return (
                      <div
                        key={item.id}
                        className="p1-carousel-slide"
                        role="group"
                        aria-roledescription="slide"
                        aria-label={`${slideIdx + 1} of ${safeItems.length}`}
                        inert={isOffscreen ? '' : undefined}
                      >
                        <article className="p1-notif-card" data-testid={`p1-notif-card-${slideIdx}`}>
                          <span className="p1-notif-icon-well" aria-hidden="true">
                            <IconComp size={20} weight="regular" aria-hidden="true" />
                          </span>
                          <div className="p1-notif-card-content">
                            <h3 className="p1-notif-card-title">
                              {item.url ? (
                                <button
                                  type="button"
                                  className="p1-btn p1-notif-card-title-btn"
                                  onClick={() => onOpenUrl && onOpenUrl(item.id)}
                                >
                                  {item.title}
                                </button>
                              ) : (
                                item.title
                              )}
                            </h3>
                            {item.body && <p className="p1-notif-card-body">{item.body}</p>}
                            <div className="p1-notif-meta">
                              {!item.readAt && (
                                <span
                                  className="p1-notif-unread-inline"
                                  data-testid="p1-notif-unread-inline"
                                  aria-hidden="true"
                                />
                              )}
                              <time dateTime={item.createdAt} title={absoluteTime}>
                                {formatRelativeTime(item.createdAt)}
                              </time>
                            </div>
                          </div>
                        </article>
                      </div>
                    );
                  })}
                </div>
              </div>

              {showCarouselControls && (
                <>
                  <button
                    type="button"
                    className="p1-btn p1-carousel-arrow prev"
                    aria-label="Previous notification"
                    disabled={index <= 0}
                    data-testid="p1-carousel-prev"
                    onClick={() => goToSlide(index - 1)}
                  >
                    <CaretLeft size={20} weight="regular" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="p1-btn p1-carousel-arrow next"
                    aria-label="Next notification"
                    disabled={index >= safeItems.length - 1}
                    data-testid="p1-carousel-next"
                    onClick={() => goToSlide(index + 1)}
                  >
                    <CaretRight size={20} weight="regular" aria-hidden="true" />
                  </button>
                  <div className="p1-carousel-dots" data-testid="p1-carousel-dots">
                    {safeItems.map((item, dotIdx) => (
                      <button
                        key={item.id}
                        type="button"
                        className="p1-btn p1-carousel-dot-btn"
                        aria-label={`Go to notification ${dotIdx + 1}`}
                        aria-current={dotIdx === index ? 'true' : undefined}
                        onClick={() => goToSlide(dotIdx)}
                      >
                        <span className="p1-carousel-dot" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </>
              )}

              <div className="p1-sr-only" aria-live="polite">{announcement}</div>
            </section>
          )}
        </div>

        <footer className="p1-notif-footer">
          <span className="p1-notif-last-checked" data-testid="p1-notif-last-checked">
            {formatLastChecked(lastCheckedAt)}
          </span>
          <button
            type="button"
            className="p1-btn p1-notif-mark-all"
            disabled={unreadCount <= 0}
            data-testid="p1-notif-mark-all"
            onClick={() => onMarkAllRead && onMarkAllRead()}
          >
            Mark all as read
          </button>
        </footer>
      </div>
    </div>
  );
}
