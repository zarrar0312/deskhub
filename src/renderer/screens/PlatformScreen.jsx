// Tool Explorer workspace (03.3, 03.4, 04.1.4, 04.1.5, E-08, E-09, E-11):
// - Horizontal or vertical split panes with per-pane VS Code-style tab strips, Capture button, and fixed + picker.
// - 360px minimum pane width floor; requestAnimationFrame-throttled divider resizing & scroll-synced bounds.
// - Compact right-side Tool Explorer panel (Accounts/Guest folders with Rename, dustbin, and close X icons).

import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import { attachScrollGestures } from '../state/scroll-gesture.js';
import { bindPointerTracker, updateActiveLocation } from '../state/active-tracker.js';
import {
  computeStageMetrics,
  getStageScrollLeft,
  findNearestStage,
  stageForSplitIndex,
} from '../../shared/stage-layout.js';
import { calmMessage } from '../../shared/error-catalogue.js';
import ErrorView from '../components/ErrorView.jsx';
import SignInModal from '../components/SignInModal.jsx';
import Icon from '../components/Icon.jsx';

export default function PlatformScreen({ copyHint = null, onDismissCopyHint = null }) {
  const { state, actions } = useApp();
  const containerRef = useRef(null);
  const bodyRefs = useRef({});
  const paneRefs = useRef({});
  const currentStageRef = useRef(0);
  const [weights, setWeights] = useState([]);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [plusPaneId, setPlusPaneId] = useState(null);
  const [plusAccountTarget, setPlusAccountTarget] = useState(null);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [captureResult, setCaptureResult] = useState(null);
  const [renameTarget, setRenameTarget] = useState(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [closedFolders, setClosedFolders] = useState({});
  const [pasteModeByPlatform, setPasteModeByPlatform] = useState({});
  const [pasteUrlByPlatform, setPasteUrlByPlatform] = useState({});
  const [pasteErrByPlatform, setPasteErrByPlatform] = useState({});

  const panes = state.panes.length > 0 ? state.panes : [{ id: 1, platformId: state.activeId || null, tabs: state.activeId ? [state.activeId] : [] }];
  const isVertical = state.splitDirection === 'vertical';
  const stageMetrics = !isVertical && viewportWidth > 0
    ? computeStageMetrics({ totalSplits: panes.length, viewportWidth })
    : null;

  useEffect(() => {
    setWeights(panes.map(() => 1));
  }, [panes.length, state.splitResetTick]);

  const sendLayout = () => {
    const container = containerRef.current;
    const viewRect = container ? container.getBoundingClientRect() : null;
    const layout = panes.map((pane) => {
      const el = bodyRefs.current[pane.id];
      if (!el) return null;
      const box = el.getBoundingClientRect();
      const left = viewRect ? Math.max(box.left, viewRect.left) : box.left;
      const top = viewRect ? Math.max(box.top, viewRect.top) : box.top;
      const right = viewRect ? Math.min(box.right, viewRect.right) : box.right;
      const bottom = viewRect ? Math.min(box.bottom, viewRect.bottom) : box.bottom;
      const width = Math.max(0, right - left);
      const height = Math.max(0, bottom - top);
      const blockedByAuthOverlay = Boolean(pane.platformId && state.paneAuthBlockedByPlatform?.[pane.platformId]);
      return { platformId: !blockedByAuthOverlay && width > 4 && height > 4 ? pane.platformId : null, rect: { x: left, y: top, width, height } };
    }).filter(Boolean);
    window.deskhub.views.setLayout(layout);
  };

  useEffect(() => {
    const container = containerRef.current;
    let rafId = null;
    const schedule = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(sendLayout);
    };

    const applyStageScroll = (targetStage, metrics) => {
      if (!container) return;
      const isLast = metrics.totalStages > 1 && targetStage === metrics.totalStages - 1;
      const targetLeft = isLast
        ? Math.max(0, container.scrollWidth - container.clientWidth)
        : getStageScrollLeft(targetStage, metrics);
      container.scrollLeft = targetLeft;
    };

    const measureAndSnapResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      setViewportWidth(w);
      if (isVertical && container.clientHeight > 0) {
        const h = container.clientHeight;
        const nearest = Math.round(container.scrollTop / h);
        container.scrollTop = nearest * h;
      } else if (!isVertical && w > 0) {
        const metrics = computeStageMetrics({ totalSplits: panes.length, viewportWidth: w });
        currentStageRef.current = Math.max(0, Math.min(metrics.totalStages - 1, currentStageRef.current));
        applyStageScroll(currentStageRef.current, metrics);
      }
      schedule();
    };

    measureAndSnapResize();
    const observer = new ResizeObserver(measureAndSnapResize);
    if (container) {
      observer.observe(container);
      container.addEventListener('scroll', schedule, { passive: true });
    }

    const detachGestures = attachScrollGestures(container, {
      isVertical,
      reduceMotion: Boolean(state.settings?.appearance?.reduceMotion),
      onStepStage: (delta) => {
        if (!container || isVertical) return;
        const w = container.clientWidth;
        const metrics = computeStageMetrics({ totalSplits: panes.length, viewportWidth: w });
        const nextStage = Math.max(0, Math.min(metrics.totalStages - 1, currentStageRef.current + delta));
        if (nextStage !== currentStageRef.current) {
          currentStageRef.current = nextStage;
          applyStageScroll(nextStage, metrics);
          sendLayout();
        }
      },
      onScrollEndSnap: () => {
        if (!container || isVertical) return;
        const w = container.clientWidth;
        const metrics = computeStageMetrics({ totalSplits: panes.length, viewportWidth: w });
        const nearest = findNearestStage(container.scrollLeft, metrics);
        const isLast = metrics.totalStages > 1 && nearest === metrics.totalStages - 1;
        const targetLeft = isLast
          ? Math.max(0, container.scrollWidth - container.clientWidth)
          : getStageScrollLeft(nearest, metrics);
        currentStageRef.current = nearest;
        if (Math.abs(container.scrollLeft - targetLeft) > 1) {
          container.scrollLeft = targetLeft;
          sendLayout();
        }
      },
    });

    bindPointerTracker();
    window.addEventListener('resize', measureAndSnapResize);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
      if (container) container.removeEventListener('scroll', schedule);
      detachGestures();
      window.removeEventListener('resize', measureAndSnapResize);
    };
  }, [panes, weights, panelOpen, state.sidebarCollapsed, state.banners.length, state.splitDirection, state.paneAuthBlockedByPlatform, state.paneFirstTimeByPlatform, copyHint]);

  // Keep active split visible on its whole stage (instant snap, zero animation, KS-G08, KS-G10, KS-R13).
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !state.activePaneId) return;
    if (isVertical) {
      const idx = panes.findIndex((p) => p.id === state.activePaneId);
      if (idx !== -1 && container.clientHeight > 0) {
        const top = idx * container.clientHeight;
        const reduce = Boolean(state.settings?.appearance?.reduceMotion);
        if (typeof container.scrollTo === 'function') {
          container.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
        } else {
          container.scrollTop = top;
        }
        sendLayout();
      }
      return;
    }
    const w = container.clientWidth;
    if (w <= 0) return;
    const metrics = computeStageMetrics({ totalSplits: panes.length, viewportWidth: w });
    const idx = panes.findIndex((p) => p.id === state.activePaneId);
    if (idx === -1) return;
    const nextStage = stageForSplitIndex(idx, currentStageRef.current, metrics);
    const isLast = metrics.totalStages > 1 && nextStage === metrics.totalStages - 1;
    const expectedLeft = isLast
      ? Math.max(0, container.scrollWidth - container.clientWidth)
      : getStageScrollLeft(nextStage, metrics);
    if (nextStage !== currentStageRef.current) {
      currentStageRef.current = nextStage;
      container.scrollLeft = expectedLeft;
      sendLayout();
    } else if (Math.abs(container.scrollLeft - expectedLeft) > 1) {
      container.scrollLeft = expectedLeft;
      sendLayout();
    }
  }, [state.activePaneId, panes.length, isVertical]);

  useEffect(() => {
    const overlayOpen = Boolean(plusPaneId) || Boolean(plusAccountTarget) || Boolean(captureResult) || Boolean(renameTarget) || chooserOpen;
    window.deskhub.overlay.setOverlayActive(overlayOpen);
    if (!overlayOpen || chooserOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (renameTarget) setRenameTarget(null);
        else if (captureResult) setCaptureResult(null);
        else if (plusAccountTarget) setPlusAccountTarget(null);
        else if (plusPaneId) setPlusPaneId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [plusPaneId, plusAccountTarget, captureResult, renameTarget, chooserOpen]);

  const activePane = panes.find((p) => p.id === state.activePaneId) || panes[0];
  useEffect(() => {
    if (!activePane) return;
    const activeOpen = state.open.find((o) => o.platformId === activePane.platformId);
    updateActiveLocation({
      splitId: activePane.id,
      tabId: activePane.platformId || null,
      accountId: activeOpen ? activeOpen.profileId : null,
      platformId: activePane.platformId || null,
      url: activeOpen ? activeOpen.host : '',
    });
  }, [activePane?.id, activePane?.platformId, state.open]);

  const runCapture = async (platformId) => {
    if (!platformId) return;
    actions.toast('capturing', { text: calmMessage('M-CAPTURING') });
    const res = await window.deskhub.views.captureTab(platformId);
    if (!res.ok) {
      actions.toast('captureFail', { text: calmMessage('M-CAPTURE-UNSUPPORTED', actions.platformName(platformId)) });
      return;
    }
    const read = await window.deskhub.library.read(res.data.id);
    setCaptureResult({ row: res.data, name: res.data.displayName, text: read.ok ? read.data.text : '' });
  };

  const handleDrop = (paneId) => (event) => {
    event.preventDefault();
    const platformId = event.dataTransfer.getData('text/plain');
    if (platformId) actions.assignPane(paneId, platformId);
  };

  const startResize = (index) => (event) => {
    event.preventDefault();
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const totalSize = isVertical ? rect.height : rect.width;
    const startPos = isVertical ? event.clientY : event.clientX;
    const base = weights.length === panes.length ? weights : panes.map(() => 1);
    const totalWeight = base.reduce((a, b) => a + b, 0);
    const leftStart = base[index];
    const rightStart = base[index + 1];
    let raf = null;

    const onMove = (moveEvent) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = null;
        const currentPos = isVertical ? moveEvent.clientY : moveEvent.clientX;
        const deltaWeight = ((currentPos - startPos) / totalSize) * totalWeight;
        const minWeight = Math.max(0.2, ((isVertical ? 180 : 360) / totalSize) * totalWeight);
        const nextLeft = Math.max(minWeight, Math.min(leftStart + rightStart - minWeight, leftStart + deltaWeight));
        const nextRight = leftStart + rightStart - nextLeft;
        const next = base.slice();
        next[index] = nextLeft;
        next[index + 1] = nextRight;
        setWeights(next);
      });
    };
    const onUp = () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const accountFolders = [
    ...state.profiles.map((acct) => ({
      id: acct.id,
      name: acct.displayName,
      isGuest: false,
      account: acct,
      items: state.open.filter((item) => item.profileId === acct.id),
    })),
    {
      id: 'guest',
      name: 'Guest',
      isGuest: true,
      account: null,
      items: state.open.filter((item) => !item.profileId),
    },
  ].filter((folder) => !state.hiddenFolders.includes(folder.id) && (!folder.isGuest || folder.items.length > 0));

  return (
    <div className="explorer-layout">
      <div className={`split-container${isVertical ? ' vertical' : ''}`} ref={containerRef}>
        {panes.map((pane, index) => {
          const item = pane.platformId ? state.open.find((entry) => entry.platformId === pane.platformId) : null;
          const sleeping = item && item.state === 'sleeping';
          const failed = item && (item.state === 'failed' || item.state === 'blocked');
          const isEmpty = !pane.platformId;
          const isActive = pane.id === state.activePaneId;
          const flexGrow = weights[index] || 1;
          const totalWeight = weights.length === panes.length ? weights.reduce((a, b) => a + b, 0) : panes.length;
          const avgWeight = totalWeight / Math.max(1, panes.length);
          const customWidth = stageMetrics
            ? Math.round(stageMetrics.paneWidth * (flexGrow / Math.max(0.01, avgWeight)))
            : null;
          const paneStyle = isVertical
            ? { flex: `${flexGrow} 1 0%`, minWidth: 0 }
            : customWidth
              ? { flex: `0 0 ${customWidth}px`, width: customWidth, minWidth: 220 }
              : { flex: `${flexGrow} 1 0%`, minWidth: 250 };
          const tabs = pane.tabs || (pane.platformId ? [pane.platformId] : []);

          return (
            <React.Fragment key={pane.id}>
              {index > 0 && (
                <div
                  className={`split-resizer${isVertical ? ' vertical' : ''}`}
                  role="separator"
                  aria-orientation={isVertical ? 'horizontal' : 'vertical'}
                  onMouseDown={startResize(index - 1)}
                />
              )}
              <div
                ref={(el) => { paneRefs.current[pane.id] = el; }}
                className={`split-pane${isActive ? ' active' : ''}${isEmpty ? ' empty' : ''}`}
                style={paneStyle}
                onMouseDown={() => actions.focusPane(pane.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={handleDrop(pane.id)}
              >
                <div className="pane-tabbar">
                  <div className="pane-tabs">
                    {tabs.length === 0 && <span className="pane-empty-tab muted">Empty split</span>}
                    {tabs.map((tabId) => {
                      const activeTab = pane.platformId === tabId;
                      const openEntry = state.open.find((entry) => entry.platformId === tabId);
                      const tabAcct = openEntry && openEntry.profileId ? state.profiles.find((p) => p.id === openEntry.profileId) : null;
                      return (
                        <div
                          key={tabId}
                          draggable
                          onDragStart={(e) => e.dataTransfer.setData('text/plain', tabId)}
                          className={`pane-tab${activeTab ? ' active' : ''}`}
                        >
                          <button type="button" className="pane-tab-btn" onClick={() => actions.selectPaneTab(pane.id, tabId)}>
                            <span className="state-dot" aria-hidden="true" />
                            <span>{actions.platformName(tabId)}</span>
                            <span className="muted" style={{ fontSize: 10, marginLeft: 4 }}>({tabAcct ? tabAcct.displayName : 'Guest'})</span>
                          </button>
                          <button type="button" className="icon-button pane-tab-x" aria-label={`Close ${actions.platformName(tabId)}`} onClick={(e) => { e.stopPropagation(); actions.closePaneTab(pane.id, tabId); }}>
                            <Icon name="close" size={12} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <div className="pane-tabbar-actions">
                    {pane.platformId && (
                      <button
                        type="button"
                        className="button"
                        style={{ height: 22, padding: '0 6px', fontSize: 11, marginRight: 2 }}
                        aria-label="Capture chat"
                        onClick={(e) => { e.stopPropagation(); runCapture(pane.platformId); }}
                      >
                        Capture
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-button"
                      style={{ width: 24, height: 24 }}
                      aria-label="Open platform in split"
                      onClick={(e) => { e.stopPropagation(); setPlusPaneId(plusPaneId === pane.id ? null : pane.id); }}
                    >
                      +
                    </button>
                    {panes.length > 1 && (
                      <button type="button" className="icon-button" style={{ width: 24, height: 24 }} aria-label="Close split" onClick={(e) => { e.stopPropagation(); actions.closePane(pane.id); }}>
                        <Icon name="close" size={12} />
                      </button>
                    )}
                  </div>
                  {plusPaneId === pane.id && (
                    <div className="menu plus-picker" role="menu" aria-label="Add platform to split">
                      {state.platforms.map((plat) => (
                        <button
                          type="button"
                          role="menuitem"
                          key={plat.id}
                          className="menu-item"
                          onClick={() => {
                            setPlusPaneId(null);
                            setPlusAccountTarget({ paneId: pane.id, platform: plat });
                          }}
                        >
                          <span className="menu-label">{plat.name}</span>
                        </button>
                      ))}
                      <div className="muted" style={{ fontSize: 11, padding: '6px 10px 2px', borderTop: '1px solid var(--border)' }}>
                        On this computer
                      </div>
                      {[
                        { id: 'local-ai-chat', name: 'Local AI Chat', mode: 'chat' },
                        { id: 'local-ai-work', name: 'Local AI Work', mode: 'work' },
                        { id: 'local-ai-models', name: 'Models', mode: 'models' },
                      ].map((lt) => (
                        <button
                          type="button"
                          role="menuitem"
                          key={lt.id}
                          className="menu-item"
                          onClick={() => {
                            setPlusPaneId(null);
                            actions.openLocalAi({ aiMode: lt.mode });
                          }}
                        >
                          <span className="menu-label">{lt.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {copyHint && pane.platformId && (
                  <div
                    role="status"
                    data-testid="pane-copy-hint"
                    style={{
                      height: 32,
                      flex: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '0 12px',
                      fontSize: 12.5,
                      fontWeight: 500,
                      background: 'var(--sky-bg, #E7F6FD)',
                      borderBottom: '1px solid var(--sky-line, #BFE6F9)',
                      color: 'var(--sky-text, #0369A1)',
                      boxSizing: 'border-box',
                    }}
                  >
                    <span>Copied. Press Ctrl+V</span>
                    <button
                      type="button"
                      className="icon-button"
                      style={{ width: 20, height: 20, color: 'inherit' }}
                      aria-label="Dismiss copy hint"
                      onClick={() => onDismissCopyHint?.()}
                    >
                      <Icon name="close" size={12} />
                    </button>
                  </div>
                )}
                {pane.platformId && state.paneFirstTimeByPlatform?.[pane.platformId] && (
                  <div
                    role="status"
                    data-testid="pane-first-time-hint"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '6px 12px',
                      fontSize: 12,
                      background: 'var(--surface)',
                      borderBottom: '1px solid var(--border)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <span>
                      {calmMessage('login.paneFirstTime', { platform: actions.platformName(pane.platformId) })}
                    </span>
                    <button
                      type="button"
                      className="icon-button"
                      style={{ width: 20, height: 20 }}
                      aria-label="Dismiss first-time hint"
                      onClick={() => actions.dismissPaneFirstTime(pane.platformId)}
                    >
                      <Icon name="close" size={12} />
                    </button>
                  </div>
                )}
                <div className="split-body" ref={(el) => { bodyRefs.current[pane.id] = el; }}>
                  {isEmpty && (
                    <div className="split-empty-msg muted">
                      <p>Empty split</p>
                      <p>Click + above or drag from Tool Explorer</p>
                    </div>
                  )}
                  {pane.platformId && state.paneAuthBlockedByPlatform?.[pane.platformId] && (() => {
                    const blockedInfo = state.paneAuthBlockedByPlatform[pane.platformId];
                    const pid = pane.platformId;
                    const showPaste = Boolean(pasteModeByPlatform[pid]);
                    const pastedUrl = pasteUrlByPlatform[pid] || '';
                    const pasteErr = pasteErrByPlatform[pid] || '';
                    return (
                      <div className="error-view" role="alert" data-testid="pane-auth-blocked" style={{ maxWidth: 480 }}>
                        <h2 className="error-title">Google doesn&apos;t allow sign-in inside apps</h2>
                        <p className="error-body">
                          {calmMessage('login.paneBlocked', { platform: blockedInfo.platformName || actions.platformName(pid) })}
                        </p>
                        <div className="error-actions" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
                          <button
                            type="button"
                            className="button primary"
                            onClick={() => actions.dismissPaneAuthBlocked(pid, true)}
                          >
                            Use email instead
                          </button>
                          <button
                            type="button"
                            className="button"
                            onClick={() => actions.openInBrowser(pid)}
                          >
                            Open this site in my browser
                          </button>
                          <button
                            type="button"
                            className="button"
                            onClick={() => {
                              setPasteErrByPlatform((p) => ({ ...p, [pid]: '' }));
                              setPasteModeByPlatform((p) => ({ ...p, [pid]: !p[pid] }));
                            }}
                          >
                            Paste sign-in link
                          </button>
                        </div>
                        {showPaste && (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              setPasteErrByPlatform((p) => ({ ...p, [pid]: '' }));
                              const res = await actions.loadPaneAuthUrl(pid, pastedUrl);
                              if (!res || !res.ok) {
                                setPasteErrByPlatform((p) => ({ ...p, [pid]: 'Paste an HTTPS sign-in link belonging to this site.' }));
                              } else {
                                setPasteModeByPlatform((p) => ({ ...p, [pid]: false }));
                                setPasteUrlByPlatform((p) => ({ ...p, [pid]: '' }));
                              }
                            }}
                            style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}
                          >
                            <input
                              type="url"
                              className="text-input"
                              placeholder="https://..."
                              aria-label="Paste sign-in link"
                              value={pastedUrl}
                              autoFocus
                              onChange={(e) => setPasteUrlByPlatform((p) => ({ ...p, [pid]: e.target.value }))}
                            />
                            {pasteErr && <span style={{ fontSize: 12, color: 'var(--danger, #c44)' }}>{pasteErr}</span>}
                            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                              <button type="submit" className="button primary">Continue</button>
                              <button type="button" className="button" onClick={() => setPasteModeByPlatform((p) => ({ ...p, [pid]: false }))}>Cancel</button>
                            </div>
                          </form>
                        )}
                      </div>
                    );
                  })()}
                  {item && !state.paneAuthBlockedByPlatform?.[pane.platformId] && sleeping && <ErrorView platformId={item.platformId} sleeping />}
                  {item && !state.paneAuthBlockedByPlatform?.[pane.platformId] && failed && <ErrorView platformId={item.platformId} code={item.errorCode} />}
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>

      <aside className={`right-explorer${panelOpen ? ' expanded' : ''}`} aria-label="Tool Explorer panel">
        <button
          type="button"
          className="right-explorer-toggle"
          aria-label={panelOpen ? 'Collapse Tool Explorer panel' : 'Expand Tool Explorer panel'}
          aria-expanded={panelOpen}
          onClick={() => setPanelOpen(!panelOpen)}
        >
          <Icon name={panelOpen ? 'chevron-right' : 'chevron-left'} size={14} />
          {panelOpen && <span style={{ fontWeight: 600 }}>Accounts &amp; Chats</span>}
        </button>
        {panelOpen && (
          <div className="right-explorer-list">
            <div data-testid="explorer-this-computer">
              <div className="open-now-row" style={{ display: 'flex', alignItems: 'center', padding: '0 8px' }}>
                <button
                  type="button"
                  style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6, textAlign: 'left', height: '100%' }}
                  onClick={() => setClosedFolders((p) => ({ ...p, 'this-computer': !p['this-computer'] }))}
                >
                  <Icon name={!closedFolders['this-computer'] ? 'chevron-down' : 'chevron-right'} size={12} />
                  <span className="open-now-name" style={{ fontWeight: 600 }}>This computer</span>
                </button>
              </div>
              {!closedFolders['this-computer'] && [
                { id: 'local-ai-chat', name: 'Local Chat', mode: 'chat' },
                { id: 'local-ai-work', name: 'Local Work', mode: 'work' },
                { id: 'local-ai-models', name: 'Models', mode: 'models' },
              ].map((lt) => (
                <div key={lt.id} className="open-now-row" style={{ display: 'flex', alignItems: 'center', paddingLeft: 24, paddingRight: 8 }}>
                  <button
                    type="button"
                    style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6, textAlign: 'left', height: '100%' }}
                    onClick={() => actions.openLocalAi({ aiMode: lt.mode })}
                  >
                    <span className="state-dot" aria-hidden="true" />
                    <span className="open-now-name">{lt.name}</span>
                  </button>
                </div>
              ))}
            </div>
            {accountFolders.length === 0 && <div className="muted" style={{ padding: 12, fontSize: 12 }}>No web accounts opened yet.</div>}
            {accountFolders.map((folder) => {
              const isOpen = !closedFolders[folder.id];
              return (
                <div key={folder.id}>
                  <div className="open-now-row" style={{ display: 'flex', alignItems: 'center', padding: '0 8px' }}>
                    <button
                      type="button"
                      style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6, textAlign: 'left', height: '100%' }}
                      onClick={() => setClosedFolders((p) => ({ ...p, [folder.id]: !p[folder.id] }))}
                    >
                      <Icon name={isOpen ? 'chevron-down' : 'chevron-right'} size={12} />
                      <span className="open-now-name" style={{ fontWeight: 600 }}>{folder.name}</span>
                    </button>
                    {!folder.isGuest && (
                      <button
                        type="button"
                        className="button"
                        style={{ height: 20, padding: '0 4px', fontSize: 11, marginRight: 2 }}
                        aria-label={`Rename ${folder.name}`}
                        onClick={() => setRenameTarget({ kind: 'account', id: folder.id, name: folder.name, mode: 'perm' })}
                      >
                        Rename
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-button"
                      style={{ width: 20, height: 20 }}
                      aria-label={`Close folder ${folder.name}`}
                      onClick={() => actions.closeFolder(folder.id)}
                    >
                      <Icon name="trash" size={12} />
                    </button>
                  </div>
                  {isOpen && folder.items.map((item) => (
                    <div
                      key={item.platformId}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', item.platformId)}
                      className="open-now-row"
                      style={{ display: 'flex', alignItems: 'center', paddingLeft: 24, paddingRight: 8 }}
                    >
                      <button
                        type="button"
                        style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6, textAlign: 'left', height: '100%' }}
                        onClick={() => actions.showPlatform(item.platformId)}
                      >
                        <span className={`state-dot${item.state === 'sleeping' ? ' hollow' : ''}`} aria-hidden="true" />
                        <span className="open-now-name">{actions.platformName(item.platformId)}</span>
                      </button>
                      <button
                        type="button"
                        className="button"
                        style={{ height: 20, padding: '0 4px', fontSize: 11, marginRight: 2 }}
                        aria-label={`Rename ${actions.platformName(item.platformId)}`}
                        onClick={() => setRenameTarget({ kind: 'tool', id: item.platformId, name: actions.platformName(item.platformId), mode: 'temp' })}
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        style={{ width: 20, height: 20 }}
                        aria-label={`Close ${actions.platformName(item.platformId)}`}
                        onClick={() => actions.closePlatform(item.platformId)}
                      >
                        <Icon name="close" size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </aside>

      {plusAccountTarget && (
        <div className="scrim" role="presentation" onClick={() => setPlusAccountTarget(null)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label="Choose account" onClick={(e) => e.stopPropagation()} style={{ position: 'relative', width: '36%', minWidth: 320, maxWidth: 460 }}>
            <button type="button" className="icon-button" style={{ position: 'absolute', top: 12, right: 12 }} aria-label="Close" onClick={() => setPlusAccountTarget(null)}>
              <Icon name="close" size={16} />
            </button>
            <h2 className="dialog-title">Open {plusAccountTarget.platform.name}</h2>
            <p className="muted" style={{ marginTop: 0, marginBottom: 12 }}>Choose an account or continue as Guest.</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {state.profiles.map((acct) => (
                <button
                  type="button"
                  key={acct.id}
                  className="button"
                  style={{ height: 52, padding: '6px 12px', textAlign: 'left', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-start', width: '100%' }}
                  onClick={async () => {
                    const { paneId, platform } = plusAccountTarget;
                    const res = await actions.openPlatform(platform.id, acct.id);
                    if (res && res.ok) {
                      setPlusAccountTarget(null);
                      actions.assignPane(paneId, platform.id, acct.id);
                    }
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{acct.displayName}</span>
                  <span className="muted" style={{ fontSize: 12, width: '100%', overflowX: 'auto', whiteSpace: 'nowrap' }}>{acct.email}</span>
                </button>
              ))}
              <button
                type="button"
                className="button"
                style={{ height: 40, textAlign: 'left', padding: '0 12px', width: '100%' }}
                onClick={async () => {
                  const { paneId, platform } = plusAccountTarget;
                  const res = await actions.openPlatform(platform.id, null);
                  if (res && res.ok) {
                    setPlusAccountTarget(null);
                    actions.assignPane(paneId, platform.id);
                  }
                }}
              >
                Continue as Guest
              </button>
              <button
                type="button"
                className="button primary"
                style={{ height: 40, width: '100%' }}
                onClick={() => {
                  actions.clearAuthError();
                  setChooserOpen(true);
                }}
              >
                Add account (Sign in with Google)
              </button>
            </div>
          </div>
        </div>
      )}

      <SignInModal
        open={chooserOpen}
        onClose={() => {
          actions.clearAuthError();
          setChooserOpen(false);
        }}
        onSuccess={async (account) => {
          setChooserOpen(false);
          if (plusAccountTarget && account) {
            const { paneId, platform } = plusAccountTarget;
            setPlusAccountTarget(null);
            await actions.openPlatform(platform.id, account.id);
            actions.assignPane(paneId, platform.id, account.id);
          }
        }}
      />

      {captureResult && (
        <div className="scrim" role="presentation" onClick={() => setCaptureResult(null)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label="Capture preview" onClick={(e) => e.stopPropagation()} style={{ position: 'relative', width: '38%', minWidth: 340 }}>
            <button type="button" className="icon-button" style={{ position: 'absolute', top: 12, right: 12 }} aria-label="Close" onClick={() => setCaptureResult(null)}>
              <Icon name="close" size={16} />
            </button>
            <h2 className="dialog-title">Saved to Library</h2>
            <input
              className="text-input dialog-input"
              value={captureResult.name}
              onChange={(e) => setCaptureResult({ ...captureResult, name: e.target.value })}
              onBlur={() => window.deskhub.library.rename(captureResult.row.id, captureResult.name)}
            />
            <pre style={{ maxHeight: 180, overflow: 'auto', fontSize: 12, border: '1px solid var(--border)', borderRadius: 6, padding: 8, marginBottom: 12, whiteSpace: 'pre-wrap' }}>{captureResult.text.slice(0, 800)}</pre>
            <div className="dialog-buttons">
              <button type="button" className="button" onClick={async () => { await window.deskhub.library.copy(captureResult.row.id); actions.toast('copied', { text: 'Copied to clipboard.' }); }}>Copy</button>
              <button type="button" className="button primary" onClick={async () => { await window.deskhub.library.downloadFormats(captureResult.row.id, captureResult.name, ['md']); setCaptureResult(null); }}>Download</button>
            </div>
          </div>
        </div>
      )}

      {renameTarget && (
        <div className="scrim" role="presentation" onClick={() => setRenameTarget(null)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label="Rename" onClick={(e) => e.stopPropagation()} style={{ position: 'relative', width: '28%', minWidth: 300 }}>
            <button type="button" className="icon-button" style={{ position: 'absolute', top: 12, right: 12 }} aria-label="Close" onClick={() => setRenameTarget(null)}>
              <Icon name="close" size={16} />
            </button>
            <h2 className="dialog-title">Rename</h2>
            <input className="text-input dialog-input" value={renameTarget.name} maxLength={32} autoFocus onChange={(e) => setRenameTarget({ ...renameTarget, name: e.target.value })} />
            <div style={{ display: 'flex', gap: 12, marginBottom: 14, fontSize: 12 }}>
              <label><input type="radio" name="renMode" checked={renameTarget.mode === 'temp'} onChange={() => setRenameTarget({ ...renameTarget, mode: 'temp' })} /> Temporary (this session)</label>
              <label><input type="radio" name="renMode" checked={renameTarget.mode === 'perm'} onChange={() => setRenameTarget({ ...renameTarget, mode: 'perm' })} /> Permanent</label>
            </div>
            <div className="dialog-buttons">
              <button
                type="button"
                className="button primary"
                onClick={async () => {
                  const { kind, id, name, mode } = renameTarget;
                  if (kind === 'account') {
                    if (mode === 'perm') await actions.renameProfile(id, name);
                    else actions.renameTempAccount(id, name);
                  } else {
                    actions.renamePlatformTool(id, name);
                  }
                  setRenameTarget(null);
                }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
