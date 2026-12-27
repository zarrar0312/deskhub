// Page 5 Management Screen: Models (active), plus MCP servers, Skills, Plugins, Connectors disabled "Later" (04-page5-ai-models.md).

import React, { useEffect, useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import McpServersSection from './McpServersSection.jsx';
import SkillsSection from './SkillsSection.jsx';
import PluginsSection from './PluginsSection.jsx';
import ConnectorsSection from './ConnectorsSection.jsx';

const SECTIONS = [
  { id: 'models', label: 'Models', enabled: true },
  { id: 'mcp', label: 'MCP servers', enabled: true },
  { id: 'skills', label: 'Skills', enabled: true },
  { id: 'plugins', label: 'Plugins', enabled: true },
  { id: 'connectors', label: 'Connectors', enabled: true },
];

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'downloaded', label: 'Downloaded' },
  { id: 'coding', label: 'Coding' },
  { id: 'reasoning', label: 'Reasoning' },
  { id: 'tools', label: 'Tools' },
  { id: 'vision', label: 'Vision' },
];

export default function ManagementPage() {
  const [activeSection, setActiveSection] = useState('models');
  const [pageState, setPageState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [confirmDownload, setConfirmDownload] = useState(null);
  const [poorConfirmed, setPoorConfirmed] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(null);
  const [menuOpenTag, setMenuOpenTag] = useState(null);
  const [bannerMsg, setBannerMsg] = useState('');

  const refreshState = async () => {
    try {
      const res = await window.deskhub.ai.page5State?.();
      if (res && res.ok) setPageState(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshState();
    const off = window.deskhub.events.onAiStream?.((ev) => {
      if (!ev || ev.kind !== 'page5Pull') return;
      const st = ev.state;
      setPageState((prev) => {
        if (!prev || !Array.isArray(prev.models)) return prev;
        return {
          ...prev,
          models: prev.models.map((m) => (
            m.ollamaTag === ev.tag
              ? { ...m, downloaded: st?.status === 'installed' ? true : m.downloaded, download: st }
              : m
          )),
        };
      });
      if (!st || st.status === 'installed' || st.status === 'failed' || st.status === 'cancelled') {
        refreshState();
      }
    });
    return () => { if (typeof off === 'function') off(); };
  }, []);

  useEffect(() => {
    const anyModal = Boolean(confirmDownload) || Boolean(confirmRemove);
    window.deskhub.overlay.setOverlayActive(anyModal);
    if (!anyModal) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (confirmRemove) setConfirmRemove(null);
        else if (confirmDownload) setConfirmDownload(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmDownload, confirmRemove]);

  useEffect(() => {
    if (!menuOpenTag) return undefined;
    const closeMenu = () => setMenuOpenTag(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, [menuOpenTag]);

  const models = pageState?.models || [];
  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return models.filter((m) => {
      if (filter === 'downloaded' && !m.downloaded) return false;
      if (['coding', 'reasoning', 'tools', 'vision'].includes(filter) && !(m.capabilities || []).includes(filter)) {
        return false;
      }
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.ollamaTag.toLowerCase().includes(q) ||
        m.maker.toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q)
      );
    });
  }, [models, search, filter]);

  const hw = pageState?.hardware;
  const hwSummary = hw
    ? [
        `Your PC: ${hw.totalRamGb} GB RAM`,
        hw.dedicatedVramGb > 0
          ? `${hw.gpuName || 'GPU'} (${hw.dedicatedVramGb} GB VRAM)`
          : 'Integrated graphics',
        pageState?.freeDiskGB !== null && pageState?.freeDiskGB !== undefined
          ? `${pageState.freeDiskGB} GB free disk`
          : null,
      ].filter(Boolean).join(' · ')
    : 'Checking local hardware...';

  const openDownloadConfirm = (m) => {
    setPoorConfirmed(false);
    setBannerMsg('');
    setConfirmDownload(m);
  };

  const handleStartDownload = async () => {
    if (!confirmDownload) return;
    const target = confirmDownload;
    setConfirmDownload(null);
    const res = await window.deskhub.ai.page5Download(target.ollamaTag);
    if (!res || !res.ok) {
      setBannerMsg(res?.error || 'Could not start model download.');
    }
    refreshState();
  };

  const handleConfirmRemove = async () => {
    if (!confirmRemove) return;
    const target = confirmRemove;
    setConfirmRemove(null);
    const res = await window.deskhub.ai.page5Remove(target.ollamaTag);
    if (!res || !res.ok) {
      setBannerMsg(res?.error || 'Could not remove model cleanly.');
    } else if (res.data?.freeDiskGB !== null && res.data?.freeDiskGB !== undefined) {
      setBannerMsg(`Removed ${target.name}. ${res.data.freeDiskGB} GB free on disk.`);
    }
    refreshState();
  };

  const hasEnoughSpaceFor = (m) => {
    if (!m || pageState?.freeDiskBytes === null || pageState?.freeDiskBytes === undefined) return true;
    const headroom = 5 * 1024 * 1024 * 1024;
    return pageState.freeDiskBytes >= (m.sizeBytes + headroom);
  };

  return (
    <div className="mgmt-page" data-testid="page5-management">
      <aside className="mgmt-nav" aria-label="AI extensions navigation">
        <div className="mgmt-nav-heading">Manage AI</div>
        {SECTIONS.map((sec) => (
          <button
            key={sec.id}
            type="button"
            disabled={!sec.enabled}
            className={`mgmt-nav-btn${activeSection === sec.id ? ' active' : ''}`}
            data-testid={`page5-tab-${sec.id}`}
            onClick={() => { if (sec.enabled) { setBannerMsg(''); setActiveSection(sec.id); } }}
          >
            <span>{sec.label}</span>
            {!sec.enabled && <span className="mgmt-later-badge">Later</span>}
          </button>
        ))}
      </aside>

      <section className="mgmt-content" aria-label="AI Management catalog">
        {bannerMsg && (
          <div role="alert" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', fontSize: 13 }}>
            <span>{bannerMsg}</span>
            <button type="button" className="icon-button" aria-label="Dismiss" onClick={() => setBannerMsg('')}>
              <Icon name="close" size={14} />
            </button>
          </div>
        )}

        {activeSection === 'mcp' ? (
          <McpServersSection onBanner={setBannerMsg} />
        ) : activeSection === 'skills' ? (
          <SkillsSection onBanner={setBannerMsg} />
        ) : activeSection === 'plugins' ? (
          <PluginsSection onBanner={setBannerMsg} />
        ) : activeSection === 'connectors' ? (
          <ConnectorsSection onBanner={setBannerMsg} />
        ) : (
          <>
            <header className="mgmt-header">
              <div>
                <h1 className="mgmt-title">AI Models</h1>
                <p className="mgmt-subtitle" data-testid="page5-hw-summary">{hwSummary}</p>
              </div>
            </header>

        <div className="mgmt-controls">
          <input
            type="search"
            className="mgmt-search"
            data-testid="page5-search"
            placeholder="Search models..."
            aria-label="Search models"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="mgmt-chips" role="group" aria-label="Filter models">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`mgmt-chip${filter === f.id ? ' active' : ''}`}
                data-testid={`page5-filter-${f.id}`}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="muted">Loading model catalog...</p>
        ) : filteredModels.length === 0 ? (
          <p className="muted">No models match this filter.</p>
        ) : (
          <div className="mgmt-list" data-testid="page5-model-list">
            {filteredModels.map((m) => {
              const dl = m.download;
              const isBusy = dl && (dl.status === 'downloading' || dl.status === 'queued' || dl.status === 'verifying');
              const isFailed = dl && dl.status === 'failed';
              const isCancelled = dl && dl.status === 'cancelled';
              return (
                <article key={m.ollamaTag} className="mgmt-card" data-testid={`page5-card-${m.ollamaTag}`}>
                  <div className="mgmt-card-left">
                    <div className="mgmt-monogram" aria-hidden="true">{m.monogram}</div>
                    <div className="mgmt-card-main">
                      <div className="mgmt-card-title-row">
                        <span className="mgmt-model-name">{m.name}</span>
                        <span className="mgmt-model-tag">{m.ollamaTag}</span>
                        <span className={`mgmt-fit-badge ${m.fit.tier}`} title={m.fit.detail}>
                          {m.fit.label}
                        </span>
                      </div>
                      <div className="mgmt-card-meta">
                        <span>{m.params}</span>
                        <span>·</span>
                        <span>{m.sizeGB.toFixed(1)} GB</span>
                        <span>·</span>
                        <span>{m.licence}</span>
                        <span>·</span>
                        <span>{m.fit.detail}</span>
                      </div>
                      <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>{m.summary}</p>
                      {m.needsNewerEngine && (
                        <span style={{ fontSize: 12, color: 'var(--warning, #b70)' }}>
                          Needs Ollama {m.minOllama} or newer.
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mgmt-card-actions">
                    {isBusy ? (
                      <div className="mgmt-progress-wrap">
                        <div className="mgmt-progress-bar" aria-label="Download progress">
                          <div className="mgmt-progress-fill" style={{ width: `${dl.status === 'queued' ? 5 : dl.status === 'verifying' ? 100 : (dl.percent || 0)}%` }} />
                        </div>
                        <span style={{ fontSize: 12, minWidth: 96 }} data-testid={`page5-progress-${m.ollamaTag}`}>
                          {dl.status === 'queued'
                            ? 'Queued'
                            : dl.status === 'verifying'
                              ? 'Verifying...'
                              : Number(dl.totalGB || m.sizeGB || 0) <= 0
                                ? 'Preparing...'
                                : `${dl.completedGB || '0.00'} / ${dl.totalGB || m.sizeGB.toFixed(2)} GB · ${Math.min(99, dl.percent || 0)}%`}
                        </span>
                        <button
                          type="button"
                          className="button"
                          onClick={() => window.deskhub.ai.page5CancelDownload(m.ollamaTag).then(refreshState)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : isFailed ? (
                      <>
                        <span
                          className="muted"
                          style={{ fontSize: 12, maxWidth: 220 }}
                          title={dl.error || ''}
                          data-testid={`page5-status-${m.ollamaTag}`}
                        >
                          {dl.stalled ? 'Stalled' : (dl.error || "Couldn't finish")}
                        </span>
                        <button type="button" className="button primary" onClick={() => openDownloadConfirm(m)}>
                          Retry
                        </button>
                        <button
                          type="button"
                          className="button"
                          onClick={() => window.deskhub.ai.page5CancelDownload(m.ollamaTag).then(refreshState)}
                        >
                          Cancel
                        </button>
                      </>
                    ) : isCancelled ? (
                      <>
                        <span className="muted" style={{ fontSize: 12 }} data-testid={`page5-status-${m.ollamaTag}`}>
                          Cancelled
                        </span>
                        <button type="button" className="button primary" onClick={() => openDownloadConfirm(m)}>
                          Download
                        </button>
                      </>
                    ) : m.downloaded ? (
                      <>
                        <span className="mgmt-fit-badge good">Downloaded</span>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={`More actions for ${m.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setMenuOpenTag(menuOpenTag === m.ollamaTag ? null : m.ollamaTag);
                          }}
                        >
                          ⋯
                        </button>
                        {menuOpenTag === m.ollamaTag && (
                          <div className="mgmt-overflow-menu" role="menu">
                            <button
                              type="button"
                              role="menuitem"
                              className="menu-item"
                              style={{ width: '100%', textAlign: 'left' }}
                              onClick={() => {
                                setMenuOpenTag(null);
                                setConfirmRemove(m);
                              }}
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <button type="button" className="button primary" onClick={() => openDownloadConfirm(m)}>
                        Download
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
          </>
        )}
      </section>

      {confirmDownload && (
        <div className="scrim" role="presentation" onClick={() => setConfirmDownload(null)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label={`Download ${confirmDownload.name}`} onClick={(e) => e.stopPropagation()} style={{ position: 'relative' }}>
            <button type="button" className="icon-button" style={{ position: 'absolute', top: 12, right: 12 }} aria-label="Close" onClick={() => setConfirmDownload(null)}>
              <Icon name="close" size={16} />
            </button>
            <h2 className="dialog-title">Download {confirmDownload.name}?</h2>
            <p className="dialog-body" style={{ marginBottom: 10 }}>{confirmDownload.summary}</p>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 12 }}>
              <span>Download size: <strong>{confirmDownload.sizeGB.toFixed(1)} GB</strong> ({confirmDownload.params} · {confirmDownload.licence})</span>
              <span>PC check: <strong>{confirmDownload.fit.label}</strong> — {confirmDownload.fit.detail} (needs ~{confirmDownload.fit.needGB.toFixed(1)} GB RAM)</span>
              <span>Capabilities: {(confirmDownload.capabilities || []).join(', ')}</span>
            </div>
            {!hasEnoughSpaceFor(confirmDownload) && (
              <p className="problem" role="alert" style={{ fontSize: 13, marginBottom: 12 }}>
                Not enough free disk space ({pageState?.freeDiskGB} GB free; requires {(confirmDownload.sizeGB + 5).toFixed(1)} GB with 5 GB safety headroom).
              </p>
            )}
            {confirmDownload.fit.tier === 'poor' && (
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, marginBottom: 14, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={poorConfirmed}
                  onChange={(e) => setPoorConfirmed(e.target.checked)}
                />
                <span>My PC may run very slowly or run out of memory with this model — download anyway.</span>
              </label>
            )}
            <div className="dialog-buttons">
              <button type="button" className="button" onClick={() => setConfirmDownload(null)}>Cancel</button>
              <button
                type="button"
                className="button primary"
                disabled={!hasEnoughSpaceFor(confirmDownload) || (confirmDownload.fit.tier === 'poor' && !poorConfirmed)}
                onClick={handleStartDownload}
              >
                Start Download
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmRemove && (
        <div className="scrim" role="presentation" onClick={() => setConfirmRemove(null)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label={`Remove ${confirmRemove.name}`} onClick={(e) => e.stopPropagation()} style={{ position: 'relative' }}>
            <button type="button" className="icon-button" style={{ position: 'absolute', top: 12, right: 12 }} aria-label="Close" onClick={() => setConfirmRemove(null)}>
              <Icon name="close" size={16} />
            </button>
            <h2 className="dialog-title">Remove {confirmRemove.name}?</h2>
            <p className="dialog-body">
              This removes the model file from disk ({confirmRemove.sizeGB.toFixed(1)} GB freed). Your saved chats stay safe and you can download it again later.
            </p>
            <div className="dialog-buttons">
              <button type="button" className="button" onClick={() => setConfirmRemove(null)}>Cancel</button>
              <button type="button" className="button danger" onClick={handleConfirmRemove}>Remove</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
