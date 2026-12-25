// Remembers and restores the window position, size and maximised state (Box 1 2.1.4).
// Pure decision logic here; main.js does the saving.

const { WINDOW_DEFAULTS } = require('../shared/constants');

function overlaps(saved, area) {
  return saved.x < area.x + area.width && saved.x + saved.width > area.x && saved.y < area.y + area.height && saved.y + saved.height > area.y;
}

// If the saved display no longer exists, open centred at the default size.
function pickWindowBounds(saved, displayAreas) {
  const fallback = { width: WINDOW_DEFAULTS.width, height: WINDOW_DEFAULTS.height, centred: true };
  if (!saved || saved.x === null || saved.y === null || saved.x === undefined || saved.y === undefined) {
    return { ...fallback, maximised: false };
  }
  const rect = { x: saved.x, y: saved.y, width: saved.width, height: saved.height };
  if (!displayAreas.some((area) => overlaps(rect, area))) return fallback;
  return {
    x: saved.x,
    y: saved.y,
    width: Math.max(saved.width, WINDOW_DEFAULTS.minWidth),
    height: Math.max(saved.height, WINDOW_DEFAULTS.minHeight),
    centred: false,
    maximised: Boolean(saved.maximised),
  };
}

module.exports = { pickWindowBounds };
