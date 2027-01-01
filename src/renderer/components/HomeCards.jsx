// Spec 03 (cards, list view, add card) + Spec 05 (features 10, 11, 13, 14, 15) + Spec 06 (feature 20).

import React, { useEffect, useRef, useState } from 'react';
import SpecIcon from './SpecIcon.jsx';
import PlatformLogo from './PlatformLogo.jsx';
import { cleanHost, getAccountDisplay } from '../utils/home-helpers.js';

export function AccountListMenu({ anchor, profiles = [], currentAccountId = null, onSelect, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const onDown = (e) => { if (!ref.current?.contains(e.target)) onClose?.(); };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose?.(); return; }
      const btns = Array.from(ref.current?.querySelectorAll('[role="menuitem"]') || []);
      const idx = btns.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); btns[(idx + 1) % Math.max(1, btns.length)]?.focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); btns[(idx - 1 + btns.length) % Math.max(1, btns.length)]?.focus(); }
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    requestAnimationFrame(() => ref.current?.querySelector('[role="menuitem"]')?.focus());
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  if (!anchor) return null;
  const maxX = Math.max(8, window.innerWidth - 208 - 8);
  const items = [...profiles.map((p) => ({ id: p.id, ...getAccountDisplay(profiles, p.id) })), { id: null, ...getAccountDisplay(profiles, null) }];
  const estH = items.length * 44 + 12;
  const left = Math.max(8, Math.min(maxX, anchor.x));
  const top = anchor.y + estH > window.innerHeight - 8 ? Math.max(8, anchor.y - estH - 8) : Math.max(8, anchor.y);

  return (
    <div ref={ref} className="dh-acct-list-menu" style={{ left, top }} role="menu" aria-label="Choose account" data-testid="dh-account-list-menu">
      {items.map((item) => {
        const active = (item.id || null) === (currentAccountId || null);
        return (
          <button
            key={item.id || 'guest'}
            type="button"
            role="menuitem"
            className={`dh-acct-list-row${active ? ' active' : ''}`}
            onClick={() => { onSelect?.(item.id); onClose?.(); }}
          >
            <span
              className={`dh-acct-chip${item.isGuest ? ' guest' : ''}`}
              style={item.color ? { background: item.color } : undefined}
            >
              {item.isGuest ? <SpecIcon name="plus" size={10} /> : item.initial}
            </span>
            <span className="dh-acct-list-label">{item.label}</span>
            {active && <SpecIcon name="check" size={14} style={{ color: 'var(--sky-text)' }} />}
          </button>
        );
      })}
    </div>
  );
}

function useAccountWheel(platform, profiles, accountId, onChangeAccount) {
  const accDeltaRef = useRef(0);
  const lastStepRef = useRef(0);
  const [slideDir, setSlideDir] = useState(0); // -1 up, 1 down
  const animTimerRef = useRef(null);

  useEffect(() => () => { if (animTimerRef.current) clearTimeout(animTimerRef.current); }, []);

  const order = [...profiles.map((p) => p.id), null]; // Guest last (spec 05 §11)

  const handleWheel = (e) => {
    if (platform?.isLocal) return;
    e.preventDefault();
    e.stopPropagation();
    const now = performance.now();
    // Mouse notch >= 80, touchpad accumulate 40px step
    if (Math.abs(e.deltaY) >= 80) {
      if (now - lastStepRef.current < 80) return;
      accDeltaRef.current = 0;
    } else {
      accDeltaRef.current += e.deltaY;
      if (Math.abs(accDeltaRef.current) < 40 || now - lastStepRef.current < 120) return;
      accDeltaRef.current = 0;
    }
    const dir = e.deltaY > 0 ? 1 : -1;
    const curIdx = Math.max(0, order.indexOf(accountId ?? null));
    const nextIdx = Math.max(0, Math.min(order.length - 1, curIdx + dir));
    if (nextIdx === curIdx) return; // stop at both ends
    lastStepRef.current = now;
    setSlideDir(dir);
    onChangeAccount?.(platform.id, order[nextIdx]);
    if (animTimerRef.current) clearTimeout(animTimerRef.current);
    animTimerRef.current = setTimeout(() => setSlideDir(0), 140);
  };

  return { handleWheel, slideDir };
}

export function PlatformCard({
  platform,
  index,
  numberHint = null, // 1..9 or null
  openCount = 0,
  profiles = [],
  accountId = null,
  fetchedIconUrl = null,
  selected = false,
  isTopMatch = false,
  dimmed = false,
  confirmingRemove = false,
  renaming = false,
  dragState = null, // { kind: 'source' | 'pair' | 'reorder-before' | 'reorder-after', pairWithPlatform }
  onOpen,
  onOpenBeside,
  onSelectCard,
  onChangeAccount,
  onOpenAccountList,
  onOpenMenu,
  onConfirmRemove,
  onCancelRemove,
  onCommitRename,
  onCancelRename,
  onStartPointerDrag,
  onPeekStart,
  onPeekMove,
  onPeekEnd,
  onKeyMove,
  style = undefined,
}) {
  const cardRef = useRef(null);
  const renameRef = useRef(null);
  const keepBtnRef = useRef(null);
  const [draftName, setDraftName] = useState(platform.name);
  const { handleWheel, slideDir } = useAccountWheel(platform, profiles, accountId, onChangeAccount);

  useEffect(() => {
    if (renaming) {
      setDraftName(platform.name);
      requestAnimationFrame(() => {
        renameRef.current?.focus();
        renameRef.current?.select();
      });
    }
  }, [renaming, platform.name]);

  useEffect(() => {
    if (confirmingRemove) {
      requestAnimationFrame(() => keepBtnRef.current?.focus());
    }
  }, [confirmingRemove]);

  const acctInfo = getAccountDisplay(profiles, accountId);
  const host = cleanHost(platform);
  const isSource = dragState?.kind === 'source';
  const isPairTarget = dragState?.kind === 'pair';

  const cls = [
    'dh-card',
    selected ? 'selected' : '',
    isTopMatch ? 'top-match' : '',
    dimmed ? 'dimmed' : '',
    confirmingRemove ? 'removing' : '',
    isSource ? 'drag-source' : '',
    isPairTarget ? 'pair-target' : '',
  ].filter(Boolean).join(' ');

  return (
    <div
      ref={cardRef}
      className={cls}
      style={style}
      data-card-id={platform.id}
      data-card-index={index}
      data-testid={`dh-card-${platform.id}`}
      tabIndex={dimmed ? -1 : 0}
      role="button"
      aria-label={platform.name}
      aria-pressed={selected ? 'true' : undefined}
      onPointerDown={(e) => {
        if (dimmed || confirmingRemove || renaming || e.button !== 0) return;
        if (e.target.closest('button, input, .dh-card-chip-wrap')) return;
        onStartPointerDrag?.(e, platform, index);
      }}
      onPointerEnter={(e) => {
        if (dimmed || confirmingRemove || renaming) return;
        if (!e.target.closest?.('.dh-card-chip-wrap, .dh-card-dots')) {
          onPeekStart?.(platform, acctInfo.label, e, cardRef.current);
        }
      }}
      onPointerMove={(e) => {
        if (dimmed || confirmingRemove || renaming) return;
        if (e.target.closest?.('.dh-card-chip-wrap, .dh-card-dots')) {
          onPeekEnd?.();
          return;
        }
        onPeekMove?.(platform, acctInfo.label, e, cardRef.current);
      }}
      onPointerLeave={() => onPeekEnd?.()}
      onClick={(e) => {
        if (dimmed || confirmingRemove || renaming) return;
        if (e.target.closest('button, input, .dh-card-chip-wrap')) return;
        if (e.ctrlKey || e.metaKey || e.shiftKey) {
          e.preventDefault();
          onSelectCard?.(platform.id, index, e.shiftKey);
          return;
        }
        onOpen?.(platform, accountId);
      }}
      onAuxClick={(e) => {
        if (dimmed || confirmingRemove || renaming || e.button !== 1) return;
        e.preventDefault();
        if (!platform.isLocal) onOpenBeside?.(platform, accountId);
      }}
      onContextMenu={(e) => {
        if (dimmed || confirmingRemove) return;
        e.preventDefault();
        onOpenMenu?.(platform, { x: e.clientX, y: e.clientY });
      }}
      onKeyDown={(e) => {
        if (confirmingRemove) {
          if (e.key === 'Escape') { e.preventDefault(); onCancelRemove?.(); }
          return;
        }
        if (renaming) return;
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !platform.isLocal) {
          e.preventDefault();
          onOpenBeside?.(platform, accountId);
        } else if (e.key === 'Enter' || e.key === ' ') {
          if (e.key === ' ' && document.querySelector('[data-testid="dh-peek-panel"]')) return;
          e.preventDefault();
          onOpen?.(platform, accountId);
        } else if (e.key === 'F10' && e.shiftKey || e.key === 'ContextMenu') {
          e.preventDefault();
          const r = cardRef.current?.getBoundingClientRect();
          if (r) onOpenMenu?.(platform, { x: r.right - 20, y: r.top + 36 });
        } else if (e.key === 'b' || e.key === 'B') {
          if (!platform.isLocal) { e.preventDefault(); onOpenBeside?.(platform, accountId); }
        } else if (e.key === 'a' || e.key === 'A') {
          if (!platform.isLocal) {
            e.preventDefault();
            const r = cardRef.current?.getBoundingClientRect();
            if (r) onOpenAccountList?.(platform, { x: r.left + 16, y: r.bottom - 12 });
          }
        } else if (e.key === 'F2' && !platform.isLocal) {
          e.preventDefault();
          onCommitRename?.(null, platform); // trigger rename mode
        } else if (e.key === 'Delete' && !platform.isLocal) {
          e.preventDefault();
          onConfirmRemove?.(platform, 'prompt');
        } else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
          e.preventDefault();
          onKeyMove?.(platform.id, e.key);
        }
      }}
    >
      {/* Shared cursor edge light overlay (Feature 14) */}
      <span className="dh-card-edge-light" aria-hidden="true" />

      {confirmingRemove ? (
        <div className="dh-card-remove-confirm" data-testid="dh-card-remove-confirm" onClick={(e) => e.stopPropagation()}>
          <div className="dh-card-remove-title">Remove {platform.name}?</div>
          <div className="dh-card-remove-sub">Only the card goes.</div>
          <div className="dh-card-remove-btns">
            <button ref={keepBtnRef} type="button" className="dh-remove-keep-btn" onClick={onCancelRemove}>Keep</button>
            <button type="button" className="dh-remove-go-btn" data-testid="dh-remove-confirm-btn" onClick={() => onConfirmRemove?.(platform, 'confirm')}>Remove</button>
          </div>
        </div>
      ) : (
        <>
          <div className="dh-card-top">
            <PlatformLogo platform={platform} fetchedIconUrl={fetchedIconUrl} tileSize={36} />
            {selected ? (
              <span className="dh-card-check" aria-hidden="true">
                <SpecIcon name="check" size={12} />
              </span>
            ) : (
              <>
                {numberHint !== null && <span className="dh-card-num">{numberHint}</span>}
                <button
                  type="button"
                  className="dh-card-dots"
                  aria-label={`${platform.name} menu`}
                  data-testid={`dh-card-dots-${platform.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    const r = e.currentTarget.getBoundingClientRect();
                    const x = r.right + 220 > window.innerWidth - 16 ? Math.max(8, r.right - 220) : r.right;
                    onOpenMenu?.(platform, { x, y: r.bottom + 4 });
                  }}
                >
                  <SpecIcon name="dots-three" size={16} />
                </button>
              </>
            )}
          </div>

          <div className="dh-card-mid">
            {renaming ? (
              <input
                ref={renameRef}
                type="text"
                className="dh-card-rename-input"
                maxLength={48}
                value={draftName}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setDraftName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); onCommitRename?.(draftName.trim(), platform); }
                  else if (e.key === 'Escape') { e.preventDefault(); onCancelRename?.(); }
                }}
                onBlur={() => onCommitRename?.(draftName.trim(), platform)}
              />
            ) : (
              <div className="dh-card-name" title={platform.name}>{platform.name}</div>
            )}
            <div className="dh-card-host" title={host}>{host}</div>
          </div>

          <div className="dh-card-bottom">
            {platform.isLocal ? (
              <span className="dh-card-local-tag">
                <SpecIcon name="cpu" size={15} />
                <span>Runs offline</span>
              </span>
            ) : (
              <div
                className="dh-card-chip-wrap"
                onWheel={handleWheel}
                onClick={(e) => {
                  e.stopPropagation();
                  const r = e.currentTarget.getBoundingClientRect();
                  onOpenAccountList?.(platform, { x: r.left, y: r.bottom + 4 });
                }}
                data-testid={`dh-chip-${platform.id}`}
              >
                <span
                  className={`dh-acct-chip${acctInfo.isGuest ? ' guest' : ''}`}
                  style={acctInfo.color ? { background: acctInfo.color } : undefined}
                  aria-hidden="true"
                >
                  {acctInfo.isGuest ? <SpecIcon name="plus" size={10} /> : acctInfo.initial}
                </span>
                <span
                  className={`dh-card-acct-name${slideDir === 1 ? ' slide-down' : (slideDir === -1 ? ' slide-up' : '')}`}
                >
                  {acctInfo.label}
                </span>
                <span className="dh-card-chip-caret" aria-hidden="true">
                  <SpecIcon name="caret-up-down" size={12} />
                </span>
              </div>
            )}
            {openCount > 0 && (
              <span className="dh-card-open">
                <span className="dh-card-open-dot" aria-hidden="true" />
                <span>{openCount} open</span>
              </span>
            )}
          </div>
        </>
      )}

      {isPairTarget && dragState.pairWithPlatform && (
        <div className="dh-pair-preview" aria-hidden="true">
          <div className="dh-pair-preview-pane">
            <PlatformLogo platform={platform} fetchedIconUrl={fetchedIconUrl} tileSize={20} />
          </div>
          <div className="dh-pair-preview-pane">
            <PlatformLogo platform={dragState.pairWithPlatform} tileSize={20} />
          </div>
        </div>
      )}
    </div>
  );
}

export function ListRow({
  platform,
  index,
  numberHint = null,
  openCount = 0,
  profiles = [],
  accountId = null,
  fetchedIconUrl = null,
  selected = false,
  isTopMatch = false,
  dimmed = false,
  confirmingRemove = false,
  onOpen,
  onOpenBeside,
  onSelectCard,
  onChangeAccount,
  onOpenAccountList,
  onOpenMenu,
  onConfirmRemove,
  onCancelRemove,
}) {
  const { handleWheel, slideDir } = useAccountWheel(platform, profiles, accountId, onChangeAccount);
  const acctInfo = getAccountDisplay(profiles, accountId);
  const host = cleanHost(platform);
  const keepRef = useRef(null);

  useEffect(() => {
    if (confirmingRemove) requestAnimationFrame(() => keepRef.current?.focus());
  }, [confirmingRemove]);

  if (confirmingRemove) {
    return (
      <div className="dh-list-row removing" data-testid={`dh-list-row-${platform.id}`}>
        <span className="dh-list-remove-msg">Remove {platform.name}? Only the card goes.</span>
        <div className="dh-list-remove-btns">
          <button ref={keepRef} type="button" className="dh-remove-keep-btn sm" onClick={onCancelRemove}>Keep</button>
          <button type="button" className="dh-remove-go-btn sm" onClick={() => onConfirmRemove?.(platform, 'confirm')}>Remove</button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`dh-list-row${selected ? ' selected' : ''}${isTopMatch ? ' top-match' : ''}${dimmed ? ' dimmed' : ''}`}
      data-card-id={platform.id}
      data-testid={`dh-list-row-${platform.id}`}
      tabIndex={dimmed ? -1 : 0}
      role="button"
      aria-label={platform.name}
      onClick={(e) => {
        if (dimmed || e.target.closest('.dh-card-chip-wrap, button')) return;
        if (e.ctrlKey || e.metaKey || e.shiftKey) {
          onSelectCard?.(platform.id, index, e.shiftKey);
          return;
        }
        onOpen?.(platform, accountId);
      }}
      onAuxClick={(e) => {
        if (dimmed || e.button !== 1 || platform.isLocal) return;
        e.preventDefault();
        onOpenBeside?.(platform, accountId);
      }}
      onContextMenu={(e) => {
        if (dimmed) return;
        e.preventDefault();
        onOpenMenu?.(platform, { x: e.clientX, y: e.clientY });
      }}
    >
      <span className="dh-list-logo">
        <PlatformLogo platform={platform} fetchedIconUrl={fetchedIconUrl} tileSize={28} />
      </span>
      <span className="dh-list-name">{platform.name}</span>
      <span className="dh-list-host">{host}</span>
      <span className="dh-list-acct">
        {platform.isLocal ? (
          <span className="dh-card-local-tag"><SpecIcon name="cpu" size={14} /><span>Offline</span></span>
        ) : (
          <span
            className="dh-card-chip-wrap"
            onWheel={handleWheel}
            onClick={(e) => {
              e.stopPropagation();
              const r = e.currentTarget.getBoundingClientRect();
              onOpenAccountList?.(platform, { x: r.left, y: r.bottom + 4 });
            }}
          >
            <span
              className={`dh-acct-chip${acctInfo.isGuest ? ' guest' : ''}`}
              style={acctInfo.color ? { background: acctInfo.color } : undefined}
            >
              {acctInfo.isGuest ? <SpecIcon name="plus" size={10} /> : acctInfo.initial}
            </span>
            <span className={`dh-card-acct-name${slideDir === 1 ? ' slide-down' : (slideDir === -1 ? ' slide-up' : '')}`}>
              {acctInfo.label}
            </span>
          </span>
        )}
      </span>
      <span className="dh-list-open">
        {openCount > 0 && (
          <span className="dh-card-open">
            <span className="dh-card-open-dot" aria-hidden="true" />
            <span>{openCount} open</span>
          </span>
        )}
      </span>
      <span className="dh-list-num">{numberHint !== null ? numberHint : ''}</span>
    </div>
  );
}

export function AddCard({ onClick }) {
  return (
    <button
      type="button"
      className="dh-add-card"
      data-testid="dh-add-card"
      onClick={onClick}
    >
      <span className="dh-add-card-circle" aria-hidden="true">
        <SpecIcon name="plus" size={18} />
      </span>
      <span className="dh-add-card-title">Add platform</span>
      <span className="dh-add-card-sub">or paste a link: Ctrl V</span>
    </button>
  );
}
