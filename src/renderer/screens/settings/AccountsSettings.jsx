// Settings > Manage Accounts (FB-06, 04.2.2):
// Shows only verified accounts with nickname edit, delete, and "Sign in with Google".
// No stray email/placeholder input fields.

import React, { useState } from 'react';
import { useApp } from '../../state/AppContext.jsx';
import SignInModal from '../../components/SignInModal.jsx';

export default function AccountsSettings() {
  const { state, actions } = useApp();
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState('');
  const [chooserOpen, setChooserOpen] = useState(false);

  const saveRename = async (id) => {
    const res = await actions.renameProfile(id, draft);
    if (res.ok) setEditingId(null);
  };

  return (
    <section>
      <h2 className="section-title">Manage Accounts</h2>
      <p className="muted">Each account keeps its own separate Google and platform logins.</p>
      {state.authSession?.authenticated && state.authSession?.user?.email && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', marginBottom: 12, fontSize: 13 }}>
          <span>Active session: <strong>{state.authSession.user.email}</strong></span>
          <button type="button" className="button" style={{ height: 28, padding: '0 10px', fontSize: 12 }} onClick={() => actions.logoutSession()}>
            Sign out
          </button>
        </div>
      )}
      {state.profiles.length === 0 && <p className="muted">No accounts signed in yet.</p>}
      <ul className="profile-list">
        {state.profiles.map((acct) => (
          <li key={acct.id} className="profile-item">
            <span className="avatar" aria-hidden="true">{acct.initial}</span>
            {editingId === acct.id ? (
              <input
                className="text-input"
                aria-label="Account nickname"
                value={draft}
                maxLength={32}
                autoFocus
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') saveRename(acct.id); }}
              />
            ) : (
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <span className="profile-name">{acct.displayName}</span>
                <span className="muted" style={{ fontSize: 12, overflowX: 'auto', whiteSpace: 'nowrap' }}>{acct.email}</span>
              </div>
            )}
            <span className="profile-actions">
              {editingId === acct.id ? (
                <>
                  <button type="button" className="button" onClick={() => saveRename(acct.id)}>Save</button>
                  <button type="button" className="button" onClick={() => setEditingId(null)}>Close</button>
                </>
              ) : (
                <>
                  <button type="button" className="button" onClick={() => { setEditingId(acct.id); setDraft(acct.displayName); }}>Rename</button>
                  <button type="button" className="button" onClick={() => actions.requestDeleteProfile(acct)}>Delete</button>
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
      <button type="button" className="button primary" onClick={() => { actions.clearAuthError(); setChooserOpen(true); }}>Sign in with Google</button>
      <SignInModal
        open={chooserOpen}
        onClose={() => { actions.clearAuthError(); setChooserOpen(false); }}
        onSuccess={() => setChooserOpen(false)}
      />
    </section>
  );
}
