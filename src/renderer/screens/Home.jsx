// DeskHub Home v2 (specs 01–07, features 4–22).
// Connects every surface cleanly to real state, real accounts, real local tools, and real IPC stores.

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import {
  rankAndFilterTools,
  loadSearchUseCounts,
  recordToolUse,
} from '../state/platform-search.js';
import {
  cleanHost,
  computeGridGeometry,
  getAccountDisplay,
  getGreetingPhrase,
} from '../utils/home-helpers.js';
import SpecIcon from '../components/SpecIcon.jsx';
import PlatformLogo from '../components/PlatformLogo.jsx';
import HomeTopRow from '../components/HomeTopRow.jsx';
import HomePeek, { PeekRing } from '../components/HomePeek.jsx';
import { AccountListMenu, AddCard, ListRow, PlatformCard } from '../components/HomeCards.jsx';
import {
  AddPlatformDialog,
  CardContextMenu,
  LayoutContextMenu,
  PasteLinkPopup,
  TabContextMenu,
} from '../components/HomeModals.jsx';
import NotificationButton from '../components/NotificationButton.jsx';
import RefreshButton from '../components/RefreshButton.jsx';

export default function Home({
  searchQuery = '',
  onClearSearch = null,
  onSearchStats = null,
  openTopMatchRef = null,
  homeState = null,
  onHomeStateChange = null,
  fetchedIcons = {},
  onFetchIcon = null,
  railPinned = false,
  currentAccount = null,
  notifState = { items: [], unreadCount: 0, lastCheckedAt: null, loading: false },
  notifOpen = false,
  onToggleNotif = null,
  onRefreshAll = null,
  bellRef = null,
  onOpenSideBySide = null,
  onAskOnce = null,
  selectionState = { ids: [], setIds: () => {} },
  undoState = null,
  onStartUndo = null,
  onClearUndo = null,
  onRegisterUndoHandlers = null,
  onRegisterHomeActions = null,
  focusCardsRef = null,
}) {
  const { state, actions } = useApp();
  const [winWidth, setWinWidth] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1536));
  const [localTools, setLocalTools] = useState([]);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | category name
  const [openOnly, setOpenOnly] = useState(false);
  const [topPage, setTopPage] = useState(0);
  const [useCounts, setUseCounts] = useState(() => loadSearchUseCounts());

  // Category inline create/rename
  const [addingTab, setAddingTab] = useState(false);
  const [newTabDraft, setNewTabDraft] = useState('');
  const [renamingTab, setRenamingTab] = useState(null);
  const [tabRenameDraft, setTabRenameDraft] = useState('');
  const [tabMenu, setTabMenu] = useState(null); // { category, anchor }

  // Card menus, dialogs, inline rename & remove confirm
  const [cardMenu, setCardMenu] = useState(null); // { platform, anchor }
  const [acctMenu, setAcctMenu] = useState(null); // { platform, anchor }
  const [layoutMenu, setLayoutMenu] = useState(null); // { layout, anchor }
  const [addOpen, setAddOpen] = useState(false);
  const [pasteData, setPasteData] = useState(null); // { url, host, existingPlatform }
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);
  const [renamingCardId, setRenamingCardId] = useState(null);
  const [renamingLayoutId, setRenamingLayoutId] = useState(null);
  const [layoutRenameDraft, setLayoutRenameDraft] = useState('');
  const lastSelectedIdxRef = useRef(null);

  // Drag & drop (Feature 13)
  const [dragInfo, setDragInfo] = useState(null); // { sourceId, sourcePlatform, x, y, targetId, mode: 'pair'|'reorder'|'tab'|null, hoverTab: string|null }
  const dragInfoRef = useRef(null);
  const dragPendingRef = useRef(null);

  // Peek (Feature 10)
  const [peekRing, setPeekRing] = useState(null); // { x, y }
  const [peekData, setPeekData] = useState(null); // { platform, accountLabel, cardRect, dataUrl, savedAt, pinned }
  const peekTimerRef = useRef(null);
  const peekCloseTimerRef = useRef(null);
  const peekOriginRef = useRef(null);

  // Gliding tab underline (Feature 16)
  const tabsScrollRef = useRef(null);
  const tabBtnRefs = useRef({});
  const [underlineStyle, setUnderlineStyle] = useState({ x: 0, w: 40 });

  // Grid edge light ref (Feature 14)
  const gridRef = useRef(null);
  const edgeRafRef = useRef(0);
  const lastPointerRef = useRef({ x: -999, y: -999 });

  const viewMode = homeState?.prefs?.viewMode === 'list' ? 'list' : 'grid';
  const categories = useMemo(
    () => (Array.isArray(homeState?.categories) && homeState.categories.length > 0 ? homeState.categories : ['AI Assistants', 'Search', 'Local']),
    [homeState?.categories],
  );
  const platformMeta = homeState?.platformMeta || {};
  const hiddenSet = useMemo(() => new Set(homeState?.hiddenBuiltIns || []), [homeState?.hiddenBuiltIns]);
  const savedLayouts = homeState?.savedLayouts || [];
  const rewindHistory = homeState?.rewindHistory || [];
  const recentItems = homeState?.recentItems || [];
  const previewsEnabled = settingsPreviewEnabled(state.settings, homeState);

  function settingsPreviewEnabled(s, h) {
    if (s?.privacy?.showPagePreviews === false) return false;
    if (h?.prefs?.showPagePreviews === false) return false;
    return true;
  }

  useEffect(() => {
    const onResize = () => setWinWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    window.deskhub.ai?.localToolsList?.().then((res) => {
      if (res && res.ok && Array.isArray(res.data?.entries)) setLocalTools(res.data.entries);
    }).catch(() => {});
  }, []);

  // Refresh icons for any custom platform without cached logo
  useEffect(() => {
    if (!onFetchIcon) return;
    for (const p of state.platforms) {
      const host = cleanHost(p);
      if (p.startUrl && host && !fetchedIcons[host]) {
        onFetchIcon(p.startUrl);
      }
    }
  }, [state.platforms, fetchedIcons, onFetchIcon]);

  // Open counts per platform
  const openCounts = useMemo(() => {
    const map = {};
    for (const o of state.open || []) map[o.platformId] = (map[o.platformId] || 0) + 1;
    return map;
  }, [state.open]);

  // Resolve real category for a platform
  const getCategory = useCallback((item) => {
    const explicit = platformMeta[item.id]?.category;
    if (explicit && categories.includes(explicit)) return explicit;
    if (item.isLocal || item.kind === 'local') return categories.includes('Local') ? 'Local' : categories[0];
    const id = String(item.id || '').toLowerCase();
    const host = cleanHost(item);
    if ((id === 'perplexity' || host.includes('perplexity.ai')) && categories.includes('Search')) return 'Search';
    if (categories.includes('AI Assistants')) return 'AI Assistants';
    return categories[0];
  }, [platformMeta, categories]);

  // Resolve saved accountId per card (falls back to first signed-in account, then Guest)
  const getCardAccountId = useCallback((item) => {
    if (item.isLocal) return null;
    const saved = platformMeta[item.id]?.accountId;
    if (saved === null) return null; // explicit Guest choice saved
    if (saved && state.profiles.some((p) => p.id === saved)) return saved;
    return state.profiles[0]?.id || null;
  }, [platformMeta, state.profiles]);

  // Full ordered item list (real platforms + local tools, minus hidden)
  const allItems = useMemo(() => {
    const web = state.platforms
      .filter((p) => !hiddenSet.has(p.id))
      .map((p, idx) => ({ ...p, isLocal: false, _sortBase: Number.isFinite(p.order) ? p.order : idx + 1 }));
    const local = localTools.map((t, idx) => ({
      ...t,
      kind: 'local',
      startUrl: 'http://127.0.0.1:11501',
      domain: 'On this PC',
      isLocal: true,
      _sortBase: 2000 + idx,
    }));
    const merged = [...web, ...local];
    return merged.sort((a, b) => {
      const oa = Number.isFinite(platformMeta[a.id]?.order) ? platformMeta[a.id].order : 1000 + a._sortBase;
      const ob = Number.isFinite(platformMeta[b.id]?.order) ? platformMeta[b.id].order : 1000 + b._sortBase;
      return oa - ob;
    });
  }, [state.platforms, localTools, hiddenSet, platformMeta]);

  const platformsById = useMemo(() => {
    const map = {};
    for (const p of state.platforms) map[p.id] = { ...p, isLocal: false };
    for (const t of localTools) map[t.id] = { ...t, isLocal: true, domain: 'On this PC' };
    return map;
  }, [state.platforms, localTools]);

  // Existing origins for duplicate check
  const existingOrigins = useMemo(() => {
    const s = new Set();
    for (const p of state.platforms) {
      if (hiddenSet.has(p.id)) continue;
      try { s.add(new URL(p.startUrl).origin); } catch {}
    }
    return s;
  }, [state.platforms, hiddenSet]);

  // Tab counts
  const tabCounts = useMemo(() => {
    const counts = { all: allItems.length };
    for (const cat of categories) counts[cat] = 0;
    for (const item of allItems) {
      const c = getCategory(item);
      if (c in counts) counts[c] += 1;
    }
    return counts;
  }, [allItems, categories, getCategory]);

  // Filter items by tab / openNow / search
  const q = searchQuery.trim();
  const baseVisibleItems = useMemo(() => {
    let list = q ? allItems : allItems.filter((item) => activeTab === 'all' || getCategory(item) === activeTab);
    if (openOnly) list = list.filter((item) => (openCounts[item.id] || 0) > 0);
    return list;
  }, [allItems, activeTab, openOnly, openCounts, q, getCategory]);

  const searchResult = useMemo(() => {
    if (!q) return { matched: baseVisibleItems, dimmed: [], matchCount: baseVisibleItems.length };
    const matched = rankAndFilterTools(baseVisibleItems, q, useCounts);
    const matchedIds = new Set(matched.map((m) => m.id));
    const dimmed = baseVisibleItems.filter((i) => !matchedIds.has(i.id));
    return { matched, dimmed, matchCount: matched.length };
  }, [baseVisibleItems, q, useCounts]);

  const displayItems = useMemo(
    () => (q ? [...searchResult.matched, ...searchResult.dimmed] : baseVisibleItems),
    [q, searchResult, baseVisibleItems],
  );

  // Sync search stats + Enter top match to parent/search bar
  useEffect(() => {
    onSearchStats?.({ matchCount: searchResult.matchCount, totalCount: allItems.length, demoQueries: ['Claude', 'ChatGPT', 'Press Ctrl+K'] });
  }, [searchResult.matchCount, allItems.length, onSearchStats]);

  const openSingleItem = useCallback(async (item, explicitAccountId = undefined) => {
    if (!item) return;
    setPeekData(null);
    setPeekRing(null);
    const chosenAcct = explicitAccountId !== undefined ? explicitAccountId : getCardAccountId(item);
    setUseCounts(recordToolUse(item.id));
    if (item.isLocal) {
      onClearSearch?.();
      window.deskhub.home.updateMeta(item.id, { recordOpen: true }).then((r) => r?.ok && onHomeStateChange?.(r.data)).catch(() => {});
      actions.openLocalAi({ aiMode: item.mode || 'chat' });
      return;
    }
    const res = await actions.openPlatform(item.id, chosenAcct);
    if (res?.ok) {
      window.deskhub.home.updateMeta(item.id, { accountId: chosenAcct, recordOpen: true })
        .then((r) => r?.ok && onHomeStateChange?.(r.data))
        .catch(() => {});
      onClearSearch?.();
    }
  }, [actions, getCardAccountId, onClearSearch, onHomeStateChange]);

  const openBesideItem = useCallback(async (item, explicitAccountId = undefined) => {
    if (!item || item.isLocal) return;
    const chosenAcct = explicitAccountId !== undefined ? explicitAccountId : getCardAccountId(item);
    const currentOpenId = state.activeId || state.open[0]?.platformId || null;
    if (currentOpenId && currentOpenId !== item.id && onOpenSideBySide) {
      await onOpenSideBySide([
        { platformId: currentOpenId, accountId: getCardAccountId(platformsById[currentOpenId] || {}) },
        { platformId: item.id, accountId: chosenAcct },
      ]);
    } else {
      await openSingleItem(item, chosenAcct);
    }
  }, [state.activeId, state.open, platformsById, getCardAccountId, onOpenSideBySide, openSingleItem]);

  useEffect(() => {
    if (!openTopMatchRef) return;
    openTopMatchRef.current = () => {
      if (searchResult.matched.length > 0) openSingleItem(searchResult.matched[0]);
    };
  });

  useEffect(() => {
    if (!focusCardsRef) return;
    focusCardsRef.current = () => {
      const first = gridRef.current?.querySelector('.dh-card:not(.dimmed), .dh-list-row:not(.dimmed)');
      first?.focus();
    };
  });

  // Update gliding tab underline (Feature 16)
  useLayoutEffect(() => {
    const key = activeTab;
    const btn = tabBtnRefs.current[key];
    const scroller = tabsScrollRef.current;
    if (!btn || !scroller) return;
    const bRect = btn.getBoundingClientRect();
    const sRect = scroller.getBoundingClientRect();
    setUnderlineStyle({
      x: bRect.left - sRect.left + scroller.scrollLeft,
      w: bRect.width,
    });
  }, [activeTab, categories, tabCounts, winWidth, railPinned]);

  // Reset invalid active tab if category deleted
  useEffect(() => {
    if (activeTab !== 'all' && !categories.includes(activeTab)) {
      setActiveTab('all');
    }
  }, [activeTab, categories]);

  // Register Undo & Selection handlers with App shell search bar (Feature 8)
  const pendingRemovedRef = useRef([]);
  const removeCards = useCallback(async (platformsToRemove) => {
    const valid = platformsToRemove.filter((p) => p && !p.isLocal);
    if (valid.length === 0) return;
    setConfirmRemoveId(null);
    selectionState.setIds([]);

    const saved = valid.map((p) => ({
      platform: p,
      isCustom: String(p.id).startsWith('custom-'),
      meta: platformMeta[p.id] || null,
    }));
    pendingRemovedRef.current = saved;

    // Immediately hide from Home grid without destroying logins, cookies, or chats.
    let latestState = homeState;
    for (const s of saved) {
      const r = await window.deskhub.home.setHidden(s.platform.id, true);
      if (r?.ok) latestState = r.data;
    }
    if (latestState) onHomeStateChange?.(latestState);

    const label = saved.length === 1 ? `${saved[0].platform.name} removed` : `${saved.length} cards removed`;
    onStartUndo?.({ token: Date.now(), label, count: saved.length });
  }, [homeState, platformMeta, onHomeStateChange, onStartUndo, selectionState]);

  const handleUndoRestore = useCallback(async () => {
    const saved = pendingRemovedRef.current;
    pendingRemovedRef.current = [];
    onClearUndo?.();
    let latestState = homeState;
    for (const s of saved) {
      const r = await window.deskhub.home.setHidden(s.platform.id, false);
      if (r?.ok) latestState = r.data;
    }
    if (latestState) onHomeStateChange?.(latestState);
  }, [homeState, onClearUndo, onHomeStateChange]);

  const handleUndoExpire = useCallback(async () => {
    const saved = pendingRemovedRef.current;
    pendingRemovedRef.current = [];
    onClearUndo?.();
    for (const s of saved) {
      if (s.isCustom) {
        await window.deskhub.platforms.remove(s.platform.id);
        await window.deskhub.home.setHidden(s.platform.id, false);
      }
    }
    await actions.refreshPlatforms?.();
    const st = await window.deskhub.home.getState();
    if (st?.ok) onHomeStateChange?.(st.data);
  }, [actions, onClearUndo, onHomeStateChange]);

  useEffect(() => {
    onRegisterUndoHandlers?.({ restore: handleUndoRestore, expire: handleUndoExpire });
  }, [onRegisterUndoHandlers, handleUndoRestore, handleUndoExpire]);

  useEffect(() => {
    onRegisterHomeActions?.({
      openSelectedSideBySide: async () => {
        const chosen = selectionState.ids.map((id) => platformsById[id]).filter((p) => p && !p.isLocal).slice(0, 3);
        if (chosen.length < 2) return;
        selectionState.setIds([]);
        await onOpenSideBySide?.(chosen.map((p) => ({ platformId: p.id, accountId: getCardAccountId(p) })));
      },
      moveSelected: async (cat) => {
        let latest = homeState;
        for (const id of selectionState.ids) {
          const r = await window.deskhub.home.updateMeta(id, { category: cat });
          if (r?.ok) latest = r.data;
        }
        if (latest) onHomeStateChange?.(latest);
        selectionState.setIds([]);
      },
      removeSelected: async () => {
        const targets = selectionState.ids.map((id) => platformsById[id]).filter(Boolean);
        await removeCards(targets);
      },
    });
  }, [onRegisterHomeActions, selectionState, platformsById, getCardAccountId, onOpenSideBySide, homeState, onHomeStateChange, removeCards]);

  // Selection handler (Ctrl+click / Shift+click)
  const handleSelectCard = useCallback((id, index, isShift) => {
    const prev = selectionState.ids;
    if (isShift && lastSelectedIdxRef.current !== null) {
      const lo = Math.min(lastSelectedIdxRef.current, index);
      const hi = Math.max(lastSelectedIdxRef.current, index);
      const rangeIds = displayItems.slice(lo, hi + 1).filter((p) => !p.isLocal).map((p) => p.id);
      selectionState.setIds(Array.from(new Set([...prev, ...rangeIds])));
    } else {
      lastSelectedIdxRef.current = index;
      if (prev.includes(id)) selectionState.setIds(prev.filter((x) => x !== id));
      else selectionState.setIds([...prev, id]);
    }
  }, [selectionState, displayItems]);

  // Feature 11: account switcher save
  const handleChangeAccount = useCallback(async (platformId, nextAccountId) => {
    const r = await window.deskhub.home.updateMeta(platformId, { accountId: nextAccountId });
    if (r?.ok) onHomeStateChange?.(r.data);
  }, [onHomeStateChange]);

  // Feature 10: Peek timers
  const clearPeekTimers = useCallback(() => {
    if (peekTimerRef.current) { clearTimeout(peekTimerRef.current); peekTimerRef.current = null; }
    if (peekCloseTimerRef.current) { clearTimeout(peekCloseTimerRef.current); peekCloseTimerRef.current = null; }
    setPeekRing(null);
  }, []);

  useEffect(() => () => clearPeekTimers(), [clearPeekTimers]);

  const startPeekWait = useCallback((platform, accountLabel, e, cardEl) => {
    if (platform.isLocal || !previewsEnabled || dragInfo || cardMenu || acctMenu || addOpen || pasteData) return;
    const accountId = getCardAccountId(platform);
    if (!accountId) return; // Guest never has peek previews!
    if (peekCloseTimerRef.current) { clearTimeout(peekCloseTimerRef.current); peekCloseTimerRef.current = null; }
    if (peekData?.pinned) return;

    const px = e.clientX;
    const py = e.clientY;
    peekOriginRef.current = { x: px, y: py };
    if (peekTimerRef.current) clearTimeout(peekTimerRef.current);
    setPeekRing({ x: px, y: py });
    peekTimerRef.current = setTimeout(async () => {
      setPeekRing(null);
      const res = await window.deskhub.peek.get(platform.id, accountId);
      if (res?.ok && res.data?.dataUrl && cardEl) {
        setPeekData({
          platform,
          accountLabel,
          cardRect: cardEl.getBoundingClientRect(),
          dataUrl: res.data.dataUrl,
          savedAt: res.data.savedAt,
          pinned: false,
        });
      }
    }, 500);
  }, [previewsEnabled, dragInfo, cardMenu, acctMenu, addOpen, pasteData, getCardAccountId, peekData?.pinned]);

  const movePeekWait = useCallback((platform, accountLabel, e, cardEl) => {
    if (!peekOriginRef.current) {
      startPeekWait(platform, accountLabel, e, cardEl);
      return;
    }
    const dx = e.clientX - peekOriginRef.current.x;
    const dy = e.clientY - peekOriginRef.current.y;
    if (Math.hypot(dx, dy) > 4) {
      startPeekWait(platform, accountLabel, e, cardEl);
    }
  }, [startPeekWait]);

  const endPeek = useCallback(() => {
    if (peekTimerRef.current) { clearTimeout(peekTimerRef.current); peekTimerRef.current = null; }
    setPeekRing(null);
    if (peekData && !peekData.pinned) {
      if (peekCloseTimerRef.current) clearTimeout(peekCloseTimerRef.current);
      peekCloseTimerRef.current = setTimeout(() => setPeekData(null), 100);
    }
  }, [peekData]);

  // Space pins open peek popup
  useEffect(() => {
    if (!peekData) return undefined;
    const onKey = (e) => {
      if (e.key === ' ' && !e.target.closest('input, textarea')) {
        e.preventDefault();
        setPeekData((prev) => (prev ? { ...prev, pinned: true } : null));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [peekData]);

  // Feature 13: pointer drag-and-drop (pair middle 60%, reorder outer 20% / gap, drop on tab)
  const startPointerDrag = useCallback((e, platform, idx) => {
    if (q || viewMode === 'list' || platform.isLocal) return;
    dragPendingRef.current = {
      sourceId: platform.id,
      sourcePlatform: platform,
      startIdx: idx,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
    };
  }, [q, viewMode]);

  useEffect(() => {
    const onMove = (e) => {
      const pend = dragPendingRef.current;
      if (!pend) return;
      if (!pend.active) {
        if (Math.hypot(e.clientX - pend.startX, e.clientY - pend.startY) < 6) return;
        pend.active = true;
        clearPeekTimers();
        setPeekData(null);
        setCardMenu(null);
        setAcctMenu(null);
      }
      // Hit-test tabs first
      let hoverTab = null;
      for (const cat of categories) {
        const btn = tabBtnRefs.current[cat];
        if (!btn) continue;
        const r = btn.getBoundingClientRect();
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
          hoverTab = cat;
          break;
        }
      }
      let targetId = null;
      let mode = null;
      if (hoverTab) {
        mode = 'tab';
      } else {
        const cardEls = Array.from(gridRef.current?.querySelectorAll('.dh-card[data-card-id]') || []);
        for (const el of cardEls) {
          const id = el.getAttribute('data-card-id');
          if (!id || id === pend.sourceId) continue;
          const r = el.getBoundingClientRect();
          if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
            const relX = (e.clientX - r.left) / r.width;
            const relY = (e.clientY - r.top) / r.height;
            targetId = id;
            const isMiddle = relX >= 0.2 && relX <= 0.8 && relY >= 0.2 && relY <= 0.8;
            mode = isMiddle && !platformsById[id]?.isLocal ? 'pair' : 'reorder';
            break;
          }
        }
      }
      const nextDrag = { sourceId: pend.sourceId, sourcePlatform: pend.sourcePlatform, x: e.clientX, y: e.clientY, targetId, mode, hoverTab };
      dragInfoRef.current = nextDrag;
      setDragInfo(nextDrag);
    };

    const onUp = async () => {
      const pend = dragPendingRef.current;
      dragPendingRef.current = null;
      if (!pend || !pend.active) {
        dragInfoRef.current = null;
        setDragInfo(null);
        return;
      }
      const cur = dragInfoRef.current;
      dragInfoRef.current = null;
      setDragInfo(null);
      if (!cur) return;
      if (cur.mode === 'tab' && cur.hoverTab) {
        const r = await window.deskhub.home.updateMeta(cur.sourceId, { category: cur.hoverTab });
        if (r?.ok) onHomeStateChange?.(r.data);
      } else if (cur.mode === 'pair' && cur.targetId) {
        await onOpenSideBySide?.([
          { platformId: cur.targetId, accountId: getCardAccountId(platformsById[cur.targetId]) },
          { platformId: cur.sourceId, accountId: getCardAccountId(cur.sourcePlatform) },
        ]);
      } else if (cur.mode === 'reorder' && cur.targetId) {
        const ids = allItems.map((i) => i.id);
        const from = ids.indexOf(cur.sourceId);
        const to = ids.indexOf(cur.targetId);
        if (from !== -1 && to !== -1 && from !== to) {
          const [moved] = ids.splice(from, 1);
          ids.splice(to, 0, moved);
          const r = await window.deskhub.home.setOrder(ids);
          if (r?.ok) onHomeStateChange?.(r.data);
        }
      }
    };

    const onKey = (e) => {
      if (e.key === 'Escape' && dragPendingRef.current) {
        dragPendingRef.current = null;
        dragInfoRef.current = null;
        setDragInfo(null);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKey);
    };
  }, [categories, platformsById, allItems, getCardAccountId, onHomeStateChange, onOpenSideBySide, clearPeekTimers]);

  // Feature 14: shared cursor edge light
  const handleGridPointerMove = (e) => {
    if (viewMode === 'list' || dragInfo) return;
    if (document.documentElement.getAttribute('data-reduce-motion') === 'true') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    if (edgeRafRef.current) return;
    edgeRafRef.current = requestAnimationFrame(() => {
      edgeRafRef.current = 0;
      const { x, y } = lastPointerRef.current;
      const cards = gridRef.current?.querySelectorAll('.dh-card') || [];
      for (const el of cards) {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--lx', `${x - r.left}px`);
        el.style.setProperty('--ly', `${y - r.top}px`);
        el.style.setProperty('--edge-light-on', '1');
      }
    });
  };
  const handleGridPointerLeave = () => {
    const cards = gridRef.current?.querySelectorAll('.dh-card') || [];
    for (const el of cards) el.style.setProperty('--edge-light-on', '0');
  };

  // Global Home shortcuts: 1-9 open card, Ctrl+V paste a link (Feature 12), Ctrl+Z undo (Feature 8), Esc clear selection
  useEffect(() => {
    const onKey = async (e) => {
      const inField = Boolean(e.target.closest?.('input, textarea, [contenteditable="true"]'));
      const modalOpen = addOpen || Boolean(pasteData) || Boolean(cardMenu) || Boolean(acctMenu) || Boolean(tabMenu) || Boolean(layoutMenu) || notifOpen;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && !inField && !modalOpen) {
        const res = await window.deskhub.home.readClipboardUrl();
        if (res?.ok && res.data?.url) {
          e.preventDefault();
          const { url, host } = res.data;
          let existing = null;
          try {
            const origin = new URL(url).origin;
            existing = state.platforms.find((p) => !hiddenSet.has(p.id) && new URL(p.startUrl).origin === origin) || null;
          } catch {}
          setPasteData({ url, host, existingPlatform: existing });
          onFetchIcon?.(url);
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && undoState && !inField) {
        e.preventDefault();
        handleUndoRestore();
        return;
      }
      if (e.key === 'Escape' && !inField && !modalOpen && selectionState.ids.length > 0) {
        e.preventDefault();
        selectionState.setIds([]);
        return;
      }
      if (!inField && !modalOpen && !e.ctrlKey && !e.altKey && !e.metaKey && /^[1-9]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        const target = displayItems[idx];
        if (target && !(q && idx >= searchResult.matchCount)) {
          e.preventDefault();
          openSingleItem(target);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [addOpen, pasteData, cardMenu, acctMenu, tabMenu, layoutMenu, notifOpen, state.platforms, hiddenSet, onFetchIcon, undoState, handleUndoRestore, selectionState, displayItems, q, searchResult.matchCount, openSingleItem]);

  // Keyboard Alt+Arrow reorder
  const handleKeyMove = useCallback(async (platformId, key) => {
    const ids = allItems.map((i) => i.id);
    const idx = ids.indexOf(platformId);
    if (idx === -1) return;
    const geom = computeGridGeometry(winWidth, railPinned);
    const delta = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : key === 'ArrowUp' ? -geom.cols : geom.cols;
    const target = Math.max(0, Math.min(ids.length - 1, idx + delta));
    if (target === idx) return;
    const [m] = ids.splice(idx, 1);
    ids.splice(target, 0, m);
    const r = await window.deskhub.home.setOrder(ids);
    if (r?.ok) onHomeStateChange?.(r.data);
  }, [allItems, winWidth, railPinned, onHomeStateChange]);

  // Add platform submit
  const handleAddPlatform = async ({ url, name, category, accountId = null }) => {
    const res = await actions.addPlatformUrl(url, name);
    if (!res?.ok) return res;
    const added = res.data;
    const patch = { category };
    if (accountId !== null) patch.accountId = accountId;
    const metaRes = await window.deskhub.home.updateMeta(added.id, patch);
    if (metaRes?.ok) onHomeStateChange?.(metaRes.data);
    onFetchIcon?.(added.startUrl || url);
    setAddOpen(false);
    setPasteData(null);
    return res;
  };

  // Top row Resume & Save handlers
  const handleResumeArrangement = async (snapshot) => {
    if (!snapshot?.panes?.length) return;
    await onOpenSideBySide?.(snapshot.panes);
  };

  const handleSaveCurrentLayout = async (name) => {
    const sourcePanes = state.panes?.filter((p) => p.platformId).length > 0
      ? state.panes.filter((p) => p.platformId).map((p) => {
        const openItem = state.open.find((o) => o.platformId === p.platformId);
        return { platformId: p.platformId, accountId: openItem?.profileId || getCardAccountId(platformsById[p.platformId]) || null, url: openItem?.host || '' };
      })
      : (rewindHistory[rewindHistory.length - 1]?.panes || []);
    if (sourcePanes.length === 0) return;
    const res = await window.deskhub.home.saveLayout({ name, panes: sourcePanes, direction: state.splitDirection || 'horizontal' });
    if (res?.ok && res.data?.state) onHomeStateChange?.(res.data.state);
  };

  const geom = computeGridGeometry(winWidth, railPinned);
  const firstName = (currentAccount?.displayName || state.profiles?.[0]?.displayName || '').trim().split(/\s+/)[0] || '';
  const greetingText = firstName ? `${getGreetingPhrase()}, ${firstName}` : getGreetingPhrase();
  const canSaveLayout = state.panes.some((p) => p.platformId) || rewindHistory.length > 0;
  const hasPage2 = savedLayouts.length >= 2 || recentItems.length > 0;
  const totalTopPages = hasPage2 ? 2 + Math.max(0, Math.ceil((savedLayouts.length - 2) / 2)) : 1;
  const versionStr = state.info?.version || '0.1.0';

  // List view grouped by category
  const listGroups = useMemo(() => {
    const map = new Map();
    for (const item of displayItems) {
      const cat = getCategory(item);
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat).push(item);
    }
    return Array.from(map.entries());
  }, [displayItems, getCategory]);

  const showHints = geom.cols >= 4;
  const showDragHint = geom.cols >= 5;

  return (
    <div className="dh-home-root" data-testid="dh-home-v2">
      {/* Bell (R-56, y=88) and Refresh (R-16, y=88) */}
      <div
        className="dh-home-header-actions"
        style={{ left: `${geom.colLeftInPanel + geom.colWidth - 72}px` }}
      >
        <div data-testid="dh-home-bell">
          <NotificationButton
            ref={bellRef}
            unreadCount={notifState.unreadCount}
            isOpen={notifOpen}
            onClick={onToggleNotif}
          />
        </div>
        <RefreshButton onRefresh={onRefreshAll} />
      </div>

      {/* No match message under search bar (baseline 136) */}
      {q && searchResult.matchCount === 0 && (
        <div className="dh-search-nomatch-line" data-testid="dh-search-nomatch">
          No match for &ldquo;{q}&rdquo;. Ctrl Enter asks your AIs.
        </div>
      )}

      <div
        className="dh-home-col"
        style={{
          marginLeft: `${geom.colLeftInPanel}px`,
          width: `${geom.colWidth}px`,
        }}
      >
        {/* Greeting row (y 134..162) */}
        <div className="dh-greeting-row">
          <div className="dh-greeting-left">
            <h1 className="dh-greeting-title" data-testid="dh-greeting-title">{greetingText}</h1>
            <span className="dh-greeting-sub">Pick up where you left off</span>
          </div>
          {hasPage2 && (
            <div className="dh-greeting-arrows">
              <button
                type="button"
                className="dh-arrow-circle"
                aria-label="Previous top row page"
                disabled={topPage === 0}
                onClick={() => setTopPage((p) => Math.max(0, p - 1))}
              >
                <SpecIcon name="caret-left" size={14} />
              </button>
              <button
                type="button"
                className="dh-arrow-circle"
                aria-label="Next top row page"
                disabled={topPage >= totalTopPages - 1}
                onClick={() => setTopPage((p) => Math.min(totalTopPages - 1, p + 1))}
              >
                <SpecIcon name="caret-right" size={14} />
              </button>
            </div>
          )}
        </div>

        {/* Top Row (y 176..368, h=192) */}
        <HomeTopRow
          page={topPage}
          onChangePage={setTopPage}
          rewindHistory={rewindHistory}
          savedLayouts={savedLayouts}
          recentItems={recentItems}
          platformsById={platformsById}
          fetchedIcons={fetchedIcons}
          canSaveLayout={canSaveLayout}
          colWidth={geom.colWidth}
          onResumeArrangement={handleResumeArrangement}
          onOpenLayout={(lay) => onOpenSideBySide?.(lay.panes)}
          onSaveLayout={handleSaveCurrentLayout}
          onLayoutContextMenu={(layout, anchor) => setLayoutMenu({ layout, anchor })}
          onOpenRecent={(plat, acctId) => openSingleItem(plat, acctId)}
        />

        {/* Category Tabs (y 386..424) */}
        <div className="dh-tabs-bar" data-testid="dh-tabs-bar">
          <div className="dh-tabs-scroll" ref={tabsScrollRef} role="tablist" aria-label="Categories">
            <button
              ref={(el) => { tabBtnRefs.current.all = el; }}
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              className={`dh-tab-btn${activeTab === 'all' ? ' active' : ''}`}
              onClick={() => setActiveTab('all')}
            >
              <span>All</span>
              <span className="dh-tab-count">{tabCounts.all}</span>
            </button>
            {categories.map((cat) => (
              renamingTab === cat ? (
                <div key={cat} className="dh-tab-new-inline">
                  <input
                    type="text"
                    className="dh-tab-new-input"
                    maxLength={24}
                    autoFocus
                    value={tabRenameDraft}
                    onChange={(e) => setTabRenameDraft(e.target.value)}
                    onKeyDown={async (e) => {
                      if (e.key === 'Enter') {
                        const clean = tabRenameDraft.trim();
                        if (clean && clean !== cat) {
                          const r = await window.deskhub.home.renameCategory(cat, clean);
                          if (r?.ok && r.data?.state) {
                            onHomeStateChange?.(r.data.state);
                            if (activeTab === cat) setActiveTab(clean);
                          }
                        }
                        setRenamingTab(null);
                      } else if (e.key === 'Escape') {
                        setRenamingTab(null);
                      }
                    }}
                    onBlur={() => setRenamingTab(null)}
                  />
                </div>
              ) : (
                <button
                  key={cat}
                  ref={(el) => { tabBtnRefs.current[cat] = el; }}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === cat}
                  className={`dh-tab-btn${activeTab === cat ? ' active' : ''}${dragInfo?.hoverTab === cat ? ' drop-hover' : ''}`}
                  onClick={() => setActiveTab(cat)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setTabMenu({ category: cat, anchor: { x: e.clientX, y: e.clientY } });
                  }}
                >
                  <span>{cat}</span>
                  <span className="dh-tab-count">{tabCounts[cat] || 0}</span>
                </button>
              )
            ))}

            {addingTab ? (
              <div className="dh-tab-new-inline">
                <input
                  type="text"
                  className="dh-tab-new-input"
                  maxLength={24}
                  autoFocus
                  placeholder="Category"
                  value={newTabDraft}
                  onChange={(e) => setNewTabDraft(e.target.value)}
                  onKeyDown={async (e) => {
                    if (e.key === 'Enter') {
                      const clean = newTabDraft.trim();
                      if (clean) {
                        const r = await window.deskhub.home.addCategory(clean);
                        if (r?.ok && r.data?.state) {
                          onHomeStateChange?.(r.data.state);
                          setActiveTab(r.data.name);
                        }
                      }
                      setAddingTab(false);
                      setNewTabDraft('');
                    } else if (e.key === 'Escape') {
                      setAddingTab(false);
                      setNewTabDraft('');
                    }
                  }}
                  onBlur={() => { setAddingTab(false); setNewTabDraft(''); }}
                />
                <span className="dh-tab-new-hint">↵ to save</span>
              </div>
            ) : (
              <button
                type="button"
                className="dh-tab-new-btn"
                data-testid="dh-new-category-btn"
                onClick={() => { setNewTabDraft(''); setAddingTab(true); }}
              >
                <SpecIcon name="plus" size={14} />
                <span>New category</span>
              </button>
            )}

            <span
              className="dh-tab-underline"
              aria-hidden="true"
              style={{
                transform: `translateX(${underlineStyle.x}px) scaleX(${Math.max(0.1, underlineStyle.w / 100)})`,
              }}
            />
          </div>

          <div className="dh-tabs-right">
            <button
              type="button"
              className={`dh-open-now-pill${openOnly ? ' active' : ''}`}
              aria-pressed={openOnly}
              data-testid="dh-open-now-pill"
              onClick={() => setOpenOnly((v) => !v)}
            >
              <span className="dh-open-now-dot" aria-hidden="true" />
              <span>Open now</span>
            </button>
            <div className="dh-view-switch" role="group" aria-label="View mode">
              <button
                type="button"
                className={`dh-view-btn${viewMode === 'grid' ? ' active' : ''}`}
                aria-label="Grid view"
                aria-pressed={viewMode === 'grid'}
                data-testid="dh-view-grid"
                onClick={async () => {
                  const r = await window.deskhub.home.setPrefs({ viewMode: 'grid' });
                  if (r?.ok) onHomeStateChange?.(r.data);
                }}
              >
                <SpecIcon name="squares-four" size={17} />
              </button>
              <button
                type="button"
                className={`dh-view-btn${viewMode === 'list' ? ' active' : ''}`}
                aria-label="List view"
                aria-pressed={viewMode === 'list'}
                data-testid="dh-view-list"
                onClick={async () => {
                  const r = await window.deskhub.home.setPrefs({ viewMode: 'list' });
                  if (r?.ok) onHomeStateChange?.(r.data);
                }}
              >
                <SpecIcon name="list" size={17} />
              </button>
            </div>
          </div>
        </div>

        {/* Cards Grid OR List View (y 440) */}
        {viewMode === 'grid' ? (
          <div
            ref={gridRef}
            className="dh-card-grid"
            data-testid="toolbox-platform-grid"
            style={{ gridTemplateColumns: `repeat(${geom.cols}, 192px)` }}
            onPointerMove={handleGridPointerMove}
            onPointerLeave={handleGridPointerLeave}
          >
            {displayItems.map((item, idx) => {
              const host = cleanHost(item);
              const isDimmed = Boolean(q) && idx >= searchResult.matchCount;
              const isTop = Boolean(q) && searchResult.matchCount > 0 && idx === 0;
              const dragState = dragInfo?.sourceId === item.id
                ? { kind: 'source' }
                : (dragInfo?.targetId === item.id && dragInfo.mode === 'pair'
                  ? { kind: 'pair', pairWithPlatform: dragInfo.sourcePlatform }
                  : null);

              return (
                <PlatformCard
                  key={item.id}
                  platform={item}
                  index={idx}
                  numberHint={idx < 9 ? idx + 1 : null}
                  openCount={openCounts[item.id] || 0}
                  profiles={state.profiles}
                  accountId={getCardAccountId(item)}
                  fetchedIconUrl={fetchedIcons[host] || null}
                  selected={selectionState.ids.includes(item.id)}
                  isTopMatch={isTop}
                  dimmed={isDimmed}
                  confirmingRemove={confirmRemoveId === item.id}
                  renaming={renamingCardId === item.id}
                  dragState={dragState}
                  onOpen={openSingleItem}
                  onOpenBeside={openBesideItem}
                  onSelectCard={handleSelectCard}
                  onChangeAccount={handleChangeAccount}
                  onOpenAccountList={(plat, anchor) => { clearPeekTimers(); setPeekData(null); setCardMenu(null); setAcctMenu({ platform: plat, anchor }); }}
                  onOpenMenu={(plat, anchor) => { clearPeekTimers(); setPeekData(null); setAcctMenu(null); setCardMenu({ platform: plat, anchor }); }}
                  onConfirmRemove={(plat, phase) => {
                    if (phase === 'prompt') setConfirmRemoveId(plat.id);
                    else removeCards([plat]);
                  }}
                  onCancelRemove={() => setConfirmRemoveId(null)}
                  onCommitRename={async (nextName, plat) => {
                    if (nextName === null) { setRenamingCardId(plat.id); return; }
                    setRenamingCardId(null);
                    if (nextName && nextName !== plat.name) {
                      const r = await window.deskhub.platforms.rename(plat.id, nextName);
                      if (r?.ok) actions.renamePlatformTool(plat.id, nextName);
                    }
                  }}
                  onCancelRename={() => setRenamingCardId(null)}
                  onStartPointerDrag={startPointerDrag}
                  onPeekStart={startPeekWait}
                  onPeekMove={movePeekWait}
                  onPeekEnd={endPeek}
                  onKeyMove={handleKeyMove}
                />
              );
            })}
            <AddCard onClick={() => setAddOpen(true)} />
          </div>
        ) : (
          <div className="dh-list-wrap" data-testid="toolbox-platform-list">
            {listGroups.map(([cat, items]) => (
              <div key={cat}>
                <div className="dh-list-group-label">{cat}</div>
                {items.map((item) => {
                  const globalIdx = displayItems.indexOf(item);
                  const host = cleanHost(item);
                  const isDimmed = Boolean(q) && globalIdx >= searchResult.matchCount;
                  const isTop = Boolean(q) && searchResult.matchCount > 0 && globalIdx === 0;
                  return (
                    <ListRow
                      key={item.id}
                      platform={item}
                      index={globalIdx}
                      numberHint={globalIdx < 9 ? globalIdx + 1 : null}
                      openCount={openCounts[item.id] || 0}
                      profiles={state.profiles}
                      accountId={getCardAccountId(item)}
                      fetchedIconUrl={fetchedIcons[host] || null}
                      selected={selectionState.ids.includes(item.id)}
                      isTopMatch={isTop}
                      dimmed={isDimmed}
                      confirmingRemove={confirmRemoveId === item.id}
                      onOpen={openSingleItem}
                      onOpenBeside={openBesideItem}
                      onSelectCard={handleSelectCard}
                      onChangeAccount={handleChangeAccount}
                      onOpenAccountList={(plat, anchor) => setAcctMenu({ platform: plat, anchor })}
                      onOpenMenu={(plat, anchor) => setCardMenu({ platform: plat, anchor })}
                      onConfirmRemove={(plat, phase) => {
                        if (phase === 'prompt') setConfirmRemoveId(plat.id);
                        else removeCards([plat]);
                      }}
                      onCancelRemove={() => setConfirmRemoveId(null)}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        )}

        {/* Hint row (y 766..786) */}
        <footer className="dh-hint-row" data-testid="dh-hint-row">
          <div className="dh-hint-groups">
            {showHints && (
              <>
                <span className="dh-hint-group">
                  <span className="dh-hint-keys"><span className="dh-keycap">Ctrl</span><span className="dh-keycap">K</span></span>
                  <span>Search</span>
                </span>
                <span className="dh-hint-group">
                  <span className="dh-hint-keys"><span className="dh-keycap">1</span><span>to</span><span className="dh-keycap">9</span></span>
                  <span>Open a card</span>
                </span>
                <span className="dh-hint-group">
                  <span className="dh-hint-keys"><span className="dh-keycap">Ctrl</span><span className="dh-keycap">V</span></span>
                  <span>Add a copied link</span>
                </span>
                {showDragHint && (
                  <span className="dh-hint-group">Drag one card onto another to open both side by side</span>
                )}
              </>
            )}
          </div>
          <span className="dh-hint-version">DeskHub v{versionStr}</span>
        </footer>
      </div>

      {/* Inline layout rename prompt */}
      {renamingLayoutId && (
        <div className="dh-dialog-float" style={{ minHeight: 'auto', width: '320px' }} role="dialog" aria-label="Rename layout">
          <div className="dh-dialog-head">
            <h2 className="dh-dialog-title">Rename layout</h2>
            <button type="button" className="dh-dialog-x" onClick={() => setRenamingLayoutId(null)}>
              <SpecIcon name="x" size={16} />
            </button>
          </div>
          <input
            type="text"
            className="dh-dialog-input"
            autoFocus
            maxLength={40}
            value={layoutRenameDraft}
            onChange={(e) => setLayoutRenameDraft(e.target.value)}
            onKeyDown={async (e) => {
              if (e.key === 'Enter' && layoutRenameDraft.trim()) {
                const r = await window.deskhub.home.renameLayout(renamingLayoutId, layoutRenameDraft.trim());
                if (r?.ok && r.data?.state) onHomeStateChange?.(r.data.state);
                setRenamingLayoutId(null);
              } else if (e.key === 'Escape') {
                setRenamingLayoutId(null);
              }
            }}
          />
          <button
            type="button"
            className="dh-dialog-submit"
            onClick={async () => {
              if (layoutRenameDraft.trim()) {
                const r = await window.deskhub.home.renameLayout(renamingLayoutId, layoutRenameDraft.trim());
                if (r?.ok && r.data?.state) onHomeStateChange?.(r.data.state);
              }
              setRenamingLayoutId(null);
            }}
          >
            Save
          </button>
        </div>
      )}

      {/* Drag floating ghost (Feature 13) */}
      {dragInfo && (
        <div className="dh-drag-ghost" style={{ left: `${dragInfo.x}px`, top: `${dragInfo.y}px` }} aria-hidden="true">
          <PlatformLogo
            platform={dragInfo.sourcePlatform}
            fetchedIconUrl={fetchedIcons[cleanHost(dragInfo.sourcePlatform)] || null}
            tileSize={36}
          />
          <div>
            <div className="dh-card-name">{dragInfo.sourcePlatform.name}</div>
            <div className="dh-card-host">{cleanHost(dragInfo.sourcePlatform)}</div>
          </div>
          <div className="dh-card-bottom">
            <span className="dh-card-acct-name">{getAccountDisplay(state.profiles, getCardAccountId(dragInfo.sourcePlatform)).label}</span>
          </div>
        </div>
      )}

      {/* Peek ring & preview (Feature 10) */}
      {peekRing && <PeekRing x={peekRing.x} y={peekRing.y} />}
      <HomePeek
        peekData={peekData}
        onEnterPanel={() => { if (peekCloseTimerRef.current) { clearTimeout(peekCloseTimerRef.current); peekCloseTimerRef.current = null; } }}
        onLeavePanel={() => { if (peekData && !peekData.pinned) peekCloseTimerRef.current = setTimeout(() => setPeekData(null), 100); }}
        onOpenFromPeek={(plat) => openSingleItem(plat)}
        onClose={() => setPeekData(null)}
      />

      {/* Context menus, account list, dialogs */}
      <CardContextMenu
        anchor={cardMenu?.anchor}
        platform={cardMenu?.platform}
        categories={categories}
        currentCategory={cardMenu?.platform ? getCategory(cardMenu.platform) : null}
        onClose={() => setCardMenu(null)}
        onOpen={(plat) => openSingleItem(plat)}
        onOpenBeside={(plat) => openBesideItem(plat)}
        onOpenAs={(plat) => {
          const el = gridRef.current?.querySelector(`[data-card-id="${plat.id}"]`);
          const r = el?.getBoundingClientRect();
          setAcctMenu({ platform: plat, anchor: r ? { x: r.left + 16, y: r.bottom - 12 } : cardMenu.anchor });
        }}
        onMoveToCategory={async (plat, cat) => {
          const r = await window.deskhub.home.updateMeta(plat.id, { category: cat });
          if (r?.ok) onHomeStateChange?.(r.data);
        }}
        onRename={(plat) => setRenamingCardId(plat.id)}
        onRemove={(plat) => setConfirmRemoveId(plat.id)}
      />

      <TabContextMenu
        anchor={tabMenu?.anchor}
        category={tabMenu?.category}
        canMoveLeft={tabMenu ? categories.indexOf(tabMenu.category) > 0 : false}
        canMoveRight={tabMenu ? categories.indexOf(tabMenu.category) < categories.length - 1 : false}
        onClose={() => setTabMenu(null)}
        onRename={(cat) => { setTabRenameDraft(cat); setRenamingTab(cat); }}
        onMoveLeft={async (cat) => {
          const r = await window.deskhub.home.moveCategory(cat, -1);
          if (r?.ok && r.data?.state) onHomeStateChange?.(r.data.state);
        }}
        onMoveRight={async (cat) => {
          const r = await window.deskhub.home.moveCategory(cat, 1);
          if (r?.ok && r.data?.state) onHomeStateChange?.(r.data.state);
        }}
        onDelete={async (cat) => {
          const r = await window.deskhub.home.deleteCategory(cat);
          if (r?.ok && r.data?.state) onHomeStateChange?.(r.data.state);
          if (activeTab === cat) setActiveTab('all');
        }}
      />

      <LayoutContextMenu
        anchor={layoutMenu?.anchor}
        layout={layoutMenu?.layout}
        onClose={() => setLayoutMenu(null)}
        onRename={(lay) => { setLayoutRenameDraft(lay.name); setRenamingLayoutId(lay.id); }}
        onDelete={async (lay) => {
          const r = await window.deskhub.home.deleteLayout(lay.id);
          if (r?.ok && r.data?.state) onHomeStateChange?.(r.data.state);
        }}
      />

      <AccountListMenu
        anchor={acctMenu?.anchor}
        profiles={state.profiles}
        currentAccountId={acctMenu?.platform ? getCardAccountId(acctMenu.platform) : null}
        onSelect={(nextAcctId) => { if (acctMenu?.platform) handleChangeAccount(acctMenu.platform.id, nextAcctId); }}
        onClose={() => setAcctMenu(null)}
      />

      <AddPlatformDialog
        open={addOpen}
        categories={categories}
        defaultCategory={activeTab}
        existingOrigins={existingOrigins}
        onAddCategory={async (name) => {
          const r = await window.deskhub.home.addCategory(name);
          if (r?.ok && r.data?.state) onHomeStateChange?.(r.data.state);
          return r;
        }}
        onSubmit={handleAddPlatform}
        onClose={() => setAddOpen(false)}
      />

      <PasteLinkPopup
        open={Boolean(pasteData)}
        url={pasteData?.url || ''}
        host={pasteData?.host || ''}
        existingPlatform={pasteData?.existingPlatform || null}
        categories={categories}
        defaultCategory={activeTab}
        profiles={state.profiles}
        fetchedIconUrl={pasteData?.host ? fetchedIcons[pasteData.host] || null : null}
        onAdd={handleAddPlatform}
        onOpenExisting={(plat, acctId) => { setPasteData(null); openSingleItem(plat, acctId); }}
        onClose={() => setPasteData(null)}
      />
    </div>
  );
}
