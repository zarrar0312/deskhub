// Settings > About (Box 1 file 05, 5.7): version, what Deskhub is and is not, honest limits,
// independence notice, links to each platform's official site, and diagnostic info.

import React from 'react';
import { useApp } from '../../state/AppContext.jsx';

export default function AboutSettings() {
  const { state, actions } = useApp();
  const { info } = state;
  const copyDiagnostics = async () => {
    const result = await window.deskhub.app.getDiagnostics();
    if (result.ok) await window.deskhub.app.copyText(result.data.text);
    actions.toast('diagnostics', { text: 'Copied diagnostic info.' });
  };
  return (
    <section>
      <h2 className="section-title">About</h2>
      <p><strong>{info.name} {info.version}</strong> <span className="muted">Build date {info.buildDate}</span></p>
      <p>Deskhub is one calm window for your AI platforms. It is a container and organiser: you choose a platform, use its real, official page inside the window, and switch when you want. It is not a browser, not a client that re-implements any platform, not an automation tool, and not a place that stores or sees your conversations.</p>
      <p>Profiles keep logins separate for convenience. They are not a security lock.</p>
      <p>Deskhub is an independent tool. It is not affiliated with, endorsed by or sponsored by the AI platforms it opens. Each platform's name and trademarks belong to its owner. Using a platform is subject to that platform's own terms.</p>
      {info.rootReason === 'onedrive' && <p>Your Documents folder is synced by OneDrive, so Deskhub keeps its data in a local folder instead.</p>}
      <h3 className="subsection-title">Official sites</h3>
      <p className="link-row">
        {state.platforms.map((platform) => (
          <button type="button" key={platform.id} className="link-button" onClick={() => window.deskhub.platforms.openOfficialSite(platform.id)}>{platform.name}</button>
        ))}
      </p>
      <p className="link-row">
        <button type="button" className="link-button" onClick={() => actions.openPolicy('privacy')}>Privacy policy</button>
        <button type="button" className="link-button" onClick={() => actions.openPolicy('terms')}>Terms of use</button>
        <button type="button" className="link-button" onClick={() => actions.openPolicy('notices')}>Open source notices</button>
      </p>
      <button type="button" className="button" onClick={copyDiagnostics}>Copy diagnostic info</button>
    </section>
  );
}
