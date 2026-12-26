// Page 5 MCP Servers management panel (06-mcp-servers-and-tool-picker.md).

import React, { useEffect, useMemo, useState } from 'react';
import Icon from './Icon.jsx';

const STATE_BADGE = {
  working: { label: 'Working', cls: 'good' },
  starting: { label: 'Starting...', cls: 'okay' },
  installing: { label: 'Installing...', cls: 'okay' },
  installed_off: { label: 'Installed (Off)', cls: 'okay' },
  failed: { label: 'Failed', cls: 'poor' },
  not_installed: { label: 'Not installed', cls: '' },
};

export default function McpServersSection({ onBanner }) {
  const [servers, setServers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [folderDrafts, setFolderDrafts] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const refresh = async () => {
    try {
      const res = await window.deskhub.ai.mcpList?.();
      if (res && res.ok) setServers(res.data?.servers || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
    const off = window.deskhub.events.onAiStream?.((ev) => {
      if (ev && ev.kind === 'mcpState') refresh();
    });
    return () => { if (typeof off === 'function') off(); };
  }, []);

  useEffect(() => {
    window.deskhub.overlay?.setOverlayActive?.(Boolean(confirmDelete));
    if (!confirmDelete) return undefined;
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
    if (!q) return servers;
    return servers.filter((s) => (
      s.name.toLowerCase().includes(q) ||
      s.package.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q)
    ));
  }, [servers, search]);

  const handlePickFolder = async (server) => {
    const res = await window.deskhub.ai.mcpPickFolder?.();
    if (!res || !res.ok || res.data?.canceled || !res.data?.paths?.length) return;
    const nextFolders = res.data.paths;
    setFolderDrafts((prev) => ({ ...prev, [server.id]: nextFolders }));
    if (server.installed) {
      setBusyId(server.id);
      const upd = await window.deskhub.ai.mcpSetFolders?.({ id: server.id, folders: nextFolders });
      setBusyId(null);
      if (upd && !upd.ok) onBanner?.(upd.error || 'Could not update folder.');
      refresh();
    }
  };

  const handleInstall = async (server) => {
    let folders = folderDrafts[server.id] || server.folders || [];
    if (server.requiresFolders && folders.length === 0) {
      const picked = await window.deskhub.ai.mcpPickFolder?.();
      if (!picked || !picked.ok || picked.data?.canceled || !picked.data?.paths?.length) {
        onBanner?.(`Pick a folder first so ${server.name} stays scoped safely.`);
        return;
      }
      folders = picked.data.paths;
      setFolderDrafts((prev) => ({ ...prev, [server.id]: folders }));
    }
    setBusyId(server.id);
    const res = await window.deskhub.ai.mcpInstall?.({ id: server.id, folders, enable: true });
    setBusyId(null);
    if (res && !res.ok) onBanner?.(res.error || `Could not start ${server.name}.`);
    refresh();
  };

  const handleToggle = async (server) => {
    setBusyId(server.id);
    const res = await window.deskhub.ai.mcpSetEnabled?.({ id: server.id, enabled: !server.enabled });
    setBusyId(null);
    if (res && !res.ok) onBanner?.(res.error || `Could not update ${server.name}.`);
    refresh();
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    const target = confirmDelete;
    setConfirmDelete(null);
    setBusyId(target.id);
    await window.deskhub.ai.mcpDelete?.(target.id);
    setBusyId(null);
    onBanner?.(`Removed ${target.name} from Desk Hub. Your folders on disk were not touched.`);
    refresh();
  };

  return (
    <div data-testid="page5-mcp-section" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <header className="mgmt-header">
        <div>
          <h1 className="mgmt-title">MCP servers</h1>
          <p className="mgmt-subtitle">Verified local &amp; public tools (pinned versions, zero login required).</p>
        </div>
      </header>

      <div className="mgmt-controls">
        <input
          type="search"
          className="mgmt-search"
          data-testid="page5-mcp-search"
          placeholder="Search MCP servers..."
          aria-label="Search MCP servers"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <p className="muted">Loading MCP servers...</p>
      ) : (
        <div className="mgmt-list" data-testid="page5-mcp-list">
          {filtered.map((s) => {
            const badge = STATE_BADGE[s.state] || STATE_BADGE.not_installed;
            const activeFolders = folderDrafts[s.id] || s.folders || [];
            const isExpanded = expandedId === s.id;
            return (
              <article key={s.id} className="mgmt-card" data-testid={`mcp-card-${s.id}`} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                  <div className="mgmt-card-left">
                    <div className="mgmt-monogram" aria-hidden="true">{s.name.slice(0, 2).toUpperCase()}</div>
                    <div className="mgmt-card-main">
                      <div className="mgmt-card-title-row">
                        <span className="mgmt-model-name">{s.name}</span>
                        <span className="mgmt-model-tag">{s.package}@{s.version}</span>
                        <span className={`mgmt-fit-badge ${badge.cls}`} data-testid={`mcp-state-${s.id}`}>{badge.label}</span>
                      </div>
                      <div className="mgmt-card-meta">
                        <span>Runtime: {s.runtime}</span>
                        <span>·</span>
                        <span>{s.licence}</span>
                        <span>·</span>
                        <button
                          type="button"
                          className="button"
                          style={{ height: 22, padding: '0 8px', fontSize: 11 }}
                          onClick={() => setExpandedId(isExpanded ? null : s.id)}
                        >
                          {(s.tools || []).length} tools {isExpanded ? '▾' : '▸'}
                        </button>
                      </div>
                      <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>{s.description}</p>
                      {!s.runtimeAvailable && (
                        <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--warning, #b70)' }}>{s.runtimeMessage}</p>
                      )}
                      {s.error && s.state === 'failed' && (
                        <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--danger, #c33)' }}>{s.error}</p>
                      )}
                      {s.requiresFolders && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            {activeFolders.length > 0 ? `Folder: ${activeFolders[0]}` : 'No folder picked yet'}
                          </span>
                          <button type="button" className="button" style={{ height: 24, padding: '0 8px', fontSize: 12 }} onClick={() => handlePickFolder(s)}>
                            Pick folder
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mgmt-card-actions" style={{ flexShrink: 0 }}>
                    {!s.installed ? (
                      <button
                        type="button"
                        className="button primary"
                        disabled={busyId === s.id || !s.runtimeAvailable}
                        onClick={() => handleInstall(s)}
                      >
                        {busyId === s.id ? 'Installing...' : 'Install'}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={`button${s.enabled ? ' primary' : ''}`}
                          disabled={busyId === s.id}
                          onClick={() => handleToggle(s)}
                        >
                          {busyId === s.id ? 'Working...' : s.enabled ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          className="button"
                          disabled={busyId === s.id}
                          onClick={() => setConfirmDelete(s)}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div style={{ paddingTop: 8, borderTop: '1px solid var(--border)', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {(s.tools || []).map((t) => (
                      <span
                        key={t.name}
                        className="mgmt-model-tag"
                        title={t.description || t.name}
                      >
                        {t.name}{t.safetyLevel === 'confirm' ? ' (asks approval)' : ''}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {confirmDelete && (
        <div className="scrim" role="presentation" onClick={() => setConfirmDelete(null)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label={`Delete ${confirmDelete.name}`} onClick={(e) => e.stopPropagation()} style={{ position: 'relative' }}>
            <button type="button" className="icon-button" style={{ position: 'absolute', top: 12, right: 12 }} aria-label="Close" onClick={() => setConfirmDelete(null)}>
              <Icon name="close" size={16} />
            </button>
            <h2 className="dialog-title">Remove {confirmDelete.name}?</h2>
            <p className="dialog-body">
              This stops the MCP server and removes its Desk Hub configuration. Your folders and files on disk are never deleted.
            </p>
            <div className="dialog-buttons">
              <button type="button" className="button" onClick={() => setConfirmDelete(null)}>Cancel</button>
              <button type="button" className="button danger" onClick={handleConfirmDelete}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
