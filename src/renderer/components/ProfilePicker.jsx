// The full-window "Who is using Deskhub?" screen shown at launch when there are several profiles (Box 1 2.7.3).

import React from 'react';
import { useApp } from '../state/AppContext.jsx';

export default function ProfilePicker() {
  const { state, actions } = useApp();
  return (
    <div className="picker">
      <h1>Who is using Deskhub?</h1>
      <div className="picker-row">
        {state.profiles.map((profile, index) => (
          <button type="button" key={profile.id} className="picker-item" onClick={() => actions.chooseProfileAtStartup(profile.id)} autoFocus={index === 0} aria-label={profile.displayName}>
            <span className="picker-tile" aria-hidden="true">{profile.initial}</span>
            <span>{profile.displayName}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
