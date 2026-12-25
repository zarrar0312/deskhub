// An on/off switch. The state is also spelled out in its accessible name, so colour is never the only signal.

import React from 'react';

export default function Switch({ label, checked, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={`${label}: ${checked ? 'on' : 'off'}`} className={`switch${checked ? ' on' : ''}`} onClick={() => onChange(!checked)}>
      <span className="switch-knob" />
      <span className="switch-text">{checked ? 'On' : 'Off'}</span>
    </button>
  );
}
