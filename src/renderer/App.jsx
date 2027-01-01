// DeskHub shell root: Frame, 44px TitleBar, collapsible Side Rail, white rounded panel,
// Search Bar v2, Home v2, NotificationPanel & ProfileDropdown portals, shortcuts, and Rewind capture.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from './state/AppContext.jsx';
import { matchShortcutFromInput } from '../shared/shortcut-registry.js';
import { loadSearchUseCounts } from './state/platform-search.js';
import Sidebar from './components/Sidebar.jsx';
import TitleBar from './components/TitleBar.jsx';
import OpenStrip from './components/OpenStrip.jsx';
import Banner from './components/Banner.jsx';
import ToastHost from './components/Toast.jsx';
import Dialog from './components/Dialog.jsx';
import MenuHost from './components/MenuHost.jsx';
import ProfilePicker from './components/ProfilePicker.jsx';
import SignInModal from './components/SignInModal.jsx';
import NotificationPanel from './components/NotificationPanel.jsx';
import ProfileDropdown from './components/ProfileDropdown.jsx';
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

function dispatchShortcutAction(name, state, actions, searchInputRef, onTogglePin) {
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
  else if (name === 'toggle-sidebar') onTogglePin?.();
  else if (name === 'undo') actions.undo();
  else if (name === 'redo') actions.redo();
  else if (name === 'profile-menu') actions.openMenu({ kind: 'profile' });
  else if (name === 'zoom-in') actions.zoomActive('in');
  else if (name === 'zoom-out') actions.zoomActive('out');
  else if (name === 'zoom-reset') actions.zoomActive('reset');
}

function useShortcuts(state, actions, searchInputRef, onTogglePin) {
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    return window.deskhub.events.onShortcut(({ name }) => {
      dispatchShortcutAction(name, stateRef.current, actions, searchInputRef, onTogglePin);
    });
  }, [actions, searchInputRef, onTogglePin]);

  useEffect(() => {
    const onKey = (e) => {
      const s = stateRef.current;
      if (Boolean(s.dialog) || Boolean(s.firstLaunchOpen) || s.authFlow?.stage !== 'idle' || Boolean(document.querySelector('.scrim'))) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b' && !e.target.closest('input, textarea, [contenteditable="true"]')) {
        e.preventDefault();
        onTogglePin?.();
        return;
      }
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
      dispatchShortcutAction(matched.legacyName, s, actions, searchInputRef, onTogglePin);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actions, searchInputRef, onTogglePin]);
}

export default function App() {
  const { state, actions } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchStats, setSearchStats] = useState({ matchCount: 0, totalCount: 0, demoQueries: [] });
  const [homeState, setHomeState] = useState(null);
  const [fetchedIcons, setFetchedIcons] = useState({});
  const [selectedCardIds, setSelectedCardIds] = useState([]);
  const [undoState, setUndoState] = useState(null);
  const [copyHint, setCopyHint] = useState(null);

  // Notifications & Accounts (shared between Home header, Rail account orb, and ProfileDropdown)
  const bellRef = useRef(null);
  const railAccountRef = useRef(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifState, setNotifState] = useState({ items: [], unreadCount: 0, lastCheckedAt: null, loading: false });
  const [accountsList, setAccountsList] = useState([]);
  const [avatarError, setAvatarError] = useState(null);
  const [theme, setTheme] = useState(() => document.documentElement.getAttribute('data-theme') || 'light');

  const openTopMatchRef = useRef(null);
  const focusCardsRef = useRef(null);
  const searchInputRef = useRef(null);
  const undoHandlersRef = useRef({ restore: null, expire: null });
  const homeActionsRef = useRef({ openSelectedSideBySide: null, moveSelected: null, removeSelected: null });
  const copyHintTimerRef = useRef(null);
  const fetchedReqRef = useRef(new Set());

  const railPinned = Boolean(homeState?.prefs?.railPinned);

  const handleTogglePin = useCallback(async () => {
    const nextPinned = !Boolean(homeState?.prefs?.railPinned);
    setHomeState((prev) => (prev ? { ...prev, prefs: { ...prev.prefs, railPinned: nextPinned } } : { prefs: { railPinned: nextPinned } }));
    const res = await window.deskhub?.home?.setPrefs?.({ railPinned: nextPinned });
    if (res?.ok) setHomeState(res.data);
  }, [homeState?.prefs?.railPinned]);

  useShellAppearance(state.settings);
  useShortcuts(state, actions, searchInputRef, handleTogglePin);

  // Keep local theme in sync with <html data-theme>
  useEffect(() => {
    const sync = () => {
      const attr = document.documentElement.getAttribute('data-theme');
      if (attr === 'light' || attr === 'dark') setTheme(attr);
    };
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);

  // Load homeState, cached platform icons, notifications, and accounts
  useEffect(() => {
    const bridge = window.deskhub;
    if (!bridge) return undefined;
    let cancelled = false;

    bridge.home?.getState?.().then((res) => { if (!cancelled && res?.ok) setHomeState(res.data); }).catch(() => {});
    bridge.icons?.listCached?.().then((res) => { if (!cancelled && res?.ok && res.data) setFetchedIcons(res.data); }).catch(() => {});
    bridge.notifications?.list?.().then((res) => { if (!cancelled && res?.ok && res.data) setNotifState(res.data); }).catch(() => {});
    bridge.accounts?.list?.().then((res) => { if (!cancelled && res?.ok && Array.isArray(res.data?.accounts)) setAccountsList(res.data.accounts); }).catch(() => {});
    bridge.theme?.get?.().then((res) => {
      if (!cancelled && res?.ok && (res.data?.theme === 'light' || res.data?.theme === 'dark')) {
        setTheme(res.data.theme);
        document.documentElement.setAttribute('data-theme', res.data.theme);
      }
    }).catch(() => {});

    const stops = [
      bridge.events?.onNotificationsUpdated?.((p) => { if (p && Array.isArray(p.items)) setNotifState(p); }),
      bridge.events?.onAccountsUpdated?.((p) => { if (p && Array.isArray(p.accounts)) setAccountsList(p.accounts); }),
      bridge.events?.onPlatformIconUpdated?.((p) => {
        if (p?.host && p?.dataUrl) setFetchedIcons((prev) => ({ ...prev, [p.host]: p.dataUrl }));
      }),
    ].filter(Boolean);

    return () => {
      cancelled = true;
      stops.forEach((fn) => fn());
    };
  }, [state.profiles]);

  const handleFetchIcon = useCallback((rawUrl) => {
    if (!rawUrl || fetchedReqRef.current.has(rawUrl)) return;
    let host = '';
    try { host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, ''); } catch { return; }
    if (!host || host === '127.0.0.1' || host === 'localhost') return;
    fetchedReqRef.current.add(rawUrl);
    window.deskhub?.icons?.fetchForUrl?.(rawUrl).then((res) => {
      if (res?.ok && res.data?.dataUrl) {
        setFetchedIcons((prev) => ({ ...prev, [host]: res.data.dataUrl }));
      }
    }).catch(() => {});
  }, []);

  // Rewind snapshot capture: 2s after pane arrangement changes (Feature 9)
  useEffect(() => {
    const activePanes = (state.panes || []).filter((p) => p.platformId);
    if (activePanes.length === 0) return undefined;
    const timer = setTimeout(() => {
      const payload = activePanes.map((p) => {
        const openItem = state.open.find((o) => o.platformId === p.platformId);
        return {
          platformId: p.platformId,
          accountId: openItem?.profileId || homeState?.platformMeta?.[p.platformId]?.accountId || null,
          url: openItem?.host || '',
        };
      });
      window.deskhub?.home?.pushRewind?.({ panes: payload, direction: state.splitDirection || 'horizontal' })
        .then((res) => { if (res?.ok) setHomeState(res.data); })
        .catch(() => {});
    }, 2000);
    return () => clearTimeout(timer);
  }, [state.panes, state.splitDirection]); // eslint-disable-line react-hooks/exhaustive-deps

  // Window title
  const activeItem = state.open.find((item) => item.platformId === state.activeId);
  const title = state.screen === 'platform' && activeItem ? `${actions.platformName(activeItem.platformId)} · DeskHub` : state.screen === 'settings' || state.screen === 'policy' ? 'Settings · DeskHub' : 'DeskHub';
  useEffect(() => { window.deskhub.app.setTitle(title); }, [title]);

  // Step platform views aside when overlays/dropdowns/modals cover them
  const covering = Boolean(state.dialog) || Boolean(state.menu) || Boolean(state.firstLaunchOpen) || state.authFlow?.stage !== 'idle' || notifOpen || profileOpen;
  useEffect(() => { window.deskhub.overlay.setOverlayActive(covering); }, [covering]);

  useEffect(() => {
    if (!state.menu) return undefined;
    const close = (event) => { if (!event.target.closest('.menu, .nav-item.profile-row, .pill.more-pill')) actions.closeMenu(); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [state.menu, actions]);

  // Clear copy hint on paste event or 8s timeout
  useEffect(() => {
    if (!copyHint) return undefined;
    const onPaste = () => setCopyHint(null);
    window.addEventListener('paste', onPaste, true);
    if (copyHintTimerRef.current) clearTimeout(copyHintTimerRef.current);
    copyHintTimerRef.current = setTimeout(() => setCopyHint(null), 8000);
    return () => {
      window.removeEventListener('paste', onPaste, true);
      if (copyHintTimerRef.current) clearTimeout(copyHintTimerRef.current);
    };
  }, [copyHint]);

  const currentAccount = accountsList.find((a) => a.current)
    || accountsList[0]
    || (state.profiles?.[0]
      ? { id: state.profiles[0].id, displayName: state.profiles[0].displayName, email: state.profiles[0].email || '', avatarUrl: null, current: true }
      : null);
  const normalizedAccounts = accountsList.length > 0 ? accountsList : (currentAccount ? [currentAccount] : []);

  const handleToggleNotif = useCallback(() => {
    setProfileOpen(false);
    setAvatarError(null);
    setNotifOpen((prev) => !prev);
  }, []);

  const handleToggleProfile = useCallback(() => {
    setNotifOpen(false);
    setAvatarError(null);
    setProfileOpen((prev) => !prev);
  }, []);

  const handleChangeTheme = useCallback(async (nextTheme) => {
    if (nextTheme !== 'light' && nextTheme !== 'dark') return;
    document.documentElement.setAttribute('data-theme', nextTheme);
    setTheme(nextTheme);
    try { window.localStorage.setItem('deskhub-theme', nextTheme); } catch {}
    const res = await window.deskhub?.theme?.set(nextTheme);
    if (res?.ok && actions.setSetting) actions.setSetting('appearance.theme', nextTheme);
  }, [actions]);

  const handleToggleTheme = useCallback(() => {
    handleChangeTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, handleChangeTheme]);

  const handleRefreshAll = useCallback(async () => {
    actions.resetSplitWidths();
    const bridge = window.deskhub;
    if (bridge?.notifications?.refresh) {
      const res = await bridge.notifications.refresh();
      if (res?.ok && res.data) setNotifState(res.data);
    }
    if (bridge?.accounts?.list) {
      const res = await bridge.accounts.list();
      if (res?.ok && Array.isArray(res.data?.accounts)) setAccountsList(res.data.accounts);
    }
  }, [actions]);

  // Ask once (Feature 7): copy question to clipboard, open 2 AIs side by side, show 32px hint strip (never auto-sends!).
  const handleAskOnce = useCallback(async (question, pairIds) => {
    if (!question || !Array.isArray(pairIds) || pairIds.length === 0) return;
    await window.deskhub?.app?.copyText?.(question);
    const specs = pairIds.slice(0, 2).map((id) => ({
      platformId: id,
      accountId: homeState?.platformMeta?.[id]?.accountId ?? state.profiles[0]?.id ?? null,
    }));
    const res = await actions.openArrangement(specs, 'horizontal');
    if (res?.ok) {
      setSearchQuery('');
      setCopyHint({ token: Date.now(), question });
    }
  }, [actions, homeState?.platformMeta, state.profiles]);

  const askCandidates = useMemo(() => {
    const hiddenSet = new Set(homeState?.hiddenBuiltIns || []);
    const counts = loadSearchUseCounts();
    return state.platforms
      .filter((p) => !hiddenSet.has(p.id))
      .map((p) => ({ ...p, isLocal: false }))
      .sort((a, b) => (Number(counts[b.id]) || 0) - (Number(counts[a.id]) || 0));
  }, [state.platforms, homeState?.hiddenBuiltIns]);

  const askPairIds = useMemo(() => {
    const saved = Array.isArray(homeState?.askPair) ? homeState.askPair.filter((id) => askCandidates.some((c) => c.id === id)) : [];
    if (saved.length >= 2) return saved.slice(0, 2);
    const fallback = askCandidates.slice(0, 2).map((c) => c.id);
    return saved.length === 1 ? [saved[0], fallback.find((id) => id !== saved[0]) || fallback[0]] : fallback;
  }, [homeState?.askPair, askCandidates]);

  // Sync floating transparent railOverlayView when on live platform websites (spec 02 §6)
  useEffect(() => {
    const groups = [];
    const seen = new Map();
    for (const item of state.open || []) {
      if (!seen.has(item.platformId)) {
        const plat = state.platforms.find((p) => p.id === item.platformId);
        const entry = { platformId: item.platformId, platform: plat, name: plat?.name || item.platformId, count: 1 };
        seen.set(item.platformId, entry);
        groups.push(entry);
      } else {
        seen.get(item.platformId).count += 1;
      }
    }
    window.deskhub?.rail?.syncState?.({
      visible: state.screen === 'platform' && !covering,
      screen: state.screen,
      pinned: railPinned,
      openGroups: groups,
      account: currentAccount,
      theme,
      fetchedIcons,
    });
  }, [state.screen, state.open, state.platforms, covering, railPinned, currentAccount, theme, fetchedIcons]);

  useEffect(() => {
    const unsub = window.deskhub?.events?.onRailCommand?.((cmd) => {
      if (!cmd) return;
      if (cmd.type === 'togglePin') handleTogglePin();
      else if (cmd.type === 'toggleTheme') handleToggleTheme();
      else if (cmd.type === 'toggleAccount') handleToggleProfile();
      else if (cmd.type === 'settings') actions.openSettings('general');
      else if (cmd.type === 'showPlatform' && cmd.platformId) actions.showPlatform(cmd.platformId);
      else if (cmd.type === 'nav') {
        if (cmd.target === 'home') actions.goHome();
        else if (cmd.target === 'platform') actions.openExplorer();
        else if (cmd.target === 'library') actions.openLibrary();
        else if (cmd.target === 'local-ai') actions.openLocalAi();
        else if (cmd.target === 'ai-models') actions.openAiModels();
      }
    });
    return () => { if (unsub) unsub(); };
  }, [actions, handleTogglePin, handleToggleTheme, handleToggleProfile]);

  if (!state.ready || state.screen === 'loading') return <div className="window-shell" />;
  if (state.screen === 'picker') return <ProfilePicker />;

  const categories = Array.isArray(homeState?.categories) ? homeState.categories : ['AI Assistants', 'Search', 'Local'];
  const railAnchorRect = { left: railPinned ? 232 : 64, bottom: 8 };

  return (
    <div className="window-shell" data-rail-pinned={railPinned ? 'true' : 'false'}>
      <TitleBar railPinned={railPinned} onTogglePin={handleTogglePin} />

      <Sidebar
        pinned={railPinned}
        onTogglePin={handleTogglePin}
        account={currentAccount}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        accountMenuOpen={profileOpen}
        onToggleAccountMenu={handleToggleProfile}
        fetchedIcons={fetchedIcons}
        railTriggerRef={railAccountRef}
      />

      <div className="dh-white-panel">
        {state.screen !== 'home' && <OpenStrip />}
        {state.banners.map((code) => <Banner key={code} code={code} />)}
        <main className={`main-area${state.screen === 'platform' ? ' platform' : ''}`}>
          {state.screen === 'home' && (
            <Home
              searchQuery={searchQuery}
              onClearSearch={() => setSearchQuery('')}
              onSearchStats={setSearchStats}
              openTopMatchRef={openTopMatchRef}
              focusCardsRef={focusCardsRef}
              homeState={homeState}
              onHomeStateChange={setHomeState}
              fetchedIcons={fetchedIcons}
              onFetchIcon={handleFetchIcon}
              railPinned={railPinned}
              currentAccount={currentAccount}
              notifState={notifState}
              notifOpen={notifOpen}
              onToggleNotif={handleToggleNotif}
              onRefreshAll={handleRefreshAll}
              bellRef={bellRef}
              onOpenSideBySide={(specs) => actions.openArrangement(specs, 'horizontal')}
              onAskOnce={handleAskOnce}
              selectionState={{ ids: selectedCardIds, setIds: setSelectedCardIds }}
              undoState={undoState}
              onStartUndo={setUndoState}
              onClearUndo={() => setUndoState(null)}
              onRegisterUndoHandlers={(h) => { undoHandlersRef.current = h; }}
              onRegisterHomeActions={(h) => { homeActionsRef.current = h; }}
            />
          )}
          {state.screen === 'library' && <Library />}
          {state.screen === 'local-ai' && <AiChatPage initialMode={state.aiMode || 'chat'} />}
          {state.screen === 'ai-models' && <ManagementPage />}
          {state.screen === 'settings' && <SettingsPane />}
          {state.screen === 'policy' && <PolicyPage />}
          {state.screen === 'platform' && (
            <PlatformScreen copyHint={copyHint} onDismissCopyHint={() => setCopyHint(null)} />
          )}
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
          onFocusCards={() => focusCardsRef.current?.()}
          onAskOnce={handleAskOnce}
          askCandidates={askCandidates}
          askPairIds={askPairIds}
          onChangeAskPair={async (pair) => {
            const res = await window.deskhub?.home?.setAskPair?.(pair);
            if (res?.ok) setHomeState(res.data);
          }}
          fetchedIcons={fetchedIcons}
          matchCount={searchStats.matchCount}
          inputRefExternal={searchInputRef}
          railPinned={railPinned}
          selectedCount={selectedCardIds.length}
          categories={categories}
          onSelectionOpenSideBySide={() => homeActionsRef.current.openSelectedSideBySide?.()}
          onSelectionMove={(cat) => homeActionsRef.current.moveSelected?.(cat)}
          onSelectionRemove={() => homeActionsRef.current.removeSelected?.()}
          onSelectionClear={() => setSelectedCardIds([])}
          undoState={undoState}
          onUndo={() => undoHandlersRef.current.restore?.()}
          onUndoExpire={() => undoHandlersRef.current.expire?.()}
        />
      )}

      {state.dialog && <Dialog />}
      <SignInModal
        open={state.firstLaunchOpen}
        firstLaunch
        onClose={() => { actions.clearAuthError(); actions.closeFirstLaunch(); }}
        onGuest={() => { actions.clearAuthError(); actions.closeFirstLaunch(); }}
        onSuccess={() => actions.closeFirstLaunch()}
      />

      {typeof document !== 'undefined' && createPortal(
        <>
          <NotificationPanel
            open={notifOpen}
            items={notifState.items}
            unreadCount={notifState.unreadCount}
            lastCheckedAt={notifState.lastCheckedAt}
            loading={notifState.loading}
            onClose={() => setNotifOpen(false)}
            onMarkRead={async (id) => {
              const res = await window.deskhub?.notifications?.markRead(id);
              if (res?.ok && res.data) setNotifState(res.data);
            }}
            onMarkAllRead={async () => {
              const res = await window.deskhub?.notifications?.markAllRead();
              if (res?.ok && res.data) setNotifState(res.data);
            }}
            onOpenUrl={async (id) => { await window.deskhub?.notifications?.openUrl(id); }}
            returnFocusRef={bellRef}
          />
          <ProfileDropdown
            id="dh-rail-profile-dropdown"
            open={profileOpen}
            anchorRect={railAnchorRect}
            currentAccount={currentAccount}
            accounts={normalizedAccounts}
            theme={theme}
            avatarError={avatarError}
            onSelectAccount={async (accountId) => {
              setAvatarError(null);
              const res = await window.deskhub?.accounts?.switch(accountId);
              if (res?.ok && Array.isArray(res.data?.accounts)) setAccountsList(res.data.accounts);
            }}
            onChooseAvatar={async () => {
              setAvatarError(null);
              const res = await window.deskhub?.profile?.chooseAvatar();
              if (res?.ok && res.data) {
                if (!res.data.canceled && Array.isArray(res.data.accounts)) setAccountsList(res.data.accounts);
              } else if (res?.reason) {
                setAvatarError(res.reason);
              }
            }}
            onChangeTheme={handleChangeTheme}
            onLogout={async () => {
              setAvatarError(null);
              const res = await window.deskhub?.accounts?.logoutCurrent();
              if (res?.ok && Array.isArray(res.data?.accounts)) setAccountsList(res.data.accounts);
            }}
            onAddAccount={async () => {
              setAvatarError(null);
              const res = await window.deskhub?.accounts?.add();
              if (res?.ok && Array.isArray(res.data?.accounts)) {
                setAccountsList(res.data.accounts);
                actions.refreshProfiles();
              }
            }}
            onClose={() => { setProfileOpen(false); setAvatarError(null); }}
            returnFocusRef={railAccountRef}
          />
        </>,
        document.body,
      )}
    </div>
  );
}
