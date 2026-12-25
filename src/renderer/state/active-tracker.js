// Active-location tracker (editions.md E-11, E-21).
// Single RAM-only owner of active split, active tab, account, platform, URL, pointer,
// plus MRU histories for return-to-previous split (R1) and return-to-previous tab (R2).

const MAX_MRU = 20;

let current = {
  splitId: null,
  tabId: null,
  accountId: null,
  platformId: null,
  url: '',
  pointerX: 0,
  pointerY: 0,
};

let splitHistory = [];
let tabHistory = {};

let pointerBound = false;
let pointerRaf = null;

export function bindPointerTracker() {
  if (pointerBound || typeof window === 'undefined') return;
  pointerBound = true;
  window.addEventListener('pointermove', (event) => {
    if (pointerRaf) return;
    pointerRaf = requestAnimationFrame(() => {
      pointerRaf = null;
      current = { ...current, pointerX: event.clientX, pointerY: event.clientY };
    });
  }, { passive: true });
}

function pushMru(list, value) {
  if (value === null || value === undefined) return list;
  const filtered = list.filter((item) => item !== value);
  return [value, ...filtered].slice(0, MAX_MRU);
}

export function updateActiveLocation(patch) {
  current = { ...current, ...patch };
  if (patch.splitId !== undefined && patch.splitId !== null) {
    splitHistory = pushMru(splitHistory, patch.splitId);
  }
  const effectiveSplit = patch.splitId !== undefined ? patch.splitId : current.splitId;
  const effectiveTab = patch.tabId !== undefined ? patch.tabId : null;
  if (effectiveSplit !== null && effectiveSplit !== undefined && effectiveTab !== null && effectiveTab !== undefined) {
    const existing = tabHistory[effectiveSplit] || [];
    tabHistory = {
      ...tabHistory,
      [effectiveSplit]: pushMru(existing, effectiveTab),
    };
  }
}

export function pruneSplitHistory(splitId) {
  splitHistory = splitHistory.filter((id) => id !== splitId);
  if (Object.prototype.hasOwnProperty.call(tabHistory, splitId)) {
    const next = { ...tabHistory };
    delete next[splitId];
    tabHistory = next;
  }
}

export function pruneTabHistory(splitId, tabId) {
  if (splitId === null || splitId === undefined) return;
  const existing = tabHistory[splitId];
  if (!existing) return;
  tabHistory = {
    ...tabHistory,
    [splitId]: existing.filter((id) => id !== tabId),
  };
}

export function getPreviousSplit(currentSplitId, validSplitIds = null) {
  return splitHistory.find((id) => {
    if (id === currentSplitId) return false;
    if (validSplitIds && !validSplitIds.includes(id)) return false;
    return true;
  }) ?? null;
}

export function getPreviousTab(splitId, currentTabId, validTabIds = null) {
  const list = tabHistory[splitId] || [];
  return list.find((id) => {
    if (id === currentTabId) return false;
    if (validTabIds && !validTabIds.includes(id)) return false;
    return true;
  }) ?? null;
}

export function getHistorySnapshot() {
  return {
    splitHistory: splitHistory.slice(),
    tabHistory: { ...tabHistory },
  };
}

export function resetTrackerForTests() {
  current = { splitId: null, tabId: null, accountId: null, platformId: null, url: '', pointerX: 0, pointerY: 0 };
  splitHistory = [];
  tabHistory = {};
}

export function getActive() {
  return { ...current };
}
