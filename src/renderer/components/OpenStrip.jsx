// Top bar (03.4.1, 08.4.2, B-08): no global tab strip.
// Shows Undo/Redo and active domain + padlock on the left; Horizontal Split,
// Vertical Split, and Reload on the right.

import React from 'react';
import { useApp } from '../state/AppContext.jsx';
import HostBadge from './HostBadge.jsx';
import Icon from './Icon.jsx';

export default function OpenStrip() {
  const { state, actions } = useApp();
  const activeItem = state.open.find((item) => item.platformId === state.activeId);
  const loading = state.screen === 'platform' && activeItem && activeItem.state === 'loading';
  const activeAccount = activeItem && activeItem.profileId
    ? state.profiles.find((p) => p.id === activeItem.profileId)
    : null;
  const accountLabel = activeAccount ? activeAccount.displayName : 'Guest';

  return (
    <header className="strip">
      <div className="strip-pills">
        {state.screen === 'platform' && (
          <>
            <button type="button" className="icon-button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={state.undoStack.length === 0} onClick={() => actions.undo()}>
              <Icon name="undo" size={16} />
            </button>
            <button type="button" className="icon-button" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={state.redoStack.length === 0} onClick={() => actions.redo()}>
              <Icon name="redo" size={16} />
            </button>
          </>
        )}
        {state.screen === 'platform' && activeItem && <HostBadge item={activeItem} />}
        {state.screen === 'platform' && activeItem && (
          <span
            className="pill"
            data-testid="active-account-badge"
            title={activeAccount ? `Signed-in container: ${activeAccount.displayName} (${activeAccount.email})` : 'Temporary Guest container (cleared on close)'}
            style={{ fontSize: 12, padding: '2px 8px', opacity: 0.9 }}
          >
            {accountLabel}
          </span>
        )}
      </div>
      <div className="host-badge">
        {state.screen === 'platform' && (
          <>
            <button type="button" className="icon-button" aria-label="Split horizontal" title="Split horizontally" onClick={() => actions.splitPane('horizontal')}>
              <Icon name="split" size={16} />
            </button>
            <button type="button" className="icon-button" aria-label="Split vertical" title="Split vertically" onClick={() => actions.splitPane('vertical')}>
              <Icon name="split-vertical" size={16} />
            </button>
          </>
        )}
        <button
          type="button"
          className="icon-button"
          aria-label="Reload"
          onClick={() => {
            actions.resetSplitWidths();
            if (state.screen === 'platform' && activeItem) actions.reloadPlatform(activeItem.platformId);
            else if (state.screen !== 'platform') window.location.reload();
          }}
        >
          <Icon name="reload" size={16} />
        </button>
      </div>
      {loading && <div className="loading-line" role="progressbar" aria-label="Loading" />}
    </header>
  );
}
