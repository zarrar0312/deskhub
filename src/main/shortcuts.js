// App-level keyboard shortcuts intercepted before the active web page receives them
// (Box 1 2.13, E-21, E-22, E-25). All keys are declared in shared/shortcut-registry.js.

const { matchShortcutFromInput } = require('../shared/shortcut-registry');

function matchShortcut(input, overrides = {}) {
  const matched = matchShortcutFromInput(input, overrides);
  return matched ? matched.legacyName : null;
}

function attachShortcuts(webContents, onShortcut, getOverrides = () => ({}), isBlocked = () => false) {
  webContents.on('before-input-event', (event, input) => {
    if (typeof isBlocked === 'function' && isBlocked()) return;
    const overrides = typeof getOverrides === 'function' ? getOverrides() : {};
    const matched = matchShortcutFromInput(input, overrides);
    if (!matched) return;
    if (matched.id === 'app.escape') {
      onShortcut(matched.legacyName, matched.id);
      return;
    }
    event.preventDefault();
    onShortcut(matched.legacyName, matched.id);
  });
}

module.exports = { matchShortcut, attachShortcuts };
