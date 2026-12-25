// The blocking dialog for destructive actions (Box 1 2.8.1). Wording comes from state/messages.js.
// Escape cancels; clear-everything also needs the word RESET typed in.

import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import { dialogContent } from '../state/messages.js';

export default function Dialog() {
  const { state, actions } = useApp();
  const [typed, setTyped] = useState('');
  const cancelRef = useRef(null);
  const { dialog } = state;
  const content = dialogContent(dialog.kind, dialog.details);

  useEffect(() => {
    cancelRef.current.focus();
    const onKey = (event) => { if (event.key === 'Escape') actions.closeDialog(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actions]);

  const confirmDisabled = content.requireText ? typed !== content.requireText : false;
  const confirm = async () => {
    actions.closeDialog();
    await dialog.onConfirm(typed);
  };

  return (
    <div className="scrim" role="presentation">
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dialog-title" aria-describedby="dialog-body">
        <h2 id="dialog-title" className="dialog-title">{content.title}</h2>
        <p id="dialog-body" className="dialog-body">{content.body}</p>
        {content.requireText && (
          <input className="text-input dialog-input" aria-label={`Type ${content.requireText} to confirm`} placeholder={`Type ${content.requireText} to confirm`} value={typed} onChange={(event) => setTyped(event.target.value)} />
        )}
        <div className="dialog-buttons">
          <button type="button" className="button" ref={cancelRef} onClick={() => actions.closeDialog()}>{content.cancel}</button>
          <button type="button" className={`button ${content.destructive ? 'danger' : 'primary'}`} disabled={confirmDisabled} onClick={confirm}>{content.confirm}</button>
        </div>
      </div>
    </div>
  );
}
