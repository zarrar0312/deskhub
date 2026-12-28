// Platform card on Home: brand icon tile, name, domain, live status dot, and chevron affordance.

import React from 'react';
import BrandIcon from './BrandIcon.jsx';
import Icon from './Icon.jsx';

export default function PlatformCard({ platform, status, onOpen, layout = 'grid', isTopMatch = false }) {
  const host = platform.kind === 'local'
    ? (platform.domain || 'On this PC (127.0.0.1)')
    : new URL(platform.startUrl).hostname.replace(/^www\./, '');
  const statusText = status === 'not-open' ? 'Not open' : status === 'sleeping' ? 'Open · sleeping' : 'Open';
  const dotClass = status === 'not-open' ? '' : status === 'sleeping' ? ' sleeping' : ' open';

  return (
    <button
      type="button"
      className={`platform-card${layout === 'list' ? ' list-card' : ''}${isTopMatch ? ' top-match' : ''}`}
      data-top-match={isTopMatch ? 'true' : undefined}
      onClick={onOpen}
      aria-label={`${platform.name}, ${statusText}`}
    >
      <div className="card-top">
        <BrandIcon platform={platform} />
        <div className="card-titles">
          <span className="card-name">{platform.name}</span>
          <span className="card-host">{host}</span>
        </div>
      </div>
      <div className="card-bottom">
        <span className="card-status-wrap">
          <span className={`status-dot${dotClass}`} aria-hidden="true" />
          <span>{statusText}</span>
        </span>
        <span className="card-chevron-btn" aria-hidden="true">
          <Icon name="chevron-right" size={14} />
        </span>
      </div>
    </button>
  );
}
