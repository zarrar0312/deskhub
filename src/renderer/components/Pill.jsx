// One pill in the open-platform strip (Box 1 2.5.2): state dot, name, close button.
// It looks nothing like a browser tab: fully rounded, no tab shape.

import React from 'react';
import Icon from './Icon.jsx';

export default function Pill({ item, name, active, onSelect, onClose, onContextMenu, onDragStart, onDrop }) {
  const sleeping = item.state === 'sleeping';
  return (
    <div
      className={`pill${active ? ' active' : ''}`}
      draggable
      onDragStart={onDragStart}
      onDragOver={(event) => event.preventDefault()}
      onDrop={onDrop}
      onContextMenu={onContextMenu}
      onAuxClick={(event) => { if (event.button === 1) onClose(); }}
    >
      <button type="button" className="pill-main" onClick={onSelect} aria-label={`${name}, ${sleeping ? 'sleeping' : 'open'}`} aria-pressed={active}>
        <span className={`state-dot${sleeping ? ' hollow' : ''}`} aria-hidden="true" />
        <span className="pill-name">{name}</span>
      </button>
      <button type="button" className="pill-close" onClick={onClose} aria-label={`Close ${name}`}>
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}
