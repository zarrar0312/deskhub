// What the user sees in place of a platform that is sleeping, failed or refused sign-in
// (Box 1 2.9.4 and file 07). Wording comes from the shared error catalogue.

import React from 'react';
import { useApp } from '../state/AppContext.jsx';
import { describeError } from '../../shared/error-catalogue.js';

export default function ErrorView({ platformId, code, sleeping }) {
  const { actions } = useApp();
  const name = actions.platformName(platformId);
  const info = describeError(sleeping ? 'E-VIEW-001' : code, name);

  const run = (action) => {
    if (action === 'reload') actions.reloadPlatform(platformId);
    if (action === 'home') actions.goHome();
    if (action === 'browser') actions.openInBrowser(platformId);
    if (action === 'wake') actions.wakePlatform(platformId);
    if (action === 'dataFolder') window.deskhub.app.openDataFolder('root');
  };

  const copyDetails = () => window.deskhub.app.copyText(`${info.code} platform=${platformId} ${new Date().toISOString()}`);

  return (
    <div className="error-view" role={sleeping ? 'status' : 'alert'}>
      {sleeping ? (
        <p className="error-title">{name} is sleeping. Click to wake.</p>
      ) : (
        <>
          <h2 className="error-title">{info.title}</h2>
          <p className="error-body">{info.body}</p>
        </>
      )}
      <div className="error-actions">
        {info.secondary && <button type="button" className="button" onClick={() => run(info.secondary.action)}>{info.secondary.label}</button>}
        {info.primary && <button type="button" className="button primary" onClick={() => run(info.primary.action)}>{info.primary.label}</button>}
      </div>
      {!sleeping && (
        <p className="error-code muted">{info.code} · <button type="button" className="link-button" onClick={copyDetails}>Copy details</button></p>
      )}
    </div>
  );
}
