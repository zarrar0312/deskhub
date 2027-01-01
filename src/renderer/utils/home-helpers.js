// Pure helpers for DeskHub Home v2 (specs 01, 03, 04, 05, 06, 07).

export function getGreetingPhrase(date = new Date()) {
  const h = date.getHours();
  if (h >= 5 && h < 12) return 'Good morning';
  if (h >= 12 && h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function cleanHost(platform) {
  if (!platform) return '';
  if (platform.isLocal || platform.kind === 'local') return 'On this PC';
  try {
    return new URL(platform.startUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return String(platform.domain || '').toLowerCase().replace(/^www\./, '');
  }
}

export function guessNameFromHost(host) {
  const clean = String(host || '').toLowerCase().replace(/^www\./, '').trim();
  if (!clean) return '';
  const first = clean.split('.')[0] || clean;
  if (!first) return clean;
  return first.charAt(0).toUpperCase() + first.slice(1);
}

export function validateWebAddress(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed.length > 2048 || /\s/.test(trimmed)) {
    return { ok: false, reason: 'Enter a web address.' };
  }
  if (/^(file|javascript|data|mailto|chrome|about|edge|vbscript):/i.test(trimmed)) {
    return { ok: false, reason: 'Enter a web address.' };
  }
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed);
  if (hasScheme && !/^https?:\/\//i.test(trimmed)) {
    return { ok: false, reason: 'Enter a web address.' };
  }
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(candidate);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') {
      return { ok: false, reason: 'Enter a web address.' };
    }
    const host = u.hostname.toLowerCase();
    if (!host.includes('.')) return { ok: false, reason: 'Enter a web address.' };
    if (
      host === 'localhost'
      || /^127\./.test(host)
      || /^10\./.test(host)
      || /^192\.168\./.test(host)
      || /^169\.254\./.test(host)
      || /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return { ok: false, reason: 'Enter a web address.' };
    }
    return { ok: true, url: u.toString(), host: host.replace(/^www\./, ''), origin: u.origin };
  } catch {
    return { ok: false, reason: 'Enter a web address.' };
  }
}

export function formatRelativeLong(isoString, nowMs = Date.now()) {
  if (!isoString) return '';
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.round((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin} minute${diffMin === 1 ? '' : 's'} ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hour${diffHr === 1 ? '' : 's'} ago`;
  const diffDay = Math.round(diffHr / 24);
  return `${diffDay} day${diffDay === 1 ? '' : 's'} ago`;
}

export function formatRelativeShort(isoString, nowMs = Date.now()) {
  if (!isoString) return '';
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.round((nowMs - ts) / 1000));
  if (diffSec < 60) return 'now';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr`;
  const diffDay = Math.round(diffHr / 24);
  return `${diffDay} day${diffDay === 1 ? '' : 's'}`;
}

export function formatRewindTime(isoString, nowMs = Date.now()) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (!Number.isFinite(d.getTime())) return '';
  const now = new Date(nowMs);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dayDiff = Math.round((startOfToday - startOfDay) / 86400000);
  const hh = d.getHours() % 12 || 12;
  const mm = String(d.getMinutes()).padStart(2, '0');
  const timeStr = `${hh}:${mm}`;
  if (dayDiff === 0) return `Today ${timeStr}`;
  if (dayDiff === 1) return `Yesterday ${timeStr}`;
  return `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ${timeStr}`;
}

export function computeGridGeometry(winWidth, railPinned = false) {
  const safeW = Math.max(640, winWidth || 1536);
  const panelLeft = railPinned ? 224 : 56;
  const panelRight = safeW - 8;
  const panelWidth = Math.max(300, panelRight - panelLeft);

  // Spec 01: n = largest of 6, 5, 4, 3 where n*192 + (n-1)*16 <= winW - 304 (or panelWidth - 48 when tight)
  const candidates = [6, 5, 4, 3];
  const maxForWindow = safeW - 304;
  const maxForPanel = panelWidth - 48;
  let cols = 3;
  for (const n of candidates) {
    const w = n * 192 + (n - 1) * 16;
    if (w <= maxForWindow && w <= maxForPanel) {
      cols = n;
      break;
    }
  }
  const colWidth = cols * 192 + (cols - 1) * 16;

  // Center on window if clearing panelLeft by 24px, else center inside panel (spec 02 §5).
  let colLeftWindow = Math.round((safeW - colWidth) / 2);
  if (colLeftWindow < panelLeft + 24) {
    colLeftWindow = Math.round(panelLeft + Math.max(16, (panelWidth - colWidth) / 2));
  }
  // Keep 24px clear of panel right edge when possible
  if (colLeftWindow + colWidth > panelRight - 16) {
    colLeftWindow = Math.max(panelLeft + 16, panelRight - 16 - colWidth);
  }
  const colLeftInPanel = Math.max(16, colLeftWindow - panelLeft);
  return {
    cols,
    colWidth,
    colLeftWindow,
    colLeftInPanel,
    colRightWindow: colLeftWindow + colWidth,
    panelLeft,
    panelWidth,
  };
}

export function getAccountChipColor(profiles = [], accountId = null) {
  if (!accountId) return null; // Guest
  const idx = profiles.findIndex((p) => p.id === accountId);
  if (idx <= 0) return 'var(--ink)';
  if (idx === 1) return 'var(--sky-text)';
  return 'var(--account-third)';
}

export function getAccountDisplay(profiles = [], accountId = null) {
  if (!accountId) return { id: null, label: 'Guest', initial: '+', isGuest: true, color: null };
  const acct = profiles.find((p) => p.id === accountId);
  if (!acct) return { id: null, label: 'Guest', initial: '+', isGuest: true, color: null };
  const label = acct.displayName || acct.nickname || 'Account';
  return {
    id: acct.id,
    label,
    initial: label.charAt(0).toUpperCase(),
    isGuest: false,
    color: getAccountChipColor(profiles, acct.id),
  };
}
