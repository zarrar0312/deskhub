// The shell's root: theme, layout, window title, shortcuts, and which screen is shown.

import React, { useEffect, useRef, useState } from 'react';
import { useApp } from './state/AppContext.jsx';
import { matchShortcutFromInput } from '../shared/shortcut-registry.js';
import Sidebar from './components/Sidebar.jsx';
import TitleBar from './components/TitleBar.jsx';
import OpenStrip from './components/OpenStrip.jsx';
import Banner from './components/Banner.jsx';
import ToastHost from './components/Toast.jsx';
import Dialog from './components/Dialog.jsx';
import MenuHost from './components/MenuHost.jsx';
import ProfilePicker from './components/ProfilePicker.jsx';
import SignInModal from './components/SignInModal.jsx';
import Home from './screens/Home.jsx';
import Library from './screens/Library.jsx';
import SettingsPane from './screens/SettingsPane.jsx';
import PlatformScreen from './screens/PlatformScreen.jsx';
import PolicyPage from './screens/PolicyPage.jsx';
import AiChatPage from './components/AiChatPage.jsx';
import ManagementPage from './components/ManagementPage.jsx';
import PrecisionSearchBar from './components/PrecisionSearchBar.jsx';

const FONT_SCALE = { small: 0.92, medium: 1, large: 1.12 };

function useShellAppearance(settings) {
  useEffect(() => {
    if (!settings) return undefined;
    const root = document.documentElement;
    const dark = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const theme = settings.appearance.theme === 'light' || settings.appearance.theme === 'dark'
        ? settings.appearance.theme
        : (dark.matches ? 'dark' : 'light');
      root.setAttribute('data-theme', theme);
      try { window.localStorage.setItem('deskhub-theme', theme); } catch (_) {}
    };
    apply();
    dark.addEventListener('change', apply);
    root.setAttribute('data-accent', settings.appearance.accent);
    root.setAttribute('data-reduce-motion', String(settings.appearance.reduceMotion));
    root.style.setProperty('--font-scale', String(FONT_SCALE[settings.appearance.fontSize]));
    return () => dark.removeEventListener('change', apply);
  }, [settings]);
}

function dispatchShortcutAction(name, state, actions, searchInputRef) {
  const { open, activeId, screen, dialog, menu, firstLaunchOpen, authFlow } = state;
  const modalOpen = Boolean(dialog) || Boolean(firstLaunchOpen) || authFlow?.stage !== 'idle' || Boolean(document.querySelector('.scrim'));
  if (name === 'escape') {
    if (dialog) actions.closeDialog();
    else if (menu) actions.closeMenu();
    return;
  }
  if (modalOpen || menu || screen === 'picker') return;
  if (name === 'search') {
    if (screen === 'home' && searchInputRef?.current) {
      searchInputRef.current.focus();
      searchInputRef.current.select();
    }
    return;
  }
  const focusOpen = (index) => { if (open[index]) actions.showPlatform(open[index].platformId); };
  const currentIndex = open.findIndex((item) => item.platformId === activeId);
  if (name.startsWith('platform-')) focusOpen(Number(name.slice(9)) - 1);
  else if (name === 'next-platform') {
    if (screen === 'platform' && state.panes.length) actions.stepPaneTab(1);
    else if (open.length) focusOpen((currentIndex + 1) % open.length);
  } else if (name === 'previous-platform') {
    if (screen === 'platform' && state.panes.length) actions.stepPaneTab(-1);
    else if (open.length) focusOpen((currentIndex - 1 + open.length) % open.length);
  } else if (name === 'nav.split.right') actions.focusPaneRelative('right');
  else if (name === 'nav.split.left') actions.focusPaneRelative('left');
  else if (name === 'nav.split.up') actions.focusPaneRelative('up');
  else if (name === 'nav.split.down') actions.focusPaneRelative('down');
  else if (name === 'nav.split.return') actions.returnPreviousSplit();
  else if (name === 'nav.tab.return') actions.returnPreviousTab();
  else if (name === 'chat.reopen') actions.reopenClosedChat();
  else if (name === 'close-platform' && screen === 'platform' && activeId) actions.closePlatform(activeId);
  else if (name === 'reload' && screen === 'platform' && activeId) actions.reloadPlatform(activeId);
  else if (name === 'home') actions.goHome();
  else if (name === 'settings') actions.openSettings();
  else if (name === 'toggle-sidebar') actions.toggleSidebar();
  else if (name === 'undo') actions.undo();
  else if (name === 'redo') actions.redo();
  else if (name === 'profile-menu') actions.openMenu({ kind: 'profile' });
  else if (name === 'zoom-in') actions.zoomActive('in');
  else if (name === 'zoom-out') actions.zoomActive('out');
  else if (name === 'zoom-reset') actions.zoomActive('reset');
}

function useShortcuts(state, actions, searchInputRef) {
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    return window.deskhub.events.onShortcut(({ name }) => {
      dispatchShortcutAction(name, stateRef.current, actions, searchInputRef);
    });
  }, [actions, searchInputRef]);

  useEffect(() => {
    const onKey = (e) => {
      const s = stateRef.current;
      if (Boolean(s.dialog) || Boolean(s.firstLaunchOpen) || s.authFlow?.stage !== 'idle' || Boolean(document.querySelector('.scrim'))) return;
      const matched = matchShortcutFromInput({
        type: 'keyDown',
        key: e.key,
        control: e.ctrlKey || e.metaKey,
        alt: e.altKey,
        shift: e.shiftKey,
        isAutoRepeat: e.repeat,
      }, s.settings?.shortcuts || {});
      if (!matched || matched.id === 'app.escape') return;
      if (matched.id !== 'app.search' && e.target.closest('input, textarea, [contenteditable="true"]')) return;
      e.preventDefault();
      dispatchShortcutAction(matched.legacyName, s, actions, searchInputRef);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actions, searchInputRef]);
}

export default function App() {
  const { state, actions } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchStats, setSearchStats] = useState({ matchCount: 0, totalCount: 0, demoQueries: [] });
  const openTopMatchRef = useRef(null);
  const searchInputRef = useRef(null);
  useShellAppearance(state.settings);
  useShortcuts(state, actions, searchInputRef);

  const activeItem = state.open.find((item) => item.platformId === state.activeId);
  const title = state.screen === 'platform' && activeItem ? `${actions.platformName(activeItem.platformId)} · DeskHub` : state.screen === 'settings' || state.screen === 'policy' ? 'Settings · DeskHub' : 'DeskHub';

  useEffect(() => {
    window.deskhub.app.setTitle(title);
  }, [title]);

  // Dialogs and menus step the platform view aside so they are never hidden behind it.
  const covering = Boolean(state.dialog) || Boolean(state.menu) || Boolean(state.firstLaunchOpen) || state.authFlow?.stage !== 'idle';
  useEffect(() => {
    window.deskhub.overlay.setOverlayActive(covering);
  }, [covering]);

  useEffect(() => {
    if (!state.menu) return undefined;
    const close = (event) => { if (!event.target.closest('.menu, .nav-item.profile-row, .pill.more-pill')) actions.closeMenu(); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [state.menu, actions]);

  if (!state.ready || state.screen === 'loading') return <div className="app" />;
  if (state.screen === 'picker') return <ProfilePicker />;

  return (
    <div className="window-shell">
      <TitleBar />
      <div id="deskhub-app-shell" className="app">
      <Sidebar />
      <div className="main-column">
        <OpenStrip />
        {state.banners.map((code) => <Banner key={code} code={code} />)}
        <main className={`main-area${state.screen === 'platform' ? ' platform' : ''}`}>
          {state.screen === 'home' && (
            <Home
              searchQuery={searchQuery}
              onClearSearch={() => setSearchQuery('')}
              onSearchStats={setSearchStats}
              openTopMatchRef={openTopMatchRef}
            />
          )}
          {state.screen === 'library' && <Library />}
          {state.screen === 'local-ai' && <AiChatPage initialMode={state.aiMode || 'chat'} />}
          {state.screen === 'ai-models' && <ManagementPage />}
          {state.screen === 'settings' && <SettingsPane />}
          {state.screen === 'policy' && <PolicyPage />}
          {state.screen === 'platform' && <PlatformScreen />}
        </main>
        <MenuHost />
        <ToastHost />
      </div>
      {state.screen === 'home' && (
        <PrecisionSearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          onClear={() => setSearchQuery('')}
          onOpenTopMatch={() => openTopMatchRef.current?.()}
          matchCount={searchStats.matchCount}
          inputRefExternal={searchInputRef}
          sidebarCollapsed={state.sidebarCollapsed}
        />
      )}
      {state.dialog && <Dialog />}
      <SignInModal
        open={state.firstLaunchOpen}
        firstLaunch
        onClose={() => {
          actions.clearAuthError();
          actions.closeFirstLaunch();
        }}
        onGuest={() => {
          actions.clearAuthError();
          actions.closeFirstLaunch();
        }}
        onSuccess={() => actions.closeFirstLaunch()}
      />
      </div>
    </div>
  );
}
