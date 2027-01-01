// Spec 05 (Feature 12 Paste a link) + Spec 06 (Features 17, 18, 19 menus & Add platform dialog).
// Zero dark backdrops on any popup/dialog. No Cancel buttons. Esc/X/outside closes cleanly.

import React, { useEffect, useRef, useState } from 'react';
import SpecIcon from './SpecIcon.jsx';
import PlatformLogo from './PlatformLogo.jsx';
import { getAccountDisplay, guessNameFromHost, validateWebAddress } from '../utils/home-helpers.js';

function clampMenuPos(x, y, w, h) {
  const maxX = Math.max(8, window.innerWidth - w - 8);
  const maxY = Math.max(8, window.innerHeight - h - 8);
  return { left: Math.max(8, Math.min(maxX, x)), top: Math.max(8, Math.min(maxY, y)) };
}

export function CardContextMenu({
  anchor,
  platform,
  categories = [],
  currentCategory = null,
  onClose,
  onOpen,
  onOpenBeside,
  onOpenAs,
  onMoveToCategory,
  onRename,
  onRemove,
}) {
  const menuRef = useRef(null);
  const [catOpen, setCatOpen] = useState(false);

  useEffect(() => {
    const onDown = (e) => { if (!menuRef.current?.contains(e.target)) onClose?.(); };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose?.(); return; }
      const btns = Array.from(menuRef.current?.querySelectorAll('[role="menuitem"]') || []);
      const idx = btns.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); btns[(idx + 1) % Math.max(1, btns.length)]?.focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); btns[(idx - 1 + btns.length) % Math.max(1, btns.length)]?.focus(); }
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    requestAnimationFrame(() => menuRef.current?.querySelector('[role="menuitem"]')?.focus());
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  if (!anchor || !platform) return null;
  const pos = clampMenuPos(anchor.x, anchor.y, 220, 224);
  const subFlipLeft = pos.left + 220 + 188 > window.innerWidth - 8;

  return (
    <div
      ref={menuRef}
      className="dh-ctx-menu card-menu"
      style={pos}
      role="menu"
      aria-label={`${platform.name} options`}
      data-testid="dh-card-menu"
    >
      <button type="button" role="menuitem" className="dh-ctx-row" onClick={() => { onClose?.(); onOpen?.(platform); }}>
        <SpecIcon name="arrow-up-right" size={16} />
        <span className="dh-ctx-label">Open</span>
        <span className="dh-ctx-key">↵</span>
      </button>
      <button type="button" role="menuitem" className="dh-ctx-row" disabled={Boolean(platform.isLocal)} onClick={() => { onClose?.(); onOpenBeside?.(platform); }}>
        <SpecIcon name="columns" size={16} />
        <span className="dh-ctx-label">Open beside</span>
        <span className="dh-ctx-key">B</span>
      </button>
      <button type="button" role="menuitem" className="dh-ctx-row" disabled={Boolean(platform.isLocal)} onClick={() => { onClose?.(); onOpenAs?.(platform); }}>
        <SpecIcon name="caret-up-down" size={16} />
        <span className="dh-ctx-label">Open as…</span>
        <span className="dh-ctx-key">A</span>
      </button>
      <div
        className="dh-ctx-sub-wrap"
        onMouseEnter={() => setCatOpen(true)}
        onMouseLeave={() => setCatOpen(false)}
      >
        <button
          type="button"
          role="menuitem"
          className="dh-ctx-row"
          aria-haspopup="menu"
          aria-expanded={catOpen}
          onClick={() => setCatOpen((v) => !v)}
        >
          <SpecIcon name="folder" size={16} />
          <span className="dh-ctx-label">Move to category</span>
          <span className="dh-ctx-key">›</span>
        </button>
        {catOpen && (
          <div className="dh-ctx-submenu" style={subFlipLeft ? { right: '214px', left: 'auto' } : { left: '214px' }} role="menu">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                role="menuitem"
                className="dh-ctx-row"
                onClick={() => { onClose?.(); onMoveToCategory?.(platform, cat); }}
              >
                <span className="dh-ctx-label">{cat}</span>
                {currentCategory === cat && <SpecIcon name="check" size={14} />}
              </button>
            ))}
          </div>
        )}
      </div>
      <button type="button" role="menuitem" className="dh-ctx-row" disabled={Boolean(platform.isLocal)} onClick={() => { onClose?.(); onRename?.(platform); }}>
        <SpecIcon name="pencil-simple" size={16} />
        <span className="dh-ctx-label">Rename</span>
        <span className="dh-ctx-key">F2</span>
      </button>
      <div className="dh-ctx-sep" aria-hidden="true" />
      <button type="button" role="menuitem" className="dh-ctx-row danger" disabled={Boolean(platform.isLocal)} onClick={() => { onClose?.(); onRemove?.(platform); }}>
        <SpecIcon name="trash" size={16} />
        <span className="dh-ctx-label">Remove</span>
        <span className="dh-ctx-key">Del</span>
      </button>
    </div>
  );
}

export function TabContextMenu({ anchor, category, canMoveLeft, canMoveRight, onClose, onRename, onMoveLeft, onMoveRight, onDelete }) {
  const menuRef = useRef(null);
  useEffect(() => {
    const onDown = (e) => { if (!menuRef.current?.contains(e.target)) onClose?.(); };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); onClose?.(); } };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('pointerdown', onDown, true); window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  if (!anchor || !category) return null;
  const pos = clampMenuPos(anchor.x, anchor.y, 220, 152);
  return (
    <div ref={menuRef} className="dh-ctx-menu tab-menu" style={pos} role="menu" data-testid="dh-tab-menu">
      <button type="button" role="menuitem" className="dh-ctx-row" onClick={() => { onClose?.(); onRename?.(category); }}>
        <SpecIcon name="pencil-simple" size={16} />
        <span className="dh-ctx-label">Rename</span>
        <span className="dh-ctx-key">F2</span>
      </button>
      <button type="button" role="menuitem" className="dh-ctx-row" disabled={!canMoveLeft} onClick={() => { onClose?.(); onMoveLeft?.(category); }}>
        <SpecIcon name="caret-left" size={16} />
        <span className="dh-ctx-label">Move left</span>
      </button>
      <button type="button" role="menuitem" className="dh-ctx-row" disabled={!canMoveRight} onClick={() => { onClose?.(); onMoveRight?.(category); }}>
        <SpecIcon name="caret-right" size={16} />
        <span className="dh-ctx-label">Move right</span>
      </button>
      <div className="dh-ctx-sep" aria-hidden="true" />
      <button type="button" role="menuitem" className="dh-ctx-row danger" onClick={() => { onClose?.(); onDelete?.(category); }}>
        <SpecIcon name="trash" size={16} />
        <span className="dh-ctx-label">Delete category</span>
      </button>
    </div>
  );
}

export function LayoutContextMenu({ anchor, layout, onClose, onRename, onDelete }) {
  const menuRef = useRef(null);
  useEffect(() => {
    const onDown = (e) => { if (!menuRef.current?.contains(e.target)) onClose?.(); };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); onClose?.(); } };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('pointerdown', onDown, true); window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  if (!anchor || !layout) return null;
  const pos = clampMenuPos(anchor.x, anchor.y, 220, 88);
  return (
    <div ref={menuRef} className="dh-ctx-menu layout-menu" style={pos} role="menu">
      <button type="button" role="menuitem" className="dh-ctx-row" onClick={() => { onClose?.(); onRename?.(layout); }}>
        <SpecIcon name="pencil-simple" size={16} />
        <span className="dh-ctx-label">Rename</span>
      </button>
      <div className="dh-ctx-sep" aria-hidden="true" />
      <button type="button" role="menuitem" className="dh-ctx-row danger" onClick={() => { onClose?.(); onDelete?.(layout); }}>
        <SpecIcon name="trash" size={16} />
        <span className="dh-ctx-label">Delete layout</span>
      </button>
    </div>
  );
}

export function AddPlatformDialog({
  open,
  categories = [],
  defaultCategory = null,
  existingOrigins = new Set(),
  onAddCategory,
  onSubmit,
  onClose,
}) {
  const urlRef = useRef(null);
  const [rawUrl, setRawUrl] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState(defaultCategory || categories[0] || 'AI Assistants');
  const [addingCat, setAddingCat] = useState(false);
  const [newCat, setNewCat] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    setRawUrl('');
    setName('');
    setError('');
    setAddingCat(false);
    setNewCat('');
    setCategory(defaultCategory && defaultCategory !== 'all' ? defaultCategory : (categories[0] || 'AI Assistants'));
    requestAnimationFrame(() => urlRef.current?.focus());
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); onClose?.(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, defaultCategory, categories, onClose]);

  if (!open) return null;
  const parsed = rawUrl.trim() ? validateWebAddress(rawUrl) : { ok: false, reason: '' };
  const isDuplicate = parsed.ok && existingOrigins.has(parsed.origin);
  const guessed = parsed.ok ? guessNameFromHost(parsed.host) : '';
  const shownError = error || (rawUrl.trim() && !parsed.ok ? parsed.reason : (isDuplicate ? 'Already added' : ''));
  const canSubmit = parsed.ok && !isDuplicate;

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!parsed.ok) {
      setError('Enter a web address.');
      return;
    }
    if (isDuplicate) {
      setError('Already added');
      return;
    }
    const res = await onSubmit?.({ url: parsed.url, name: name.trim() || guessed, category });
    if (res && !res.ok) {
      setError(res.reason === 'duplicate' ? 'Already added' : 'Enter a web address.');
    }
  };

  return (
    <div className="dh-dialog-float" role="dialog" aria-modal="true" aria-label="Add a platform" data-testid="dh-add-dialog">
      <div className="dh-dialog-head">
        <h2 className="dh-dialog-title">Add a platform</h2>
        <button type="button" className="dh-dialog-x" aria-label="Close" onClick={onClose}>
          <SpecIcon name="x" size={16} />
        </button>
      </div>
      <form onSubmit={handleSubmit} className="dh-dialog-body">
        <label className="dh-dialog-label" htmlFor="dh-add-url">Web address</label>
        <input
          id="dh-add-url"
          ref={urlRef}
          type="text"
          className="dh-dialog-input"
          placeholder="notion.so"
          value={rawUrl}
          onChange={(e) => { setRawUrl(e.target.value); setError(''); }}
        />

        <label className="dh-dialog-label" htmlFor="dh-add-name" style={{ marginTop: '14px' }}>Name (optional)</label>
        <input
          id="dh-add-name"
          type="text"
          className="dh-dialog-input soft"
          placeholder={guessed || 'Site name'}
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
        />

        <div className="dh-dialog-label" style={{ marginTop: '14px' }}>Category</div>
        <div className="dh-dialog-chips">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`dh-dialog-chip${category === cat ? ' active' : ''}`}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </button>
          ))}
          {addingCat ? (
            <input
              type="text"
              className="dh-dialog-chip-input"
              maxLength={24}
              autoFocus
              value={newCat}
              onChange={(e) => setNewCat(e.target.value)}
              onKeyDown={async (e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const clean = newCat.trim();
                  if (clean) {
                    const res = await onAddCategory?.(clean);
                    if (res?.ok) setCategory(clean);
                  }
                  setAddingCat(false);
                  setNewCat('');
                } else if (e.key === 'Escape') {
                  setAddingCat(false);
                  setNewCat('');
                }
              }}
              onBlur={() => { setAddingCat(false); setNewCat(''); }}
            />
          ) : (
            <button type="button" className="dh-dialog-chip" onClick={() => setAddingCat(true)}>+ New</button>
          )}
        </div>

        {shownError && <div className="dh-dialog-error" role="alert">{shownError}</div>}

        <button
          type="submit"
          className="dh-dialog-submit"
          disabled={!canSubmit}
          data-testid="dh-add-submit"
        >
          Add to {category}
        </button>
      </form>
    </div>
  );
}

export function PasteLinkPopup({
  open,
  url,
  host,
  existingPlatform = null,
  categories = [],
  defaultCategory = null,
  profiles = [],
  fetchedIconUrl = null,
  onAdd,
  onOpenExisting,
  onClose,
}) {
  const popupRef = useRef(null);
  const [name, setName] = useState(guessNameFromHost(host));
  const [editingName, setEditingName] = useState(false);
  const [category, setCategory] = useState(defaultCategory && defaultCategory !== 'all' ? defaultCategory : (categories[0] || 'AI Assistants'));
  const [accountId, setAccountId] = useState(profiles[0]?.id || null);
  const [acctMenuOpen, setAcctMenuOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    setName(existingPlatform?.name || guessNameFromHost(host));
    setEditingName(false);
    setCategory(defaultCategory && defaultCategory !== 'all' ? defaultCategory : (categories[0] || 'AI Assistants'));
    setAccountId(profiles[0]?.id || null);
    setAcctMenuOpen(false);
    const onDown = (e) => { if (!popupRef.current?.contains(e.target)) onClose?.(); };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose?.(); }
      else if (e.key === 'Enter' && !editingName && !acctMenuOpen) {
        e.preventDefault();
        if (existingPlatform) onOpenExisting?.(existingPlatform, accountId);
        else onAdd?.({ url, name: name.trim() || guessNameFromHost(host), category, accountId });
      }
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('pointerdown', onDown, true); window.removeEventListener('keydown', onKey); };
  }, [open, url, host, existingPlatform, defaultCategory, categories, profiles, editingName, acctMenuOpen, accountId, name, category, onAdd, onOpenExisting, onClose]);

  if (!open) return null;
  const acctInfo = getAccountDisplay(profiles, accountId);
  const previewPlat = existingPlatform || { id: 'paste-preview', name, startUrl: url, isLocal: false };

  return (
    <div ref={popupRef} className="dh-paste-popup" role="dialog" aria-modal="true" aria-label="Add copied link" data-testid="dh-paste-popup">
      <button type="button" className="dh-paste-x" aria-label="Close" onClick={onClose}>
        <SpecIcon name="x" size={16} />
      </button>
      <div className="dh-paste-top">
        <PlatformLogo platform={previewPlat} fetchedIconUrl={fetchedIconUrl} tileSize={48} />
        <div className="dh-paste-id">
          {editingName ? (
            <input
              type="text"
              className="dh-paste-name-input"
              value={name}
              maxLength={40}
              autoFocus
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setEditingName(false)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') setEditingName(false); }}
            />
          ) : (
            <button type="button" className="dh-paste-name-btn" onClick={() => !existingPlatform && setEditingName(true)}>
              {name}
            </button>
          )}
          <div className="dh-paste-host">{host}</div>
        </div>
      </div>

      {existingPlatform ? (
        <div className="dh-paste-existing-note">Already added</div>
      ) : (
        <>
          <div className="dh-paste-label">Category</div>
          <div className="dh-paste-chips">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`dh-paste-chip${category === cat ? ' active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="dh-paste-label" style={{ marginTop: existingPlatform ? '16px' : '14px' }}>Opens with</div>
      <div className="dh-paste-acct-wrap">
        <button type="button" className="dh-paste-acct-btn" onClick={() => setAcctMenuOpen((v) => !v)}>
          <span
            className={`dh-acct-chip${acctInfo.isGuest ? ' guest' : ''}`}
            style={acctInfo.color ? { background: acctInfo.color } : undefined}
          >
            {acctInfo.isGuest ? <SpecIcon name="plus" size={10} /> : acctInfo.initial}
          </span>
          <span className="dh-paste-acct-name">{acctInfo.label}</span>
          <SpecIcon name="caret-down" size={12} />
        </button>
        {acctMenuOpen && (
          <div className="dh-paste-acct-list" role="menu">
            {profiles.map((p) => {
              const info = getAccountDisplay(profiles, p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  role="menuitem"
                  className="dh-paste-acct-row"
                  onClick={() => { setAccountId(p.id); setAcctMenuOpen(false); }}
                >
                  <span className="dh-acct-chip" style={{ background: info.color }}>{info.initial}</span>
                  <span>{info.label}</span>
                  {accountId === p.id && <SpecIcon name="check" size={14} />}
                </button>
              );
            })}
            <button
              type="button"
              role="menuitem"
              className="dh-paste-acct-row"
              onClick={() => { setAccountId(null); setAcctMenuOpen(false); }}
            >
              <span className="dh-acct-chip guest"><SpecIcon name="plus" size={10} /></span>
              <span>Guest</span>
              {!accountId && <SpecIcon name="check" size={14} />}
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        className="dh-paste-submit"
        onClick={() => {
          if (existingPlatform) onOpenExisting?.(existingPlatform, accountId);
          else onAdd?.({ url, name: name.trim() || guessNameFromHost(host), category, accountId });
        }}
      >
        {existingPlatform ? 'Open' : `Add to ${category}`}
      </button>
    </div>
  );
}
