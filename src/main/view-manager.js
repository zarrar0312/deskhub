// Creates, shows, sleeps, wakes, reloads and closes platform views (Box 1 2.9, Box 2 02-3).
// It loads real platform pages and never reads, scripts or restyles them:
// no preload, no executeJavaScript, no insertCSS (R-SCOPE-03).

const { decide, hostMatches } = require('./nav-guard');
const { platformWebPreferences, signInWindowOptions } = require('./view-options');
const { attachShortcuts } = require('./shortcuts');
const { openExternalSafe } = require('./oauth/open-external');
const { traceAuth, safeUrlMeta } = require('./oauth/auth-trace');
const { buildReadOnlyExtractor, formatCaptureMarkdown } = require('./capture-adapters');
const { calmMessage } = require('../shared/error-catalogue');
const { LIMITS } = require('../shared/constants');

const GOOGLE_AUTH_HOSTS = [
  'accounts.google.com',
  'accounts.youtube.com',
  'gds.google.com',
  'myaccount.google.com',
  'consent.google.com',
];

function isGoogleAuthHost(host) {
  const clean = String(host || '').toLowerCase();
  return Boolean(clean) && GOOGLE_AUTH_HOSTS.some((h) => hostMatches(clean, h));
}

function isBlockedGoogleTitle(title) {
  return /disallowed_useragent|couldn.?t sign you in|browser or app may not be secure|\b403\b/i.test(String(title || ''));
}

// Chromium load error numbers mapped to catalogue codes.
function classifyLoadError(errorCode, online) {
  if (errorCode <= -200 && errorCode >= -299) return 'E-NET-005';
  if (!online) return 'E-NET-001';
  if (errorCode === -106 || errorCode === -105 || errorCode === -109) return 'E-NET-001';
  if (errorCode === -7 || errorCode === -118 || errorCode === -110) return 'E-NET-002';
  return 'E-NET-003';
}

function createViewManager({ electron, getWindow, registry, sessions, accounts, settings, logger, emit, onPaneAuthRequest = null, onFaviconUpdated = null, onBeforeDestroy = null, onChildViewAdded = null, now = () => Date.now() }) {
  const { WebContentsView, shell, net } = electron;
  const entries = new Map();
  let activeId = null;
  let bounds = { x: 0, y: 0, width: 0, height: 0 };
  let paneLayout = null; // Array of { platformId, rect } when split panes are active
  let suppressed = false;

  const hostOf = (url) => {
    try {
      return new URL(url).hostname.toLowerCase();
    } catch (error) {
      return '';
    }
  };

  function publish(entry, errorCode) {
    entry.errorCode = errorCode || null;
    emit('viewState', { platformId: entry.platform.id, state: entry.state, errorCode: entry.errorCode });
  }

  function applyVisibility() {
    const visibleMap = new Map();
    if (paneLayout) {
      for (const pane of paneLayout) {
        if (pane.platformId) visibleMap.set(pane.platformId, pane.rect);
      }
    } else if (activeId) {
      visibleMap.set(activeId, bounds);
    }
    for (const entry of entries.values()) {
      if (!entry.view) continue;
      const rect = visibleMap.get(entry.platform.id);
      const shouldShow = Boolean(rect) && !suppressed && (entry.state === 'loading' || entry.state === 'loaded');
      if (rect) {
        entry.view.setBounds({
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          width: Math.max(0, Math.round(rect.width)),
          height: Math.max(0, Math.round(rect.height)),
        });
        // Auto-fit narrow split panes so AI tools keep their chat centered instead of clipping.
        if (paneLayout && rect.width > 0 && rect.width < 520) {
          const autoZoom = Math.max(0.55, Math.min(1, Math.round((rect.width / 520) * 20) / 20));
          entry.view.webContents.setZoomFactor(autoZoom);
        } else if (paneLayout) {
          entry.view.webContents.setZoomFactor(currentZoom(entry));
        }
      }
      entry.view.setVisible(shouldShow);
    }
  }

  function applyBounds(entry) {
    if (!entry.view) return;
    entry.view.setBounds({ x: Math.round(bounds.x), y: Math.round(bounds.y), width: Math.max(0, Math.round(bounds.width)), height: Math.max(0, Math.round(bounds.height)) });
  }

  function currentZoom() {
    return 1;
  }

  const debugAuth = process.env.DESKHUB_DEBUG_AUTH === '1';

  function sendExternal(url, platformId, host, caller = 'view-manager:guard') {
    openExternalSafe({
      shell,
      url,
      caller,
      mode: 'general',
      logger,
      debug: debugAuth,
    });
    logger.info('navigation.decision', { platform: platformId, host, decision: 'external' }, 'opened in default browser');
    emit('toast', { code: 'T-05' });
  }

  function isGoogleSignInBlockedUrl(rawUrl) {
    try {
      const u = new URL(rawUrl);
      if (!u.hostname.toLowerCase().endsWith('accounts.google.com')) return false;
      if (/\/signin\/rejected/i.test(u.pathname)) return true;
      const err = (u.searchParams.get('error') || '').toLowerCase();
      return err === 'disallowed_useragent' || err === 'access_denied';
    } catch {
      return false;
    }
  }

  // Applies the navigation guard to a request from a view or a sign-in window.
  function guard(entry, url, kind, event) {
    const verdict = decide(entry.platform, url, kind);
    const fields = { platform: entry.platform.id, host: verdict.host, decision: verdict.decision, reason: verdict.reason };
    if (verdict.decision === 'stay' || verdict.decision === 'auth-window') {
      logger.info('navigation.decision', fields, 'allowed');
      return verdict;
    }
    if (event) event.preventDefault();
    if (verdict.decision === 'external') {
      sendExternal(url, entry.platform.id, verdict.host);
    } else {
      logger.warn('navigation.decision', fields, 'blocked');
    }
    return verdict;
  }

  async function checkCookieHint(entry, profileSession) {
    if (!profileSession || !profileSession.cookies || typeof profileSession.cookies.get !== 'function') return;
    try {
      const allCookies = await profileSession.cookies.get({});
      const domainCookieCount = allCookies.filter((c) => {
        const dom = String(c.domain || '').replace(/^\./, '').toLowerCase();
        return entry.platform.allowedHosts.some((ah) => hostMatches(dom, ah));
      }).length;
      const isPersistent = typeof profileSession.isPersistent === 'function' ? profileSession.isPersistent() : true;
      traceAuth('pane.container', {
        platformId: entry.platform.id,
        accountId: entry.accountId,
        containerId: entry.containerId,
        isGuest: entry.accountId === null || entry.accountId === undefined,
        isPersistent,
        domainCookieCount,
      });
      emit('paneFirstTime', {
        platformId: entry.platform.id,
        firstTime: entry.accountId !== null && entry.accountId !== undefined && domainCookieCount === 0,
        domainCookieCount,
        isPersistent,
      });
    } catch {}
  }

  function triggerPaneAuthBlocked(entry, rawUrl, reason) {
    traceAuth('pane.google_blocked', {
      platformId: entry.platform.id,
      reason,
      ...safeUrlMeta(rawUrl),
    });
    logger.warn('platform.sign-in', { platform: entry.platform.id, host: hostOf(rawUrl), code: 'E-SIGN-001', reason }, 'google auth blocked in pane');
    emit('paneAuthBlocked', {
      platformId: entry.platform.id,
      platformName: entry.platform.name,
      siteUrl: entry.platform.startUrl,
      authUrl: rawUrl || '',
      reason,
    });
  }

  function wireWebContents(entry, view, profileSession) {
    const contents = view.webContents;
    contents.on('did-start-loading', () => {
      if (entry.state === 'failed' || entry.state === 'blocked') return;
      entry.state = 'loading';
      publish(entry);
    });
    contents.on('did-stop-loading', () => {
      if (entry.state === 'failed' || entry.state === 'blocked') return;
      entry.state = 'loaded';
      publish(entry);
      applyVisibility();
      checkCookieHint(entry, profileSession);
    });
    contents.on('did-fail-load', (event, errorCode, description, validatedUrl, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) return;
      if (isGoogleAuthHost(hostOf(validatedUrl))) {
        triggerPaneAuthBlocked(entry, validatedUrl, `load-${errorCode}`);
        return;
      }
      const code = classifyLoadError(errorCode, net.isOnline());
      entry.state = 'failed';
      logger.error('platform.load', { platform: entry.platform.id, host: hostOf(validatedUrl), code, chromiumError: errorCode }, 'failed');
      publish(entry, code);
      applyVisibility();
    });
    const noteNavigation = (event, url) => {
      const host = hostOf(url);
      entry.lastUrl = url;
      entry.host = host;
      entry.secure = url.startsWith('https:');
      emit('hostChanged', { platformId: entry.platform.id, host, secure: entry.secure });
      if (isGoogleSignInBlockedUrl(url)) {
        triggerPaneAuthBlocked(entry, url, 'disallowed_useragent');
      }
    };
    contents.on('did-navigate', noteNavigation);
    if (typeof onFaviconUpdated === 'function') {
      contents.on('page-favicon-updated', (_event, favicons) => {
        try {
          const curHost = hostOf(contents.getURL() || entry.platform.startUrl);
          if (curHost) onFaviconUpdated({ host: curHost, favicons, platformId: entry.platform.id });
        } catch {}
      });
    }
    contents.on('did-navigate-in-page', (event, url, isMainFrame) => {
      if (isMainFrame) noteNavigation(event, url);
    });
    contents.on('did-finish-load', () => {
      contents.setZoomFactor(currentZoom(entry));
      try {
        const curUrl = contents.getURL();
        const title = contents.getTitle();
        if (isGoogleAuthHost(hostOf(curUrl)) && (isGoogleSignInBlockedUrl(curUrl) || isBlockedGoogleTitle(title))) {
          triggerPaneAuthBlocked(entry, curUrl, 'google-rejected-page');
        }
      } catch {}
    });
    contents.on('will-navigate', (event, url) => guard(entry, url, 'navigation', event));
    contents.on('will-redirect', (event, url) => guard(entry, url, 'navigation', event));
    contents.on('render-process-gone', (event, details) => {
      entry.state = 'failed';
      logger.error('platform.crash', { platform: entry.platform.id, reason: details.reason, code: 'E-VIEW-003' }, 'view crashed');
      publish(entry, 'E-VIEW-003');
      applyVisibility();
    });
    contents.setWindowOpenHandler((details) => {
      const verdict = decide(entry.platform, details.url, 'popup');
      traceAuth('pane.popup', {
        platformId: entry.platform.id,
        host: verdict.host,
        decision: verdict.decision,
        isGoogle: isGoogleAuthHost(verdict.host),
      });
      logger.info('navigation.decision', { platform: entry.platform.id, host: verdict.host, decision: verdict.decision, reason: verdict.reason }, 'popup');
      if (verdict.decision === 'auth-window') {
        if (isGoogleAuthHost(verdict.host)) {
          triggerPaneAuthBlocked(entry, details.url, 'google-popup-blocked');
          return { action: 'deny' };
        }
        return {
          action: 'allow',
          overrideBrowserWindowOptions: signInWindowOptions(getWindow(), verdict.host, contents.session || profileSession),
        };
      }
      if (verdict.decision === 'stay') {
        setImmediate(() => contents.loadURL(details.url));
      } else if (verdict.decision === 'external') {
        sendExternal(details.url, entry.platform.id, verdict.host, 'view-manager:popup');
      }
      return { action: 'deny' };
    });
    const wireAuthChild = (childWindow) => {
      const childContents = childWindow.webContents;
      childWindow.setTitle(entry.host || 'Sign in');
      childContents.on('page-title-updated', (event) => event.preventDefault());
      const retitle = (event, url) => {
        childWindow.setTitle(hostOf(url) || 'Sign in');
        if (isGoogleSignInBlockedUrl(url)) {
          triggerPaneAuthBlocked(entry, url, 'disallowed_useragent');
          if (!childWindow.isDestroyed()) childWindow.close();
        }
      };
      childContents.on('did-navigate', retitle);
      childContents.on('did-finish-load', () => {
        try {
          const cur = childContents.getURL();
          if (isGoogleAuthHost(hostOf(cur)) && isBlockedGoogleTitle(childContents.getTitle())) {
            triggerPaneAuthBlocked(entry, cur, 'google-popup-rejected');
            if (!childWindow.isDestroyed()) childWindow.close();
          }
        } catch {}
      });
      childContents.on('will-navigate', (event, url) => guard(entry, url, 'navigation', event));
      childContents.on('will-redirect', (event, url) => guard(entry, url, 'navigation', event));
      childContents.on('before-input-event', (event, input) => {
        if (input && input.type === 'keyDown' && input.key === 'Escape' && !childWindow.isDestroyed()) {
          event.preventDefault();
          childWindow.close();
        }
      });
      childContents.setWindowOpenHandler((details) => {
        const subVerdict = decide(entry.platform, details.url, 'popup');
        if (subVerdict.decision === 'auth-window') {
          if (isGoogleAuthHost(subVerdict.host)) {
            triggerPaneAuthBlocked(entry, details.url, 'google-subpopup-blocked');
            return { action: 'deny' };
          }
          return { action: 'allow', overrideBrowserWindowOptions: signInWindowOptions(childWindow, subVerdict.host, contents.session) };
        }
        return { action: 'deny' };
      });
      childContents.on('did-create-window', wireAuthChild);
    };
    contents.on('did-create-window', wireAuthChild);
    attachShortcuts(contents, (name) => emit('shortcut', { name }), () => settings.get().shortcuts);
  }

  function createView(entry) {
    let profileSession;
    try {
      const isGuest = entry.accountId === null || entry.accountId === undefined;
      if (!isGuest && !entry.containerId) {
        entry.state = 'failed';
        logger.error('platform.open', { platform: entry.platform.id, code: 'E-VIEW-004', reason: 'missing-container' }, 'missing containerId');
        publish(entry, 'E-VIEW-004');
        return;
      }
      const containerId = isGuest ? (entry.containerId || `guest_${entry.platform.id}`) : entry.containerId;
      if (process.env.DESKHUB_TRACE === '1') {
        console.log('[DESKHUB_TRACE][c:view_create]', JSON.stringify({
          platformId: entry.platform.id,
          accountId: entry.accountId,
          containerId,
          isGuest,
        }));
      }
      profileSession = sessions.sessionForContainer(containerId, isGuest);
      if (process.env.DESKHUB_TRACE === '1') {
        console.log('[DESKHUB_TRACE][d:session_partition]', JSON.stringify({
          platformId: entry.platform.id,
          accountId: entry.accountId,
          containerId,
          storagePath: typeof profileSession?.getStoragePath === 'function' ? profileSession.getStoragePath() : containerId,
        }));
      }
    } catch (error) {
      entry.state = 'failed';
      logger.error('platform.open', { platform: entry.platform.id, code: 'E-VIEW-004' }, 'no session');
      publish(entry, 'E-VIEW-004');
      return;
    }
    const view = new WebContentsView({ webPreferences: platformWebPreferences(profileSession) });
    entry.view = view;
    entry.state = 'loading';
    getWindow().contentView.addChildView(view);
    if (typeof onChildViewAdded === 'function') onChildViewAdded();
    wireWebContents(entry, view, profileSession);
    checkCookieHint(entry, profileSession);
    applyBounds(entry);
    publish(entry);
    view.webContents.loadURL(entry.lastUrl || entry.platform.startUrl).catch(() => {
      // The failure arrives through did-fail-load and is handled there.
    });
  }

  function destroyView(entry) {
    if (!entry.view) return;
    const { view } = entry;
    if (typeof onBeforeDestroy === 'function' && entry.accountId && !view.webContents.isDestroyed()) {
      try { onBeforeDestroy({ webContents: view.webContents, platformId: entry.platform.id, accountId: entry.accountId }); } catch {}
    }
    entry.lastUrl = view.webContents.isDestroyed() ? entry.lastUrl : view.webContents.getURL() || entry.lastUrl;
    try {
      getWindow().contentView.removeChildView(view);
      if (!view.webContents.isDestroyed()) view.webContents.close();
    } catch (error) {
      logger.warn('platform.destroy', { platform: entry.platform.id, reason: error.code || 'unknown' }, 'cleanup issue');
    }
    entry.view = null;
  }

  function ensureEntry(platformId, accountId) {
    const hasExplicitAccount = accountId !== undefined && accountId !== null;
    const acct = hasExplicitAccount ? accounts.get(accountId) : null;
    if (hasExplicitAccount && (!acct || !acct.containerId)) {
      return { error: true, reason: !acct ? 'unknown-account' : 'missing-container' };
    }
    const containerId = acct ? acct.containerId : `guest_${platformId}_${Date.now().toString(36)}`;
    if (entries.has(platformId)) {
      const existing = entries.get(platformId);
      if (accountId !== undefined && existing.accountId !== (acct ? acct.id : null)) {
        destroyView(existing);
        existing.accountId = acct ? acct.id : null;
        existing.containerId = containerId;
        existing.state = 'sleeping';
      }
      return existing;
    }
    const platform = registry.get(platformId);
    if (!platform || !platform.enabled) return null;
    const entry = { platform, accountId: acct ? acct.id : null, containerId, view: null, state: 'sleeping', host: '', secure: true, lastUrl: null, lastActive: now(), errorCode: null };
    entries.set(platformId, entry);
    return entry;
  }

  function show(platformId) {
    const entry = entries.get(platformId);
    if (!entry) return { ok: false, errorCode: 'E-APP-002' };
    activeId = platformId;
    entry.lastActive = now();
    if (!entry.view && entry.state === 'sleeping') createView(entry);
    applyBounds(entry);
    applyVisibility();
    if (entry.view && !suppressed && entry.state !== 'failed') entry.view.webContents.focus();
    emit('hostChanged', { platformId, host: entry.host, secure: entry.secure });
    return { ok: true, data: { state: entry.state, errorCode: entry.errorCode, containerId: entry.containerId, accountId: entry.accountId } };
  }

  // Adds a sleeping pill without loading anything (remembered platforms, Box 1 5.3).
  function registerSleeping(platformId) {
    const entry = ensureEntry(platformId);
    if (entry && !entry.error) publish(entry);
  }

  function open(platformId, profileId) {
    const wasOpen = entries.has(platformId);
    const countBefore = entries.size;
    const entry = ensureEntry(platformId, profileId);
    if (!entry || entry.error) {
      return { ok: false, errorCode: 'E-APP-002', reason: entry?.reason || 'open-failed' };
    }
    logger.info('platform.open', { platform: platformId, profile: profileFolderName() }, 'ok');
    const shown = show(platformId);
    const overLimit = !wasOpen && countBefore >= settings.get().memory.maxOpenPlatforms;
    if (overLimit) emit('toast', { code: 'T-02', params: { count: entries.size, leastRecentlyUsed: leastRecentlyUsed(platformId) } });
    return shown;
  }

  const profileFolderName = () => 'container';

  function leastRecentlyUsed(excludeId) {
    const candidates = [...entries.values()].filter((entry) => entry.platform.id !== excludeId && entry.state !== 'sleeping');
    candidates.sort((a, b) => a.lastActive - b.lastActive);
    return candidates.length ? candidates[0].platform.id : null;
  }

  function close(platformId) {
    const entry = entries.get(platformId);
    if (!entry) return { ok: true };
    destroyView(entry);
    entries.delete(platformId);
    if (activeId === platformId) activeId = null;
    logger.info('platform.close', { platform: platformId }, 'ok');
    emit('viewState', { platformId, state: 'closed', errorCode: null });
    return { ok: true };
  }

  function sleep(platformId) {
    const entry = entries.get(platformId);
    if (!entry) return { ok: false, errorCode: 'E-APP-002' };
    destroyView(entry);
    entry.state = 'sleeping';
    logger.info('platform.sleep', { platform: platformId }, 'ok');
    publish(entry);
    applyVisibility();
    return { ok: true };
  }

  function wake(platformId) {
    const entry = entries.get(platformId);
    if (!entry) return { ok: false, errorCode: 'E-APP-002' };
    if (entry.view) return { ok: true };
    logger.info('platform.wake', { platform: platformId }, 'ok');
    if (platformId === activeId) return show(platformId);
    createView(entry);
    applyVisibility();
    return { ok: true };
  }

  function reload(platformId) {
    const entry = entries.get(platformId);
    if (!entry) return { ok: false, errorCode: 'E-APP-002' };
    logger.info('platform.reload', { platform: platformId }, 'ok');
    if (!entry.view) {
      entry.state = 'sleeping';
      return platformId === activeId ? show(platformId) : wake(platformId);
    }
    if (entry.state === 'failed' || entry.state === 'blocked') {
      entry.state = 'loading';
      publish(entry);
      entry.view.webContents.loadURL(entry.lastUrl || entry.platform.startUrl).catch(() => {});
    } else {
      entry.view.webContents.reload();
    }
    applyVisibility();
    return { ok: true };
  }

  function setBounds(rect) {
    bounds = rect;
    paneLayout = null;
    for (const entry of entries.values()) applyBounds(entry);
  }

  function setLayout(panes) {
    paneLayout = panes;
    for (const pane of panes) {
      if (!pane.platformId) continue;
      const entry = ensureEntry(pane.platformId);
      if (entry && !entry.view && entry.state === 'sleeping') createView(entry);
    }
    applyVisibility();
  }

  function zoom(platformId, direction) {
    const entry = entries.get(platformId);
    if (!entry) return { ok: false, errorCode: 'E-APP-002' };
    let factor = entry.zoom || 1;
    if (direction === 'in') factor += LIMITS.zoomStep;
    else if (direction === 'out') factor -= LIMITS.zoomStep;
    else factor = 1;
    factor = Math.round(Math.min(LIMITS.zoomMax, Math.max(LIMITS.zoomMin, factor)) * 10) / 10;
    entry.zoom = factor;
    if (entry.view) entry.view.webContents.setZoomFactor(factor);
    return { ok: true, data: { zoom: factor } };
  }

  function listOpen() {
    return [...entries.values()].map((entry) => ({
      platformId: entry.platform.id,
      state: entry.state,
      errorCode: entry.errorCode,
      host: entry.host,
      secure: entry.secure,
      lastActive: entry.lastActive,
      active: entry.platform.id === activeId,
    }));
  }

  function openInBrowser(platformId) {
    const platform = registry.get(platformId);
    if (!platform) return { ok: false, errorCode: 'E-APP-002' };
    openExternalSafe({ shell, url: platform.startUrl, caller: 'view-manager:openInBrowser', mode: 'general', logger, debug: debugAuth });
    logger.info('navigation.decision', { platform: platformId, host: hostOf(platform.startUrl), decision: 'external' }, 'opened in default browser');
    return { ok: true };
  }

  function loadAuthUrl(platformId, rawUrl) {
    const entry = entries.get(platformId);
    if (!entry || !entry.view || entry.view.webContents.isDestroyed()) {
      return { ok: false, errorCode: 'E-APP-002', reason: 'not-open' };
    }
    let parsed;
    try {
      parsed = new URL(String(rawUrl || '').trim());
    } catch {
      return { ok: false, errorCode: 'E-APP-002', reason: 'invalid-url' };
    }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
      return { ok: false, errorCode: 'E-APP-002', reason: 'https-only' };
    }
    const verdict = decide(entry.platform, parsed.toString(), 'navigation');
    if (verdict.decision !== 'stay' && verdict.decision !== 'auth-window') {
      return { ok: false, errorCode: 'E-APP-002', reason: 'host-not-allowed' };
    }
    traceAuth('pane.load_auth_url', { platformId, ...safeUrlMeta(parsed.toString()) });
    emit('paneAuthBlocked', { platformId, cleared: true });
    entry.view.webContents.loadURL(parsed.toString()).catch(() => {});
    return { ok: true, data: { url: parsed.toString() } };
  }

  // The shell asks for the view to step aside while a dialog or menu is open (Box 2 02-3.4 fallback).
  function setSuppressed(value) {
    suppressed = Boolean(value);
    applyVisibility();
    if (!suppressed && activeId && entries.get(activeId) && entries.get(activeId).view) entries.get(activeId).view.webContents.focus();
  }

  function showNothing() {
    activeId = null;
    paneLayout = null;
    applyVisibility();
  }

  function closeAll() {
    for (const platformId of [...entries.keys()]) close(platformId);
  }

  function sleepIdle(minutes) {
    if (!minutes) return;
    const limit = minutes * 60 * 1000;
    for (const entry of entries.values()) {
      if (entry.view && entry.platform.id !== activeId && now() - entry.lastActive > limit) sleep(entry.platform.id);
    }
  }

  async function captureTab(platformId) {
    const entry = entries.get(platformId);
    if (!entry || !entry.view || entry.view.webContents.isDestroyed()) {
      return { ok: false, reason: 'not-open' };
    }
    try {
      const expr = buildReadOnlyExtractor(entry.platform.id);
      const data = await entry.view.webContents.executeJavaScript(expr);
      if (!data || !Array.isArray(data.messages) || data.messages.length === 0) {
        return { ok: false, reason: 'empty-or-blocked', platformName: entry.platform.name };
      }
      const acct = entry.accountId ? accounts.get(entry.accountId) : null;
      const markdown = formatCaptureMarkdown({
        platformName: entry.platform.name,
        accountNickname: acct ? acct.nickname : 'Guest',
        accountId: entry.accountId,
        title: data.title,
        sourceUrl: entry.lastUrl || entry.platform.startUrl,
        messages: data.messages,
      });
      return {
        ok: true,
        data: {
          accountId: entry.accountId,
          platformId: entry.platform.id,
          title: data.title || entry.platform.name,
          sourceUrl: entry.lastUrl || entry.platform.startUrl,
          markdown,
        },
      };
    } catch (_) {
      return { ok: false, reason: 'capture-failed', platformName: entry.platform.name };
    }
  }

  return { open, registerSleeping, show, close, sleep, wake, reload, captureTab, setBounds, setLayout, zoom, listOpen, openInBrowser, loadAuthUrl, setSuppressed, isSuppressed: () => suppressed, showNothing, closeAll, sleepIdle, currentIds: () => [...entries.keys()] };
}

module.exports = { createViewManager, classifyLoadError };
