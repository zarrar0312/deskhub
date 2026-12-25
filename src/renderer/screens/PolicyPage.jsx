// The bundled Privacy policy, Terms of use and open source notices (Box 1 5.8).
// Plain text shipped inside the app; nothing is fetched. The owner must review the wording before public release.

import React from 'react';
import { useApp } from '../state/AppContext.jsx';

const PAGES = {
  privacy: {
    title: 'Privacy policy',
    paragraphs: [
      'Deskhub has no account, no server, no analytics and no tracking. It sends nothing about you anywhere.',
      'All Deskhub data stays on this laptop in one folder named Deskhub (use Settings, Data, Open data folder to see it). It holds your settings, your profiles, the saved logins of each profile and a small log with no conversations or passwords.',
      'To delete everything, use Settings, Data, Clear everything, or close Deskhub and delete that folder in Windows Explorer.',
      "Each platform you open collects data under its own privacy policy. Deskhub cannot see your conversations and does not read, copy or change any platform page.",
    ],
  },
  terms: {
    title: 'Terms of use',
    paragraphs: [
      'Deskhub is provided as it is, without any warranty.',
      "You are responsible for following the terms of each platform you use. Deskhub is an independent tool and is not affiliated with, endorsed by or sponsored by any of those platforms.",
      "Profiles keep logins separate for convenience. They are not a security lock: anyone who can use your Windows account can open any profile.",
    ],
  },
  notices: {
    title: 'Open source notices',
    paragraphs: [
      'Deskhub is built with Electron (which includes the Chromium browser engine and Node.js) and React. These are open source projects under their own licences, such as MIT and BSD-style licences.',
      'The full licence texts are in the licence files that ship with the application.',
    ],
  },
};

export default function PolicyPage() {
  const { state, actions } = useApp();
  const page = PAGES[state.policyKind] || PAGES.privacy;
  return (
    <div className="policy">
      <button type="button" className="link-button" onClick={() => actions.openSettings('about')}>Back to Settings</button>
      <h1 className="home-title">{page.title}</h1>
      {page.paragraphs.map((text) => <p key={text.slice(0, 24)}>{text}</p>)}
    </div>
  );
}
