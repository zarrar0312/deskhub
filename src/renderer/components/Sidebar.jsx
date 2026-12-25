// Left navigation (03.1.3):
// Top: sidebar toggle, Tool box, Tool explorer.
// Bottom: Settings (gear icon). No profiles, no file tree in sidebar.

import React from 'react';
import { useApp } from '../state/AppContext.jsx';
import NavItem from './NavItem.jsx';
import Icon from './Icon.jsx';

export default function Sidebar() {
  const { state, actions } = useApp();
  const collapsed = state.sidebarCollapsed;

  return (
    <nav className={`sidebar${collapsed ? ' collapsed' : ''}`} aria-label="Main navigation">
      <div className="app-mark" style={{ display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'space-between', paddingRight: collapsed ? 0 : 4 }}>
        {!collapsed && <span>Deskhub</span>}
        <button
          type="button"
          className="icon-button"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={() => actions.toggleSidebar()}
        >
          <Icon name="panel-left" size={18} />
        </button>
      </div>
      <NavItem icon="home" label="Tool box" active={state.screen === 'home'} collapsed={collapsed} onClick={() => actions.goHome()} />
      <NavItem
        icon="layers"
        label="Tool explorer"
        active={state.screen === 'platform'}
        collapsed={collapsed}
        badge={state.open.length}
        onClick={() => actions.openExplorer()}
      />
      <NavItem
        icon="layers"
        label="Library"
        active={state.screen === 'library'}
        collapsed={collapsed}
        onClick={() => actions.openLibrary()}
      />
      <NavItem
        icon="bot"
        label="Local AI"
        active={state.screen === 'local-ai'}
        collapsed={collapsed}
        onClick={() => actions.openLocalAi()}
      />
      <NavItem
        icon="grid"
        label="AI Models"
        active={state.screen === 'ai-models'}
        collapsed={collapsed}
        onClick={() => actions.openAiModels()}
      />
      <div className="sidebar-spacer" />
      <NavItem icon="settings" label="Settings" active={state.screen === 'settings' || state.screen === 'policy'} collapsed={collapsed} onClick={() => actions.openSettings('general')} />
    </nav>
  );
}
