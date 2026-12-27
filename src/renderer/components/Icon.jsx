// Monoline icon set: 18px, 1.5px stroke, drawn in the current text colour (Box 1 2.3.7).

import React from 'react';

const PATHS = {
  home: 'M3 9.5 9 4l6 5.5V15a1 1 0 0 1-1 1h-3v-4H7v4H4a1 1 0 0 1-1-1z',
  layers: 'M9 3 2.5 6.5 9 10l6.5-3.5zM2.5 9.5 9 13l6.5-3.5M2.5 12.5 9 16l6.5-3.5',
  settings: 'M9 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 2v2M9 14v2M2 9h2M14 9h2M4 4l1.4 1.4M12.6 12.6 14 14M14 4l-1.4 1.4M5.4 12.6 4 14',
  'chevron-down': 'm4.5 7 4.5 4.5L13.5 7',
  'chevron-right': 'm7 4.5 4.5 4.5L7 13.5',
  'chevron-left': 'm11 4.5-4.5 4.5L11 13.5',
  close: 'm4.5 4.5 9 9M13.5 4.5l-9 9',
  lock: 'M5 8V6a4 4 0 0 1 8 0v2M4 8h10v7H4z',
  warning: 'M9 3 16 15H2zM9 7.5v3.5M9 13h.01',
  reload: 'M14.5 9a5.5 5.5 0 1 1-1.6-3.9M14.5 3v3h-3',
  check: 'm4 9.5 3.5 3.5L14 5.5',
  split: 'M2.5 3.5h13v11h-13zM9 3.5v11',
  'split-vertical': 'M2.5 3.5h13v11h-13zM2.5 9h13',
  trash: 'M4 5h10M7 5V3.5h4V5M5.5 5v9.5h7V5',
  undo: 'M6.5 5 3 8.5 6.5 12M3.5 8.5h7a3.5 3.5 0 0 1 0 7H9',
  redo: 'm11.5 5 3.5 3.5-3.5 3.5M14.5 8.5h-7a3.5 3.5 0 0 0 0 7H9',
  'panel-left': 'M2.5 3.5h13v11h-13zM6.5 3.5v11',
  bot: 'M4 6.5h10a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 13V8A1.5 1.5 0 0 1 4 6.5zM9 3v3.5M6.5 10h.01M11.5 10h.01',
  grid: 'M3 3h5v5H3zM10 3h5v5h-5zM3 10h5v5H3zM10 10h5v5h-5z',
  list: 'M6 4.5h9M6 9h9M6 13.5h9M3 4.5h.01M3 9h.01M3 13.5h.01',
  search: 'M8 13.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM12.2 12.2 15.5 15.5',
  sun: 'M9 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9 2v1.5M9 14.5V16M2 9h1.5M14.5 9H16M4 4l1.1 1.1M12.9 12.9 14 14M14 4l-1.1 1.1M5.1 12.9 4 14',
  moon: 'M14.5 10.8A5.8 5.8 0 0 1 7.2 3.5 5.8 5.8 0 1 0 14.5 10.8z',
  bell: 'M5 7.5a4 4 0 0 1 8 0c0 3.2 1.2 4.5 1.5 5H3.5c.3-.5 1.5-1.8 1.5-5zM7.5 14.5a1.5 1.5 0 0 0 3 0',
  plus: 'M9 3.5v11M3.5 9h11',
  sparkles: 'M9 2.5 10.5 6.5 14.5 8 10.5 9.5 9 13.5 7.5 9.5 3.5 8 7.5 6.5z',
};

export default function Icon({ name, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name] || PATHS.grid} />
    </svg>
  );
}
