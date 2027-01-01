// Spec 03 Top Row + Feature 9 (Rewind) + Feature 22 (Second page of the top row).
// Height 192px exact. Continue (608), Saved layout (400), Save this layout (192), Clipped page-2 peek (R+16).

import React, { useEffect, useRef, useState } from 'react';
import SpecIcon from './SpecIcon.jsx';
import PlatformLogo from './PlatformLogo.jsx';
import { cleanHost, formatRelativeLong, formatRelativeShort, formatRewindTime } from '../utils/home-helpers.js';

function PanePreview({ panes = [], platformsById = {}, fetchedIcons = {}, activeIndex = 0, compact = false }) {
  const safePanes = panes.slice(0, 3);
  const count = safePanes.length;
  const isThree = count >= 3;

  const renderSinglePane = (pane, idx) => {
    const plat = platformsById[pane.platformId] || { id: pane.platformId, name: pane.platformId };
    const host = cleanHost(plat);
    const active = idx === activeIndex;
    const tileSz = compact ? 18 : 18;
    const widths = ['82%', '60%', '72%', '45%', '78%', '56%'];
    const barCount = compact ? (isThree && idx > 0 ? 1 : 3) : (isThree && idx > 0 ? 3 : 8);

    return (
      <div key={`${pane.platformId}_${idx}`} className={`dh-preview-pane${active ? ' active' : ''}`}>
        <div className="dh-preview-pane-head">
          <PlatformLogo platform={plat} fetchedIconUrl={fetchedIcons[host] || null} tileSize={tileSz} />
          <span className="dh-preview-pane-name">{plat.name}</span>
        </div>
        <div className={`dh-preview-pane-rule${active ? ' active' : ''}`} />
        <div className="dh-preview-bars" aria-hidden="true">
          {Array.from({ length: barCount }).map((_, b) => (
            <span key={b} className="dh-preview-bar" style={{ width: widths[b % widths.length] }} />
          ))}
        </div>
      </div>
    );
  };

  if (count === 0) {
    return <div className={`dh-preview-shell empty${compact ? ' compact' : ''}`} aria-hidden="true" />;
  }

  if (isThree) {
    return (
      <div className={`dh-preview-shell three${compact ? ' compact' : ''}`} aria-hidden="true">
        {renderSinglePane(safePanes[0], 0)}
        <div className="dh-preview-stack">
          {renderSinglePane(safePanes[1], 1)}
          {renderSinglePane(safePanes[2], 2)}
        </div>
      </div>
    );
  }

  return (
    <div className={`dh-preview-shell${count === 1 ? ' one' : ' two'}${compact ? ' compact' : ''}`} aria-hidden="true">
      {safePanes.map((p, idx) => renderSinglePane(p, idx))}
    </div>
  );
}

export default function HomeTopRow({
  page = 0,
  onChangePage,
  rewindHistory = [],
  savedLayouts = [],
  recentItems = [],
  platformsById = {},
  fetchedIcons = {},
  canSaveLayout = false,
  onResumeArrangement,
  onOpenLayout,
  onSaveLayout,
  onLayoutContextMenu,
  onOpenRecent,
  colWidth = 1232,
}) {
  const [rewindIdx, setRewindIdx] = useState(null); // null = newest
  const [rewindPointerX, setRewindPointerX] = useState(null);
  const [savingName, setSavingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [wheelLock, setWheelLock] = useState(false);
  const saveInputRef = useRef(null);
  const touchStartXRef = useRef(null);

  useEffect(() => {
    if (savingName) saveInputRef.current?.focus();
  }, [savingName]);

  const hasContinue = rewindHistory.length > 0;
  const canRewind = rewindHistory.length >= 2;
  const activeRewindIndex = rewindIdx !== null && rewindIdx < rewindHistory.length
    ? rewindIdx
    : Math.max(0, rewindHistory.length - 1);
  const shownSnapshot = hasContinue ? rewindHistory[activeRewindIndex] : null;
  const isEarlier = hasContinue && rewindIdx !== null && rewindIdx < rewindHistory.length - 1;

  // Determine layout pagination (spec 03 Feature 22):
  // Page 0: Continue (608) + Layout[0] (400 if any) + Save this layout (192)
  // Page 1: Layout[1] (400 if any) + Recently used (608) + Save this layout (192)
  // Extra layouts beyond index 1 get extra pages if present.
  const firstLayout = savedLayouts[0] || null;
  const secondLayout = savedLayouts[1] || null;
  const hasRecent = recentItems.length > 0;
  const hasPage2 = Boolean(secondLayout) || hasRecent;
  const totalPages = hasPage2 ? 2 + Math.max(0, Math.ceil((savedLayouts.length - 2) / 2)) : 1;
  const safePage = Math.max(0, Math.min(totalPages - 1, page));

  const formatNames = (panes = []) => panes.map((p) => platformsById[p.platformId]?.name || p.platformId).join(' + ');

  const handleSaveSubmit = () => {
    const clean = draftName.trim();
    if (!clean) {
      setSavingName(false);
      setDraftName('');
      return;
    }
    onSaveLayout?.(clean);
    setSavingName(false);
    setDraftName('');
  };

  const handleWheel = (e) => {
    if (!hasPage2 || wheelLock) return;
    const isHorizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey;
    if (!isHorizontal) return;
    const delta = e.shiftKey ? (e.deltaY || e.deltaX) : e.deltaX;
    if (Math.abs(delta) < 12) return;
    e.preventDefault();
    const next = Math.max(0, Math.min(totalPages - 1, safePage + (delta > 0 ? 1 : -1)));
    if (next !== safePage) {
      onChangePage?.(next);
      setWheelLock(true);
      setTimeout(() => setWheelLock(false), 320);
    }
  };

  const handleRewindMove = (e) => {
    if (!canRewind) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const idx = Math.min(rewindHistory.length - 1, Math.floor((x / rect.width) * rewindHistory.length));
    setRewindPointerX(x);
    setRewindIdx(idx);
  };

  const handleRewindLeave = () => {
    setRewindPointerX(null);
    setRewindIdx(null);
  };

  const handleRewindKeyDown = (e) => {
    if (!canRewind) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setRewindIdx((prev) => Math.max(0, (prev ?? rewindHistory.length - 1) - 1));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setRewindIdx((prev) => Math.min(rewindHistory.length - 1, (prev ?? rewindHistory.length - 1) + 1));
    }
  };

  const renderSavedLayoutCard = (layout) => (
    <div
      key={layout.id}
      className="dh-layout-card"
      data-testid="dh-saved-layout-card"
      onContextMenu={(e) => {
        e.preventDefault();
        onLayoutContextMenu?.(layout, { x: e.clientX, y: e.clientY });
      }}
    >
      <PanePreview panes={layout.panes} platformsById={platformsById} fetchedIcons={fetchedIcons} activeIndex={0} compact />
      <div className="dh-layout-footer">
        <div className="dh-layout-meta">
          <div className="dh-layout-name">{layout.name}</div>
          <div className="dh-layout-sub">{layout.panes.length} pane{layout.panes.length === 1 ? '' : 's'} · saved by you</div>
        </div>
        <button
          type="button"
          className="dh-layout-open-btn"
          onClick={() => onOpenLayout?.(layout)}
        >
          Open
        </button>
      </div>
    </div>
  );

  const renderSaveCard = () => (
    <div
      className={`dh-save-card${!canSaveLayout ? ' disabled' : ''}`}
      role={savingName ? undefined : 'button'}
      tabIndex={canSaveLayout && !savingName ? 0 : -1}
      aria-disabled={!canSaveLayout ? 'true' : undefined}
      data-testid="dh-save-layout-card"
      onClick={() => {
        if (!canSaveLayout || savingName) return;
        setDraftName('');
        setSavingName(true);
      }}
      onKeyDown={(e) => {
        if (!canSaveLayout || savingName) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setDraftName('');
          setSavingName(true);
        }
      }}
    >
      <span className="dh-save-circle" aria-hidden="true">
        <SpecIcon name="plus" size={18} />
      </span>
      {savingName ? (
        <input
          ref={saveInputRef}
          type="text"
          className="dh-save-inline-input"
          placeholder="Layout name"
          maxLength={40}
          value={draftName}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setDraftName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSaveSubmit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setSavingName(false);
              setDraftName('');
            }
          }}
          onBlur={handleSaveSubmit}
        />
      ) : (
        <div className="dh-save-title">Save this layout</div>
      )}
      <div className="dh-save-sub">Reopen your panes<br />in one click</div>
    </div>
  );

  const renderRecentCard = () => (
    <div className="dh-recent-card" data-testid="dh-recently-used-card">
      <div className="dh-recent-card-title">Recently used</div>
      <div className="dh-recent-rows">
        {recentItems.slice(0, 4).map((r) => {
          const plat = platformsById[r.platformId];
          if (!plat) return null;
          const host = cleanHost(plat);
          return (
            <button
              key={`${r.platformId}_${r.openedAt}`}
              type="button"
              className="dh-recent-row"
              onClick={() => onOpenRecent?.(plat, r.accountId)}
            >
              <PlatformLogo platform={plat} fetchedIconUrl={fetchedIcons[host] || null} tileSize={24} />
              <span className="dh-recent-row-name">{plat.name}</span>
              <span className="dh-recent-row-time">{formatRelativeShort(r.openedAt)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  // Page 0 clipped preview card at right edge
  const peekCard = safePage === 0 && hasPage2 ? (secondLayout || (hasRecent ? 'recent' : null)) : null;

  return (
    <div
      className="dh-top-row-viewport"
      style={{ width: `${colWidth}px` }}
      onWheel={handleWheel}
      onTouchStart={(e) => { touchStartXRef.current = e.touches[0]?.clientX ?? null; }}
      onTouchEnd={(e) => {
        if (touchStartXRef.current === null || !hasPage2) return;
        const dx = (e.changedTouches[0]?.clientX ?? touchStartXRef.current) - touchStartXRef.current;
        touchStartXRef.current = null;
        if (Math.abs(dx) > 40) {
          onChangePage?.(Math.max(0, Math.min(totalPages - 1, safePage + (dx < 0 ? 1 : -1))));
        }
      }}
    >
      <div
        className="dh-top-row-track"
        style={{
          transform: `translateX(${-safePage * (colWidth + 16)}px)`,
        }}
      >
        {/* PAGE 0 */}
        <div className="dh-top-row-page" style={{ width: `${colWidth}px` }}>
          <div
            className={`dh-continue-card${!hasContinue ? ' empty' : ''}`}
            data-testid="dh-continue-card"
            tabIndex={hasContinue ? 0 : -1}
            onKeyDown={handleRewindKeyDown}
            onClick={(e) => {
              if (!hasContinue || e.target.closest('.dh-rewind-zone')) return;
              onResumeArrangement?.(shownSnapshot);
            }}
          >
            {canRewind && rewindPointerX !== null && (
              <div
                className="dh-rewind-pill"
                style={{ left: `${12 + Math.max(44, Math.min(316, rewindPointerX))}px` }}
              >
                {formatRewindTime(shownSnapshot?.savedAt)}
              </div>
            )}

            <div
              className={`dh-continue-pic-wrap${canRewind ? ' rewindable' : ''}`}
              onPointerMove={handleRewindMove}
              onPointerLeave={handleRewindLeave}
              onClick={(e) => {
                if (!hasContinue) return;
                e.stopPropagation();
                onResumeArrangement?.(shownSnapshot);
              }}
            >
              <PanePreview
                panes={shownSnapshot?.panes || []}
                platformsById={platformsById}
                fetchedIcons={fetchedIcons}
                activeIndex={0}
              />
              {canRewind && rewindPointerX !== null && (
                <div className="dh-rewind-line" style={{ left: `${rewindPointerX}px` }} aria-hidden="true" />
              )}
            </div>

            <div className="dh-continue-copy">
              {hasContinue ? (
                <>
                  <div className="dh-continue-kicker">{isEarlier ? 'EARLIER' : 'CONTINUE'}</div>
                  <div className="dh-continue-title">{formatNames(shownSnapshot.panes)}</div>
                  <div className="dh-continue-detail">
                    {shownSnapshot.panes.length > 1 ? 'Side by side' : 'Single pane'} · {shownSnapshot.panes.length} tab{shownSnapshot.panes.length === 1 ? '' : 's'}
                  </div>
                  <div className="dh-continue-time">{isEarlier ? formatRewindTime(shownSnapshot.savedAt) : `Closed ${formatRelativeLong(shownSnapshot.savedAt)}`}</div>
                  {canRewind && (
                    <div
                      className="dh-rewind-zone"
                      onPointerMove={handleRewindMove}
                      onPointerLeave={handleRewindLeave}
                    >
                      <div className="dh-rewind-labels">
                        <span className="dh-rewind-label">Rewind</span>
                        <span className="dh-rewind-count">
                          {isEarlier ? `${activeRewindIndex + 1} of ${rewindHistory.length}` : `last ${rewindHistory.length}`}
                        </span>
                      </div>
                      <div className="dh-rewind-ticks">
                        {rewindHistory.map((rw, idx) => (
                          <button
                            key={rw.id || idx}
                            type="button"
                            className={`dh-rewind-tick${idx === activeRewindIndex ? ' active' : ''}`}
                            aria-label={`Rewind snapshot ${idx + 1} of ${rewindHistory.length}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setRewindIdx(idx);
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    className="dh-resume-btn"
                    data-testid="dh-resume-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onResumeArrangement?.(shownSnapshot);
                    }}
                  >
                    <span>{isEarlier ? 'Bring this back' : 'Resume'}</span>
                    <span className="dh-resume-key" aria-hidden="true">↵</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="dh-continue-title empty">Nothing to continue yet</div>
                  <div className="dh-continue-detail">Open a card and it will wait here.</div>
                </>
              )}
            </div>
          </div>

          {firstLayout && renderSavedLayoutCard(firstLayout)}
          {renderSaveCard()}
        </div>

        {/* PAGE 1 (and optional overflow layout pages) */}
        {hasPage2 && (
          <div className="dh-top-row-page" style={{ width: `${colWidth}px` }}>
            {secondLayout && renderSavedLayoutCard(secondLayout)}
            {hasRecent && renderRecentCard()}
            {renderSaveCard()}
          </div>
        )}

        {savedLayouts.length > 2 && Array.from({ length: Math.ceil((savedLayouts.length - 2) / 2) }).map((_, extraIdx) => {
          const slice = savedLayouts.slice(2 + extraIdx * 2, 4 + extraIdx * 2);
          return (
            <div key={`extra_${extraIdx}`} className="dh-top-row-page" style={{ width: `${colWidth}px` }}>
              {slice.map((lay) => renderSavedLayoutCard(lay))}
              {renderSaveCard()}
            </div>
          );
        })}
      </div>

      {/* Clipped peek of page 2 at R + 16 with white fade x 1448..1527 */}
      {peekCard && colWidth >= 1024 && (
        <button
          type="button"
          className="dh-top-row-peek"
          aria-label="Go to next top row page"
          onClick={() => onChangePage?.(1)}
        >
          <div className="dh-top-row-peek-inner" aria-hidden="true">
            {peekCard === 'recent' ? renderRecentCard() : renderSavedLayoutCard(peekCard)}
          </div>
          <span className="dh-top-row-peek-fade" aria-hidden="true" />
        </button>
      )}

      {/* Page dots */}
      {totalPages > 1 && (
        <div className="dh-top-row-dots" role="tablist" aria-label="Top row pages">
          {Array.from({ length: totalPages }).map((_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === safePage}
              aria-label={`Page ${i + 1}`}
              className={`dh-top-row-dot${i === safePage ? ' active' : ''}`}
              onClick={() => onChangePage?.(i)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
