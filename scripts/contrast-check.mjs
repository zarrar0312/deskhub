// WCAG 2.2 relative-luminance contrast checker for DeskHub tokens (spec 03 §4, §7).
// Exits non-zero if any text pair < 4.5:1 or UI/non-text pair < 3.0:1.

const hex = (h) => h.replace('#', '').match(/.{2}/g).map((x) => parseInt(x, 16) / 255);
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (h) => {
  const [r, g, b] = hex(h).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

const PAIRS = [
  // Light theme text pairs (>= 4.5:1)
  { label: 'light: text-primary on bg-base', fg: '#0A0A0A', bg: '#FFFFFF', min: 4.5 },
  { label: 'light: text-primary on bg-raised', fg: '#0A0A0A', bg: '#FAFAFA', min: 4.5 },
  { label: 'light: text-primary on bg-raised-2', fg: '#0A0A0A', bg: '#F5F5F5', min: 4.5 },
  { label: 'light: text-secondary on bg-base', fg: '#525252', bg: '#FFFFFF', min: 4.5 },
  { label: 'light: text-secondary on bg-raised', fg: '#525252', bg: '#FAFAFA', min: 4.5 },
  { label: 'light: text-secondary on bg-raised-2', fg: '#525252', bg: '#F5F5F5', min: 4.5 },
  { label: 'light: text-muted on bg-base', fg: '#6E6E6E', bg: '#FFFFFF', min: 4.5 },
  { label: 'light: text-muted on bg-raised', fg: '#6E6E6E', bg: '#FAFAFA', min: 4.5 },
  { label: 'light: text-muted on bg-raised-2', fg: '#6E6E6E', bg: '#F5F5F5', min: 4.5 },
  { label: 'light: accent-text on bg-base', fg: '#1565C0', bg: '#FFFFFF', min: 4.5 },
  { label: 'light: accent-text on bg-raised', fg: '#1565C0', bg: '#FAFAFA', min: 4.5 },
  { label: 'light: on-accent on accent fill', fg: '#0A0A0A', bg: '#3B9EFF', min: 4.5 },
  // Light theme UI pairs (>= 3.0:1)
  { label: 'light: danger dot on bg-base', fg: '#E5484D', bg: '#FFFFFF', min: 3.0 },
  { label: 'light: danger dot on bg-raised', fg: '#E5484D', bg: '#FAFAFA', min: 3.0 },
  { label: 'light: accent-text focus ring on bg-base', fg: '#1565C0', bg: '#FFFFFF', min: 3.0 },
  // Dark theme text pairs (>= 4.5:1)
  { label: 'dark: text-primary on bg-base', fg: '#EDEDED', bg: '#0A0A0A', min: 4.5 },
  { label: 'dark: text-primary on bg-raised', fg: '#EDEDED', bg: '#111111', min: 4.5 },
  { label: 'dark: text-primary on bg-raised-2', fg: '#EDEDED', bg: '#171717', min: 4.5 },
  { label: 'dark: text-secondary on bg-base', fg: '#A1A1A1', bg: '#0A0A0A', min: 4.5 },
  { label: 'dark: text-secondary on bg-raised', fg: '#A1A1A1', bg: '#111111', min: 4.5 },
  { label: 'dark: text-secondary on bg-raised-2', fg: '#A1A1A1', bg: '#171717', min: 4.5 },
  { label: 'dark: text-muted on bg-base', fg: '#8A8A8A', bg: '#0A0A0A', min: 4.5 },
  { label: 'dark: text-muted on bg-raised', fg: '#8A8A8A', bg: '#111111', min: 4.5 },
  { label: 'dark: text-muted on bg-raised-2', fg: '#8A8A8A', bg: '#171717', min: 4.5 },
  { label: 'dark: accent-text on bg-base', fg: '#3B9EFF', bg: '#0A0A0A', min: 4.5 },
  { label: 'dark: accent-text on bg-raised', fg: '#3B9EFF', bg: '#111111', min: 4.5 },
  { label: 'dark: on-accent on accent fill', fg: '#0A0A0A', bg: '#3B9EFF', min: 4.5 },
  // Dark theme UI pairs (>= 3.0:1)
  { label: 'dark: danger dot on bg-base', fg: '#E5484D', bg: '#0A0A0A', min: 3.0 },
  { label: 'dark: danger dot on bg-raised', fg: '#E5484D', bg: '#111111', min: 3.0 },
  { label: 'dark: accent-text focus ring on bg-base', fg: '#3B9EFF', bg: '#0A0A0A', min: 3.0 },
];

let failed = false;
for (const pair of PAIRS) {
  const r = ratio(pair.fg, pair.bg);
  const pass = r >= pair.min;
  if (!pass) failed = true;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${r.toFixed(2)}:1 (min ${pair.min}:1)  ${pair.label}  [${pair.fg} on ${pair.bg}]`);
}

if (failed) {
  console.error('\nContrast check FAILED.');
  process.exit(1);
}
console.log(`\nAll ${PAIRS.length} pairs passed.`);
