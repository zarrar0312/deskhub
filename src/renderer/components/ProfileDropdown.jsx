// Gmail-style account dropdown panel anchored below the top bar right edge (spec 11).
// Non-modal dialog: closes on Escape, outside pointer press, focus leaving, or Log out.

import React, { useEffect, useRef, useState } from 'react';
import { Check, PencilSimple } from '@phosphor-icons/react';

const CLOSE_FALLBACK_MS = 160; // --dur-dropdown-out (120ms) + 40ms

export default function ProfileDropdown({
  id,
  open,
  anchorRect,
  currentAccount,
  accounts = [],
  theme = 'dark',
  avatarError = null,
  onSelectAccount,
  onChooseAvatar,
  onChangeTheme,
  onLogout,
  onAddAccount,
  onClose,
  returnFocusRef,
}) {
  const panelRef = useRef(null);
  const closeTimerRef = useRef(null);
  const rowRefs = useRef([]);
  const [phase, setPhase] = useState('closed'); // closed | entering | open | closing

  // Open/close transition state machine (spec 07 §4, 11 DD-16: 160ms in / 120ms out).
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

  // Move focus into dropdown when opened; return focus to pill on Escape close.
  const openedRef = useRef(false);
  useEffect(() => {
    if (phase === 'open' && !openedRef.current) {
      openedRef.current = true;
      panelRef.current?.focus();
    } else if (phase === 'closed' && openedRef.current) {
      openedRef.current = false;
    }
  }, [phase]);

  // Close on Escape or pointer press outside both dropdown and anchor button.
  useEffect(() => {
    if (phase === 'closed' || phase === 'closing') return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (onClose) onClose();
        returnFocusRef?.current?.focus();
      }
    };
    const onPointerDown = (e) => {
      if (panelRef.current?.contains(e.target)) return;
      if (e.target.closest('[data-testid="p1-profile-pill"], [data-testid="dh-rail-account"]')) return;
      if (onClose) onClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [phase, onClose, returnFocusRef]);

  if (phase === 'closed') return null;

  const isBottomLeft = Boolean(anchorRect && typeof anchorRect.left === 'number');
  const posStyle = isBottomLeft
    ? { left: `${Math.max(8, Math.round(anchorRect.left))}px`, bottom: `${Math.max(8, Math.round(anchorRect.bottom ?? 8))}px`, transformOrigin: 'bottom left' }
    : {
      top: `${anchorRect ? Math.round(anchorRect.bottom + 8) : 68}px`,
      right: `${anchorRect && window.innerWidth >= 376 ? Math.max(8, Math.round(window.innerWidth - anchorRect.right)) : 8}px`,
    };

  const activeName = currentAccount?.displayName || 'Signed out';
  const activeEmail = currentAccount?.email || 'No account connected';
  const activeInitial = activeName.charAt(0).toUpperCase();
  const safeAccounts = Array.isArray(accounts) ? accounts : [];
  const listCount = safeAccounts.length;

  const handlePanelTransitionEnd = (e) => {
    if (e.target === panelRef.current && phase === 'closing' && e.propertyName === 'opacity') {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setPhase('closed');
    }
  };

  const handleBlur = (e) => {
    const next = e.relatedTarget;
    if (!next) return;
    if (panelRef.current?.contains(next)) return;
    if (next.closest && next.closest('[data-testid="p1-profile-pill"], [data-testid="dh-rail-account"]')) return;
    if (onClose) onClose();
  };

  const handleRowKeyDown = (e, idx) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = Math.min(safeAccounts.length - 1, idx + 1);
      rowRefs.current[next]?.focus();
      rowRefs.current[next]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = Math.max(0, idx - 1);
      rowRefs.current[prev]?.focus();
      rowRefs.current[prev]?.scrollIntoView({ block: 'nearest' });
    }
  };

  const handleThemeKeyDown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const next = theme === 'dark' ? 'light' : 'dark';
      if (onChangeTheme) onChangeTheme(next);
    }
  };

  return (
    <div
      ref={panelRef}
      id={id}
      className="p1-dropdown"
      data-p1=""
      data-state={phase}
      data-testid="p1-profile-dropdown"
      role="dialog"
      aria-label="Account"
      tabIndex={-1}
      style={posStyle}
      onTransitionEnd={handlePanelTransitionEnd}
      onBlur={handleBlur}
    >
      {/* Block A: Current profile */}
      <div className="p1-dd-profile">
        <div className="p1-dd-avatar-wrap">
          <span className="p1-avatar-circle lg" aria-hidden="true">
            {currentAccount?.avatarUrl ? (
              <img className="p1-avatar-img" src={currentAccount.avatarUrl} alt="" />
            ) : (
              activeInitial
            )}
          </span>
          {currentAccount && (
            <button
              type="button"
              className="p1-btn p1-dd-edit-badge"
              aria-label="Change avatar"
              data-testid="p1-avatar-edit-btn"
              onClick={() => onChooseAvatar && onChooseAvatar()}
            >
              <PencilSimple size={16} weight="regular" aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="p1-dd-identity">
          <p className="p1-dd-name" title={activeName} data-testid="p1-dd-name">{activeName}</p>
          <p className="p1-dd-email" title={activeEmail} data-testid="p1-dd-email">{activeEmail}</p>
        </div>
      </div>

      {avatarError && (
        <p className="p1-dd-inline-error" role="alert" data-testid="p1-avatar-error">
          {avatarError}
        </p>
      )}

      {/* Block B: Accounts scroll box (hidden when 0 accounts, 56px when 1, 112px when 2+) */}
      {listCount > 0 && (
        <>
          <hr className="p1-dd-divider" />
          <ul
            className="p1-account-list"
            data-count={listCount === 1 ? '1' : 'multi'}
            data-testid="p1-account-list"
          >
            {safeAccounts.map((acct, idx) => {
              const name = acct.displayName || acct.email || 'Account';
              const init = name.charAt(0).toUpperCase();
              const isCurrent = Boolean(acct.current);
              return (
                <li key={acct.id} className="p1-account-item">
                  <button
                    ref={(el) => { rowRefs.current[idx] = el; }}
                    type="button"
                    className="p1-btn p1-account-row"
                    aria-current={isCurrent ? 'true' : undefined}
                    data-testid={`p1-account-row-${idx}`}
                    onKeyDown={(e) => handleRowKeyDown(e, idx)}
                    onClick={() => {
                      if (!isCurrent && onSelectAccount) onSelectAccount(acct.id);
                    }}
                  >
                    <span className="p1-avatar-circle row" aria-hidden="true">
                      {acct.avatarUrl ? (
                        <img className="p1-avatar-img" src={acct.avatarUrl} alt="" />
                      ) : (
                        init
                      )}
                    </span>
                    <span className="p1-account-text">
                      <span className="p1-account-name" title={name}>{name}</span>
                      <span className="p1-account-email" title={acct.email}>
                        {acct.needsReauth ? 'Sign in again' : acct.email}
                      </span>
                    </span>
                    <span className="p1-account-check" aria-hidden="true">
                      {isCurrent && <Check size={16} weight="regular" aria-hidden="true" />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <hr className="p1-dd-divider" />

      {/* Block C1: Theme row — text-only segmented radio group (DD-07, DD-14) */}
      <div className="p1-dd-theme-row">
        <span className="p1-dd-row-label">Theme</span>
        <div
          className="p1-theme-radiogroup"
          role="radiogroup"
          aria-label="Theme"
          data-testid="p1-theme-radiogroup"
          onKeyDown={handleThemeKeyDown}
        >
          <button
            type="button"
            role="radio"
            aria-checked={theme === 'light' ? 'true' : 'false'}
            className="p1-btn p1-theme-radio"
            data-testid="p1-theme-light"
            onClick={() => onChangeTheme && onChangeTheme('light')}
          >
            Light
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={theme === 'dark' ? 'true' : 'false'}
            className="p1-btn p1-theme-radio"
            data-testid="p1-theme-dark"
            onClick={() => onChangeTheme && onChangeTheme('dark')}
          >
            Dark
          </button>
        </div>
      </div>

      {/* Block C2: Inactive Profile button (DD-08, DD-15) */}
      <button
        type="button"
        className="p1-dd-profile-btn"
        aria-disabled="true"
        data-testid="p1-dd-profile-btn"
        onClick={(e) => e.preventDefault()}
      >
        Profile
      </button>

      <hr className="p1-dd-divider" />

      {/* Block C3: Log out and Add account side by side */}
      <div className="p1-dd-actions">
        <button
          type="button"
          className="p1-btn p1-dd-action-btn"
          data-testid="p1-dd-logout-btn"
          disabled={listCount === 0}
          onClick={() => {
            if (onClose) onClose();
            if (onLogout) onLogout();
          }}
        >
          Log out
        </button>
        <button
          type="button"
          className="p1-btn p1-dd-action-btn"
          data-testid="p1-dd-add-account-btn"
          onClick={() => {
            if (onClose) onClose();
            if (onAddAccount) onAddAccount();
          }}
        >
          Add account
        </button>
      </div>
    </div>
  );
}
