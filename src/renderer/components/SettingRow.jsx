// One labelled row in Settings: label and helper text on the left, the control on the right.

import React from 'react';

export default function SettingRow({ label, helper, children }) {
  return (
    <div className="setting-row">
      <div className="setting-text">
        <div className="setting-label">{label}</div>
        {helper && <div className="setting-helper muted">{helper}</div>}
      </div>
      <div className="setting-control">{children}</div>
    </div>
  );
}
