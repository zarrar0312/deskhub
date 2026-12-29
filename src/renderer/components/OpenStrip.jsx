// Top bar: Phase 1 right cluster (Bell, Refresh, Profile) on shell screens; Undo/Redo/Host/Split on Platform screen.
// Specs: 08, 09, 10, 11, 12, 13.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../state/AppContext.jsx';
import HostBadge from './HostBadge.jsx';
import Icon from './Icon.jsx';
import NotificationButton from './NotificationButton.jsx';
import RefreshButton from './RefreshButton.jsx';
import NotificationPanel from './NotificationPanel.jsx';
import ProfileMenu from './ProfileMenu.jsx';

export default function OpenStrip() {
  const { state, actions } = useApp();
  const bellRef = useRef(null);

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifState, setNotifState] = useState({
    items: [],
    unreadCount: 0,
    lastCheckedAt: null,
    loading: false,
  });
  const [accountsList, setAccountsList] = useState([]);
  const [avatarError, setAvatarError] = useState(null);
  const [theme, setTheme] = useState(() => document.documentElement.getAttribute('data-theme') || 'dark');

  const activeItem = state.open.find((item) => item.platformId === state.activeId);
  const loading = state.screen === 'platform' && activeItem && activeItem.state === 'loading';
  const activeAccount = activeItem && activeItem.profileId
    ? state.profiles.find((p) => p.id === activeItem.profileId)
    : null;
  const accountLabel = activeAccount ? activeAccount.displayName : 'Guest';
  const isHome = state.screen === 'home';

  // Keep local theme state in sync with <html> data-theme changes.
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

  // Load initial notifications & accounts state, and subscribe to main-process updates.
  useEffect(() => {
    const bridge = window.deskhub;
    if (!bridge) return undefined;
    let cancelled = false;

    if (bridge.theme && bridge.theme.get) {
      bridge.theme.get().then((res) => {
        if (!cancelled && res && res.ok && (res.data?.theme === 'light' || res.data?.theme === 'dark')) {
          setTheme(res.data.theme);
          document.documentElement.setAttribute('data-theme', res.data.theme);
        }
      }).catch(() => {});
    }

    if (bridge.notifications && bridge.notifications.list) {
      bridge.notifications.list().then((res) => {
        if (!cancelled && res && res.ok && res.data) setNotifState(res.data);
      }).catch(() => {});
    }

    if (bridge.accounts && bridge.accounts.list) {
      bridge.accounts.list().then((res) => {
        if (!cancelled && res && res.ok && Array.isArray(res.data?.accounts)) {
          setAccountsList(res.data.accounts);
        }
      }).catch(() => {});
    }

    const unsubNotif = bridge.events?.onNotificationsUpdated
      ? bridge.events.onNotificationsUpdated((payload) => {
        if (payload && Array.isArray(payload.items)) setNotifState(payload);
      })
      : () => {};
    const unsubAccts = bridge.events?.onAccountsUpdated
      ? bridge.events.onAccountsUpdated((payload) => {
        if (payload && Array.isArray(payload.accounts)) setAccountsList(payload.accounts);
      })
      : () => {};

    return () => {
      cancelled = true;
      unsubNotif();
      unsubAccts();
    };
  }, [state.profiles]);

  const currentAccount = accountsList.find((a) => a.current)
    || accountsList[0]
    || (state.profiles?.[0]
      ? {
        id: state.profiles[0].id,
        displayName: state.profiles[0].displayName,
        email: state.profiles[0].email || '',
        avatarUrl: null,
        current: true,
      }
      : null);

  const normalizedAccounts = accountsList.length > 0
    ? accountsList
    : (currentAccount ? [currentAccount] : []);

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

  const handleRefresh = useCallback(async () => {
    actions.resetSplitWidths();
    const bridge = window.deskhub;
    if (bridge?.notifications?.refresh) {
      const res = await bridge.notifications.refresh();
      if (res && res.ok && res.data) setNotifState(res.data);
    }
    if (bridge?.accounts?.list) {
      const res = await bridge.accounts.list();
      if (res && res.ok && Array.isArray(res.data?.accounts)) {
        setAccountsList(res.data.accounts);
      }
    }
  }, [actions]);

  const handleMarkRead = useCallback(async (id) => {
    const res = await window.deskhub?.notifications?.markRead(id);
    if (res && res.ok && res.data) setNotifState(res.data);
  }, []);

  const handleMarkAllRead = useCallback(async () => {
    const res = await window.deskhub?.notifications?.markAllRead();
    if (res && res.ok && res.data) setNotifState(res.data);
  }, []);

  const handleOpenUrl = useCallback(async (id) => {
    await window.deskhub?.notifications?.openUrl(id);
  }, []);

  const handleChangeTheme = useCallback(async (nextTheme) => {
    if (nextTheme !== 'light' && nextTheme !== 'dark') return;
    document.documentElement.setAttribute('data-theme', nextTheme);
    setTheme(nextTheme);
    try { window.localStorage.setItem('deskhub-theme', nextTheme); } catch {}
    const res = await window.deskhub?.theme?.set(nextTheme);
    if (res && res.ok && actions.setSetting) {
      actions.setSetting('appearance.theme', nextTheme);
    }
  }, [actions]);

  const handleSelectAccount = useCallback(async (accountId) => {
    setAvatarError(null);
    const res = await window.deskhub?.accounts?.switch(accountId);
    if (res && res.ok && Array.isArray(res.data?.accounts)) {
      setAccountsList(res.data.accounts);
    }
  }, []);

  const handleChooseAvatar = useCallback(async () => {
    setAvatarError(null);
    const res = await window.deskhub?.profile?.chooseAvatar();
    if (!res) return;
    if (res.ok && res.data) {
      if (res.data.canceled) return;
      if (Array.isArray(res.data.accounts)) setAccountsList(res.data.accounts);
    } else if (res.reason) {
      setAvatarError(res.reason);
    }
  }, []);

  const handleLogout = useCallback(async () => {
    setAvatarError(null);
    const res = await window.deskhub?.accounts?.logoutCurrent();
    if (res && res.ok && Array.isArray(res.data?.accounts)) {
      setAccountsList(res.data.accounts);
    }
  }, []);

  const handleAddAccount = useCallback(async () => {
    setAvatarError(null);
    const res = await window.deskhub?.accounts?.add();
    if (res && res.ok && Array.isArray(res.data?.accounts)) {
      setAccountsList(res.data.accounts);
      actions.refreshProfiles();
    }
  }, [actions]);

  return (
    <>
      <header className={`strip${isHome ? ' strip-home' : ''}`} data-p1="">
        <div className="strip-pills">
          {state.screen === 'platform' && (
            <>
              <button type="button" className="icon-button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={state.undoStack.length === 0} onClick={() => actions.undo()}>
                <Icon name="undo" size={16} />
              </button>
              <button type="button" className="icon-button" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={state.redoStack.length === 0} onClick={() => actions.redo()}>
                <Icon name="redo" size={16} />
              </button>
              {activeItem && <HostBadge item={activeItem} />}
              {activeItem && (
                <span
                  className="pill"
                  data-testid="active-account-badge"
                  title={activeAccount ? `Signed-in container: ${activeAccount.displayName} (${activeAccount.email})` : 'Temporary Guest container (cleared on close)'}
                  style={{ fontSize: 12, padding: '2px 8px', opacity: 0.9 }}
                >
                  {accountLabel}
                </span>
              )}
            </>
          )}
        </div>
        <div className="host-badge">
          {state.screen === 'platform' ? (
            <>
              <button type="button" className="icon-button" aria-label="Split horizontal" title="Split horizontally" onClick={() => actions.splitPane('horizontal')}>
                <Icon name="split" size={16} />
              </button>
              <button type="button" className="icon-button" aria-label="Split vertical" title="Split vertically" onClick={() => actions.splitPane('vertical')}>
                <Icon name="split-vertical" size={16} />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Reload"
                onClick={() => {
                  actions.resetSplitWidths();
                  if (activeItem) actions.reloadPlatform(activeItem.platformId);
                }}
              >
                <Icon name="reload" size={16} />
              </button>
            </>
          ) : (
            <div className="p1-topbar-cluster" data-testid="p1-topbar-cluster">
              <NotificationButton
                ref={bellRef}
                unreadCount={notifState.unreadCount}
                isOpen={notifOpen}
                onClick={handleToggleNotif}
              />
              <RefreshButton onRefresh={handleRefresh} />
              <ProfileMenu
                open={profileOpen}
                onToggle={handleToggleProfile}
                onClose={() => {
                  setProfileOpen(false);
                  setAvatarError(null);
                }}
                blocked={notifOpen}
                currentAccount={currentAccount}
                accounts={normalizedAccounts}
                theme={theme}
                avatarError={avatarError}
                onSelectAccount={handleSelectAccount}
                onChooseAvatar={handleChooseAvatar}
                onChangeTheme={handleChangeTheme}
                onLogout={handleLogout}
                onAddAccount={handleAddAccount}
              />
            </div>
          )}
        </div>
        {loading && <div className="loading-line" role="progressbar" aria-label="Loading" />}
      </header>

      {typeof document !== 'undefined' && createPortal(
        <NotificationPanel
          open={notifOpen}
          items={notifState.items}
          unreadCount={notifState.unreadCount}
          lastCheckedAt={notifState.lastCheckedAt}
          loading={notifState.loading}
          onClose={() => setNotifOpen(false)}
          onMarkRead={handleMarkRead}
          onMarkAllRead={handleMarkAllRead}
          onOpenUrl={handleOpenUrl}
          returnFocusRef={bellRef}
        />,
        document.body,
      )}
    </>
  );
}
