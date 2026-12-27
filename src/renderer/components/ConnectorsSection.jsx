// Page 5 Connectors management panel (09-page5-connectors STEP 2).

import React, { useEffect, useMemo, useState } from 'react';
import Icon from './Icon.jsx';

const STATE_BADGE = {
  working: { label: 'Working', cls: 'good' },
  connecting: { label: 'Connecting...', cls: 'okay' },
  not_connected: { label: 'Not connected', cls: '' },
  not_set_up: { label: 'Not set up', cls: '' },
  expired: { label: 'Expired', cls: 'poor' },
  failed: { label: 'Failed', cls: 'poor' },
};

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'working', label: 'Working' },
  { id: 'not_connected', label: 'Not connected' },
  { id: 'not_set_up', label: 'Not set up' },
];

export default function ConnectorsSection({ onBanner }) {
  const [connectors, setConnectors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(null);

  const refresh = async () => {
    try {
      const res = await window.deskhub.ai.connectorsList?.();
      if (res && res.ok) setConnectors(res.data?.connectors || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
    const off = window.deskhub.events.onAiStream?.((ev) => {
      if (ev && ev.kind === 'connectorsState') refresh();
    });
    return () => { if (typeof off === 'function') off(); };
  }, []);

  useEffect(() => {
    const open = Boolean(confirmDisconnect);
    window.deskhub.overlay?.setOverlayActive?.(open);
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setConfirmDisconnect(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmDisconnect]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return connectors.filter((c) => {
      if (filter !== 'all' && c.state !== filter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
      );
    });
  }, [connectors, search, filter]);

  const handleConnect = async (c) => {
    setBusyId(c.id);
    const res = await window.deskhub.ai.connectorsConnect?.({ id: c.id });
    setBusyId(null);
    if (res && !res.ok) onBanner?.(res.error || `Could not connect ${c.name}.`);
    refresh();
  };

  const handleRetry = async (c) => {
    setBusyId(c.id);
    const res = await window.deskhub.ai.connectorsRetry?.(c.id);
    setBusyId(null);
    if (res && !res.ok) onBanner?.(res.error || `Could not verify ${c.name}.`);
    refresh();
  };

  const handleConfirmDisconnect = async () => {
    if (!confirmDisconnect) return;
    const target = confirmDisconnect;
    setConfirmDisconnect(null);
    setBusyId(target.id);
    await window.deskhub.ai.connectorsDisconnect?.(target.id);
    setBusyId(null);
    onBanner?.(`Disconnected ${target.name} and deleted its stored Desk Hub tokens.`);
    refresh();
  };

  return (
    <div data-testid="page5-connectors-section" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <header className="mgmt-header">
        <div>
          <h1 className="mgmt-title">Connectors</h1>
          <p className="mgmt-subtitle">Sign in with your own account (PKCE / Device Flow / local folder). Tokens are encrypted locally.</p>
        </div>
      </header>

      <div className="mgmt-controls">
        <input
          type="search"
          className="mgmt-search"
          data-testid="page5-connectors-search"
          placeholder="Search connectors..."
          aria-label="Search connectors"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="mgmt-chips" role="group" aria-label="Filter connectors">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`mgmt-chip${filter === f.id ? ' active' : ''}`}
              data-testid={`page5-connectors-filter-${f.id}`}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="muted">Loading connectors...</p>
      ) : filtered.length === 0 ? (
        <p className="muted">No connectors match this filter.</p>
      ) : (
        <div className="mgmt-list" data-testid="page5-connectors-list">
          {filtered.map((c) => {
            const badge = STATE_BADGE[c.state] || STATE_BADGE.not_connected;
            const hasSession = c.state === 'working' || c.state === 'expired' || Boolean(c.accountLabel || c.folderPath);
            return (
              <article
                key={c.id}
                className="mgmt-card"
                data-testid={`connector-card-${c.id}`}
                style={{ flexWrap: 'wrap', gap: 12 }}
              >
                <div className="mgmt-card-left">
                  <div className="mgmt-monogram" aria-hidden="true">{c.name.slice(0, 2).toUpperCase()}</div>
                  <div className="mgmt-card-main">
                    <div className="mgmt-card-title-row">
                      <span className="mgmt-model-name">{c.name}</span>
                      <span className="mgmt-model-tag">{c.category}</span>
                      <span className={`mgmt-fit-badge ${badge.cls}`} data-testid={`connector-state-${c.id}`}>{badge.label}</span>
                    </div>
                    <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>{c.description}</p>
                    {c.state === 'not_set_up' && (
                      <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                        Not set up yet — register a {c.provider} Client ID using docs/CONNECTOR-SETUP.md.
                      </p>
                    )}
                    {(c.accountLabel || c.folderPath) && (
                      <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                        Connected as: {c.accountLabel || c.folderPath}
                      </p>
                    )}
                    {c.unverifiedNote && c.state !== 'not_set_up' && (
                      <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>{c.unverifiedNote}</p>
                    )}
                    {(c.state === 'failed' || c.state === 'expired') && c.lastError && (
                      <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--danger, #c33)' }} data-testid={`connector-error-${c.id}`}>
                        {c.lastError}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mgmt-card-actions">
                  {c.state === 'not_set_up' ? (
                    <span className="muted" style={{ fontSize: 12 }}>Not set up</span>
                  ) : c.state === 'not_connected' ? (
                    <button
                      type="button"
                      className="button primary"
                      disabled={busyId === c.id}
                      data-testid={`connector-connect-${c.id}`}
                      onClick={() => handleConnect(c)}
                    >
                      {busyId === c.id ? 'Connecting...' : 'Connect'}
                    </button>
                  ) : c.state === 'expired' ? (
                    <>
                      <button
                        type="button"
                        className="button primary"
                        disabled={busyId === c.id}
                        data-testid={`connector-reconnect-${c.id}`}
                        onClick={() => handleConnect(c)}
                      >
                        Reconnect
                      </button>
                      <button
                        type="button"
                        className="button"
                        disabled={busyId === c.id}
                        data-testid={`connector-disconnect-${c.id}`}
                        onClick={() => setConfirmDisconnect(c)}
                      >
                        Disconnect
                      </button>
                    </>
                  ) : c.state === 'failed' ? (
                    <>
                      <button
                        type="button"
                        className="button primary"
                        disabled={busyId === c.id}
                        data-testid={`connector-retry-${c.id}`}
                        onClick={() => handleRetry(c)}
                      >
                        Retry
                      </button>
                      {hasSession && (
                        <button
                          type="button"
                          className="button"
                          disabled={busyId === c.id}
                          data-testid={`connector-disconnect-${c.id}`}
                          onClick={() => setConfirmDisconnect(c)}
                        >
                          Disconnect
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      className="button"
                      disabled={busyId === c.id}
                      data-testid={`connector-disconnect-${c.id}`}
                      onClick={() => setConfirmDisconnect(c)}
                    >
                      Disconnect
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {confirmDisconnect && (
        <div className="scrim" role="presentation" onClick={() => setConfirmDisconnect(null)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label={`Disconnect ${confirmDisconnect.name}`} onClick={(e) => e.stopPropagation()} style={{ position: 'relative' }}>
            <button type="button" className="icon-button" style={{ position: 'absolute', top: 12, right: 12 }} aria-label="Close" onClick={() => setConfirmDisconnect(null)}>
              <Icon name="close" size={16} />
            </button>
            <h2 className="dialog-title">Disconnect {confirmDisconnect.name}?</h2>
            <p className="dialog-body">
              This revokes Desk Hub access where supported, deletes its encrypted local tokens, and removes its tools from chat. Files in your account or folder stay untouched.
            </p>
            <div className="dialog-buttons">
              <button type="button" className="button" onClick={() => setConfirmDisconnect(null)}>Cancel</button>
              <button type="button" className="button danger" data-testid="connector-confirm-disconnect-btn" onClick={handleConfirmDisconnect}>
                Disconnect
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
