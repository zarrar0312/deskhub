// Long-Term Memory (LTM) manager + Remember-Me Switch + Sanitized ZIP/MD Export + Delete All AI Data (P7).

import React, { useEffect, useState } from 'react';

export default function AiDataDrawer({ ltmEnabled = true, onToggleLtm, onClose, onDataWiped, onNotice }) {
  const [notes, setNotes] = useState([]);
  const [query, setQuery] = useState('');
  const [newContent, setNewContent] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const [confirmWipe, setConfirmWipe] = useState(false);

  const loadNotes = async (q = query) => {
    const res = await window.deskhub.ai.ltmList(q);
    if (res.ok && res.data) setNotes(res.data.notes || []);
  };

  useEffect(() => {
    loadNotes('');
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSaveNote = async () => {
    const content = newContent.trim();
    if (!content) return;
    await window.deskhub.ai.ltmSave({ category: 'preference', content });
    setNewContent('');
    loadNotes();
  };

  const handleSaveEdit = async (note) => {
    const content = editText.trim();
    if (!content) return;
    await window.deskhub.ai.ltmSave({ id: note.id, category: note.category || 'preference', content, pinned: note.pinned });
    setEditingId(null);
    loadNotes();
  };

  const handleExport = async () => {
    const res = await window.deskhub.ai.exportData({});
    if (res.ok && res.data) {
      onNotice?.(`Exported ${res.data.conversationCount} chats & ${res.data.noteCount} notes to ${res.data.zipPath}`);
    }
  };

  const handleExportMarkdown = () => {
    const mdText = ['# Desk Hub Local Memory', '', ...notes.map((n) => `- [${n.pinned ? 'PIN' : n.category}] ${n.content}`)].join('\n');
    const blob = new Blob([mdText], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ltm.md';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const handleWipe = async () => {
    await window.deskhub.ai.deleteAllData();
    setConfirmWipe(false);
    setNotes([]);
    onDataWiped?.();
    onClose();
  };

  return (
    <div className="scrim" role="presentation" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label="Memory and Data" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 580, width: '92%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h2 className="dialog-title" style={{ margin: 0 }}>Memory &amp; Local AI Data</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>×</button>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 10px', marginBottom: 10, border: '1px solid var(--border)', borderRadius: 'var(--radius-row)', cursor: 'pointer' }}>
          <span style={{ fontSize: 13 }}>Remember things about me (stays 100% on this PC)</span>
          <input type="checkbox" checked={ltmEnabled} onChange={(e) => onToggleLtm?.(e.target.checked)} />
        </label>

        <div className="ai-host-group" style={{ marginBottom: 10 }}>
          <input
            type="text"
            className="input"
            style={{ flex: 1 }}
            placeholder="Search saved memories..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              loadNotes(e.target.value);
            }}
          />
          <button type="button" className="button" onClick={handleExportMarkdown}>Export .md</button>
          <button type="button" className="button" onClick={handleExport}>Export ZIP</button>
        </div>

        <div className="ai-host-group" style={{ marginBottom: 10 }}>
          <input
            type="text"
            className="input"
            style={{ flex: 1 }}
            placeholder="Add a preference (API keys & passwords are blocked)..."
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
          />
          <button type="button" className="button primary" onClick={handleSaveNote} disabled={!newContent.trim()}>Save Note</button>
        </div>

        <div style={{ maxHeight: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
          {notes.length === 0
            ? <div className="muted" style={{ fontSize: 12 }}>No memory notes stored.</div>
            : notes.map((n) => (
              <div key={n.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, padding: 8, border: '1px solid var(--border)', borderRadius: 'var(--radius-row)' }}>
                {editingId === n.id ? (
                  <>
                    <input type="text" className="input" style={{ flex: 1 }} value={editText} onChange={(e) => setEditText(e.target.value)} />
                    <button type="button" className="button primary" onClick={() => handleSaveEdit(n)}>Save</button>
                    <button type="button" className="button" onClick={() => setEditingId(null)}>Back</button>
                  </>
                ) : (
                  <>
                    <span style={{ fontSize: 13, flex: 1 }}>{n.content}</span>
                    <button
                      type="button"
                      className="button"
                      style={{ height: 22, padding: '0 6px', fontSize: 11 }}
                      onClick={() => window.deskhub.ai.ltmSave({ id: n.id, category: n.category, content: n.content, pinned: !n.pinned }).then(() => loadNotes())}
                    >
                      {n.pinned ? 'Unpin' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      className="button"
                      style={{ height: 22, padding: '0 6px', fontSize: 11 }}
                      onClick={() => { setEditingId(n.id); setEditText(n.content); }}
                    >
                      Edit
                    </button>
                    <button type="button" className="icon-button" aria-label="Delete memory" onClick={() => window.deskhub.ai.ltmDelete(n.id).then(() => loadNotes())}>×</button>
                  </>
                )}
              </div>
            ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border)', paddingTop: 10 }}>
          {!confirmWipe ? (
            <button type="button" className="button danger" onClick={() => setConfirmWipe(true)}>Delete All AI Data</button>
          ) : (
            <div className="ai-host-group">
              <span style={{ fontSize: 12 }}>Delete all chats, LTM notes, and artifacts?</span>
              <button type="button" className="button danger" onClick={handleWipe}>Confirm Delete</button>
              <button type="button" className="button" onClick={() => setConfirmWipe(false)}>Keep</button>
            </div>
          )}
          <span className="muted" style={{ fontSize: 11 }}>Stored locally on your PC only</span>
        </div>
      </div>
    </div>
  );
}
