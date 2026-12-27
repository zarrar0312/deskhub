// Page 5 Plugins management panel (08-page5-plugins STEP 2).

import React, { useEffect, useMemo, useState } from 'react';
import Icon from './Icon.jsx';

const STATE_BADGE = {
  working: { label: 'Working', cls: 'good' },
  'installed-on': { label: 'Installed (On)', cls: 'okay' },
  'installed-off': { label: 'Installed (Off)', cls: 'okay' },
  failed: { label: 'Failed', cls: 'poor' },
  not_installed: { label: 'Available', cls: '' },
};

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'installed', label: 'Installed' },
  { id: 'available', label: 'Available' },
  { id: 'model-tool', label: 'Model tools' },
];

export default function PluginsSection({ onBanner }) {
  const [plugins, setPlugins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null); // { plugin, requireCancel }

  const refresh = async () => {
    try {
      const res = await window.deskhub.ai.pluginsList?.();
      if (res && res.ok) setPlugins(res.data?.plugins || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
    const off = window.deskhub.events.onAiStream?.((ev) => {
      if (ev && ev.kind === 'pluginsState') refresh();
    });
    return () => { if (typeof off === 'function') off(); };
  }, []);

  useEffect(() => {
    const open = Boolean(confirmDelete);
    window.deskhub.overlay?.setOverlayActive?.(open);
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setConfirmDelete(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmDelete]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plugins.filter((p) => {
      if (filter === 'installed' && !p.installed) return false;
      if (filter === 'available' && p.installed) return false;
      if (filter === 'model-tool' && p.type !== 'model-tool') return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        (p.library || '').toLowerCase().includes(q)
      );
    });
  }, [plugins, search, filter]);

  const handleAdd = async (p) => {
    setBusyId(p.id);
    const res = await window.deskhub.ai.pluginsAdd?.(p.id);
    setBusyId(null);
    if (res && !res.ok) onBanner?.(res.error || `Could not start ${p.name}.`);
    refresh();
  };

  const handleToggle = async (p) => {
    setBusyId(p.id);
    const res = await window.deskhub.ai.pluginsSetEnabled?.({ id: p.id, enabled: !p.enabled });
    setBusyId(null);
    if (res && !res.ok) onBanner?.(res.error || `Could not update ${p.name}.`);
    refresh();
  };

  const handleRetry = async (p) => {
    setBusyId(p.id);
    const res = await window.deskhub.ai.pluginsRetry?.(p.id);
    setBusyId(null);
    if (res && !res.ok) onBanner?.(res.error || `Self-test for ${p.name} failed.`);
    refresh();
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete?.plugin) return;
    const { plugin, requireCancel } = confirmDelete;
    setBusyId(plugin.id);
    const res = await window.deskhub.ai.pluginsDelete?.({
      id: plugin.id,
      cancelActive: Boolean(requireCancel),
    });
    setBusyId(null);
    if (res && !res.ok && res.inUse) {
      setConfirmDelete({ plugin, requireCancel: true });
      return;
    }
    setConfirmDelete(null);
    if (res && !res.ok) {
      onBanner?.(res.error || `Could not delete ${plugin.name}.`);
    } else {
      onBanner?.(`Removed ${plugin.name}. Files you created stay on disk.`);
    }
    refresh();
  };

  return (
    <div data-testid="page5-plugins-section" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <header className="mgmt-header">
        <div>
          <h1 className="mgmt-title">Plugins</h1>
          <p className="mgmt-subtitle">Built-in offline document &amp; productivity plugins (no stranger downloads).</p>
        </div>
      </header>

      <div className="mgmt-controls">
        <input
          type="search"
          className="mgmt-search"
          data-testid="page5-plugins-search"
          placeholder="Search plugins..."
          aria-label="Search plugins"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="mgmt-chips" role="group" aria-label="Filter plugins">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`mgmt-chip${filter === f.id ? ' active' : ''}`}
              data-testid={`page5-plugins-filter-${f.id}`}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="muted">Loading built-in plugins...</p>
      ) : filtered.length === 0 ? (
        <p className="muted">No plugins match this filter.</p>
      ) : (
        <div className="mgmt-list" data-testid="page5-plugins-list">
          {filtered.map((p) => {
            const badge = STATE_BADGE[p.state] || STATE_BADGE.not_installed;
            return (
              <article
                key={p.id}
                className="mgmt-card"
                data-testid={`plugin-card-${p.id}`}
                style={{ flexWrap: 'wrap', gap: 12 }}
              >
                <div className="mgmt-card-left">
                  <div className="mgmt-monogram" aria-hidden="true">{p.order || p.name.slice(0, 2).toUpperCase()}</div>
                  <div className="mgmt-card-main">
                    <div className="mgmt-card-title-row">
                      <span className="mgmt-model-name">{p.name}</span>
                      <span className="mgmt-model-tag">{p.type === 'model-tool' ? 'Model tool' : p.type === 'screen-model' ? 'Screen + local AI' : 'Screen tool'}</span>
                      <span className={`mgmt-fit-badge ${badge.cls}`} data-testid={`plugin-state-${p.id}`}>{badge.label}</span>
                    </div>
                    <div className="mgmt-card-meta">
                      <span>{p.library}</span>
                      <span>·</span>
                      <span>{p.licence}</span>
                      <span>·</span>
                      <span>v{p.version}</span>
                    </div>
                    <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>{p.description}</p>
                    {p.state === 'failed' && p.lastError && (
                      <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--danger, #c33)' }} data-testid={`plugin-error-${p.id}`}>
                        {p.lastError}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mgmt-card-actions">
                  {!p.installed ? (
                    <button
                      type="button"
                      className="button primary"
                      disabled={busyId === p.id}
                      data-testid={`plugin-add-${p.id}`}
                      onClick={() => handleAdd(p)}
                    >
                      {busyId === p.id ? 'Checking...' : 'Add'}
                    </button>
                  ) : (
                    <>
                      {p.state === 'failed' && (
                        <button
                          type="button"
                          className="button primary"
                          disabled={busyId === p.id}
                          data-testid={`plugin-retry-${p.id}`}
                          onClick={() => handleRetry(p)}
                        >
                          Retry
                        </button>
                      )}
                      <button
                        type="button"
                        className={`button${p.enabled && p.state !== 'failed' ? ' primary' : ''}`}
                        disabled={busyId === p.id}
                        data-testid={`plugin-toggle-${p.id}`}
                        onClick={() => handleToggle(p)}
                      >
                        {p.enabled ? 'Turn Off' : 'Turn On'}
                      </button>
                      <button
                        type="button"
                        className="button"
                        disabled={busyId === p.id}
                        data-testid={`plugin-delete-${p.id}`}
                        onClick={() => setConfirmDelete({ plugin: p, requireCancel: Boolean(p.inUse) })}
                      >
                        Delete
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {confirmDelete?.plugin && (
        <div className="scrim" role="presentation" onClick={() => setConfirmDelete(null)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label={`Delete ${confirmDelete.plugin.name}`} onClick={(e) => e.stopPropagation()} style={{ position: 'relative' }}>
            <button type="button" className="icon-button" style={{ position: 'absolute', top: 12, right: 12 }} aria-label="Close" onClick={() => setConfirmDelete(null)}>
              <Icon name="close" size={16} />
            </button>
            <h2 className="dialog-title">
              {confirmDelete.requireCancel ? `Stop active work and remove ${confirmDelete.plugin.name}?` : `Remove ${confirmDelete.plugin.name}?`}
            </h2>
            <p className="dialog-body">
              {confirmDelete.requireCancel
                ? `${confirmDelete.plugin.name} is currently running a task. Removing it cancels the running task, removes its model tool and settings, and returns it to Available.`
                : `This removes ${confirmDelete.plugin.name}'s model tool and resets its plugin settings, returning it to Available. Any files you created stay safe on disk.`}
            </p>
            <div className="dialog-buttons">
              <button type="button" className="button" onClick={() => setConfirmDelete(null)}>Keep</button>
              <button type="button" className="button danger" data-testid="plugin-confirm-delete-btn" onClick={handleConfirmDelete}>
                {confirmDelete.requireCancel ? 'Cancel work & Delete' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
