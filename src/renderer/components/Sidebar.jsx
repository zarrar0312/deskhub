// Left navigation rail: DeskHub brand lockup, primary navigation, and Settings dock.

import React from 'react';
import { useApp } from '../state/AppContext.jsx';
import NavItem from './NavItem.jsx';
import Icon from './Icon.jsx';

export default function Sidebar() {
  const { state, actions } = useApp();
  const collapsed = state.sidebarCollapsed;

  return (
    <nav className={`sidebar${collapsed ? ' collapsed' : ''}`} aria-label="Main navigation">
      <div className={`app-mark${collapsed ? ' short' : ''}`}>
        {!collapsed && (
          <span className="brand-lockup">
            <span className="brand-logo-tile" aria-hidden="true">D</span>
            <span>DeskHub</span>
          </span>
        )}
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
        icon="grid"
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
        icon="sparkles"
        label="AI Models"
        active={state.screen === 'ai-models'}
        collapsed={collapsed}
        onClick={() => actions.openAiModels()}
      />
      <div className="sidebar-spacer" />
      <div className="sidebar-footer">
        <NavItem icon="settings" label="Settings" active={state.screen === 'settings' || state.screen === 'policy'} collapsed={collapsed} onClick={() => actions.openSettings('general')} />
        {!collapsed && (
          <div className="sidebar-meta">
            <span>v0.1.0</span>
          </div>
        )}
      </div>
    </nav>
  );
}
