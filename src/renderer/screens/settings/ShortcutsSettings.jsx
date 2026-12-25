// Settings > Shortcuts (E-25): grouped shortcut registry with Change recording box,
// conflict swap/choose prompt, Windows reserved-key rejection, Reset, and Restore all defaults.

import React, { useEffect, useState } from 'react';
import { useApp } from '../../state/AppContext.jsx';
import {
  SHORTCUT_CATEGORIES,
  resolveShortcuts,
  validateCandidateCombo,
  formatInputToCombo,
} from '../../../shared/shortcut-registry.js';
import { calmMessage } from '../../../shared/error-catalogue.js';
import Icon from '../../components/Icon.jsx';

function KeyCaps({ combo }) {
  const parts = combo === 'Ctrl++' ? ['Ctrl', '+'] : String(combo || '').split('+');
  return (
    <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
      {parts.map((part, idx) => (
        <kbd
          key={`${part}-${idx}`}
          style={{
            padding: '2px 7px',
            borderRadius: 5,
            border: '1px solid var(--border)',
            background: 'var(--surface)',
            fontFamily: 'inherit',
            fontSize: 12,
          }}
        >
          {part}
        </kbd>
      ))}
    </span>
  );
}

export default function ShortcutsSettings() {
  const { state, actions } = useApp();
  const overrides = state.settings?.shortcuts || {};
  const entries = resolveShortcuts(overrides);
  const [editingEntry, setEditingEntry] = useState(null);
  const [capturedCombo, setCapturedCombo] = useState('');
  const [validationState, setValidationState] = useState(null);
  const [confirmRestore, setConfirmRestore] = useState(false);

  const saveBinding = async (entryId, combo) => {
    const next = { ...overrides };
    const defaultEntry = entries.find((e) => e.id === entryId);
    if (defaultEntry && defaultEntry.defaultKeys === combo) {
      delete next[entryId];
    } else {
      next[entryId] = combo;
    }
    await actions.setSetting('shortcuts', next);
    actions.toast('keys.saved', { text: calmMessage('keys.saved') });
    setEditingEntry(null);
    setCapturedCombo('');
    setValidationState(null);
  };

  const resetEntry = async (entryId) => {
    const next = { ...overrides };
    delete next[entryId];
    await actions.setSetting('shortcuts', next);
    actions.toast('keys.reset', { text: calmMessage('keys.reset') });
  };

  const swapBindings = async (targetEntry, conflictEntry, newComboForTarget) => {
    const next = { ...overrides };
    next[targetEntry.id] = newComboForTarget;
    if (targetEntry.defaultKeys === conflictEntry.keys) {
      next[conflictEntry.id] = targetEntry.keys;
    } else {
      next[conflictEntry.id] = targetEntry.keys;
    }
    if (next[targetEntry.id] === targetEntry.defaultKeys) delete next[targetEntry.id];
    if (next[conflictEntry.id] === conflictEntry.defaultKeys) delete next[conflictEntry.id];
    await actions.setSetting('shortcuts', next);
    actions.toast('keys.saved', { text: calmMessage('keys.saved') });
    setEditingEntry(null);
    setCapturedCombo('');
    setValidationState(null);
  };

  const restoreAllDefaults = async () => {
    await actions.setSetting('shortcuts', {});
    setConfirmRestore(false);
    actions.toast('keys.reset', { text: calmMessage('keys.reset') });
  };

  useEffect(() => {
    window.deskhub.overlay.setOverlayActive(Boolean(editingEntry));
    if (!editingEntry) return undefined;

    const onKeyDown = (event) => {
      event.preventDefault();
      event.stopPropagation();

      if (event.key === 'Escape') {
        setEditingEntry(null);
        setCapturedCombo('');
        setValidationState(null);
        return;
      }

      const combo = formatInputToCombo({
        key: event.key,
        control: event.ctrlKey,
        alt: event.altKey,
        shift: event.shiftKey,
        meta: event.metaKey,
      });
      if (!combo) return;

      setCapturedCombo(combo);
      const check = validateCandidateCombo(combo, editingEntry.id, overrides);
      if (check.valid) {
        saveBinding(editingEntry.id, check.keys);
      } else {
        setValidationState(check);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [editingEntry, overrides]);

  return (
    <section>
      <h2 className="section-title">Shortcuts</h2>
      <p className="muted" style={{ marginTop: 0, marginBottom: 14 }}>
        Navigation and chat shortcuts work even while typing inside a chat pane.
      </p>

      {SHORTCUT_CATEGORIES.map((category) => {
        const rows = entries.filter((entry) => entry.category === category);
        if (rows.length === 0) return null;
        return (
          <div key={category} style={{ marginBottom: 20 }}>
            <h3 style={{ fontSize: 13, fontWeight: 600, margin: '0 0 8px', opacity: 0.8 }}>{category}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {rows.map((entry) => {
                const customized = entry.keys !== entry.defaultKeys;
                return (
                  <div key={entry.id} className="setting-row" style={{ gap: 10 }}>
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>{entry.label}</span>
                      {entry.status === 'new' && (
                        <span style={{ fontSize: 11, padding: '1px 6px', borderRadius: 4, border: '1px solid var(--border)', opacity: 0.85 }}>New</span>
                      )}
                      {entry.status === 'proposed' && (
                        <span style={{ fontSize: 11, padding: '1px 6px', borderRadius: 4, border: '1px solid var(--border)', opacity: 0.85 }}>Proposed</span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <KeyCaps combo={entry.keys} />
                      {entry.editable && (
                        <button
                          type="button"
                          className="button"
                          style={{ height: 26, padding: '0 8px', fontSize: 12 }}
                          onClick={() => {
                            setCapturedCombo('');
                            setValidationState(null);
                            setEditingEntry(entry);
                          }}
                        >
                          Change
                        </button>
                      )}
                      {entry.editable && customized && (
                        <button
                          type="button"
                          className="button"
                          style={{ height: 26, padding: '0 8px', fontSize: 12 }}
                          onClick={() => resetEntry(entry.id)}
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
        {confirmRestore ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <span style={{ fontSize: 13 }}>Restore all shortcuts to their original keys?</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="button" onClick={() => setConfirmRestore(false)}>Close</button>
              <button type="button" className="button primary" onClick={restoreAllDefaults}>Restore defaults</button>
            </div>
          </div>
        ) : (
          <button type="button" className="button" onClick={() => setConfirmRestore(true)}>
            Restore all defaults
          </button>
        )}
      </div>

      {editingEntry && (
        <div
          className="scrim"
          role="presentation"
          onClick={() => {
            setEditingEntry(null);
            setCapturedCombo('');
            setValidationState(null);
          }}
        >
          <div
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-label={`Change shortcut for ${editingEntry.label}`}
            onClick={(e) => e.stopPropagation()}
            style={{ position: 'relative', width: '28%', minWidth: 300, maxWidth: 400 }}
          >
            <button
              type="button"
              className="icon-button"
              style={{ position: 'absolute', top: 12, right: 12 }}
              aria-label="Close"
              onClick={() => {
                setEditingEntry(null);
                setCapturedCombo('');
                setValidationState(null);
              }}
            >
              <Icon name="close" size={16} />
            </button>
            <h2 className="dialog-title">{editingEntry.label}</h2>
            <p className="muted" style={{ marginTop: 0, marginBottom: 12 }}>
              Press the keys you want to use. Press Esc to close without saving.
            </p>
            <div
              tabIndex={0}
              style={{
                minHeight: 48,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 8,
                border: '1px solid var(--border)',
                padding: '10px 12px',
                marginBottom: 10,
              }}
            >
              {capturedCombo ? <KeyCaps combo={capturedCombo} /> : <span className="muted">Waiting for keys...</span>}
            </div>

            {validationState && !validationState.valid && (
              <div role="alert" style={{ fontSize: 13 }}>
                {validationState.conflictEntry ? (
                  <>
                    <p style={{ margin: '0 0 10px' }}>
                      {calmMessage('keys.conflict', {
                        keys: validationState.keys,
                        action: validationState.conflictEntry.label,
                      })}
                    </p>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="button primary"
                        onClick={() => swapBindings(editingEntry, validationState.conflictEntry, validationState.keys)}
                      >
                        Swap
                      </button>
                      <button
                        type="button"
                        className="button"
                        onClick={() => {
                          setCapturedCombo('');
                          setValidationState(null);
                        }}
                      >
                        Choose different keys
                      </button>
                    </div>
                  </>
                ) : (
                  <p style={{ margin: 0 }}>
                    {calmMessage(validationState.errorKey, { keys: validationState.keys || capturedCombo })}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
