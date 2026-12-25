// Settings > Profiles (Box 1 file 05, 5.4 and file 03): list, rename, delete, switch, add.

import React, { useState } from 'react';
import { useApp } from '../../state/AppContext.jsx';
import SettingRow from '../../components/SettingRow.jsx';
import Switch from '../../components/Switch.jsx';

const NAME_HELP = 'Use 1 to 24 letters, digits, spaces or hyphens. Each name must be different.';

export default function ProfilesSettings() {
  const { state, actions } = useApp();
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState('');
  const [newName, setNewName] = useState('');
  const [problem, setProblem] = useState('');
  const atMax = state.profiles.length >= 8;
  const onlyOne = state.profiles.length <= 1;

  const explain = (result) => setProblem(result.reason === 'duplicate-name' ? 'That name is already used by another profile.' : NAME_HELP);

  const add = async () => {
    const result = await actions.createProfile(newName);
    if (result.ok) { setNewName(''); setProblem(''); } else explain(result);
  };

  const saveRename = async (id) => {
    const result = await actions.renameProfile(id, draft);
    if (result.ok) { setEditingId(null); setProblem(''); } else explain(result);
  };

  return (
    <section>
      <h2 className="section-title">Profiles</h2>
      <ul className="profile-list">
        {state.profiles.map((profile) => (
          <li key={profile.id} className="profile-item">
            <span className="avatar" aria-hidden="true">{profile.initial}</span>
            {editingId === profile.id ? (
              <input className="text-input" aria-label="New name" value={draft} maxLength={24} autoFocus onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') saveRename(profile.id); }} />
            ) : (
              <span className="profile-name">{profile.displayName}</span>
            )}
            {profile.id === state.currentProfileId && <span className="current-label muted">Current</span>}
            <span className="profile-actions">
              {editingId === profile.id ? (
                <>
                  <button type="button" className="button" onClick={() => saveRename(profile.id)}>Save</button>
                  <button type="button" className="button" onClick={() => { setEditingId(null); setProblem(''); }}>Cancel</button>
                </>
              ) : (
                <>
                  {profile.id !== state.currentProfileId && <button type="button" className="button" onClick={() => actions.requestSwitchProfile(profile.id)}>Switch to this profile</button>}
                  <button type="button" className="button" onClick={() => { setEditingId(profile.id); setDraft(profile.displayName); }}>Rename</button>
                  <button type="button" className="button" disabled={onlyOne} onClick={() => actions.requestDeleteProfile(profile)}>Delete</button>
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="add-profile">
        <input className="text-input" aria-label="Name for the new profile" placeholder="Name for the new profile" value={newName} maxLength={24} autoFocus={state.addingProfile} disabled={atMax} onChange={(event) => setNewName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') add(); }} />
        <button type="button" className="button primary" disabled={atMax || newName.trim().length === 0} onClick={add}>Add profile</button>
      </div>
      {atMax && <p className="muted">Maximum of 8 profiles.</p>}
      {state.profiles.length >= 2 && (
        <SettingRow label="Ask who is using Deskhub at startup">
          <Switch label="Ask who is using Deskhub at startup" checked={state.settings.profiles.askAtStartup} onChange={(value) => actions.setSetting('profiles.askAtStartup', value)} />
        </SettingRow>
      )}
    </section>
  );
}
