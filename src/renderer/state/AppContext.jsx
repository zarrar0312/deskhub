// Connects the shell state to the main process through the bridge (window.deskhub).
// Every action here is one thing the user can do. Pages are never touched; only platform ids are sent.

import React, { createContext, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { initialState, reducer } from './reducer.js';
import {
  getPreviousSplit,
  getPreviousTab,
  pruneSplitHistory,
  pruneTabHistory,
} from './active-tracker.js';
import { calmMessage } from '../../shared/error-catalogue.js';

const AppContext = createContext(null);

export function useApp() {
  return useContext(AppContext);
}

const bridge = () => window.deskhub;

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const actions = useMemo(() => {
    const platformName = (id) => {
      const platform = stateRef.current.platforms.find((item) => item.id === id);
      return platform ? platform.name : 'this platform';
    };
    const currentProfile = () => stateRef.current.profiles.find((item) => item.id === stateRef.current.currentProfileId);
    const toast = (code, params = {}) => dispatch({ type: 'toast', toast: { code, params } });

    const api = {
      toast,
      platformName,
      currentProfile,

      async refreshProfiles() {
        const listed = await bridge().profiles.list();
        if (listed.ok) dispatch({ type: 'profilesChanged', profiles: listed.data.profiles });
      },

      async refreshPlatforms() {
        const listed = await bridge().platforms.list();
        if (listed.ok) dispatch({ type: 'platformsChanged', platforms: listed.data });
      },

      async openArrangement(paneSpecs = [], direction = 'horizontal') {
        const valid = (Array.isArray(paneSpecs) ? paneSpecs : [])
          .filter((s) => s && typeof s.platformId === 'string' && s.platformId)
          .slice(0, 4);
        if (valid.length === 0) return { ok: false };
        const opened = [];
        for (const spec of valid) {
          const res = await bridge().views.open(spec.platformId, spec.accountId ?? null);
          if (res?.ok) {
            opened.push({
              platformId: spec.platformId,
              accountId: spec.accountId ?? res.data.accountId ?? null,
              viewState: res.data.state,
              errorCode: res.data.errorCode || null,
              url: spec.url || '',
            });
          }
        }
        if (opened.length === 0) {
          toast('openFailed', { text: 'Could not open those platforms right now.' });
          return { ok: false };
        }
        dispatch({ type: 'setArrangement', specs: opened, direction });
        return { ok: true, opened };
      },

      async setSetting(key, value) {
        const result = await bridge().settings.set(key, value);
        const settings = await bridge().settings.get();
        if (settings.ok) dispatch({ type: 'settingsChanged', settings: settings.data });
        return result;
      },

      // Writes the current theme again to see whether saving works now (E-DISK-001 banner, Try again).
      async retrySaving() {
        const result = await api.setSetting('appearance.theme', stateRef.current.settings.appearance.theme);
        return Boolean(result.ok && result.data.saved);
      },

      async resetSettings() {
        const result = await bridge().settings.resetToDefaults();
        if (result.ok) {
          dispatch({ type: 'settingsChanged', settings: result.data });
          dispatch({ type: 'sidebarCollapsed', value: result.data.layout.sidebarCollapsed });
        }
      },

      goHome() {
        bridge().views.hideAll();
        dispatch({ type: 'screen', screen: 'home' });
      },

      openExplorer() {
        dispatch({ type: 'openExplorer' });
      },

      openLibrary() {
        bridge().views.hideAll();
        dispatch({ type: 'screen', screen: 'library' });
      },

      openLocalAi(extra = {}) {
        bridge().views.hideAll();
        dispatch({ type: 'screen', screen: 'local-ai', extra });
      },

      openAiModels() {
        bridge().views.hideAll();
        dispatch({ type: 'screen', screen: 'ai-models' });
      },

      resetSplitWidths() {
        dispatch({ type: 'resetSplitWidths' });
      },

      openSettings(section = 'appearance', extra = {}) {
        bridge().views.hideAll();
        dispatch({ type: 'screen', screen: 'settings', extra: { settingsSection: section, ...extra } });
      },

      openPolicy(kind) {
        bridge().views.hideAll();
        dispatch({ type: 'screen', screen: 'policy', extra: { policyKind: kind } });
      },

      async addPlatformUrl(url, nickname) {
        const res = await bridge().platforms.addUrl(url, nickname);
        if (res.ok) dispatch({ type: 'platformAdded', platform: res.data });
        return res;
      },

      closeFolder(folderId) {
        const targets = stateRef.current.open.filter((item) => (folderId === 'guest' ? !item.profileId : item.profileId === folderId));
        dispatch({ type: 'closeFolder', folderId });
        for (const item of targets) {
          bridge().views.close(item.platformId);
        }
      },

      async openPlatform(platformId, profileId) {
        const result = await bridge().views.open(platformId, profileId);
        if (result && result.ok) {
          dispatch({
            type: 'platformShown',
            platformId,
            profileId: profileId ?? result.data.accountId ?? null,
            viewState: result.data.state,
            errorCode: result.data.errorCode,
          });
          return result;
        }
        const msg = (result?.reason === 'missing-container' || result?.reason === 'unknown-account')
          ? calmMessage('account.missingContainer')
          : `Could not open ${platformName(platformId)} for that account. Please try again.`;
        toast('openFailed', { text: msg });
        return result || { ok: false, errorCode: 'E-APP-002' };
      },

      async loginWithGoogle(method = 'loopback') {
        const chosen = method === 'builtin' ? 'builtin' : (stateRef.current.settings?.auth?.lastMethod || stateRef.current.settings?.auth?.defaultMethod || 'loopback');
        return api.signInWithMethod(chosen);
      },

      clearAuthError() {
        dispatch({ type: 'authError', error: null });
      },

      async signInWithMethod(method) {
        const chosen = method === 'builtin' ? 'builtin' : 'loopback';
        dispatch({ type: 'authError', error: null });
        dispatch({ type: 'authState', stage: 'waiting', method: chosen });
        const result = await bridge().auth.signIn(chosen);
        const settings = await bridge().settings.get();
        if (settings.ok) dispatch({ type: 'settingsChanged', settings: settings.data });
        if (result.ok) {
          await api.refreshProfiles();
          dispatch({ type: 'authError', error: null });
          if (result.data.session) dispatch({ type: 'authSession', session: result.data.session });
          const acct = result.data.account;
          toast('login.success', { text: calmMessage('login.success', { nickname: acct.displayName || acct.nickname }) });
          return result;
        }
        dispatch({
          type: 'authError',
          error: {
            errorKey: result.errorKey || 'login.denied',
            reason: result.reason,
            offerMethod: result.offerMethod || null,
            existingAccount: result.existingAccount || null,
          },
        });
        return result;
      },

      async cancelSignIn() {
        await bridge().auth.cancel();
        dispatch({ type: 'authState', stage: 'idle', method: null });
      },

      async logoutSession() {
        await bridge().auth.logout();
        dispatch({ type: 'authSession', session: { authenticated: false, user: null } });
        toast('signedOut', { text: 'Signed out of Supabase session.' });
      },

      async showPlatform(platformId) {
        const current = stateRef.current.open.find((item) => item.platformId === platformId);
        const wasSleeping = current && current.state === 'sleeping';
        // T-03 only appears when waking takes longer than 600ms (Box 1 2.8.3).
        if (wasSleeping) {
          setTimeout(() => {
            const item = stateRef.current.open.find((entry) => entry.platformId === platformId);
            if (item && item.state === 'loading') toast('T-03', { name: platformName(platformId) });
          }, 600);
        }
        const result = await bridge().views.show(platformId);
        if (result.ok) dispatch({ type: 'platformShown', platformId, viewState: result.data.state, errorCode: result.data.errorCode });
      },

      async closePlatform(platformId) {
        const { open, activeId, screen } = stateRef.current;
        const index = open.findIndex((item) => item.platformId === platformId);
        await bridge().views.close(platformId);
        dispatch({ type: 'platformClosed', platformId });
        if (activeId !== platformId || screen !== 'platform') return;
        const rest = open.filter((item) => item.platformId !== platformId);
        const neighbour = rest[Math.min(index, rest.length - 1)];
        if (neighbour) await bridge().views.show(neighbour.platformId);
        else bridge().views.hideAll();
      },

      async closeOthers(platformId) {
        for (const item of stateRef.current.open) {
          if (item.platformId === platformId) continue;
          await bridge().views.close(item.platformId);
          dispatch({ type: 'platformClosed', platformId: item.platformId });
        }
        await api.showPlatform(platformId);
      },

      async sleepPlatform(platformId) {
        await bridge().views.sleep(platformId);
      },

      async wakePlatform(platformId) {
        await api.showPlatform(platformId);
        await bridge().views.wake(platformId);
      },

      async reloadPlatform(platformId) {
        await bridge().views.reload(platformId);
      },

      zoomActive(direction) {
        const { activeId, screen } = stateRef.current;
        if (screen === 'platform' && activeId) bridge().views.zoom(activeId, direction);
      },

      openInBrowser(platformId) {
        bridge().views.openInBrowser(platformId);
      },

      dismissPaneFirstTime(platformId) {
        dispatch({ type: 'paneFirstTime', platformId, firstTime: false });
      },

      dismissPaneAuthBlocked(platformId, reloadSite = false) {
        dispatch({ type: 'paneAuthBlocked', platformId, cleared: true });
        if (reloadSite && platformId) bridge().views.reload(platformId);
      },

      async loadPaneAuthUrl(platformId, url) {
        const res = await bridge().views.loadAuthUrl(platformId, url);
        if (res && res.ok) dispatch({ type: 'paneAuthBlocked', platformId, cleared: true });
        return res;
      },

      async copyHost(host) {
        await bridge().app.copyText(host);
        toast('T-01');
      },

      async chooseProfileAtStartup(profileId) {
        const result = await api.selectProfile(profileId);
        const { settings } = stateRef.current;
        if (result.ok && settings.startup.screen === 'last' && result.data.lastPlatformId) {
          await api.openPlatform(result.data.lastPlatformId);
        }
      },

      async selectProfile(profileId) {
        const result = await bridge().profiles.select(profileId);
        if (!result.ok) return result;
        await api.refreshProfiles();
        dispatch({ type: 'profileActivated', profileId, openPlatforms: result.data.openPlatforms });
        bridge().views.hideAll();
        return result;
      },

      requestSwitchProfile(profileId) {
        const { open, currentProfileId } = stateRef.current;
        if (profileId === currentProfileId) return;
        if (open.length === 0) api.selectProfile(profileId);
        else dispatch({ type: 'dialog', dialog: { kind: 'D-03', onConfirm: () => api.selectProfile(profileId) } });
      },

      async createProfile(name) {
        const result = await bridge().profiles.create(name);
        if (result.ok) await api.refreshProfiles();
        return result;
      },

      async renameProfile(id, name) {
        const result = await bridge().profiles.rename(id, name);
        if (result.ok) await api.refreshProfiles();
        return result;
      },

      renameTempAccount(id, name) {
        if (!name || !name.trim()) return;
        dispatch({ type: 'tempRenameAccount', id, name: name.trim() });
      },

      renamePlatformTool(id, name) {
        if (!name || !name.trim()) return;
        dispatch({ type: 'renamePlatform', id, name: name.trim() });
      },

      requestDeleteProfile(profile) {
        dispatch({
          type: 'dialog',
          dialog: {
            kind: 'D-01',
            details: { name: profile.displayName },
            onConfirm: async () => {
              const result = await bridge().profiles.remove(profile.id);
              await api.refreshProfiles();
              if (result.ok && result.data.switchedTo) {
                const listed = await bridge().profiles.list();
                if (listed.ok) dispatch({ type: 'profileActivated', profileId: result.data.switchedTo, openPlatforms: [] });
              }
            },
          },
        });
      },

      requestClearLogins() {
        const profile = currentProfile();
        dispatch({
          type: 'dialog',
          dialog: {
            kind: 'D-02',
            details: { name: profile.displayName },
            onConfirm: async () => {
              const result = await bridge().data.clearLogins();
              dispatch({ type: 'profileActivated', profileId: profile.id, openPlatforms: [] });
              if (result.ok) toast('cleared', { name: result.data.profileName });
              bridge().views.hideAll();
              dispatch({ type: 'screen', screen: 'settings' });
            },
          },
        });
      },

      requestResetSettings() {
        dispatch({ type: 'dialog', dialog: { kind: 'D-04', onConfirm: () => api.resetSettings() } });
      },

      requestClearEverything() {
        dispatch({ type: 'dialog', dialog: { kind: 'D-05', onConfirm: (typed) => bridge().data.clearEverything(typed) } });
      },

      closeDialog() {
        dispatch({ type: 'dialog', dialog: null });
      },

      closeFirstLaunch() {
        dispatch({ type: 'closeFirstLaunch' });
      },

      openMenu(menu) {
        dispatch({ type: 'menu', menu });
      },

      closeMenu() {
        dispatch({ type: 'menu', menu: null });
      },

      dismissBanner(code) {
        dispatch({ type: 'bannerDismissed', code });
      },

      toggleSidebar() {
        const value = !stateRef.current.sidebarCollapsed;
        dispatch({ type: 'sidebarCollapsed', value });
      },

      reorder(fromId, toId) {
        dispatch({ type: 'reorder', fromId, toId });
      },

      dismissToast(id) {
        dispatch({ type: 'toastDismissed', id });
      },

      splitPane(direction = 'horizontal') {
        dispatch({ type: 'splitPane', direction });
      },

      selectPaneTab(paneId, platformId) {
        dispatch({ type: 'selectPaneTab', paneId, platformId });
        if (platformId) bridge().views.show(platformId);
      },

      closePaneTab(paneId, platformId) {
        pruneTabHistory(paneId, platformId);
        dispatch({ type: 'closePaneTab', paneId, platformId });
      },

      undo() {
        dispatch({ type: 'undo' });
      },

      redo() {
        dispatch({ type: 'redo' });
      },

      closePane(paneId) {
        pruneSplitHistory(paneId);
        dispatch({ type: 'closePane', paneId });
      },

      focusPane(paneId) {
        dispatch({ type: 'focusPane', paneId });
        const target = stateRef.current.panes.find((p) => p.id === paneId);
        if (target && target.platformId) bridge().views.show(target.platformId);
      },

      focusPaneRelative(direction) {
        const { panes, activePaneId, splitDirection, screen } = stateRef.current;
        if (screen !== 'platform' || !panes.length) return;
        const curIdx = Math.max(0, panes.findIndex((p) => p.id === activePaneId));
        let nextPane = null;
        const hasRows = panes.some((p) => typeof p.row === 'number' && p.row > 0);
        if (hasRows) {
          const curPane = panes[curIdx];
          const curRow = curPane.row || 0;
          const rowList = panes.filter((p) => (p.row || 0) === curRow);
          const colIdx = Math.max(0, rowList.findIndex((p) => p.id === curPane.id));
          if (direction === 'left' && colIdx > 0) nextPane = rowList[colIdx - 1];
          else if (direction === 'right' && colIdx + 1 < rowList.length) nextPane = rowList[colIdx + 1];
          else if (direction === 'up' || direction === 'down') {
            const targetRow = direction === 'up' ? curRow - 1 : curRow + 1;
            const targetList = panes.filter((p) => (p.row || 0) === targetRow);
            if (targetList.length > 0) nextPane = targetList[Math.min(colIdx, targetList.length - 1)];
          }
        } else if (splitDirection === 'vertical') {
          if (direction === 'up' && curIdx > 0) nextPane = panes[curIdx - 1];
          else if (direction === 'down' && curIdx + 1 < panes.length) nextPane = panes[curIdx + 1];
        } else {
          if (direction === 'left' && curIdx > 0) nextPane = panes[curIdx - 1];
          else if (direction === 'right' && curIdx + 1 < panes.length) nextPane = panes[curIdx + 1];
        }
        if (!nextPane) return;
        dispatch({ type: 'focusPane', paneId: nextPane.id });
        if (nextPane.platformId) bridge().views.show(nextPane.platformId);
      },

      stepPaneTab(delta) {
        const { panes, activePaneId, screen } = stateRef.current;
        if (screen !== 'platform' || !panes.length) return;
        const pane = panes.find((p) => p.id === activePaneId) || panes[0];
        const tabs = pane?.tabs || [];
        if (tabs.length <= 1) return;
        const curIdx = Math.max(0, tabs.indexOf(pane.platformId));
        const nextIdx = (curIdx + delta + tabs.length) % tabs.length;
        const nextTab = tabs[nextIdx];
        dispatch({ type: 'selectPaneTab', paneId: pane.id, platformId: nextTab });
        bridge().views.show(nextTab);
      },

      returnPreviousSplit() {
        const { panes, activePaneId, screen } = stateRef.current;
        if (screen !== 'platform' || panes.length <= 1) return;
        const prevId = getPreviousSplit(activePaneId, panes.map((p) => p.id));
        if (prevId === null) return;
        const target = panes.find((p) => p.id === prevId);
        if (!target) return;
        dispatch({ type: 'focusPane', paneId: target.id });
        if (target.platformId) bridge().views.show(target.platformId);
      },

      returnPreviousTab() {
        const { panes, activePaneId, screen } = stateRef.current;
        if (screen !== 'platform' || !panes.length) return;
        const pane = panes.find((p) => p.id === activePaneId) || panes[0];
        const tabs = pane?.tabs || [];
        if (tabs.length <= 1) return;
        const prevTab = getPreviousTab(pane.id, pane.platformId, tabs);
        if (!prevTab) return;
        dispatch({ type: 'selectPaneTab', paneId: pane.id, platformId: prevTab });
        bridge().views.show(prevTab);
      },

      async reopenClosedChat() {
        const { closedChats, profiles } = stateRef.current;
        const profileIds = new Set(profiles.map((p) => p.id));
        const droppedIds = [];
        let chosen = null;
        let sawDeletedAccount = false;

        for (let i = closedChats.length - 1; i >= 0; i -= 1) {
          const rec = closedChats[i];
          droppedIds.push(rec.id);
          if (rec.accountId && !profileIds.has(rec.accountId)) {
            sawDeletedAccount = true;
            continue;
          }
          chosen = rec;
          break;
        }

        if (!chosen) {
          if (droppedIds.length > 0) dispatch({ type: 'dropClosedChats', ids: droppedIds });
          toast('reopen.none', { text: calmMessage(sawDeletedAccount && closedChats.length === droppedIds.length ? 'reopen.none' : 'reopen.none') });
          return;
        }

        if (sawDeletedAccount) {
          toast('reopen.accountGone', { text: calmMessage('reopen.accountGone') });
        }
        if (!chosen.accountId) {
          toast('reopen.guest', { text: calmMessage('reopen.guest') });
        }
        await bridge().views.open(chosen.platformId, chosen.accountId || null);
        dispatch({ type: 'reopenRecord', record: chosen, dropIds: droppedIds });
      },

      async assignPane(paneId, platformId, accountId = null) {
        const openItem = stateRef.current.open.find((item) => item.platformId === platformId);
        if (!openItem) {
          const chosenAcct = accountId ?? null;
          const result = await bridge().views.open(platformId, chosenAcct);
          if (result.ok) {
            dispatch({
              type: 'platformShown',
              platformId,
              profileId: chosenAcct,
              viewState: result.data.state,
              errorCode: result.data.errorCode,
            });
          }
        }
        dispatch({ type: 'assignPane', paneId, platformId });
      },
    };
    return api;
  }, []);

  // Startup: read everything, pick the profile, apply startup behaviour (Box 1 4.7.1 steps 5 and 9).
  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      const [info, settings, platforms, profileList, authSession] = await Promise.all([
        bridge().app.getInfo(),
        bridge().settings.get(),
        bridge().platforms.list(),
        bridge().profiles.list(),
        bridge().auth.getSession(),
      ]);
      if (cancelled) return;
      if (authSession && authSession.ok) {
        dispatch({ type: 'authSession', session: authSession.data });
      }
      const profiles = profileList.data.profiles;
      dispatch({
        type: 'bootstrapped',
        info: info.data,
        settings: settings.data,
        platforms: platforms.data,
        profiles,
        currentProfileId: null,
        screen: 'home',
      });
      if (profiles.length === 0) return;
      const remembered = profiles.find((item) => item.id === settings.data.profiles.lastProfileId) || profiles[0];
      const selected = await bridge().profiles.select(remembered.id);
      if (!selected.ok) return;
      dispatch({ type: 'profileActivated', profileId: remembered.id, openPlatforms: selected.data.openPlatforms });
      if (settings.data.startup.screen === 'last' && selected.data.lastPlatformId) {
        await actions.openPlatform(selected.data.lastPlatformId, remembered.id);
      }
    }
    bootstrap();
    return () => {
      cancelled = true;
    };
  }, [actions]);

  useEffect(() => {
    const events = bridge().events;
    const stops = [
      events.onViewState((payload) => dispatch({ type: 'viewState', ...payload })),
      events.onHostChanged((payload) => dispatch({ type: 'hostChanged', ...payload })),
      events.onToast((payload) => dispatch({ type: 'toast', toast: payload })),
      events.onBanner((payload) => dispatch({ type: 'banner', code: payload.code })),
      events.onAuthState((payload) => dispatch({ type: 'authState', ...payload })),
      events.onAuthSession((payload) => dispatch({ type: 'authSession', session: payload })),
      events.onPaneAuthBlocked((payload) => dispatch({ type: 'paneAuthBlocked', ...payload })),
      events.onPaneFirstTime((payload) => dispatch({ type: 'paneFirstTime', ...payload })),
    ];
    return () => stops.forEach((stop) => stop());
  }, []);

  const value = useMemo(() => ({ state, actions }), [state, actions]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
