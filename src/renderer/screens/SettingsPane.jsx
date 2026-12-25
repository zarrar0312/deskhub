// Settings overlay (03.5, B-12, B-18): exactly General, Manage Accounts, Shortcuts, with close X and Esc.

import React, { useEffect } from 'react';
import { useApp } from '../state/AppContext.jsx';
import AppearanceSettings from './settings/AppearanceSettings.jsx';
import AccountsSettings from './settings/AccountsSettings.jsx';
import ShortcutsSettings from './settings/ShortcutsSettings.jsx';
import Icon from '../components/Icon.jsx';

const SECTIONS = [
  { id: 'general', label: 'General', View: AppearanceSettings },
  { id: 'accounts', label: 'Manage Accounts', View: AccountsSettings },
  { id: 'shortcuts', label: 'Shortcuts', View: ShortcutsSettings },
];

export default function SettingsPane() {
  const { state, actions } = useApp();
  const current = SECTIONS.find((section) => section.id === state.settingsSection) || SECTIONS[0];
  const { View } = current;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') actions.goHome();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actions]);

  return (
    <div className="settings">
      <nav className="settings-list" aria-label="Settings sections">
        {SECTIONS.map((section) => (
          <button type="button" key={section.id} className={`settings-tab${section.id === current.id ? ' active' : ''}`} aria-current={section.id === current.id ? 'page' : undefined} onClick={() => actions.openSettings(section.id)}>
            {section.label}
          </button>
        ))}
      </nav>
      <div className="settings-content" style={{ position: 'relative' }}>
        <button
          type="button"
          className="icon-button"
          style={{ position: 'absolute', top: 16, right: 16 }}
          aria-label="Close Settings"
          onClick={() => actions.goHome()}
        >
          <Icon name="close" size={16} />
        </button>
        <View />
      </div>
    </div>
  );
}
