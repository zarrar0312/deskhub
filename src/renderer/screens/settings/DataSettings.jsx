// Settings > Data (Box 1 file 05, 5.5). Buttons act on the current profile unless stated.

import React from 'react';
import { useApp } from '../../state/AppContext.jsx';
import SettingRow from '../../components/SettingRow.jsx';

export default function DataSettings() {
  const { actions } = useApp();
  return (
    <section>
      <h2 className="section-title">Data</h2>
      <p className="muted">Everything Deskhub stores is in one folder on this laptop.</p>
      <SettingRow label="Clear saved logins" helper="Removes this profile's logins and site data.">
        <button type="button" className="button" onClick={() => actions.requestClearLogins()}>Clear saved logins</button>
      </SettingRow>
      <SettingRow label="Reset settings to defaults" helper="Keeps profiles and logins.">
        <button type="button" className="button" onClick={() => actions.requestResetSettings()}>Reset settings</button>
      </SettingRow>
      <SettingRow label="Open data folder" helper="Shows the folder in Windows Explorer.">
        <button type="button" className="button" onClick={() => window.deskhub.app.openDataFolder('root')}>Open data folder</button>
      </SettingRow>
      <SettingRow label="Clear everything" helper="Removes all profiles, logins, settings and logs. You will be asked to type RESET.">
        <button type="button" className="button danger" onClick={() => actions.requestClearEverything()}>Clear everything</button>
      </SettingRow>
    </section>
  );
}
