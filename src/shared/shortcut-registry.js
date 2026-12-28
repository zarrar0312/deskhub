// Single source of truth for all Desk Hub keyboard shortcuts (E-25, E-21, E-22).
// Holds every existing built-in shortcut plus Navigation, Reopen, and Settings customization rules.

const RESERVED_WINDOWS_KEYS = new Set([
  'Ctrl+Alt+Delete',
  'Ctrl+Alt+Del',
  'Alt+Tab',
  'Ctrl+Alt+Tab',
  'Alt+Esc',
  'Alt+F4',
  'Ctrl+Shift+Esc',
  'Ctrl+Esc',
  'Alt+Space',
]);

const TEXT_EDITING_KEYS = new Set([
  'Ctrl+C',
  'Ctrl+V',
  'Ctrl+X',
  'Ctrl+A',
  'Ctrl+Z',
  'Ctrl+Y',
  'Ctrl+S',
]);

const SHORTCUT_CATEGORIES = ['Navigation', 'Chats', 'Editors', 'General'];

const SHORTCUT_REGISTRY = [
  // Navigation (N1..N4, T1..T2, R1..R2, Home, Page Back)
  { id: 'nav.split.right', legacyName: 'nav.split.right', label: 'Move to next split (right)', category: 'Navigation', defaultKeys: 'Ctrl+Alt+Right', scope: 'workspace', editable: true, allowRepeat: true, status: 'new' },
  { id: 'nav.split.left', legacyName: 'nav.split.left', label: 'Move to previous split (left)', category: 'Navigation', defaultKeys: 'Ctrl+Alt+Left', scope: 'workspace', editable: true, allowRepeat: true, status: 'new' },
  { id: 'nav.split.up', legacyName: 'nav.split.up', label: 'Move to split above', category: 'Navigation', defaultKeys: 'Ctrl+Alt+Up', scope: 'workspace', editable: true, allowRepeat: true, status: 'new' },
  { id: 'nav.split.down', legacyName: 'nav.split.down', label: 'Move to split below', category: 'Navigation', defaultKeys: 'Ctrl+Alt+Down', scope: 'workspace', editable: true, allowRepeat: true, status: 'new' },
  { id: 'nav.tab.next', legacyName: 'next-platform', label: 'Next tab inside active split', category: 'Navigation', defaultKeys: 'Ctrl+Tab', scope: 'workspace', editable: true, allowRepeat: true, status: 'built-in' },
  { id: 'nav.tab.prev', legacyName: 'previous-platform', label: 'Previous tab inside active split', category: 'Navigation', defaultKeys: 'Ctrl+Shift+Tab', scope: 'workspace', editable: true, allowRepeat: true, status: 'built-in' },
  { id: 'nav.split.return', legacyName: 'nav.split.return', label: 'Return to previous split', category: 'Navigation', defaultKeys: 'Ctrl+Alt+Backspace', scope: 'workspace', editable: true, allowRepeat: false, status: 'proposed' },
  { id: 'nav.tab.return', legacyName: 'nav.tab.return', label: 'Return to previous tab', category: 'Navigation', defaultKeys: 'Ctrl+Shift+Backspace', scope: 'workspace', editable: true, allowRepeat: false, status: 'proposed' },
  { id: 'nav.home', legacyName: 'home', label: 'Go to Tool box', category: 'Navigation', defaultKeys: 'Ctrl+H', scope: 'app-wide', editable: true, allowRepeat: false, status: 'built-in' },
  { id: 'view.back', legacyName: 'view-back', label: 'Go back inside page', category: 'Navigation', defaultKeys: 'Alt+Left', scope: 'workspace', editable: false, allowRepeat: false, passThrough: true, status: 'built-in' },

  // Chats (C1 + existing slots + close)
  { id: 'chat.reopen', legacyName: 'chat.reopen', label: 'Reopen last closed chat', category: 'Chats', defaultKeys: 'Ctrl+Shift+T', scope: 'app-wide', editable: true, allowRepeat: false, status: 'new' },
  { id: 'chat.close', legacyName: 'close-platform', label: 'Close current chat', category: 'Chats', defaultKeys: 'Ctrl+W', scope: 'workspace', editable: true, allowRepeat: false, status: 'built-in' },
  { id: 'chat.switch.1', legacyName: 'platform-1', label: 'Switch to 1st open chat', category: 'Chats', defaultKeys: 'Ctrl+1', scope: 'app-wide', editable: true, allowRepeat: false, status: 'built-in' },
  { id: 'chat.switch.2', legacyName: 'platform-2', label: 'Switch to 2nd open chat', category: 'Chats', defaultKeys: 'Ctrl+2', scope: 'app-wide', editable: true, allowRepeat: false, status: 'built-in' },
  { id: 'chat.switch.3', legacyName: 'platform-3', label: 'Switch to 3rd open chat', category: 'Chats', defaultKeys: 'Ctrl+3', scope: 'app-wide', editable: true, allowRepeat: false, status: 'built-in' },
  { id: 'chat.switch.4', legacyName: 'platform-4', label: 'Switch to 4th open chat', category: 'Chats', defaultKeys: 'Ctrl+4', scope: 'app-wide', editable: true, allowRepeat: false, status: 'built-in' },
  { id: 'chat.switch.5', legacyName: 'platform-5', label: 'Switch to 5th open chat', category: 'Chats', defaultKeys: 'Ctrl+5', scope: 'app-wide', editable: true, allowRepeat: false, status: 'built-in' },
  { id: 'chat.switch.6', legacyName: 'platform-6', label: 'Switch to 6th open chat', category: 'Chats', defaultKeys: 'Ctrl+6', scope: 'app-wide', editable: true, allowRepeat: false, status: 'built-in' },
  { id: 'chat.switch.7', legacyName: 'platform-7', label: 'Switch to 7th open chat', category: 'Chats', defaultKeys: 'Ctrl+7', scope: 'app-wide', editable: true, allowRepeat: false, status: 'built-in' },
  { id: 'chat.switch.8', legacyName: 'platform-8', label: 'Switch to 8th open chat', category: 'Chats', defaultKeys: 'Ctrl+8', scope: 'app-wide', editable: true, allowRepeat: false, status: 'built-in' },
  { id: 'chat.switch.9', legacyName: 'platform-9', label: 'Switch to 9th open chat', category: 'Chats', defaultKeys: 'Ctrl+9', scope: 'app-wide', editable: true, allowRepeat: false, status: 'built-in' },

  // Editors
  { id: 'editor.save', legacyName: 'editor-save', label: 'Save in open editor', category: 'Editors', defaultKeys: 'Ctrl+S', scope: 'editor-open', editable: false, allowRepeat: false, passThrough: true, status: 'built-in' },

  // General
  { id: 'view.reload', legacyName: 'reload', label: 'Reload current chat', category: 'General', defaultKeys: 'Ctrl+R', altKeys: ['F5'], scope: 'workspace', editable: true, allowRepeat: false, status: 'built-in' },
  { id: 'app.settings', legacyName: 'settings', label: 'Open Settings', category: 'General', defaultKeys: 'Ctrl+,', scope: 'app-wide', editable: true, allowRepeat: false, status: 'built-in' },
  { id: 'app.search', legacyName: 'search', label: 'Focus search bar', category: 'General', defaultKeys: 'Ctrl+K', scope: 'app-wide', editable: true, allowRepeat: false, status: 'new' },
  { id: 'app.sidebar', legacyName: 'toggle-sidebar', label: 'Collapse or expand sidebar', category: 'General', defaultKeys: 'Ctrl+B', scope: 'app-wide', editable: true, allowRepeat: false, status: 'built-in' },
  { id: 'app.profileMenu', legacyName: 'profile-menu', label: 'Open account menu', category: 'General', defaultKeys: 'Ctrl+Shift+P', scope: 'app-wide', editable: true, allowRepeat: false, status: 'built-in' },
  { id: 'app.undo', legacyName: 'undo', label: 'Undo last workspace change', category: 'General', defaultKeys: 'Ctrl+Z', scope: 'workspace', editable: false, allowRepeat: false, status: 'built-in' },
  { id: 'app.redo', legacyName: 'redo', label: 'Redo last workspace change', category: 'General', defaultKeys: 'Ctrl+Y', scope: 'workspace', editable: false, allowRepeat: false, status: 'built-in' },
  { id: 'view.zoomIn', legacyName: 'zoom-in', label: 'Zoom in', category: 'General', defaultKeys: 'Ctrl++', altKeys: ['Ctrl+Shift++', 'Ctrl+='], scope: 'workspace', editable: true, allowRepeat: true, status: 'built-in' },
  { id: 'view.zoomOut', legacyName: 'zoom-out', label: 'Zoom out', category: 'General', defaultKeys: 'Ctrl+-', scope: 'workspace', editable: true, allowRepeat: true, status: 'built-in' },
  { id: 'view.zoomReset', legacyName: 'zoom-reset', label: 'Reset zoom', category: 'General', defaultKeys: 'Ctrl+0', scope: 'workspace', editable: true, allowRepeat: false, status: 'built-in' },
  { id: 'app.fullscreen', legacyName: 'fullscreen', label: 'Toggle full screen', category: 'General', defaultKeys: 'F11', scope: 'app-wide', editable: true, allowRepeat: false, status: 'built-in' },
  { id: 'app.escape', legacyName: 'escape', label: 'Close dialog or overlay', category: 'General', defaultKeys: 'Esc', scope: 'box-open', editable: false, allowRepeat: false, status: 'built-in' },
];

const SPECIAL_KEY_NAMES = {
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  Escape: 'Esc',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Tab: 'Tab',
  Enter: 'Enter',
  ' ': 'Space',
  Spacebar: 'Space',
};

function normalizeKeyToken(rawKey) {
  if (!rawKey || typeof rawKey !== 'string') return '';
  if (SPECIAL_KEY_NAMES[rawKey]) return SPECIAL_KEY_NAMES[rawKey];
  const lower = rawKey.toLowerCase();
  if (lower === 'left' || lower === 'arrowleft') return 'Left';
  if (lower === 'right' || lower === 'arrowright') return 'Right';
  if (lower === 'up' || lower === 'arrowup') return 'Up';
  if (lower === 'down' || lower === 'arrowdown') return 'Down';
  if (lower === 'esc' || lower === 'escape') return 'Esc';
  if (lower === 'backspace') return 'Backspace';
  if (lower === 'delete' || lower === 'del') return 'Delete';
  if (lower === 'tab') return 'Tab';
  if (lower === 'space') return 'Space';
  if (/^f([1-9]|1[0-2])$/i.test(rawKey)) return rawKey.toUpperCase();
  if (rawKey.length === 1) return rawKey.toUpperCase();
  return rawKey;
}

function formatInputToCombo(input) {
  if (!input) return '';
  const rawKey = String(input.key || '');
  if (['Control', 'Alt', 'Shift', 'Meta', 'OS'].includes(rawKey)) return '';
  if (input.meta) return `Win+${normalizeKeyToken(rawKey)}`;

  const parts = [];
  if (input.control || input.ctrlKey) parts.push('Ctrl');
  if (input.alt || input.altKey) parts.push('Alt');
  if (input.shift || input.shiftKey) {
    // Wait: '+' on US keyboards often sets shiftKey=true when '=' is shifted;
    // keep Ctrl++ normalizing without Shift if key is literally '+' so Ctrl++ matches cleanly.
    if (rawKey !== '+' || parts.includes('Ctrl') === false || input.explicitShift) {
      if (!(rawKey === '+' && input.control && !input.alt)) parts.push('Shift');
    }
  }
  const token = normalizeKeyToken(rawKey);
  if (!token) return '';
  parts.push(token);
  return parts.join('+');
}

function normalizeComboString(combo) {
  if (typeof combo !== 'string' || !combo.trim()) return '';
  const tokens = combo.trim().split('+').map((t) => t.trim()).filter(Boolean);
  if (tokens.length === 0) return '';
  // Handle literal trailing '+' like "Ctrl++"
  let mainKey = tokens[tokens.length - 1];
  let modTokens = tokens.slice(0, -1);
  if (combo.endsWith('++')) {
    mainKey = '+';
    modTokens = combo.slice(0, -2).split('+').map((t) => t.trim()).filter(Boolean);
  }
  const hasWin = modTokens.some((m) => /^(win|meta|cmd)$/i.test(m));
  if (hasWin) return `Win+${normalizeKeyToken(mainKey)}`;
  const hasCtrl = modTokens.some((m) => /^(ctrl|control)$/i.test(m));
  const hasAlt = modTokens.some((m) => /^alt$/i.test(m));
  const hasShift = modTokens.some((m) => /^shift$/i.test(m));
  const parts = [];
  if (hasCtrl) parts.push('Ctrl');
  if (hasAlt) parts.push('Alt');
  if (hasShift) parts.push('Shift');
  const normMain = normalizeKeyToken(mainKey);
  if (!normMain || ['Ctrl', 'Alt', 'Shift', 'Win'].includes(normMain)) return '';
  parts.push(normMain);
  return parts.join('+');
}

function isValidSavedCombo(combo) {
  const norm = normalizeComboString(combo);
  if (!norm) return false;
  if (norm.startsWith('Win+') || RESERVED_WINDOWS_KEYS.has(norm) || TEXT_EDITING_KEYS.has(norm)) return false;
  if (norm === 'Esc' || norm === 'Alt+Left') return false;
  const hasModifier = /^(Ctrl|Alt|Shift)\+/.test(norm);
  const isFunctionKey = /^F([1-9]|1[0-2])$/.test(norm);
  return hasModifier || isFunctionKey;
}

function resolveShortcuts(overrides = {}) {
  const safeOverrides = overrides && typeof overrides === 'object' && !Array.isArray(overrides) ? overrides : {};
  return SHORTCUT_REGISTRY.map((entry) => {
    let keys = entry.defaultKeys;
    const saved = safeOverrides[entry.id];
    if (entry.editable && typeof saved === 'string' && isValidSavedCombo(saved)) {
      keys = normalizeComboString(saved);
    }
    return { ...entry, keys };
  });
}

function findConflict(combo, targetId, overrides = {}) {
  const norm = normalizeComboString(combo);
  if (!norm) return null;
  const resolved = resolveShortcuts(overrides);
  return resolved.find((entry) => {
    if (entry.id === targetId) return false;
    if (entry.keys === norm) return true;
    return Array.isArray(entry.altKeys) && entry.altKeys.includes(norm);
  }) || null;
}

function validateCandidateCombo(rawCombo, targetId, overrides = {}) {
  const norm = normalizeComboString(rawCombo);
  if (!norm) return { valid: false, errorKey: 'keys.needModifier', reason: 'empty' };
  if (norm.startsWith('Win+') || RESERVED_WINDOWS_KEYS.has(norm)) {
    return { valid: false, errorKey: 'keys.reserved', reason: 'windows-reserved', keys: norm };
  }
  if (TEXT_EDITING_KEYS.has(norm)) {
    return { valid: false, errorKey: 'keys.reserved', reason: 'editing-reserved', keys: norm };
  }
  const hasModifier = /^(Ctrl|Alt|Shift)\+/.test(norm);
  const isFunctionKey = /^F([1-9]|1[0-2])$/.test(norm);
  if (!hasModifier && !isFunctionKey) {
    return { valid: false, errorKey: 'keys.needModifier', reason: 'no-modifier', keys: norm };
  }
  if (norm === 'Esc' || norm === 'Alt+Left') {
    return { valid: false, errorKey: 'keys.reserved', reason: 'protected-key', keys: norm };
  }
  const conflictEntry = findConflict(norm, targetId, overrides);
  if (conflictEntry) {
    return { valid: false, conflictEntry, keys: norm };
  }
  return { valid: true, keys: norm };
}

function matchShortcutFromInput(input, overrides = {}) {
  if (!input || input.type !== 'keyDown') return null;
  const rawKey = String(input.key || '');
  const isRepeat = Boolean(input.isAutoRepeat || input.repeat);

  // Build candidate normalized combo strings to handle '+' / Shift variations cleanly.
  const combo = formatInputToCombo(input);
  if (!combo || combo.startsWith('Win+')) return null;

  const resolved = resolveShortcuts(overrides);
  const matched = resolved.find((entry) => {
    if (entry.passThrough) return false;
    if (entry.keys === combo) return true;
    if (Array.isArray(entry.altKeys) && entry.altKeys.includes(combo)) return true;
    // Also match Shift++ against Ctrl++ if Ctrl+Shift+= produces '+' on US keyboards
    if (rawKey === '+' && input.control && !input.alt && entry.keys === 'Ctrl++') return true;
    // Match Ctrl+_ against Ctrl+- if shift held accidentally? Wait: existing shortcuts.js mapped '_' to zoom-out without shift, keep exact match.
    return false;
  });

  if (!matched) return null;
  if (isRepeat && !matched.allowRepeat) return null;
  return matched;
}

module.exports = {
  SHORTCUT_CATEGORIES,
  SHORTCUT_REGISTRY,
  RESERVED_WINDOWS_KEYS,
  TEXT_EDITING_KEYS,
  normalizeComboString,
  formatInputToCombo,
  isValidSavedCombo,
  resolveShortcuts,
  findConflict,
  validateCandidateCombo,
  matchShortcutFromInput,
};
