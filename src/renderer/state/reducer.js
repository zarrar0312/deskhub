// The shell's state and the rules for changing it. No bridge calls here:
// AppContext.jsx talks to the main process and dispatches the results.

export const initialState = {
  ready: false,
  info: null,
  settings: null,
  platforms: [],
  profiles: [],
  currentProfileId: null,
  screen: 'loading', // loading | picker | home | settings | platform | policy
  settingsSection: 'appearance',
  addingProfile: false,
  policyKind: 'privacy',
  open: [], // ordered: { platformId, accountId, state, errorCode, host, secure }
  activeId: null,
  panes: [], // [{ id, platformId, tabs: [platformId] }]
  activePaneId: null,
  splitDirection: 'horizontal', // 'horizontal' | 'vertical'
  undoStack: [],
  redoStack: [],
  closedChats: [],
  splitResetTick: 0,
  hiddenFolders: [],
  firstLaunchOpen: false,
  overlayCount: 0,
  paneAuthBlockedByPlatform: {},
  paneFirstTimeByPlatform: {},
  authFlow: { stage: 'idle', method: null, error: null },
  authSession: { authenticated: false, user: null },
  dialog: null,
  menu: null,
  toasts: [],
  banners: [],
  sidebarCollapsed: false,
};

let toastCounter = 0;
let paneCounter = 0;

const MAX_UNDO = 50;
const MAX_CLOSED_CHATS = 20;

function makeClosedRecord({ platformId, openList, panes, paneId = null, tabIndex = 0 }) {
  if (!platformId) return null;
  const openItem = (openList || []).find((i) => i.platformId === platformId);
  let foundPaneId = paneId;
  let foundIndex = tabIndex;
  if (foundPaneId === null && Array.isArray(panes)) {
    for (const p of panes) {
      const idx = (p.tabs || []).indexOf(platformId);
      if (idx !== -1) {
        foundPaneId = p.id;
        foundIndex = idx;
        break;
      }
    }
  }
  return {
    id: `${platformId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    platformId,
    accountId: openItem ? (openItem.profileId || openItem.accountId || null) : null,
    url: openItem ? (openItem.host || '') : '',
    splitId: foundPaneId,
    tabIndex: Math.max(0, foundIndex),
    closedAt: Date.now(),
  };
}

function pushClosedRecords(closedChats, records) {
  const valid = records.filter(Boolean);
  if (valid.length === 0) return closedChats;
  return [...closedChats, ...valid].slice(-MAX_CLOSED_CHATS);
}

function withUndo(state, nextFields) {
  const snapshot = {
    open: state.open,
    panes: state.panes,
    activePaneId: state.activePaneId,
    activeId: state.activeId,
    hiddenFolders: state.hiddenFolders,
    splitDirection: state.splitDirection,
  };
  return {
    ...state,
    ...nextFields,
    undoStack: [...state.undoStack, snapshot].slice(-MAX_UNDO),
    redoStack: [],
  };
}

function patchOpen(open, platformId, patch) {
  return open.map((item) => (item.platformId === platformId ? { ...item, ...patch } : item));
}

function removeOpen(state, platformId) {
  const index = state.open.findIndex((item) => item.platformId === platformId);
  if (index === -1) return state;
  const open = state.open.filter((item) => item.platformId !== platformId);
  if (state.activeId !== platformId) return { ...state, open };
  const neighbour = open[Math.min(index, open.length - 1)];
  return neighbour
    ? { ...state, open, activeId: neighbour.platformId, screen: 'platform' }
    : { ...state, open, activeId: null, screen: state.screen === 'platform' ? 'home' : state.screen };
}

export function reducer(state, action) {
  switch (action.type) {
    case 'bootstrapped':
      return {
        ...state,
        ready: true,
        info: action.info,
        settings: action.settings,
        platforms: action.platforms,
        profiles: action.profiles,
        currentProfileId: action.currentProfileId,
        banners: action.info.banners,
        sidebarCollapsed: action.settings.layout.sidebarCollapsed,
        firstLaunchOpen: action.profiles.length === 0,
        screen: action.screen,
      };
    case 'platformAdded':
      return { ...state, platforms: [...state.platforms, action.platform] };
    case 'platformsChanged':
      return { ...state, platforms: action.platforms };
    case 'setArrangement': {
      const specs = Array.isArray(action.specs) ? action.specs.slice(0, 4) : [];
      if (specs.length === 0) return state;
      let nextOpen = state.open.slice();
      const nextPanes = specs.map((s) => {
        paneCounter += 1;
        const existingIdx = nextOpen.findIndex((item) => item.platformId === s.platformId);
        if (existingIdx !== -1) {
          nextOpen[existingIdx] = {
            ...nextOpen[existingIdx],
            profileId: s.accountId ?? nextOpen[existingIdx].profileId ?? null,
            state: s.viewState || nextOpen[existingIdx].state || 'loading',
            errorCode: s.errorCode || null,
          };
        } else {
          nextOpen.push({
            platformId: s.platformId,
            profileId: s.accountId || null,
            state: s.viewState || 'loading',
            errorCode: s.errorCode || null,
            host: s.url || '',
            secure: true,
          });
        }
        return { id: paneCounter, platformId: s.platformId, tabs: [s.platformId] };
      });
      return withUndo(state, {
        open: nextOpen,
        panes: nextPanes,
        activePaneId: nextPanes[0].id,
        activeId: nextPanes[0].platformId,
        splitDirection: action.direction === 'vertical' ? 'vertical' : 'horizontal',
        screen: 'platform',
        menu: null,
      });
    }
    case 'tempRenameAccount':
      return withUndo(state, {
        profiles: state.profiles.map((p) => (p.id === action.id ? { ...p, displayName: action.name, initial: action.name.charAt(0).toUpperCase() } : p)),
      });
    case 'renamePlatform':
      return withUndo(state, {
        platforms: state.platforms.map((p) => (p.id === action.id ? { ...p, name: action.name, monogram: action.name.charAt(0).toUpperCase() } : p)),
      });
    case 'closeFolder': {
      const closedList = state.open.filter((item) => (action.folderId === 'guest' ? !item.profileId : item.profileId === action.folderId));
      const targetIds = new Set(closedList.map((item) => item.platformId));
      const newRecords = closedList.map((item) => makeClosedRecord({ platformId: item.platformId, openList: state.open, panes: state.panes }));
      const open = state.open.filter((item) => !targetIds.has(item.platformId));
      const panes = open.length === 0 ? [] : state.panes.map((p) => {
        const tabs = (p.tabs || []).filter((t) => !targetIds.has(t));
        const platformId = targetIds.has(p.platformId) ? (tabs[0] || null) : p.platformId;
        return { ...p, tabs, platformId };
      });
      const hiddenFolders = state.hiddenFolders.includes(action.folderId) ? state.hiddenFolders : [...state.hiddenFolders, action.folderId];
      return withUndo(state, {
        open,
        panes,
        hiddenFolders,
        closedChats: pushClosedRecords(state.closedChats, newRecords),
        activeId: open.some((i) => i.platformId === state.activeId) ? state.activeId : (open[0]?.platformId || null),
      });
    }
    case 'closeFirstLaunch':
      return { ...state, firstLaunchOpen: false };
    case 'settingsChanged':
      return { ...state, settings: action.settings };
    case 'profilesChanged':
      return { ...state, profiles: action.profiles };
    case 'profileActivated':
      return {
        ...state,
        currentProfileId: action.profileId,
        open: action.openPlatforms.map((platformId) => ({ platformId, state: 'sleeping', errorCode: null, host: '', secure: true })),
        activeId: null,
        dialog: null,
        menu: null,
        screen: 'home',
      };
    case 'screen':
      return { ...state, screen: action.screen, menu: null, ...(action.extra || {}) };
    case 'platformShown': {
      const exists = state.open.some((item) => item.platformId === action.platformId);
      const open = exists
        ? patchOpen(state.open, action.platformId, { state: action.viewState, errorCode: action.errorCode, ...(action.profileId !== undefined ? { profileId: action.profileId } : {}) })
        : [...state.open, { platformId: action.platformId, profileId: action.profileId || null, state: action.viewState, errorCode: action.errorCode, host: '', secure: true }];
      let panes = state.panes;
      let activePaneId = state.activePaneId;
      if (panes.length === 0) {
        paneCounter += 1;
        panes = [{ id: paneCounter, platformId: action.platformId, tabs: [action.platformId] }];
        activePaneId = paneCounter;
      } else {
        const targetId = activePaneId || panes[0].id;
        panes = panes.map((p) => {
          if (p.id !== targetId) return p;
          const tabs = p.tabs && p.tabs.includes(action.platformId) ? p.tabs : [...(p.tabs || []), action.platformId];
          return { ...p, platformId: action.platformId, tabs };
        });
        activePaneId = targetId;
      }
      return withUndo(state, { open, activeId: action.platformId, panes, activePaneId, screen: 'platform', menu: null });
    }
    case 'viewState':
      if (action.state === 'closed') return state;
      if (!state.open.some((item) => item.platformId === action.platformId)) return state;
      return { ...state, open: patchOpen(state.open, action.platformId, { state: action.state, errorCode: action.errorCode }) };
    case 'hostChanged':
      return { ...state, open: patchOpen(state.open, action.platformId, { host: action.host, secure: action.secure }) };
    case 'platformClosed': {
      const rec = makeClosedRecord({ platformId: action.platformId, openList: state.open, panes: state.panes });
      const next = removeOpen(state, action.platformId);
      const panes = next.open.length === 0 ? [] : next.panes.map((p) => {
        const tabs = (p.tabs || []).filter((t) => t !== action.platformId);
        const platformId = p.platformId === action.platformId ? (tabs[0] || null) : p.platformId;
        return { ...p, tabs, platformId };
      });
      return withUndo(state, {
        ...next,
        panes,
        closedChats: pushClosedRecords(state.closedChats, [rec]),
        activePaneId: panes.length ? next.activePaneId : null,
      });
    }
    case 'splitPane': {
      paneCounter += 1;
      const basePanes = state.panes.length > 0 ? state.panes : [{ id: ++paneCounter, platformId: state.activeId, tabs: state.activeId ? [state.activeId] : [] }];
      const newPane = { id: paneCounter + 1, platformId: null, tabs: [] };
      paneCounter += 1;
      return withUndo(state, {
        panes: [...basePanes, newPane],
        activePaneId: newPane.id,
        splitDirection: action.direction || state.splitDirection,
        screen: 'platform',
      });
    }
    case 'closePane': {
      const closing = state.panes.find((p) => p.id === action.paneId);
      const closingRecords = closing
        ? (closing.tabs || []).map((tabId, idx) => makeClosedRecord({ platformId: tabId, openList: state.open, panes: state.panes, paneId: closing.id, tabIndex: idx }))
        : [];
      const panes = state.panes.filter((p) => p.id !== action.paneId);
      const closedChats = pushClosedRecords(state.closedChats, closingRecords);
      if (panes.length === 0) return withUndo(state, { panes: [], activePaneId: null, closedChats, screen: 'home' });
      const activePane = panes.find((p) => p.id === state.activePaneId) || panes[0];
      return withUndo(state, { panes, activePaneId: activePane.id, activeId: activePane.platformId || state.activeId, closedChats });
    }
    case 'assignPane': {
      const target = state.panes.find((p) => p.id === action.paneId);
      const source = state.panes.find((p) => p.id !== action.paneId && p.platformId === action.platformId);
      const panes = state.panes.map((p) => {
        if (p.id === action.paneId) {
          const tabs = p.tabs && p.tabs.includes(action.platformId) ? p.tabs : [...(p.tabs || []), action.platformId];
          return { ...p, platformId: action.platformId, tabs };
        }
        if (source && p.id === source.id) {
          const nextId = target ? target.platformId : null;
          const tabs = (p.tabs || []).filter((t) => t !== action.platformId);
          if (nextId && !tabs.includes(nextId)) tabs.push(nextId);
          return { ...p, platformId: nextId, tabs };
        }
        return p;
      });
      return withUndo(state, { panes, activePaneId: action.paneId, activeId: action.platformId, screen: 'platform' });
    }
    case 'selectPaneTab': {
      const panes = state.panes.map((p) => (p.id === action.paneId ? { ...p, platformId: action.platformId } : p));
      return { ...state, panes, activePaneId: action.paneId, activeId: action.platformId };
    }
    case 'closePaneTab': {
      const targetPane = state.panes.find((p) => p.id === action.paneId);
      const tabIndex = targetPane && targetPane.tabs ? targetPane.tabs.indexOf(action.platformId) : 0;
      const rec = makeClosedRecord({
        platformId: action.platformId,
        openList: state.open,
        panes: state.panes,
        paneId: action.paneId,
        tabIndex: tabIndex >= 0 ? tabIndex : 0,
      });
      const panes = state.panes.map((p) => {
        if (p.id !== action.paneId) return p;
        const tabs = (p.tabs || []).filter((t) => t !== action.platformId);
        const platformId = p.platformId === action.platformId ? (tabs[0] || null) : p.platformId;
        return { ...p, tabs, platformId };
      });
      const stillInAnyPane = panes.some((p) => (p.tabs || []).includes(action.platformId));
      const open = stillInAnyPane ? state.open : state.open.filter((i) => i.platformId !== action.platformId);
      const activePane = panes.find((p) => p.id === state.activePaneId);
      return withUndo(state, {
        panes,
        open,
        activeId: activePane ? (activePane.platformId || null) : state.activeId,
        closedChats: pushClosedRecords(state.closedChats, [rec]),
      });
    }
    case 'dropClosedChats':
      return {
        ...state,
        closedChats: state.closedChats.filter((r) => !action.ids.includes(r.id)),
      };
    case 'reopenRecord': {
      const rec = action.record;
      const closedChats = state.closedChats.filter((r) => !action.dropIds.includes(r.id));
      const exists = state.open.some((item) => item.platformId === rec.platformId);
      const open = exists
        ? patchOpen(state.open, rec.platformId, { profileId: rec.accountId || null })
        : [...state.open, { platformId: rec.platformId, profileId: rec.accountId || null, state: 'loading', errorCode: null, host: rec.url || '', secure: true }];
      let panes = state.panes;
      let targetPaneId = panes.some((p) => p.id === rec.splitId) ? rec.splitId : (state.activePaneId || (panes[0] ? panes[0].id : null));
      if (panes.length === 0 || !targetPaneId) {
        paneCounter += 1;
        panes = [{ id: paneCounter, platformId: rec.platformId, tabs: [rec.platformId] }];
        targetPaneId = paneCounter;
      } else {
        panes = panes.map((p) => {
          if (p.id !== targetPaneId) return p;
          const baseTabs = (p.tabs || []).filter((t) => t !== rec.platformId);
          const insertAt = Math.min(Math.max(0, rec.tabIndex || 0), baseTabs.length);
          baseTabs.splice(insertAt, 0, rec.platformId);
          return { ...p, platformId: rec.platformId, tabs: baseTabs };
        });
      }
      return withUndo(state, {
        open,
        panes,
        activePaneId: targetPaneId,
        activeId: rec.platformId,
        closedChats,
        screen: 'platform',
        menu: null,
      });
    }
    case 'authState':
      return {
        ...state,
        authFlow: {
          ...state.authFlow,
          stage: action.stage || 'idle',
          method: action.method ?? state.authFlow.method,
        },
      };
    case 'authError':
      return {
        ...state,
        authFlow: {
          stage: 'idle',
          method: null,
          error: action.error || null,
        },
      };
    case 'authSession':
      return {
        ...state,
        authSession: action.session || { authenticated: false, user: null },
      };
    case 'paneAuthBlocked': {
      const next = { ...state.paneAuthBlockedByPlatform };
      if (action.cleared) delete next[action.platformId];
      else if (action.platformId) next[action.platformId] = action;
      return { ...state, paneAuthBlockedByPlatform: next };
    }
    case 'paneFirstTime': {
      const next = { ...state.paneFirstTimeByPlatform };
      if (action.platformId) {
        if (action.firstTime) next[action.platformId] = true;
        else delete next[action.platformId];
      }
      return { ...state, paneFirstTimeByPlatform: next };
    }
    case 'openExplorer': {
      if (state.panes.length === 0) {
        paneCounter += 1;
        return { ...state, panes: [{ id: paneCounter, platformId: null, tabs: [] }], activePaneId: paneCounter, screen: 'platform', menu: null };
      }
      return { ...state, screen: 'platform', menu: null };
    }
    case 'undo': {
      if (state.undoStack.length === 0) return state;
      const prev = state.undoStack[state.undoStack.length - 1];
      const restoredPlatforms = new Set((prev.panes || []).flatMap((p) => p.tabs || []));
      const closedChats = state.closedChats.filter((rec) => !restoredPlatforms.has(rec.platformId));
      const current = { open: state.open, panes: state.panes, activePaneId: state.activePaneId, activeId: state.activeId, hiddenFolders: state.hiddenFolders, splitDirection: state.splitDirection };
      return { ...state, ...prev, closedChats, undoStack: state.undoStack.slice(0, -1), redoStack: [...state.redoStack, current].slice(-MAX_UNDO) };
    }
    case 'redo': {
      if (state.redoStack.length === 0) return state;
      const next = state.redoStack[state.redoStack.length - 1];
      const current = { open: state.open, panes: state.panes, activePaneId: state.activePaneId, activeId: state.activeId, hiddenFolders: state.hiddenFolders, splitDirection: state.splitDirection };
      return { ...state, ...next, redoStack: state.redoStack.slice(0, -1), undoStack: [...state.undoStack, current].slice(-MAX_UNDO) };
    }
    case 'resetSplitWidths':
      return { ...state, splitResetTick: state.splitResetTick + 1 };
    case 'focusPane': {
      const pane = state.panes.find((p) => p.id === action.paneId);
      if (!pane) return state;
      return { ...state, activePaneId: pane.id, activeId: pane.platformId || state.activeId };
    }
    case 'reorder': {
      const moved = state.open.find((item) => item.platformId === action.fromId);
      const rest = state.open.filter((item) => item.platformId !== action.fromId);
      const target = rest.findIndex((item) => item.platformId === action.toId);
      if (!moved || target === -1) return state;
      rest.splice(target, 0, moved);
      return { ...state, open: rest };
    }
    case 'dialog':
      return { ...state, dialog: action.dialog, menu: null };
    case 'menu':
      return { ...state, menu: action.menu };
    case 'toast':
      toastCounter += 1;
      return { ...state, toasts: [...state.toasts, { id: toastCounter, ...action.toast }].slice(-4) };
    case 'toastDismissed':
      return { ...state, toasts: state.toasts.filter((toast) => toast.id !== action.id) };
    case 'banner':
      return state.banners.includes(action.code) ? state : { ...state, banners: [...state.banners, action.code] };
    case 'bannerDismissed':
      return { ...state, banners: state.banners.filter((code) => code !== action.code) };
    case 'sidebarCollapsed':
      return { ...state, sidebarCollapsed: action.value };
    default:
      return state;
  }
}
