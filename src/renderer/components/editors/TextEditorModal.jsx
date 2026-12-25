// Text Editor using Tiptap (D1, editors.md 4.2, remaining-checklist 9.2).
// Rich text + Markdown source toggle, find/replace, word/char count, Save, Copy, Download, Print, Close (X/Esc).

import React, { useEffect, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from 'tiptap-markdown';
import { calmMessage } from '../../../shared/error-catalogue.js';
import Icon from '../Icon.jsx';

export default function TextEditorModal({ row, initialText, onClose, onSaved, onOpenDownload }) {
  const [sourceMode, setSourceMode] = useState(false);
  const [rawText, setRawText] = useState(initialText || '');
  const [dirty, setDirty] = useState(false);
  const [find, setFind] = useState('');
  const [replace, setReplace] = useState('');
  const [unsavedPrompt, setUnsavedPrompt] = useState(false);

  const editor = useEditor({
    extensions: [StarterKit, Markdown],
    content: initialText || '',
    onUpdate: ({ editor: ed }) => {
      const md = ed.storage.markdown ? ed.storage.markdown.getMarkdown() : ed.getText();
      setRawText(md);
      setDirty(md !== (initialText || ''));
    },
  });

  const attemptClose = () => {
    if (dirty) setUnsavedPrompt(true);
    else onClose();
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (unsavedPrompt) setUnsavedPrompt(false);
        else attemptClose();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveCopy();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const currentMarkdown = () => {
    if (sourceMode) return rawText;
    if (editor && editor.storage.markdown) return editor.storage.markdown.getMarkdown();
    return rawText;
  };

  const toggleMode = () => {
    if (!sourceMode) {
      setRawText(currentMarkdown());
      setSourceMode(true);
    } else {
      if (editor) editor.commands.setContent(rawText);
      setSourceMode(false);
    }
  };

  const replaceAll = () => {
    if (!find) return;
    const next = currentMarkdown().split(find).join(replace);
    setRawText(next);
    if (editor) editor.commands.setContent(next);
    setDirty(next !== (initialText || ''));
  };

  const saveCopy = async (overwrite = false) => {
    const content = currentMarkdown();
    if (overwrite) {
      await window.deskhub.library.remove(row.id);
    }
    await window.deskhub.library.addText({
      accountId: row.accountId,
      platformId: row.platformId,
      title: overwrite ? row.displayName : `${row.displayName} (edited)`,
      markdown: content,
    });
    setDirty(false);
    await onSaved();
  };

  const activeText = currentMarkdown();
  const wordCount = activeText.trim() ? activeText.trim().split(/\s+/).length : 0;

  return (
    <div className="scrim" role="presentation" onClick={attemptClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Text Editor"
        onClick={(e) => e.stopPropagation()}
        style={{ position: 'relative', width: '76%', maxWidth: 960, height: '82vh', display: 'flex', flexDirection: 'column' }}
      >
        <button type="button" className="icon-button" style={{ position: 'absolute', top: 12, right: 12 }} aria-label="Close" onClick={attemptClose}>
          <Icon name="close" size={16} />
        </button>
        <h2 className="dialog-title">{row.displayName}</h2>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginBottom: 8, paddingBottom: 8, borderBottom: '1px solid var(--border)' }}>
          {!sourceMode && editor && (
            <>
              <button type="button" className="button" onClick={() => editor.chain().focus().toggleBold().run()}>Bold</button>
              <button type="button" className="button" onClick={() => editor.chain().focus().toggleItalic().run()}>Italic</button>
              <button type="button" className="button" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>H2</button>
              <button type="button" className="button" onClick={() => editor.chain().focus().toggleBulletList().run()}>List</button>
              <button type="button" className="button" onClick={() => editor.chain().focus().toggleCodeBlock().run()}>Code</button>
            </>
          )}
          <button type="button" className="button" onClick={toggleMode}>{sourceMode ? 'Rich view' : 'Markdown source'}</button>
          <input className="text-input" placeholder="Find" value={find} onChange={(e) => setFind(e.target.value)} style={{ width: 110 }} />
          <input className="text-input" placeholder="Replace" value={replace} onChange={(e) => setReplace(e.target.value)} style={{ width: 110 }} />
          <button type="button" className="button" onClick={replaceAll}>Replace all</button>
          <span className="muted" style={{ marginLeft: 'auto', fontSize: 12 }}>{wordCount} words · {activeText.length} chars</span>
        </div>

        <div style={{ flex: 1, overflow: 'auto', border: '1px solid var(--border)', borderRadius: 6, padding: 12, background: 'var(--bg)', userSelect: 'text' }}>
          {sourceMode ? (
            <textarea
              className="text-input"
              style={{ width: '100%', height: '100%', border: 0, resize: 'none', background: 'transparent' }}
              value={rawText}
              onChange={(e) => { setRawText(e.target.value); setDirty(e.target.value !== (initialText || '')); }}
            />
          ) : (
            <EditorContent editor={editor} />
          )}
        </div>

        <div className="dialog-buttons" style={{ marginTop: 12 }}>
          <button type="button" className="button" onClick={() => navigator.clipboard && navigator.clipboard.writeText(activeText)}>Copy</button>
          <button type="button" className="button" onClick={() => onOpenDownload(row)}>Download</button>
          <button type="button" className="button" onClick={() => window.deskhub.library.print()}>Print</button>
          <button type="button" className="button" onClick={() => saveCopy(true)}>Overwrite</button>
          <button type="button" className="button primary" onClick={() => saveCopy(false)}>Save copy</button>
        </div>

        {unsavedPrompt && (
          <div className="scrim" role="presentation">
            <div className="dialog" role="alertdialog" aria-modal="true" style={{ width: 380 }}>
              <p>{calmMessage('M-UNSAVED-EDITOR')}</p>
              <div className="dialog-buttons">
                <button type="button" className="button" onClick={() => { setUnsavedPrompt(false); onClose(); }}>Close without saving</button>
                <button type="button" className="button primary" onClick={async () => { setUnsavedPrompt(false); await saveCopy(false); }}>Save copy</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
