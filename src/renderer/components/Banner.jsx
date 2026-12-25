// A dismissible message across the top of the main area (Box 1 file 07 banners).
// Shows what happened, what it means, and what the user can do. The code is small and copyable.

import React from 'react';
import { useApp } from '../state/AppContext.jsx';
import { describeError } from '../../shared/error-catalogue.js';

export default function Banner({ code }) {
  const { actions } = useApp();
  const info = describeError(code, '');

  const run = async (action) => {
    if (action === 'dismiss') actions.dismissBanner(code);
    if (action === 'backupsFolder') await window.deskhub.app.openDataFolder('backups');
    if (action === 'dataFolder') await window.deskhub.app.openDataFolder('root');
    if (action === 'retrySave') {
      if (await actions.retrySaving()) actions.dismissBanner(code);
    }
  };

  const copyDetails = () => window.deskhub.app.copyText(`${code} ${new Date().toISOString()}`);

  return (
    <div className="banner" role="alert">
      <div className="banner-text">
        <strong>{info.title}</strong>
        <span>{info.body}</span>
        <span className="error-code muted">{code} · <button type="button" className="link-button" onClick={copyDetails}>Copy details</button></span>
      </div>
      <div className="banner-actions">
        {info.secondary && <button type="button" className="button" onClick={() => run(info.secondary.action)}>{info.secondary.label}</button>}
        <button type="button" className="button primary" onClick={() => run(info.primary.action)}>{info.primary.label}</button>
      </div>
    </div>
  );
}
