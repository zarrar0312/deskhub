// Page 5 Skills management panel (07-skills.md).

import React, { useEffect, useMemo, useState } from 'react';
import Icon from './Icon.jsx';

const STATE_BADGE = {
  enabled: { label: 'Enabled', cls: 'good' },
  installed: { label: 'Installed (Off)', cls: 'okay' },
  failed: { label: 'Failed', cls: 'poor' },
  not_installed: { label: 'Not installed', cls: '' },
};

export default function SkillsSection({ onBanner }) {
  const [skills, setSkills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [previewModal, setPreviewModal] = useState(null); // { mode: 'catalog'|'local', preview }
  const [confirmDelete, setConfirmDelete] = useState(null);

  const refresh = async () => {
    try {
      const res = await window.deskhub.ai.skillsList?.();
      if (res && res.ok) setSkills(res.data?.skills || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
    const off = window.deskhub.events.onAiStream?.((ev) => {
      if (ev && ev.kind === 'skillsState') refresh();
    });
    return () => { if (typeof off === 'function') off(); };
  }, []);

  useEffect(() => {
    const anyModal = Boolean(previewModal) || Boolean(confirmDelete);
    window.deskhub.overlay?.setOverlayActive?.(anyModal);
    if (!anyModal) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (confirmDelete) setConfirmDelete(null);
        else if (previewModal) setPreviewModal(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewModal, confirmDelete]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return skills;
    return skills.filter((s) => (
      s.name.toLowerCase().includes(q) ||
      (s.title || '').toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q)
    ));
  }, [skills, search]);

  const handlePreviewCatalog = async (skill) => {
    const res = await window.deskhub.ai.skillsPreview?.({ name: skill.name });
    if (!res || !res.ok) {
      onBanner?.(res?.error || 'Could not load SKILL.md preview.');
      return;
    }
    setPreviewModal({ mode: 'catalog', installed: skill.installed, preview: res.data });
  };

  const handleImportLocal = async () => {
    const picked = await window.deskhub.ai.skillsPickLocal?.();
    if (!picked || !picked.ok || picked.data?.canceled || !picked.data?.paths?.length) return;
    const sourcePath = picked.data.paths[0];
    const res = await window.deskhub.ai.skillsPreview?.({ sourcePath });
    if (!res || !res.ok) {
      onBanner?.(res?.error || 'Selected skill archive is invalid.');
      return;
    }
    setPreviewModal({ mode: 'local', installed: false, preview: res.data });
  };

  const handleConfirmInstall = async () => {
    if (!previewModal?.preview) return;
    const { mode, preview } = previewModal;
    setPreviewModal(null);
    const res = mode === 'local'
      ? await window.deskhub.ai.skillsInstallLocal?.({ sourcePath: preview.sourcePath, enable: true })
      : await window.deskhub.ai.skillsInstallCatalog?.({ name: preview.name, enable: true });
    if (!res || !res.ok) {
      onBanner?.(res?.error || 'Could not install skill.');
    } else {
      onBanner?.(`Installed skill "${preview.name}".`);
    }
    refresh();
  };

  const handleToggle = async (skill) => {
    const res = await window.deskhub.ai.skillsSetEnabled?.({ name: skill.name, enabled: !skill.enabled });
    if (res && !res.ok) onBanner?.(res.error || 'Could not update skill.');
    refresh();
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    const target = confirmDelete;
    setConfirmDelete(null);
    await window.deskhub.ai.skillsDelete?.(target.name);
    onBanner?.(`Deleted skill "${target.name}".`);
    refresh();
  };

  return (
    <div data-testid="page5-skills-section" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <header className="mgmt-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h1 className="mgmt-title">Skills</h1>
          <p className="mgmt-subtitle">Apache-2.0 instruction packs loaded only when relevant to your task.</p>
        </div>
        <button type="button" className="button primary" data-testid="skills-import-btn" onClick={handleImportLocal}>
          Import folder / .zip
        </button>
      </header>

      <div className="mgmt-controls">
        <input
          type="search"
          className="mgmt-search"
          data-testid="page5-skills-search"
          placeholder="Search skills..."
          aria-label="Search skills"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <p className="muted">Loading skills...</p>
      ) : (
        <div className="mgmt-list" data-testid="page5-skills-list">
          {filtered.map((s) => {
            const badge = STATE_BADGE[s.state] || STATE_BADGE.not_installed;
            return (
              <article key={s.name} className="mgmt-card" data-testid={`skill-card-${s.name}`}>
                <div className="mgmt-card-left">
                  <div className="mgmt-monogram" aria-hidden="true">{s.name.slice(0, 2).toUpperCase()}</div>
                  <div className="mgmt-card-main">
                    <div className="mgmt-card-title-row">
                      <span className="mgmt-model-name">{s.title || s.name}</span>
                      <span className="mgmt-model-tag">{s.name}</span>
                      <span className={`mgmt-fit-badge ${badge.cls}`} data-testid={`skill-state-${s.name}`}>{badge.label}</span>
                    </div>
                    <div className="mgmt-card-meta">
                      <span>{s.licence}</span>
                      <span>·</span>
                      <span>{s.source === 'local' ? 'Local import' : 'Built-in catalogue'}</span>
                    </div>
                    <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>{s.description}</p>
                    {s.note && (
                      <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--warning, #b70)' }}>{s.note}</p>
                    )}
                    {s.error && (
                      <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--danger, #c33)' }}>{s.error}</p>
                    )}
                  </div>
                </div>

                <div className="mgmt-card-actions">
                  {!s.installed ? (
                    <button type="button" className="button primary" onClick={() => handlePreviewCatalog(s)}>
                      Review &amp; Install
                    </button>
                  ) : (
                    <>
                      <button type="button" className="button" onClick={() => handlePreviewCatalog(s)}>
                        View SKILL.md
                      </button>
                      <button type="button" className={`button${s.enabled ? ' primary' : ''}`} onClick={() => handleToggle(s)}>
                        {s.enabled ? 'Disable' : 'Enable'}
                      </button>
                      <button type="button" className="button" onClick={() => setConfirmDelete(s)}>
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

      {previewModal?.preview && (
        <div className="scrim" role="presentation" onClick={() => setPreviewModal(null)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label={`Skill preview ${previewModal.preview.name}`} onClick={(e) => e.stopPropagation()} style={{ position: 'relative', maxWidth: 640, width: '92%' }}>
            <button type="button" className="icon-button" style={{ position: 'absolute', top: 12, right: 12 }} aria-label="Close" onClick={() => setPreviewModal(null)}>
              <Icon name="close" size={16} />
            </button>
            <h2 className="dialog-title">Review SKILL.md — {previewModal.preview.name}</h2>
            <p className="dialog-body" style={{ marginBottom: 8 }}>{previewModal.preview.description}</p>
            {Array.isArray(previewModal.preview.scripts) && previewModal.preview.scripts.length > 0 && (
              <p className="problem" style={{ fontSize: 12, marginBottom: 8 }}>
                Contains {previewModal.preview.scripts.length} script file(s): {previewModal.preview.scripts.join(', ')}. Scripts never run automatically.
              </p>
            )}
            <pre style={{ maxHeight: 280, overflow: 'auto', padding: 12, borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)', fontSize: 12, whiteSpace: 'pre-wrap' }}>
              {previewModal.preview.skillMd}
            </pre>
            <div className="dialog-buttons">
              <button type="button" className="button" onClick={() => setPreviewModal(null)}>Close</button>
              {!previewModal.installed && (
                <button type="button" className="button primary" onClick={handleConfirmInstall}>
                  Install Skill
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="scrim" role="presentation" onClick={() => setConfirmDelete(null)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label={`Delete ${confirmDelete.name}`} onClick={(e) => e.stopPropagation()} style={{ position: 'relative' }}>
            <button type="button" className="icon-button" style={{ position: 'absolute', top: 12, right: 12 }} aria-label="Close" onClick={() => setConfirmDelete(null)}>
              <Icon name="close" size={16} />
            </button>
            <h2 className="dialog-title">Delete {confirmDelete.name}?</h2>
            <p className="dialog-body">
              This removes the skill folder from Desk Hub&apos;s skills directory.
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
