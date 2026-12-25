// The profile menu opened from the left navigation (Box 1 2.7.1).

import React from 'react';
import { useApp } from '../state/AppContext.jsx';
import Icon from './Icon.jsx';

export default function ProfileMenu() {
  const { state, actions } = useApp();
  const single = state.profiles.length === 1;

  return (
    <div className="menu profile-menu" role="menu" aria-label="Profiles">
      {state.profiles.map((profile) => (
        <button type="button" role="menuitem" key={profile.id} className="menu-item" onClick={() => { actions.closeMenu(); actions.requestSwitchProfile(profile.id); }}>
          <span className="avatar small">{profile.initial}</span>
          <span className="menu-label">{profile.displayName}</span>
          {profile.id === state.currentProfileId && <Icon name="check" size={14} />}
        </button>
      ))}
      <div className="menu-divider" />
      <button type="button" role="menuitem" className="menu-item" onClick={() => actions.openSettings('profiles', { addingProfile: single })}>
        <span className="menu-label">{single ? 'Add profile' : 'Manage profiles'}</span>
      </button>
    </div>
  );
}
