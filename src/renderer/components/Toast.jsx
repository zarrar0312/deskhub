// Small non-blocking messages that go away by themselves (Box 1 2.8.3):
// 4 seconds, 8 seconds for errors. While a platform is on screen they sit in the top strip,
// because a platform view would hide anything drawn over the main area (Box 2 02-3.4 fallback).

import React, { useEffect } from 'react';
import { useApp } from '../state/AppContext.jsx';
import { toastContent } from '../state/messages.js';

function ToastItem({ toast }) {
  const { actions } = useApp();
  const content = toastContent(toast);
  const isError = toast.code.startsWith('E-');

  useEffect(() => {
    const timer = setTimeout(() => actions.dismissToast(toast.id), isError ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [actions, toast.id, isError]);

  const onAction = () => {
    if (toast.code === 'T-02' && toast.params.leastRecentlyUsed) actions.sleepPlatform(toast.params.leastRecentlyUsed);
    actions.dismissToast(toast.id);
  };

  return (
    <div className="toast" role="status">
      <span className="toast-text">{content.text}</span>
      {content.action && <button type="button" className="toast-action" onClick={onAction}>{content.action}</button>}
    </div>
  );
}

export default function ToastHost() {
  const { state } = useApp();
  const inStrip = state.screen === 'platform';
  const visible = state.toasts.slice(inStrip ? -1 : -2);
  if (visible.length === 0) return null;
  return (
    <div className={`toast-host${inStrip ? ' in-strip' : ''}`}>
      {visible.map((toast) => <ToastItem key={toast.id} toast={toast} />)}
    </div>
  );
}
