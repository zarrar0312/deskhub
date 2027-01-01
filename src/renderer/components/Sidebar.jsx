// Spec 02 §3–§5 & feature 16: Collapsible slim side rail (56px rest -> 224px hover/pin).
// Zero divider lines, zero labels at rest, gliding active circle->capsule, OPEN NOW list when pages are open,
// full-height overlay on hover with --sh-3 shadow (no shift to white panel), page moves to x 224 only when pinned.

import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import SpecIcon from './SpecIcon.jsx';
import PlatformLogo from './PlatformLogo.jsx';
import { DeskHubWordmarkSvg } from './TitleBar.jsx';

const NAV_ITEMS = [
  { id: 'home', label: 'Tool box', icon: 'house', iconFill: 'house-fill', screen: 'home', y: 72 },
  { id: 'platform', label: 'Tool explorer', icon: 'stack', iconFill: 'stack-fill', screen: 'platform', y: 120 },
  { id: 'library', label: 'Library', icon: 'squares-four', iconFill: 'squares-four-fill', screen: 'library', y: 168 },
  { id: 'local-ai', label: 'Local AI', icon: 'robot', iconFill: 'robot-fill', screen: 'local-ai', y: 216 },
  { id: 'ai-models', label: 'AI Models', icon: 'sparkle', iconFill: 'sparkle-fill', screen: 'ai-models', y: 264 },
];

export default function Sidebar({
  pinned = false,
  onTogglePin,
  account = null,
  theme = 'light',
  onToggleTheme,
  accountMenuOpen = false,
  onToggleAccountMenu,
  fetchedIcons = {},
  railTriggerRef = null,
  overlayState = null,
  onOpenChange = null,
  onCommand = null,
}) {
  const ctx = overlayState ? null : useApp();
  const state = overlayState || ctx.state;
  const actions = ctx?.actions || null;
  const [hoverOpen, setHoverOpen] = useState(false);
  const [focusOpen, setFocusOpen] = useState(false);
  const openTimerRef = useRef(null);
  const closeTimerRef = useRef(null);
  const railRef = useRef(null);

  const isOpen = pinned || hoverOpen || focusOpen || accountMenuOpen;

  useEffect(() => {
    onOpenChange?.(isOpen);
  }, [isOpen, onOpenChange]);

  const activeIndex = NAV_ITEMS.findIndex((item) => item.screen === state.screen);
  const isSettingsActive = state.screen === 'settings' || state.screen === 'policy';

  const clearTimers = () => {
    if (openTimerRef.current) { clearTimeout(openTimerRef.current); openTimerRef.current = null; }
    if (closeTimerRef.current) { clearTimeout(closeTimerRef.current); closeTimerRef.current = null; }
  };

  useEffect(() => () => clearTimers(), []);

  useEffect(() => {
    if (!isOpen || pinned) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !accountMenuOpen) {
        clearTimers();
        setHoverOpen(false);
        setFocusOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, pinned, accountMenuOpen]);

  const handleEnter = () => {
    if (pinned) return;
    if (closeTimerRef.current) { clearTimeout(closeTimerRef.current); closeTimerRef.current = null; }
    if (hoverOpen || openTimerRef.current) return;
    openTimerRef.current = setTimeout(() => {
      openTimerRef.current = null;
      setHoverOpen(true);
    }, 120);
  };

  const handleLeave = () => {
    if (pinned || accountMenuOpen) return;
    if (openTimerRef.current) { clearTimeout(openTimerRef.current); openTimerRef.current = null; }
    if (!hoverOpen || closeTimerRef.current) return;
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setHoverOpen(false);
    }, 300);
  };

  const handleFocusIn = (e) => {
    if (!pinned && e.target.matches(':focus-visible')) setFocusOpen(true);
  };

  const handleBlur = (e) => {
    if (!railRef.current?.contains(e.relatedTarget) && !accountMenuOpen) {
      setFocusOpen(false);
    }
  };

  const go = (id) => {
    if (onCommand) {
      if (!pinned) { clearTimers(); setHoverOpen(false); setFocusOpen(false); }
      onCommand({ type: 'nav', target: id });
      return;
    }
    if (id === 'home') actions.goHome();
    else if (id === 'platform') actions.openExplorer();
    else if (id === 'library') actions.openLibrary();
    else if (id === 'local-ai') actions.openLocalAi();
    else if (id === 'ai-models') actions.openAiModels();
  };

  // Group open pages by platformId for OPEN NOW section (max 5 visible, scroll more).
  const openGroups = overlayState?.openGroups || (() => {
    const groups = [];
    const seenOpen = new Map();
    for (const item of state.open || []) {
      if (!seenOpen.has(item.platformId)) {
        const plat = (state.platforms || []).find((p) => p.id === item.platformId);
        const entry = { platformId: item.platformId, platform: plat, name: plat?.name || item.platformId, count: 1 };
        seenOpen.set(item.platformId, entry);
        groups.push(entry);
      } else {
        seenOpen.get(item.platformId).count += 1;
      }
    }
    return groups;
  })();

  const displayName = account?.displayName || 'Account';
  const initial = (account?.displayName || 'G').charAt(0).toUpperCase();
  const themeLabel = theme === 'dark' ? 'Dark theme' : 'Light theme';

  return (
    <nav
      ref={railRef}
      className="dh-rail-v2"
      data-open={isOpen ? 'true' : 'false'}
      data-pinned={pinned ? 'true' : 'false'}
      data-testid="dh-side-rail"
      aria-label="Main navigation"
      onPointerEnter={handleEnter}
      onPointerLeave={handleLeave}
      onFocus={handleFocusIn}
      onBlur={handleBlur}
    >
      {/* When open (floating or pinned), the rail covers y 0..bottom and renders toggle, wordmark, pin */}
      <div className="dh-rail-header" data-visible={isOpen ? 'true' : 'false'}>
        <button
          type="button"
          className="dh-rail-top-icon"
          style={{ left: '12px' }}
          aria-label={pinned ? 'Unpin sidebar' : 'Pin sidebar'}
          onClick={onTogglePin}
        >
          <SpecIcon name="sidebar-simple" size={20} />
        </button>
        <div className="dh-rail-wordmark-wrap" aria-hidden="true">
          <DeskHubWordmarkSvg className="dh-tb-wordmark" />
        </div>
        <button
          type="button"
          className={`dh-rail-pin-btn${pinned ? ' pinned' : ''}`}
          aria-label={pinned ? 'Unpin rail' : 'Pin rail'}
          aria-pressed={pinned ? 'true' : 'false'}
          data-testid="dh-rail-pin"
          onClick={onTogglePin}
        >
          <SpecIcon name={pinned ? 'push-pin-fill' : 'push-pin'} size={18} />
        </button>
      </div>

      {/* Gliding active pill/circle (Feature 16) */}
      {activeIndex >= 0 && (
        <div
          className="dh-rail-active-indicator"
          style={{ transform: `translateY(${NAV_ITEMS[activeIndex].y - 20}px)` }}
          aria-hidden="true"
        />
      )}
      {isSettingsActive && (
        <div
          className="dh-rail-active-indicator bottom-settings"
          aria-hidden="true"
        />
      )}

      {/* Primary 5 navigation items at exact window y = 72, 120, 168, 216, 264 */}
      {NAV_ITEMS.map((item, idx) => {
        const active = idx === activeIndex;
        return (
          <button
            key={item.id}
            type="button"
            className={`dh-rail-item${active ? ' active' : ''}`}
            style={{ top: `${item.y - 20}px` }}
            aria-label={item.label}
            aria-current={active ? 'page' : undefined}
            data-testid={`dh-rail-${item.id}`}
            onClick={() => go(item.id)}
          >
            <span className="dh-rail-icon-slot">
              <SpecIcon name={active ? item.iconFill : item.icon} size={20} />
            </span>
            <span className="dh-rail-label">{item.label}</span>
          </button>
        );
      })}

      {/* OPEN NOW list (visible only when rail is open AND pages are open) */}
      {isOpen && openGroups.length > 0 && (
        <div className="dh-rail-open-now" data-testid="dh-rail-open-now">
          <div className="dh-rail-section-label">OPEN NOW</div>
          <div className="dh-rail-open-list">
            {openGroups.map((g) => {
              let host = '';
              try { host = new URL(g.platform?.startUrl || '').hostname.replace(/^www\./, ''); } catch {}
              return (
                <button
                  key={g.platformId}
                  type="button"
                  className="dh-rail-open-row"
                  onClick={() => {
                    if (onCommand) {
                      if (!pinned) { clearTimers(); setHoverOpen(false); setFocusOpen(false); }
                      onCommand({ type: 'showPlatform', platformId: g.platformId });
                    } else {
                      actions.showPlatform(g.platformId);
                    }
                  }}
                >
                  <span className="dh-rail-open-logo">
                    <PlatformLogo
                      platform={g.platform || { id: g.platformId, name: g.name }}
                      fetchedIconUrl={host ? fetchedIcons[host] : null}
                      tileSize={20}
                    />
                  </span>
                  <span className="dh-rail-open-name">{g.name}</span>
                  <span className="dh-rail-open-count">{g.count}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom 3 items at exact centers: H-118 (Theme), H-70 (Settings), H-22 (Account orb) */}
      <button
        type="button"
        className="dh-rail-item bottom-theme"
        aria-label={themeLabel}
        data-testid="dh-rail-theme"
        onClick={onToggleTheme}
      >
        <span className="dh-rail-icon-slot">
          <SpecIcon name="sun" size={20} />
        </span>
        <span className="dh-rail-label">{themeLabel}</span>
      </button>

      <button
        type="button"
        className={`dh-rail-item bottom-settings${isSettingsActive ? ' active' : ''}`}
        aria-label="Settings"
        aria-current={isSettingsActive ? 'page' : undefined}
        data-testid="dh-rail-settings"
        onClick={() => {
          if (onCommand) {
            if (!pinned) { clearTimers(); setHoverOpen(false); setFocusOpen(false); }
            onCommand({ type: 'settings' });
          } else {
            actions.openSettings('general');
          }
        }}
      >
        <span className="dh-rail-icon-slot">
          <SpecIcon name={isSettingsActive ? 'gear-six-fill' : 'gear-six'} size={20} />
        </span>
        <span className="dh-rail-label">Settings</span>
      </button>

      <button
        ref={railTriggerRef}
        type="button"
        className="dh-rail-item bottom-account"
        aria-label={`Account: ${displayName}`}
        aria-expanded={accountMenuOpen ? 'true' : 'false'}
        data-testid="dh-rail-account"
        onClick={() => {
          if (onToggleAccountMenu) onToggleAccountMenu();
        }}
      >
        <span className="dh-rail-icon-slot">
          <span className="dh-account-orb" aria-hidden="true">
            {account?.avatarUrl ? (
              <img src={account.avatarUrl} alt="" className="dh-account-orb-img" />
            ) : (
              initial
            )}
          </span>
        </span>
        <span className="dh-rail-label">{displayName}</span>
        <span className="dh-rail-account-caret" aria-hidden="true">
          <SpecIcon name="caret-up-down" size={16} />
        </span>
      </button>
    </nav>
  );
}
