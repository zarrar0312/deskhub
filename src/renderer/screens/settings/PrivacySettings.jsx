// Settings > Privacy (Box 1 file 05, 5.6). Policy pages are bundled and open in the main area.

import React from 'react';
import { useApp } from '../../state/AppContext.jsx';
import SettingRow from '../../components/SettingRow.jsx';
import Switch from '../../components/Switch.jsx';

export default function PrivacySettings() {
  const { state, actions } = useApp();
  return (
    <section>
      <h2 className="section-title">Privacy</h2>
      <SettingRow label="Allow microphone for platform voice features" helper="Platform pages may ask for the microphone through the normal Windows permission. Camera, location and notification requests are always declined.">
        <Switch label="Allow microphone for platform voice features" checked={state.settings.privacy.allowMicrophone} onChange={(value) => actions.setSetting('privacy.allowMicrophone', value)} />
      </SettingRow>
      <p>Deskhub has no account, no server and sends nothing anywhere.</p>
      <p>Your conversations stay on each platform's website. Deskhub cannot see them.</p>
      <p className="link-row">
        <button type="button" className="link-button" onClick={() => actions.openPolicy('privacy')}>Privacy policy</button>
        <button type="button" className="link-button" onClick={() => actions.openPolicy('terms')}>Terms of use</button>
      </p>
    </section>
  );
}
