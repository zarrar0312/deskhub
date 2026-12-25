// Context menus drawn in the shell: the pill menu and the "More" list (Box 1 2.5.4 and 2.5.7).
// While one is open the platform view steps aside so the menu is not hidden behind it.

import React from 'react';
import { useApp } from '../state/AppContext.jsx';

export default function MenuHost() {
  const { state, actions } = useApp();
  const { menu } = state;
  if (!menu || (menu.kind !== 'pill' && menu.kind !== 'more')) return null;
  const left = Math.max(8, menu.x || 8);

  if (menu.kind === 'more') {
    const shown = state.open;
    return (
      <div className="menu strip-menu" role="menu" aria-label="Open platforms" style={{ left }}>
        {shown.map((item) => (
          <button type="button" role="menuitem" key={item.platformId} className="menu-item" onClick={() => { actions.closeMenu(); actions.showPlatform(item.platformId); }}>
            <span className={`state-dot${item.state === 'sleeping' ? ' hollow' : ''}`} aria-hidden="true" />
            <span className="menu-label">{actions.platformName(item.platformId)}</span>
          </button>
        ))}
      </div>
    );
  }

  const id = menu.platformId;
  const run = (work) => () => { actions.closeMenu(); work(); };
  return (
    <div className="menu strip-menu" role="menu" aria-label={`${actions.platformName(id)} options`} style={{ left }}>
      <button type="button" role="menuitem" className="menu-item" onClick={run(() => actions.reloadPlatform(id))}><span className="menu-label">Reload</span></button>
      <button type="button" role="menuitem" className="menu-item" onClick={run(() => actions.sleepPlatform(id))}><span className="menu-label">Sleep</span></button>
      <button type="button" role="menuitem" className="menu-item" onClick={run(() => actions.closePlatform(id))}><span className="menu-label">Close</span></button>
      <button type="button" role="menuitem" className="menu-item" onClick={run(() => actions.closeOthers(id))}><span className="menu-label">Close others</span></button>
    </div>
  );
}
