// Shared Google Sign-In Chooser & Waiting overlay (E-20, FB-17).
// Renders a 30-40% centered modal above chat views with X and Esc only (no Cancel, no <input>).

import React, { useEffect, useRef } from 'react';
import { useApp } from '../state/AppContext.jsx';
import { calmMessage } from '../../shared/error-catalogue.js';
import Icon from './Icon.jsx';

export default function SignInModal({
  open,
  firstLaunch = false,
  onClose,
  onSuccess,
  onGuest,
}) {
  const { state, actions } = useApp();
  const { authFlow } = state;
  const preferred = state.settings?.auth?.lastMethod || state.settings?.auth?.defaultMethod || 'loopback';
  const browserBtnRef = useRef(null);
  const builtinBtnRef = useRef(null);

  const isWaiting = authFlow.stage === 'waiting' || authFlow.stage === 'verifying';

  useEffect(() => {
    if (!open) return undefined;
    window.deskhub.overlay.setOverlayActive(true);
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (isWaiting) {
          actions.cancelSignIn();
        } else if (onClose) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open, isWaiting, onClose, actions]);

  useEffect(() => {
    if (!open || isWaiting) return;
    const target = preferred === 'builtin' ? builtinBtnRef.current : browserBtnRef.current;
    if (target) target.focus();
  }, [open, isWaiting, preferred]);

  if (!open) return null;

  const startMethod = async (method) => {
    const res = await actions.signInWithMethod(method);
    if (res.ok && onSuccess) {
      onSuccess(res.data.account);
    }
  };

  const errMsg = authFlow.error
    ? calmMessage(authFlow.error.errorKey, {
        nickname: authFlow.error.existingAccount?.displayName || authFlow.error.existingAccount?.nickname || 'another account',
      })
    : '';

  return (
    <div
      className="scrim"
      role="presentation"
      onClick={() => {
        if (isWaiting) actions.cancelSignIn();
        else if (onClose) onClose();
      }}
    >
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={isWaiting ? 'Signing in' : (firstLaunch ? 'Sign in to Desk Hub' : 'Sign in with Google')}
        onClick={(e) => e.stopPropagation()}
        style={{ position: 'relative', width: '36%', minWidth: 320, maxWidth: 460 }}
      >
        <button
          type="button"
          className="icon-button"
          style={{ position: 'absolute', top: 12, right: 12 }}
          aria-label="Close"
          onClick={() => {
            if (isWaiting) actions.cancelSignIn();
            else if (onClose) onClose();
          }}
        >
          <Icon name="close" size={16} />
        </button>

        {isWaiting ? (
          <>
            <h2 className="dialog-title">Signing in</h2>
            <p className="muted" style={{ marginTop: 0, marginBottom: 8 }}>
              {calmMessage('login.waiting')}
            </p>
          </>
        ) : (
          <>
            <h2 className="dialog-title">{firstLaunch ? 'Welcome to Desk Hub' : 'Sign in with Google'}</h2>
            <p className="muted" style={{ marginTop: 0, marginBottom: 14 }}>
              Choose how to sign in. Desk Hub saves only your verified email to label your container.
            </p>

            {errMsg && (
              <div role="alert" style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--bg-subtle, rgba(128,128,128,0.12))', marginBottom: 12, fontSize: 13 }}>
                <p style={{ margin: 0 }}>{errMsg}</p>
                {authFlow.error?.offerMethod === 'builtin' && (
                  <button type="button" className="button" style={{ marginTop: 8, height: 32 }} onClick={() => startMethod('builtin')}>
                    Try signing in inside Desk Hub
                  </button>
                )}
                {authFlow.error?.offerMethod === 'loopback' && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <button type="button" className="button primary" style={{ height: 32 }} onClick={() => startMethod('loopback')}>
                      Use my browser
                    </button>
                    <button type="button" className="button" style={{ height: 32 }} onClick={() => { actions.clearAuthError(); if (onClose) onClose(); }}>
                      Cancel
                    </button>
                  </div>
                )}
                {authFlow.error?.reason === 'duplicate' && authFlow.error?.existingAccount && onSuccess && (
                  <button
                    type="button"
                    className="button primary"
                    style={{ marginTop: 8, height: 32 }}
                    onClick={() => onSuccess(authFlow.error.existingAccount)}
                  >
                    Use {authFlow.error.existingAccount.displayName || authFlow.error.existingAccount.nickname}
                  </button>
                )}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                ref={browserBtnRef}
                type="button"
                className={`button${preferred === 'loopback' ? ' primary' : ''}`}
                style={{ height: 'auto', padding: '10px 14px', textAlign: 'left', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 3, width: '100%' }}
                onClick={() => startMethod('loopback')}
              >
                <span style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', fontWeight: 600 }}>
                  <span>Sign in with your browser</span>
                  <span style={{ fontSize: 11, fontWeight: 500, opacity: 0.9 }}>Recommended</span>
                </span>
                <span style={{ fontSize: 12, opacity: 0.85, fontWeight: 400 }}>
                  Opens your normal browser. Your password never goes through Desk Hub.
                </span>
              </button>

              <button
                ref={builtinBtnRef}
                type="button"
                className={`button${preferred === 'builtin' ? ' primary' : ''}`}
                style={{ height: 'auto', padding: '10px 14px', textAlign: 'left', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 3, width: '100%' }}
                onClick={() => startMethod('builtin')}
              >
                <span style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', fontWeight: 600 }}>
                  <span>Sign in inside Desk Hub</span>
                  <span style={{ fontSize: 11, fontWeight: 500, opacity: 0.85 }}>Backup</span>
                </span>
                <span style={{ fontSize: 12, opacity: 0.8, fontWeight: 400 }}>
                  Works on some computers. Google may refuse it.
                </span>
              </button>

              {firstLaunch && (
                <button
                  type="button"
                  className="button"
                  style={{ height: 40, width: '100%', marginTop: 2 }}
                  onClick={() => {
                    if (onGuest) onGuest();
                    else if (onClose) onClose();
                  }}
                >
                  Continue as Guest
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
