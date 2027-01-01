// Settings > Appearance (Box 1 file 05, 5.2).

import React from 'react';
import { useApp } from '../../state/AppContext.jsx';
import SettingRow from '../../components/SettingRow.jsx';
import Segmented from '../../components/Segmented.jsx';
import Switch from '../../components/Switch.jsx';

const ACCENTS = [
  { value: 'mono', label: 'Mono' },
  { value: 'slate', label: 'Slate blue' },
  { value: 'sage', label: 'Sage' },
  { value: 'amber', label: 'Amber' },
  { value: 'plum', label: 'Plum' },
];

export default function AppearanceSettings() {
  const { state, actions } = useApp();
  const { appearance, layout, auth, privacy } = state.settings;
  const defaultSignInMethod = auth?.defaultMethod || 'loopback';
  const showPagePreviews = privacy?.showPagePreviews !== false;
  return (
    <section>
      <h2 className="section-title">General</h2>
      <SettingRow label="Theme" helper="System follows Windows.">
        <Segmented label="Theme" value={appearance.theme} onChange={(value) => actions.setSetting('appearance.theme', value)} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }]} />
      </SettingRow>
      <SettingRow label="Default sign-in method" helper="Chooses which option is preselected when adding a Google account.">
        <Segmented
          label="Default sign-in method"
          value={defaultSignInMethod}
          onChange={async (value) => {
            await actions.setSetting('auth.defaultMethod', value);
            await actions.setSetting('auth.lastMethod', value);
          }}
          options={[
            { value: 'loopback', label: 'Your browser' },
            { value: 'builtin', label: 'Inside Desk Hub' },
          ]}
        />
      </SettingRow>
      <SettingRow label="Accent colour" helper="Used for the selection bar, focus ring and loading line.">
        <div className="swatches" role="radiogroup" aria-label="Accent colour">
          {ACCENTS.map((accent) => (
            <button type="button" key={accent.value} role="radio" aria-checked={appearance.accent === accent.value} aria-label={accent.label} className={`swatch swatch-${accent.value}${appearance.accent === accent.value ? ' selected' : ''}`} onClick={() => actions.setSetting('appearance.accent', accent.value)} />
          ))}
        </div>
      </SettingRow>
      <SettingRow label="Text size" helper="Changes Deskhub's own text. Platform pages are not affected.">
        <Segmented label="Text size" value={appearance.fontSize} onChange={(value) => actions.setSetting('appearance.fontSize', value)} options={[{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }]} />
      </SettingRow>
      <SettingRow label="Reduce motion" helper="Removes transitions. Also on when Windows animations are off.">
        <Switch label="Reduce motion" checked={appearance.reduceMotion} onChange={(value) => actions.setSetting('appearance.reduceMotion', value)} />
      </SettingRow>
      <SettingRow label="Start with the sidebar collapsed">
        <Switch label="Start with the sidebar collapsed" checked={layout.sidebarCollapsed} onChange={(value) => actions.setSetting('layout.sidebarCollapsed', value)} />
      </SettingRow>
      <SettingRow label="Show page previews" helper="Captures small local thumbnails when you leave a page so Peek can show where you left off. Never captures Guest sessions; turning off deletes saved previews.">
        <Switch
          label="Show page previews"
          checked={showPagePreviews}
          onChange={async (value) => {
            await actions.setSetting('privacy.showPagePreviews', value);
            await window.deskhub?.home?.setPrefs?.({ showPagePreviews: value });
            if (!value) await window.deskhub?.peek?.clearAll?.();
          }}
        />
      </SettingRow>
    </section>
  );
}
