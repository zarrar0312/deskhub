// One platform box on Home (Box 1 2.4.3, 2.4.4): monogram tile, name, host, state line.

import React from 'react';

export default function PlatformCard({ platform, status, onOpen }) {
  const host = platform.kind === 'local'
    ? (platform.domain || 'On this PC (127.0.0.1)')
    : new URL(platform.startUrl).hostname.replace(/^www\./, '');
  const statusText = status === 'not-open' ? 'Not open' : status === 'sleeping' ? 'Open · sleeping' : 'Open';
  return (
    <button type="button" className="platform-card" onClick={onOpen} aria-label={`${platform.name}, ${statusText}`}>
      <span className="monogram" aria-hidden="true">{platform.monogram}</span>
      <span className="card-name">{platform.name}</span>
      <span className="card-host muted">{host}</span>
      <span className="card-state muted">{statusText}</span>
    </button>
  );
}
