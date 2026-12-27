// Crisp vector brand marks for built-in platforms and local AI tools.

import React from 'react';

const BRAND_THEMES = {
  chatgpt: { bg: 'rgba(16, 163, 127, 0.13)', fg: '#10a37f' },
  claude: { bg: 'rgba(217, 119, 87, 0.14)', fg: '#d97757' },
  gemini: { bg: 'rgba(66, 133, 244, 0.13)', fg: '#4285f4' },
  deepseek: { bg: 'rgba(59, 91, 255, 0.13)', fg: '#3b5bff' },
  grok: { bg: 'rgba(15, 23, 42, 0.08)', fg: 'var(--text)' },
  perplexity: { bg: 'rgba(20, 184, 166, 0.13)', fg: '#0d9488' },
  kimi: { bg: 'rgba(37, 99, 235, 0.13)', fg: '#2563eb' },
  chess: { bg: 'rgba(101, 163, 13, 0.14)', fg: '#65a30d' },
  'local-chat': { bg: 'rgba(34, 197, 94, 0.13)', fg: '#16a34a' },
  'local-work': { bg: 'rgba(29, 99, 237, 0.13)', fg: '#1d63ed' },
  models: { bg: 'rgba(124, 58, 237, 0.13)', fg: '#7c3aed' },
};

function resolveKey(platform) {
  const id = (platform.id || '').toLowerCase();
  const name = (platform.name || '').toLowerCase();
  if (id.includes('chatgpt') || name.includes('chatgpt')) return 'chatgpt';
  if (id.includes('claude') || name.includes('claude')) return 'claude';
  if (id.includes('gemini') || name.includes('gemini')) return 'gemini';
  if (id.includes('deepseek') || name.includes('deepseek')) return 'deepseek';
  if (id.includes('grok') || name.includes('grok')) return 'grok';
  if (id.includes('perplexity') || name.includes('perplexity')) return 'perplexity';
  if (id.includes('kimi') || name.includes('kimi')) return 'kimi';
  if (id.includes('chess') || name.includes('chess')) return 'chess';
  if (name.includes('local chat') || id.includes('chat')) return 'local-chat';
  if (name.includes('local work') || id.includes('work')) return 'local-work';
  if (name.includes('model') || id.includes('model')) return 'models';
  return null;
}

function BrandGlyph({ brandKey, size }) {
  switch (brandKey) {
    case 'chatgpt':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3a4.5 4.5 0 0 1 4.2 2.9 4.5 4.5 0 0 1 2.9 6.3 4.5 4.5 0 0 1-2.2 6.6A4.5 4.5 0 0 1 12 21a4.5 4.5 0 0 1-4.2-2.9 4.5 4.5 0 0 1-2.9-6.3 4.5 4.5 0 0 1 2.2-6.6A4.5 4.5 0 0 1 12 3z" />
          <circle cx="12" cy="12" r="2.6" />
        </svg>
      );
    case 'claude':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" />
        </svg>
      );
    case 'gemini':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10z" />
        </svg>
      );
    case 'deepseek':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 13c2.5-4.5 6.5-6 10.5-5.5 3.5.4 6 2.5 7.5 5.5-2 3.5-5.5 5.5-9.5 5.5-4.5 0-7-2-8.5-5.5z" />
          <circle cx="15.5" cy="11.5" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'grok':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="7.5" />
          <path d="M5.5 18.5 18.5 5.5" />
        </svg>
      );
    case 'perplexity':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3v18M5 7l7 5 7-5M5 17l7-5 7 5M5 7v10M19 7v10" />
        </svg>
      );
    case 'kimi':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 5v14M17 5l-7 7 7 7" />
        </svg>
      );
    case 'chess':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
          <circle cx="12" cy="7" r="3.2" />
          <path d="M9 11.5h6l-1 4.5h-4l-1-4.5zm-2 6.5h10v2H7v-2z" />
        </svg>
      );
    case 'local-chat':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8A2.5 2.5 0 0 1 17.5 17H9l-4.5 3v-3H6.5A2.5 2.5 0 0 1 4 14.5v-8z" />
        </svg>
      );
    case 'local-work':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M13 3 5 14h6l-1 7 9-11h-6l0-7z" />
        </svg>
      );
    case 'models':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6.5" y="6.5" width="11" height="11" rx="2" />
          <path d="M9.5 3v3.5M14.5 3v3.5M9.5 17.5V21M14.5 17.5V21M3 9.5h3.5M3 14.5h3.5M17.5 9.5H21M17.5 14.5H21" />
        </svg>
      );
    default:
      return null;
  }
}

export default function BrandIcon({ platform, size = 'md' }) {
  const key = resolveKey(platform);
  const theme = key ? BRAND_THEMES[key] : { bg: 'var(--brand-blue-soft)', fg: 'var(--brand-blue)' };
  const glyphSize = size === 'sm' ? 16 : 20;

  return (
    <span
      className={`card-brand-tile${size === 'sm' ? ' sm' : ''}`}
      style={{ background: theme.bg, color: theme.fg }}
      aria-hidden="true"
    >
      {key ? <BrandGlyph brandKey={key} size={glyphSize} /> : <span style={{ fontWeight: 700, fontSize: size === 'sm' ? 13 : 16 }}>{platform.monogram || platform.name?.[0] || '?'}</span>}
    </span>
  );
}
