// Renders real platform logos via <img> only (spec 07-logos.md).
// Never redraws, recolours, or uses placeholder letters for platforms.
// Local tools render Phosphor line icons (chat-circle, lightning, cpu).

import React from 'react';
import SpecIcon from './SpecIcon.jsx';
import registry from '../../shared/platform-icon-registry.json';
import globeUrl from '../assets/icons/globe-simple.svg';

const PLATFORM_URLS = import.meta.glob('../assets/platforms/*.svg', {
  query: '?url',
  import: 'default',
  eager: true,
});

export function getBundledLogoUrl(platform) {
  if (!platform || platform.isLocal || platform.kind === 'local') return null;
  let host = '';
  try {
    host = new URL(platform.startUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    host = String(platform.domain || '').toLowerCase().replace(/^www\./, '');
  }
  const file = registry[host];
  if (file && PLATFORM_URLS[`../assets/platforms/${file}`]) {
    return PLATFORM_URLS[`../assets/platforms/${file}`];
  }
  return null;
}

export function getLocalIconName(platform) {
  const id = String(platform?.id || '').toLowerCase();
  const name = String(platform?.name || '').toLowerCase();
  if (name.includes('local chat') || id.includes('chat')) return 'chat-circle';
  if (name.includes('local work') || id.includes('work')) return 'lightning';
  return 'cpu';
}

const TILE_METRICS = {
  18: { box: 18, img: 12 },
  20: { box: 20, img: 13 },
  24: { box: 24, img: 16 },
  28: { box: 28, img: 16 },
  36: { box: 36, img: 20 },
  48: { box: 48, img: 27 },
};

export default function PlatformLogo({ platform, fetchedIconUrl = null, tileSize = 36, className = '' }) {
  const m = TILE_METRICS[tileSize] || { box: tileSize, img: Math.round(tileSize * 0.56) };
  const isLocal = Boolean(platform?.isLocal || platform?.kind === 'local');
  const bundled = getBundledLogoUrl(platform);
  const src = bundled || fetchedIconUrl || globeUrl;
  const isFallbackGlobe = !isLocal && !bundled && !fetchedIconUrl;

  return (
    <span
      className={`dh-logo-tile${!isLocal ? ' is-web' : ''}${className ? ` ${className}` : ''}`}
      style={{
        width: `${m.box}px`,
        height: `${m.box}px`,
      }}
      aria-hidden="true"
    >
      {isLocal ? (
        <SpecIcon name={getLocalIconName(platform)} size={m.img} style={{ color: 'var(--ink)' }} />
      ) : (
        <img
          src={src}
          alt=""
          width={m.img}
          height={m.img}
          draggable="false"
          style={{
            width: `${m.img}px`,
            height: `${m.img}px`,
            objectFit: 'contain',
            display: 'block',
            opacity: isFallbackGlobe ? 0.65 : 1,
          }}
        />
      )}
    </span>
  );
}
