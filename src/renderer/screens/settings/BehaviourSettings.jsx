// Settings > Behaviour (Box 1 file 05, 5.3).

import React from 'react';
import { useApp } from '../../state/AppContext.jsx';
import SettingRow from '../../components/SettingRow.jsx';
import Switch from '../../components/Switch.jsx';

export default function BehaviourSettings() {
  const { state, actions } = useApp();
  const { startup, memory, system } = state.settings;
  const setMax = (value) => { if (value >= 1 && value <= 10) actions.setSetting('memory.maxOpenPlatforms', value); };
  return (
    <section>
      <h2 className="section-title">Behaviour</h2>
      <SettingRow label="After launch show" helper="What appears after you choose a profile.">
        <select className="text-input" aria-label="After launch show" value={startup.screen} onChange={(event) => actions.setSetting('startup.screen', event.target.value)}>
          <option value="home">Home</option>
          <option value="last">Last platform I used</option>
        </select>
      </SettingRow>
      <SettingRow label="Remember open platforms" helper="They come back as sleeping pills.">
        <Switch label="Remember open platforms" checked={startup.reopenPlatforms} onChange={(value) => actions.setSetting('startup.reopenPlatforms', value)} />
      </SettingRow>
      <SettingRow label="Most platforms open at once" helper="You are asked before going beyond this number.">
        <div className="stepper" role="group" aria-label="Most platforms open at once">
          <button type="button" className="icon-button" aria-label="Fewer" disabled={memory.maxOpenPlatforms <= 1} onClick={() => setMax(memory.maxOpenPlatforms - 1)}>−</button>
          <span className="stepper-value" aria-live="polite">{memory.maxOpenPlatforms}</span>
          <button type="button" className="icon-button" aria-label="More" disabled={memory.maxOpenPlatforms >= 10} onClick={() => setMax(memory.maxOpenPlatforms + 1)}>+</button>
        </div>
      </SettingRow>
      <SettingRow label="Put unused platforms to sleep after" helper="Waking a platform reloads its page. Its own saved conversation returns by the platform's own logic.">
        <select className="text-input" aria-label="Put unused platforms to sleep after" value={memory.sleepAfterMinutes} onChange={(event) => actions.setSetting('memory.sleepAfterMinutes', Number(event.target.value))}>
          <option value={0}>Never</option>
          <option value={15}>15 minutes</option>
          <option value={30}>30 minutes</option>
          <option value={60}>60 minutes</option>
        </select>
      </SettingRow>
      <SettingRow label="Keep the screen awake" helper="While Deskhub is the window you are using.">
        <Switch label="Keep the screen awake" checked={system.keepScreenAwake} onChange={(value) => actions.setSetting('system.keepScreenAwake', value)} />
      </SettingRow>
      <SettingRow label="Language" helper="More languages later.">
        <select className="text-input" aria-label="Language" value="en" disabled>
          <option value="en">English</option>
        </select>
      </SettingRow>
    </section>
  );
}
