// Image Editor using Filerobot Image Editor ONLY (D2, editors.md 4.3, remaining-checklist 9.3).
// Custom Canvas image editor is completely removed. Uses Desk Hub overlay wrapper (70-80%, X and Esc).

import React, { useEffect } from 'react';
import FilerobotImageEditor, { TABS, TOOLS } from 'react-filerobot-image-editor';
import Icon from '../Icon.jsx';

export default function ImageEditorModal({ row, dataUrl, onClose, onSaved, onOpenDownload }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const handleSave = async (editedImageObject) => {
    if (!editedImageObject || !editedImageObject.imageBase64) return;
    await window.deskhub.library.saveEditedImage({
      accountId: row.accountId,
      platformId: row.platformId,
      name: row.displayName,
      dataUrl: editedImageObject.imageBase64,
    });
    await onSaved();
  };

  return (
    <div className="scrim" role="presentation" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Image Editor"
        onClick={(e) => e.stopPropagation()}
        style={{ position: 'relative', width: '80%', maxWidth: 1080, height: '84vh', display: 'flex', flexDirection: 'column', padding: 12 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <h2 className="dialog-title" style={{ margin: 0 }}>{row.displayName}</h2>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="button" onClick={() => window.deskhub.library.copy(row.id)}>Copy</button>
            <button type="button" className="button" onClick={() => onOpenDownload(row)}>Download</button>
            <button type="button" className="button" onClick={() => window.deskhub.library.print()}>Print</button>
            <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
              <Icon name="close" size={16} />
            </button>
          </div>
        </div>
        <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', borderRadius: 6, border: '1px solid var(--border)' }}>
          <FilerobotImageEditor
            source={dataUrl}
            onSave={handleSave}
            onClose={onClose}
            tabsIds={[TABS.ADJUST, TABS.FINETUNE, TABS.FILTERS, TABS.ANNOTATE, TABS.RESIZE, TABS.WATERMARK]}
            defaultTabId={TABS.ADJUST}
            defaultToolId={TOOLS.CROP}
            savingPixelRatio={1}
            previewPixelRatio={window.devicePixelRatio || 1}
          />
        </div>
      </div>
    </div>
  );
}
