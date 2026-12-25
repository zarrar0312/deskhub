// Library screen (content-carrier.md 6-7, downloads.md 2, 4-6, D1, D2, D3, D7, D8).
// Two tabs: Captures and Downloads. Uses Tiptap (D1), Filerobot Image Editor (D2),
// and Clipkit + FFmpeg wrapper (D3). Custom Canvas image editor removed completely (D2).

import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import { calmMessage } from '../../shared/error-catalogue.js';
import Icon from '../components/Icon.jsx';
import TextEditorModal from '../components/editors/TextEditorModal.jsx';
import ImageEditorModal from '../components/editors/ImageEditorModal.jsx';
import VideoEditorModal from '../components/editors/VideoEditorModal.jsx';

const TEXT_FORMATS = ['md', 'pdf', 'txt', 'json', 'html'];
const IMAGE_FORMATS = ['png', 'jpg', 'webp'];

export default function Library() {
  const { state, actions } = useApp();
  const [tab, setTab] = useState('capture'); // 'capture' | 'download'
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [filterAccount, setFilterAccount] = useState('all');
  const [filterPlatform, setFilterPlatform] = useState('all');
  const [preview, setPreview] = useState(null); // { row, text, dataUrl, filePath }
  const [downloadBox, setDownloadBox] = useState(null); // { row, name, formats: Set }
  const [editor, setEditor] = useState(null); // { mode: 'text' | 'image' | 'video', row, text, dataUrl, filePath }
  const pressTimer = useRef(null);

  const loadList = async () => {
    const res = await window.deskhub.library.list();
    if (res.ok) setItems(res.data);
  };

  useEffect(() => {
    loadList();
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (downloadBox) setDownloadBox(null);
      else if (preview) setPreview(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [downloadBox, preview]);

  const accountName = (accountId) => {
    if (!accountId) return 'Guest';
    const found = state.profiles.find((p) => p.id === accountId);
    return found ? found.displayName : 'account removed';
  };

  const openPreview = async (id) => {
    const res = await window.deskhub.library.read(id);
    if (res.ok) setPreview(res.data);
  };

  const openDownloadBox = (row) => {
    const allowed = row.detectedType === 'image' ? IMAGE_FORMATS : row.detectedType === 'text' || row.detectedType === 'data' ? TEXT_FORMATS : ['original'];
    setDownloadBox({ row, name: row.displayName, formats: new Set([allowed[0]]) });
  };

  const toggleFormat = (fmt) => {
    setDownloadBox((prev) => {
      const next = new Set(prev.formats);
      if (next.has(fmt)) next.delete(fmt);
      else next.add(fmt);
      return { ...prev, formats: next };
    });
  };

  const runDownload = async () => {
    if (!downloadBox || downloadBox.formats.size === 0) return;
    await window.deskhub.library.downloadFormats(downloadBox.row.id, downloadBox.name, [...downloadBox.formats]);
    setDownloadBox(null);
  };

  const openEditorFromPreview = () => {
    if (!preview) return;
    if (preview.row.detectedType === 'image') {
      setEditor({ mode: 'image', row: preview.row, dataUrl: preview.dataUrl });
    } else if (preview.row.detectedType === 'video') {
      setEditor({ mode: 'video', row: preview.row, filePath: preview.filePath });
    } else {
      setEditor({ mode: 'text', row: preview.row, text: preview.text || '' });
    }
    setPreview(null);
  };

  // D7: Left mouse long press opens preview (which exposes Editor).
  const onRowPointerDown = (id) => (e) => {
    if (e.button !== 0 || e.target.closest('button')) return;
    clearTimeout(pressTimer.current);
    pressTimer.current = setTimeout(() => openPreview(id), 400);
  };
  const cancelPress = () => clearTimeout(pressTimer.current);

  const visible = items.filter((i) => {
    if (i.kind !== tab) return false;
    if (filterAccount !== 'all' && (i.accountId || 'guest') !== filterAccount) return false;
    if (filterPlatform !== 'all' && i.platformId !== filterPlatform) return false;
    if (search.trim() && !i.displayName.toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });

  return (
    <div className="home">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div>
          <h1 className="home-title">Library</h1>
          <p className="home-subtitle muted">Captures and downloads stored locally on this laptop.</p>
        </div>
        <div className="segmented" role="tablist" aria-label="Library sections">
          <button type="button" role="tab" aria-selected={tab === 'capture'} className={`segment${tab === 'capture' ? ' selected' : ''}`} onClick={() => setTab('capture')}>Captures</button>
          <button type="button" role="tab" aria-selected={tab === 'download'} className={`segment${tab === 'download' ? ' selected' : ''}`} onClick={() => setTab('download')}>Downloads</button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <input className="text-input" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search Library" />
        <select className="text-input" value={filterAccount} onChange={(e) => setFilterAccount(e.target.value)} aria-label="Filter by account">
          <option value="all">All accounts</option>
          <option value="guest">Guest</option>
          {state.profiles.map((p) => <option key={p.id} value={p.id}>{p.displayName}</option>)}
        </select>
        <select className="text-input" value={filterPlatform} onChange={(e) => setFilterPlatform(e.target.value)} aria-label="Filter by platform">
          <option value="all">All platforms</option>
          {state.platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>

      {visible.length === 0 && (
        <p className="muted">No {tab === 'capture' ? 'captures' : 'downloads'} yet.</p>
      )}

      <ul className="profile-list">
        {visible.map((row) => (
          <li
            key={row.id}
            className="profile-item"
            style={{ gap: 12 }}
            onPointerDown={onRowPointerDown(row.id)}
            onPointerUp={cancelPress}
            onPointerLeave={cancelPress}
          >
            <button type="button" style={{ flex: 1, textAlign: 'left', display: 'flex', flexDirection: 'column' }} onClick={() => openPreview(row.id)}>
              <span style={{ fontWeight: 600 }}>{row.displayName}</span>
              <span className="muted" style={{ fontSize: 12 }}>
                {accountName(row.accountId)} · {actions.platformName(row.platformId)} · {row.detectedType} · {Math.max(1, Math.round(row.sizeBytes / 1024))} KB
              </span>
            </button>
            <button type="button" className="button" onClick={async () => { await window.deskhub.library.copy(row.id); actions.toast('copied', { text: 'Copied to clipboard.' }); }}>Copy</button>
            <button type="button" className="button" onClick={() => openDownloadBox(row)}>Download</button>
            <button type="button" className="button" onClick={async () => { await window.deskhub.library.remove(row.id); await loadList(); }}>Delete</button>
          </li>
        ))}
      </ul>

      {preview && (
        <div className="scrim" role="presentation" onClick={() => setPreview(null)}>
          <div
            className="dialog"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'relative',
              width: preview.row.detectedType === 'image' || preview.row.detectedType === 'video' ? '75%' : '65%',
              maxWidth: 960,
              maxHeight: '84vh',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <button type="button" className="icon-button" style={{ position: 'absolute', top: 12, right: 12 }} aria-label="Close" onClick={() => setPreview(null)}>
              <Icon name="close" size={16} />
            </button>
            <h2 className="dialog-title">{preview.row.displayName}</h2>
            <div style={{ flex: 1, overflow: 'auto', border: '1px solid var(--border)', borderRadius: 6, padding: 12, marginBottom: 12, userSelect: 'text' }}>
              {preview.row.detectedType === 'image' && preview.dataUrl && (
                <img src={preview.dataUrl} alt={preview.row.displayName} style={{ maxWidth: '100%', display: 'block', margin: '0 auto' }} />
              )}
              {preview.row.detectedType === 'video' && preview.filePath && (
                <video src={`file://${preview.filePath}`} controls style={{ width: '100%', maxHeight: '60vh' }} />
              )}
              {preview.text !== null && <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>{preview.text}</pre>}
              {!['image', 'video'].includes(preview.row.detectedType) && preview.text === null && (
                <p className="muted">{calmMessage('M-PREVIEW-UNSUPPORTED')}</p>
              )}
            </div>
            <div className="dialog-buttons">
              {(preview.text !== null || ['image', 'video'].includes(preview.row.detectedType)) && (
                <button type="button" className="button" onClick={openEditorFromPreview}>Editor</button>
              )}
              <button type="button" className="button" onClick={() => window.deskhub.library.print()}>Print</button>
              <button type="button" className="button primary" onClick={() => openDownloadBox(preview.row)}>Download</button>
            </div>
          </div>
        </div>
      )}

      {downloadBox && (
        <div className="scrim" role="presentation" onClick={() => setDownloadBox(null)}>
          <div className="dialog" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} style={{ position: 'relative', width: '36%', minWidth: 320 }}>
            <button type="button" className="icon-button" style={{ position: 'absolute', top: 12, right: 12 }} aria-label="Close" onClick={() => setDownloadBox(null)}>
              <Icon name="close" size={16} />
            </button>
            <h2 className="dialog-title">Download</h2>
            <input className="text-input dialog-input" value={downloadBox.name} onChange={(e) => setDownloadBox({ ...downloadBox, name: e.target.value })} />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
              {(downloadBox.row.detectedType === 'image' ? IMAGE_FORMATS : downloadBox.row.detectedType === 'text' || downloadBox.row.detectedType === 'data' ? TEXT_FORMATS : ['original']).map((fmt) => (
                <button key={fmt} type="button" className={`button${downloadBox.formats.has(fmt) ? ' primary' : ''}`} onClick={() => toggleFormat(fmt)}>
                  {downloadBox.formats.has(fmt) ? `✓ .${fmt}` : `.${fmt}`}
                </button>
              ))}
            </div>
            <div className="dialog-buttons">
              <button type="button" className="button" onClick={() => window.deskhub.library.copy(downloadBox.row.id)}>Copy</button>
              <button type="button" className="button primary" onClick={runDownload}>Download</button>
            </div>
          </div>
        </div>
      )}

      {editor && (
        <Suspense fallback={null}>
          {editor.mode === 'text' && (
            <TextEditorModal
              row={editor.row}
              initialText={editor.text}
              onClose={() => setEditor(null)}
              onSaved={async () => { setEditor(null); await loadList(); actions.toast('saved', { text: calmMessage('M-CAPTURE-SAVED') }); }}
              onOpenDownload={(r) => openDownloadBox(r)}
            />
          )}
          {editor.mode === 'image' && (
            <ImageEditorModal
              row={editor.row}
              dataUrl={editor.dataUrl}
              onClose={() => setEditor(null)}
              onSaved={async () => { setEditor(null); await loadList(); actions.toast('saved', { text: calmMessage('M-CAPTURE-SAVED') }); }}
              onOpenDownload={(r) => openDownloadBox(r)}
            />
          )}
          {editor.mode === 'video' && (
            <VideoEditorModal
              row={editor.row}
              filePath={editor.filePath}
              onClose={() => setEditor(null)}
              onSaved={async () => { setEditor(null); await loadList(); actions.toast('saved', { text: calmMessage('M-CAPTURE-SAVED') }); }}
              onOpenDownload={(r) => openDownloadBox(r)}
            />
          )}
        </Suspense>
      )}
    </div>
  );
}
