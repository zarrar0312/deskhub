// The grid/list of platform cards on Tool box (Home) + Recently Used carousel + Account Picker modal.

import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import {
  rankAndFilterTools,
  buildDemoQueries,
  loadSearchUseCounts,
  recordToolUse,
} from '../state/platform-search.js';
import PlatformCard from './PlatformCard.jsx';
import BrandIcon from './BrandIcon.jsx';
import SignInModal from './SignInModal.jsx';
import Icon from './Icon.jsx';

function matchesCategory(item, category, openSet) {
  if (category === 'all') return true;
  if (category === 'local') return item.kind === 'local';
  if (category === 'open') return openSet.has(item.id);
  const name = (item.name || '').toLowerCase();
  if (category === 'search') return name.includes('perplexity') || name.includes('grok') || name.includes('kimi');
  if (category === 'assistants') return item.kind !== 'local' && !name.includes('chess');
  return true;
}

export default function HomeGrid({
  category = 'all',
  layout = 'grid',
  searchQuery = '',
  onClearSearch = null,
  onSearchStats = null,
  openTopMatchRef = null,
}) {
  const { state, actions } = useApp();
  const [localTools, setLocalTools] = useState([]);
  const [pickedPlatform, setPickedPlatform] = useState(null);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [openingId, setOpeningId] = useState(null);
  const [pickError, setPickError] = useState('');
  const [carouselPage, setCarouselPage] = useState(0);
  const [useCounts, setUseCounts] = useState(() => loadSearchUseCounts());

  useEffect(() => {
    window.deskhub.ai?.localToolsList?.().then((res) => {
      if (res && res.ok && res.data?.entries) setLocalTools(res.data.entries);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    window.deskhub.overlay.setOverlayActive(Boolean(pickedPlatform) || chooserOpen);
    if (!pickedPlatform || chooserOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !openingId) setPickedPlatform(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pickedPlatform, chooserOpen, openingId]);

  const selectAndOpen = async (accountId) => {
    if (!pickedPlatform || openingId) return;
    const targetId = pickedPlatform.id;
    setOpeningId(accountId || 'guest');
    setPickError('');
    try {
      const res = await actions.openPlatform(targetId, accountId);
      if (res && res.ok) {
        setUseCounts(recordToolUse(targetId));
        setPickedPlatform(null);
        onClearSearch?.();
      } else {
        setPickError(
          res?.reason === 'missing-container' || res?.reason === 'unknown-account'
            ? "This account's sign-in was not saved. Sign in again."
            : 'Could not open this account. Please try again.',
        );
      }
    } finally {
      setOpeningId(null);
    }
  };

  const handleOpenAccount = async (account) => {
    setChooserOpen(false);
    if (pickedPlatform && account) {
      await selectAndOpen(account.id);
    }
  };

  const openSet = useMemo(() => new Set(state.open.map((o) => o.platformId)), [state.open]);

  const allItems = useMemo(() => {
    const web = state.platforms.map((p) => {
      const open = state.open.find((item) => item.platformId === p.id);
      const status = !open ? 'not-open' : open.state === 'sleeping' ? 'sleeping' : 'open';
      return { ...p, status, isLocal: false };
    });
    const local = localTools.map((tool) => ({
      ...tool,
      kind: 'local',
      startUrl: 'http://127.0.0.1:11501',
      domain: 'On this PC (127.0.0.1)',
      status: state.screen === 'local-ai' ? 'open' : 'not-open',
      isLocal: true,
    }));
    return [...web, ...local];
  }, [state.platforms, state.open, state.screen, localTools]);

  const q = searchQuery.trim();
  const categoryItems = useMemo(
    () => allItems.filter((item) => matchesCategory(item, category, openSet)),
    [allItems, category, openSet],
  );
  const filteredItems = useMemo(
    () => rankAndFilterTools(categoryItems, q, useCounts),
    [categoryItems, q, useCounts],
  );
  const demoQueries = useMemo(() => buildDemoQueries(allItems), [allItems]);

  // Recently used carousel (4 items per page)
  const recentSource = state.open.length > 0
    ? allItems.filter((i) => openSet.has(i.id)).concat(allItems.filter((i) => !openSet.has(i.id)))
    : allItems;
  const pageSize = 4;
  const totalPages = Math.max(1, Math.ceil(recentSource.length / pageSize));
  const safePage = carouselPage % totalPages;
  const recentSlice = recentSource.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const openItem = (item) => {
    if (item.isLocal) {
      setUseCounts(recordToolUse(item.id));
      onClearSearch?.();
      actions.openLocalAi({ aiMode: item.mode });
    } else {
      setPickError('');
      setPickedPlatform(item);
    }
  };

  useEffect(() => {
    if (typeof onSearchStats === 'function') {
      onSearchStats({
        matchCount: filteredItems.length,
        totalCount: categoryItems.length,
        demoQueries,
      });
    }
  }, [filteredItems.length, categoryItems.length, demoQueries, onSearchStats]);

  useEffect(() => {
    if (!openTopMatchRef) return;
    openTopMatchRef.current = () => {
      if (filteredItems.length > 0) openItem(filteredItems[0]);
    };
  });

  return (
    <>
      {recentSlice.length > 0 && category === 'all' && !q && (
        <section className="recent-section" aria-label="Recently used">
          <div className="recent-label-row">
            <span className="recent-label">Recently used</span>
          </div>
          <div className="recent-carousel-row">
            <button
              type="button"
              className="carousel-arrow"
              aria-label="Previous recent platforms"
              onClick={() => setCarouselPage((p) => (p - 1 + totalPages) % totalPages)}
            >
              <Icon name="chevron-left" size={14} />
            </button>
            <div className="recent-track">
              {recentSlice.map((item) => (
                <button
                  key={`recent-${item.id}`}
                  type="button"
                  className="recent-mini-card"
                  onClick={() => openItem(item)}
                >
                  <BrandIcon platform={item} size="sm" />
                  <div className="card-titles">
                    <span className="card-name">{item.name}</span>
                    <span className="card-host">
                      {item.isLocal ? 'On this PC' : new URL(item.startUrl).hostname.replace(/^www\./, '')}
                    </span>
                  </div>
                </button>
              ))}
            </div>
            <button
              type="button"
              className="carousel-arrow"
              aria-label="Next recent platforms"
              onClick={() => setCarouselPage((p) => (p + 1) % totalPages)}
            >
              <Icon name="chevron-right" size={14} />
            </button>
          </div>
          {totalPages > 1 && (
            <div className="carousel-dots" aria-hidden="true">
              {Array.from({ length: totalPages }).map((_, idx) => (
                <span key={idx} className={`carousel-dot${idx === safePage ? ' active' : ''}`} />
              ))}
            </div>
          )}
        </section>
      )}

      {filteredItems.length === 0 ? (
        <div className="home-search-empty" data-testid="toolbox-search-empty">
          <p className="home-search-empty-title">No tools match &ldquo;{q}&rdquo;</p>
          <p className="home-search-empty-sub">Try a tool name, domain, or status like &ldquo;local&rdquo; or &ldquo;open&rdquo;.</p>
          {typeof onClearSearch === 'function' && (
            <button type="button" className="filter-pill" onClick={onClearSearch}>
              Clear search
            </button>
          )}
        </div>
      ) : (
        <div className={`platform-grid${layout === 'list' ? ' list-mode' : ''}`} data-testid="toolbox-platform-grid">
          {filteredItems.map((item, idx) => (
            <PlatformCard
              key={item.id}
              platform={item}
              status={item.status}
              layout={layout}
              isTopMatch={Boolean(q) && idx === 0}
              onOpen={() => openItem(item)}
            />
          ))}
        </div>
      )}

      {pickedPlatform && (
        <div className="scrim" role="presentation" onClick={() => { if (!openingId) setPickedPlatform(null); }}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label="Choose account" onClick={(e) => e.stopPropagation()} style={{ position: 'relative', width: '36%', minWidth: 320, maxWidth: 460 }}>
            <button type="button" className="icon-button" style={{ position: 'absolute', top: 12, right: 12 }} aria-label="Close" disabled={Boolean(openingId)} onClick={() => setPickedPlatform(null)}>
              <Icon name="close" size={16} />
            </button>
            <h2 className="dialog-title">Open {pickedPlatform.name}</h2>
            <p className="muted" style={{ marginTop: 0, marginBottom: 12 }}>Choose an account or continue as Guest.</p>
            {pickError && <p className="problem" role="alert" style={{ marginTop: 0, marginBottom: 10 }}>{pickError}</p>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {state.profiles.map((account) => (
                <button
                  type="button"
                  key={account.id}
                  className="button"
                  disabled={Boolean(openingId)}
                  style={{ height: 52, padding: '6px 12px', textAlign: 'left', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-start', width: '100%' }}
                  onClick={() => selectAndOpen(account.id)}
                >
                  <span style={{ fontWeight: 600 }}>
                    {openingId === account.id ? `Opening ${account.displayName}...` : account.displayName}
                  </span>
                  <span className="muted" style={{ fontSize: 12, width: '100%', overflowX: 'auto', whiteSpace: 'nowrap' }}>{account.email}</span>
                </button>
              ))}
              <button
                type="button"
                className="button"
                disabled={Boolean(openingId)}
                style={{ height: 40, textAlign: 'left', padding: '0 12px', width: '100%' }}
                onClick={() => selectAndOpen(null)}
              >
                {openingId === 'guest' ? 'Opening Guest...' : 'Continue as Guest'}
              </button>
              <button type="button" className="button primary" style={{ height: 40, width: '100%' }} onClick={() => { actions.clearAuthError(); setChooserOpen(true); }}>
                Add account (Sign in with Google)
              </button>
            </div>
          </div>
        </div>
      )}
      <SignInModal
        open={chooserOpen}
        onClose={() => { actions.clearAuthError(); setChooserOpen(false); }}
        onSuccess={handleOpenAccount}
      />
    </>
  );
}
