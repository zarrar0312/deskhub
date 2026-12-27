// Top bar: Global search pill + theme/profile controls on shell screens; Undo/Redo/Host/Split on Platform screen.

import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import HostBadge from './HostBadge.jsx';
import Icon from './Icon.jsx';

export default function OpenStrip() {
  const { state, actions } = useApp();
  const [searchText, setSearchText] = useState('');
  const searchRef = useRef(null);

  const activeItem = state.open.find((item) => item.platformId === state.activeId);
  const loading = state.screen === 'platform' && activeItem && activeItem.state === 'loading';
  const activeAccount = activeItem && activeItem.profileId
    ? state.profiles.find((p) => p.id === activeItem.profileId)
    : null;
  const accountLabel = activeAccount ? activeAccount.displayName : 'Guest';
  const primaryProfile = state.profiles?.[0];
  const profileInitial = (primaryProfile?.displayName?.[0] || 'M').toUpperCase();

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (state.screen !== 'home') actions.goHome();
        setTimeout(() => searchRef.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state.screen, actions]);

  const handleSearchChange = (value) => {
    setSearchText(value);
    window.dispatchEvent(new CustomEvent('deskhub:home-search', { detail: value }));
  };

  const toggleQuickTheme = () => {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    if (actions.saveSettings && state.settings) {
      actions.saveSettings({
        ...state.settings,
        appearance: { ...state.settings.appearance, theme: next },
      });
    }
  };

  return (
    <header className="strip">
      <div className="strip-pills">
        {state.screen === 'platform' ? (
          <>
            <button type="button" className="icon-button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={state.undoStack.length === 0} onClick={() => actions.undo()}>
              <Icon name="undo" size={16} />
            </button>
            <button type="button" className="icon-button" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={state.redoStack.length === 0} onClick={() => actions.redo()}>
              <Icon name="redo" size={16} />
            </button>
            {activeItem && <HostBadge item={activeItem} />}
            {activeItem && (
              <span
                className="pill"
                data-testid="active-account-badge"
                title={activeAccount ? `Signed-in container: ${activeAccount.displayName} (${activeAccount.email})` : 'Temporary Guest container (cleared on close)'}
                style={{ fontSize: 12, padding: '2px 8px', opacity: 0.9 }}
              >
                {accountLabel}
              </span>
            )}
          </>
        ) : (
          <div className="strip-search">
            <Icon name="search" size={15} />
            <input
              ref={searchRef}
              type="text"
              className="strip-search-input"
              placeholder="Search tools, models, or platforms..."
              aria-label="Search tools, models, or platforms"
              value={searchText}
              onChange={(e) => handleSearchChange(e.target.value)}
            />
            <span className="kbd-chip">Ctrl + K</span>
          </div>
        )}
      </div>
      <div className="host-badge">
        {state.screen === 'platform' ? (
          <>
            <button type="button" className="icon-button" aria-label="Split horizontal" title="Split horizontally" onClick={() => actions.splitPane('horizontal')}>
              <Icon name="split" size={16} />
            </button>
            <button type="button" className="icon-button" aria-label="Split vertical" title="Split vertically" onClick={() => actions.splitPane('vertical')}>
              <Icon name="split-vertical" size={16} />
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label="Reload"
              onClick={() => {
                actions.resetSplitWidths();
                if (activeItem) actions.reloadPlatform(activeItem.platformId);
              }}
            >
              <Icon name="reload" size={16} />
            </button>
          </>
        ) : (
          <>
            <button type="button" className="strip-icon-pill" aria-label="Toggle theme" title="Switch Light / Dark theme" onClick={toggleQuickTheme}>
              <Icon name="sun" size={15} />
            </button>
            <button
              type="button"
              className="strip-icon-pill"
              aria-label="Reload"
              title="Reload"
              onClick={() => {
                actions.resetSplitWidths();
                window.location.reload();
              }}
            >
              <Icon name="reload" size={15} />
            </button>
            <button
              type="button"
              className="strip-profile-pill"
              aria-label="Account settings"
              onClick={() => actions.openSettings('accounts')}
            >
              <span className="avatar small">{profileInitial}</span>
              {primaryProfile && <span>{primaryProfile.displayName.split(' ')[0]}</span>}
            </button>
          </>
        )}
      </div>
      {loading && <div className="loading-line" role="progressbar" aria-label="Loading" />}
    </header>
  );
}
