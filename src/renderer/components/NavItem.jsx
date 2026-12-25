// One row in the left navigation (Box 1 2.3.5). It shows an icon and a label, and
// handles the default, hover, active, focus and disabled states through CSS.

import React from 'react';
import Icon from './Icon.jsx';

export default function NavItem({ icon, label, active, collapsed, onClick, trailing, badge, ariaExpanded }) {
  return (
    <button
      type="button"
      className={`nav-item${active ? ' active' : ''}`}
      onClick={onClick}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      aria-expanded={ariaExpanded}
      data-tooltip={collapsed ? label : undefined}
    >
      <Icon name={icon} />
      {!collapsed && <span className="nav-label">{label}</span>}
      {!collapsed && trailing}
      {collapsed && badge > 0 && <span className="nav-badge" aria-hidden="true">{badge}</span>}
    </button>
  );
}
