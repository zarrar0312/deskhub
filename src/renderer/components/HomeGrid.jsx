// The grid of platform boxes on Tool box (Home):
// Every open goes through the Account Picker (E-05, FB-02, FB-04, FB-05):
// no <input> fields, no Cancel button (X and Esc only), every card has a working open handler.

import React, { useEffect, useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import PlatformCard from './PlatformCard.jsx';
import SignInModal from './SignInModal.jsx';
import Icon from './Icon.jsx';

export default function HomeGrid() {
  const { state, actions } = useApp();
  const [localTools, setLocalTools] = useState([]);
  const [pickedPlatform, setPickedPlatform] = useState(null);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [openingId, setOpeningId] = useState(null);
  const [pickError, setPickError] = useState('');

  useEffect(() => {
    window.deskhub.ai?.localToolsList?.().then((res) => {
      if (res && res.ok && res.data?.entries) setLocalTools(res.data.entries);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    window.deskhub.overlay.setOverlayActive(Boolean(pickedPlatform) || chooserOpen);
    if (!pickedPlatform || chooserOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !openingId) setPickedPlatform(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pickedPlatform, chooserOpen, openingId]);

  const selectAndOpen = async (accountId) => {
    if (!pickedPlatform || openingId) return;
    const targetId = pickedPlatform.id;
    setOpeningId(accountId || 'guest');
    setPickError('');
    try {
      const res = await actions.openPlatform(targetId, accountId);
      if (res && res.ok) {
        setPickedPlatform(null);
      } else {
        setPickError(
          res?.reason === 'missing-container' || res?.reason === 'unknown-account'
            ? "This account's sign-in was not saved. Sign in again."
            : 'Could not open this account. Please try again.',
        );
      }
    } finally {
      setOpeningId(null);
    }
  };

  const handleOpenAccount = async (account) => {
    setChooserOpen(false);
    if (pickedPlatform && account) {
      await selectAndOpen(account.id);
    }
  };

  return (
    <>
      <div className="platform-grid">
        {state.platforms.map((platform) => {
          const open = state.open.find((item) => item.platformId === platform.id);
          const status = !open ? 'not-open' : open.state === 'sleeping' ? 'sleeping' : 'open';
          return <PlatformCard key={platform.id} platform={platform} status={status} onOpen={() => { setPickError(''); setPickedPlatform(platform); }} />;
        })}
        {localTools.map((tool) => (
          <PlatformCard
            key={tool.id}
            platform={{ ...tool, startUrl: 'http://127.0.0.1:11501', domain: 'On this PC (127.0.0.1)' }}
            status={state.screen === 'local-ai' ? 'open' : 'not-open'}
            onOpen={() => actions.openLocalAi({ aiMode: tool.mode })}
          />
        ))}
      </div>
      {pickedPlatform && (
        <div className="scrim" role="presentation" onClick={() => { if (!openingId) setPickedPlatform(null); }}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label="Choose account" onClick={(e) => e.stopPropagation()} style={{ position: 'relative', width: '36%', minWidth: 320, maxWidth: 460 }}>
            <button type="button" className="icon-button" style={{ position: 'absolute', top: 12, right: 12 }} aria-label="Close" disabled={Boolean(openingId)} onClick={() => setPickedPlatform(null)}>
              <Icon name="close" size={16} />
            </button>
            <h2 className="dialog-title">Open {pickedPlatform.name}</h2>
            <p className="muted" style={{ marginTop: 0, marginBottom: 12 }}>Choose an account or continue as Guest.</p>
            {pickError && <p className="problem" role="alert" style={{ marginTop: 0, marginBottom: 10 }}>{pickError}</p>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {state.profiles.map((account) => (
                <button
                  type="button"
                  key={account.id}
                  className="button"
                  disabled={Boolean(openingId)}
                  style={{ height: 52, padding: '6px 12px', textAlign: 'left', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-start', width: '100%' }}
                  onClick={() => selectAndOpen(account.id)}
                >
                  <span style={{ fontWeight: 600 }}>
                    {openingId === account.id ? `Opening ${account.displayName}...` : account.displayName}
                  </span>
                  <span className="muted" style={{ fontSize: 12, width: '100%', overflowX: 'auto', whiteSpace: 'nowrap' }}>{account.email}</span>
                </button>
              ))}
              <button
                type="button"
                className="button"
                disabled={Boolean(openingId)}
                style={{ height: 40, textAlign: 'left', padding: '0 12px', width: '100%' }}
                onClick={() => selectAndOpen(null)}
              >
                {openingId === 'guest' ? 'Opening Guest...' : 'Continue as Guest'}
              </button>
              <button type="button" className="button primary" style={{ height: 40, width: '100%' }} onClick={() => { actions.clearAuthError(); setChooserOpen(true); }}>
                Add account (Sign in with Google)
              </button>
            </div>
          </div>
        </div>
      )}
      <SignInModal
        open={chooserOpen}
        onClose={() => { actions.clearAuthError(); setChooserOpen(false); }}
        onSuccess={handleOpenAccount}
      />
    </>
  );
}
