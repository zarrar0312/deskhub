// Loads the exact bundled Phosphor SVGs from src/renderer/assets/icons/ inline using currentColor.
// Zero network requests, zero hand-drawn copies, zero untrusted HTML.

import React from 'react';

const ICON_MAP = import.meta.glob('../assets/icons/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});

function getRawSvg(name) {
  const key = `../assets/icons/${name}.svg`;
  return ICON_MAP[key] || null;
}

function parseSvgInner(raw) {
  if (!raw) return null;
  const openEnd = raw.indexOf('>');
  const end = raw.lastIndexOf('</svg>');
  if (openEnd === -1 || end === -1 || end <= openEnd) return null;
  const openTag = raw.slice(0, openEnd + 1);
  const vbMatch = openTag.match(/viewBox="([^"]+)"/);
  const viewBox = vbMatch ? vbMatch[1] : '0 0 256 256';
  const fillMatch = openTag.match(/fill="([^"]+)"/);
  const strokeMatch = openTag.match(/stroke="([^"]+)"/);
  const swMatch = openTag.match(/stroke-width="([^"]+)"/);
  return {
    viewBox,
    fill: fillMatch ? fillMatch[1] : 'currentColor',
    stroke: strokeMatch ? strokeMatch[1] : undefined,
    strokeWidth: swMatch ? swMatch[1] : undefined,
    inner: raw.slice(openEnd + 1, end),
  };
}

export default function SpecIcon({ name, size = 20, className = '', style = undefined }) {
  const raw = getRawSvg(name);
  const parsed = parseSvgInner(raw);
  if (!parsed) return null;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={parsed.viewBox}
      width={size}
      height={size}
      fill={parsed.fill}
      stroke={parsed.stroke}
      strokeWidth={parsed.strokeWidth}
      className={className}
      style={{ display: 'block', flexShrink: 0, ...style }}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: parsed.inner }}
    />
  );
}
