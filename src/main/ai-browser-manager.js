// Isolated Sandboxed Electron Browser for Desk Hub Local AI (02-local-ai-browser.md).
// - Uses an in-memory Electron session ('ai-browser', NO persist:) completely separate from user accounts & Guest.
// - No preload, contextIsolation: true, nodeIntegration: false, sandbox: true, zero CSS injection, ZERO executeJavaScript.
// - Reads page structure & clicks elements strictly via Chrome DevTools Protocol (Accessibility.getFullAXTree + DOM.getBoxModel + sendInputEvent).
// - Strict SSRF/localhost/private-IP blocking on URLs, DNS resolution, redirects, webRequest, popups, downloads, and permissions.

'use strict';

const dns = require('node:dns');
const net = require('node:net');

const DEFAULT_TIMEOUT_MS = 20000;
const DUCKDUCKGO_HTML_URL = 'https://html.duckduckgo.com/html/?q=';

function isPrivateIp(rawIp) {
  const ip = String(rawIp || '').trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (!ip) return true;
  if (ip === '::1' || ip === '::' || ip === '0:0:0:0:0:0:0:1' || ip === '0:0:0:0:0:0:0:0') return true;
  if (ip.startsWith('::ffff:')) {
    return isPrivateIp(ip.slice(7));
  }
  const v4 = net.isIPv4(ip);
  if (v4) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const firstWord = parseInt(ip.split(':')[0] || '0', 16);
    if ((firstWord & 0xfe00) === 0xfc00) return true; // fc00::/7 Unique local
    if ((firstWord & 0xffc0) === 0xfe80) return true; // fe80::/10 Link local
    if ((firstWord & 0xff00) === 0xff00) return true; // Multicast
    return false;
  }
  return true;
}

function isLocalHostname(hostname) {
  const h = String(hostname || '').trim().toLowerCase().replace(/\.+$/, '');
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) {
    return true;
  }
  if (net.isIP(h.replace(/^\[|\]$/g, ''))) {
    return isPrivateIp(h);
  }
  return false;
}

function validatePublicHttpUrl(rawUrl, { allowTestLoopback = false } = {}) {
  let u;
  try {
    u = new URL(String(rawUrl || '').trim());
  } catch {
    return { ok: false, error: 'Invalid web URL.' };
  }
  const proto = u.protocol.toLowerCase();
  if (proto !== 'http:' && proto !== 'https:') {
    return { ok: false, error: `Blocked disallowed scheme "${proto}". Only public http:// and https:// URLs are allowed.` };
  }
  if (u.username || u.password) {
    return { ok: false, error: 'URLs with embedded credentials are not allowed.' };
  }
  if (!allowTestLoopback && isLocalHostname(u.hostname)) {
    return { ok: false, error: `Blocked local or private address "${u.hostname}".` };
  }
  return { ok: true, url: u.toString(), parsed: u };
}

async function resolvePublicHttpUrl(rawUrl, { dnsLookup = dns.promises.lookup, allowTestLoopback = false } = {}) {
  const syntax = validatePublicHttpUrl(rawUrl, { allowTestLoopback });
  if (!syntax.ok) return syntax;
  if (allowTestLoopback) return syntax;
  const host = syntax.parsed.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isPrivateIp(host)) return { ok: false, error: `Blocked private IP address "${host}".` };
    return syntax;
  }
  try {
    const records = await dnsLookup(host, { all: true });
    if (!Array.isArray(records) || records.length === 0) {
      return { ok: false, error: `Could not resolve hostname "${host}".` };
    }
    for (const rec of records) {
      if (isPrivateIp(rec.address)) {
        return { ok: false, error: `Blocked hostname "${host}" resolving to private address.` };
      }
    }
    return syntax;
  } catch {
    return { ok: false, error: `Could not resolve hostname "${host}".` };
  }
}

function wrapUntrustedPageContent({ url = '', title = '', text = '', elements = [] } = {}) {
  const safeTitle = String(title || '').replace(/[<>]/g, '').slice(0, 200);
  const safeUrl = String(url || '').replace(/[\r\n]/g, '').slice(0, 500);
  const elementLines = elements.map((el) => `[${el.ref}] ${el.role}: ${el.name}`);
  return [
    `<page_content url="${safeUrl}" title="${safeTitle}" untrusted="true">`,
    String(text || '').trim(),
    elementLines.length > 0 ? `\nInteractive elements:\n${elementLines.join('\n')}` : '',
    '</page_content>',
  ].filter(Boolean).join('\n');
}

function extractTextAndRefsFromAXTree(nodes = [], maxChars = 10000) {
  const textParts = [];
  const elements = [];
  const refToNode = new Map();
  const clickableRoles = new Set(['link', 'button', 'menuitem', 'tab', 'checkbox', 'radio', 'option']);
  let refIdx = 0;

  for (const node of nodes) {
    if (!node || node.ignored) continue;
    const role = String(node.role?.value || '').toLowerCase();
    const name = String(node.name?.value || '').trim();
    const val = String(node.value?.value || '').trim();

    if (clickableRoles.has(role) && name && node.backendDOMNodeId && elements.length < 40) {
      refIdx += 1;
      const ref = `e${refIdx}`;
      elements.push({ ref, role, name: name.slice(0, 120), backendDOMNodeId: node.backendDOMNodeId });
      refToNode.set(ref, node.backendDOMNodeId);
    }

    if ((role === 'statictext' || role === 'inlinetextbox' || role === 'heading' || role === 'paragraph' || role === 'cell') && (name || val)) {
      const chunk = (name || val).replace(/\s+/g, ' ').trim();
      if (chunk && textParts[textParts.length - 1] !== chunk) {
        textParts.push(chunk);
      }
    }
  }

  let joined = textParts.join('\n');
  if (joined.length > maxChars) {
    joined = `${joined.slice(0, maxChars)}\n... [truncated]`;
  }
  return { text: joined, elements, refToNode };
}

function createAiBrowserManager({
  electron,
  getWindow,
  dnsLookup = dns.promises.lookup,
  searchBaseUrl = DUCKDUCKGO_HTML_URL,
  allowTestLoopback = false,
  actionTimeoutMs = DEFAULT_TIMEOUT_MS,
  logger = null,
  emit = () => {},
} = {}) {
  let browserSession = null;
  let view = null;
  let mountedWindow = null;
  let activeRunAbort = null;
  let refToNodeMap = new Map();
  let lastSnapshot = { url: '', title: '', status: 'idle' };
  let visible = false;
  let currentBounds = { x: 0, y: 0, width: 0, height: 0 };

  function publishState(extra = {}) {
    lastSnapshot = { ...lastSnapshot, ...extra };
    try {
      emit('aiBrowserState', {
        visible,
        ...lastSnapshot,
      });
    } catch {}
  }

  function ensureView() {
    if (!electron || !electron.WebContentsView || !electron.session) {
      throw new Error('Electron WebContentsView is unavailable.');
    }
    if (!browserSession) {
      // Strictly non-persistent partition: never 'persist:', isolated from all user accounts & Guest.
      browserSession = electron.session.fromPartition('ai-browser');
      browserSession.setPermissionRequestHandler((_wc, _perm, callback) => callback(false));
      browserSession.setPermissionCheckHandler(() => false);
      browserSession.on('will-download', (_ev, item) => {
        try { item.cancel(); } catch {}
      });
      if (browserSession.webRequest && typeof browserSession.webRequest.onBeforeRequest === 'function') {
        browserSession.webRequest.onBeforeRequest((details, callback) => {
          const check = validatePublicHttpUrl(details.url, { allowTestLoopback });
          callback({ cancel: !check.ok });
        });
      }
    }

    if (!view || view.webContents.isDestroyed()) {
      refToNodeMap = new Map();
      view = new electron.WebContentsView({
        webPreferences: {
          session: browserSession,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          webSecurity: true,
        },
      });
      const wc = view.webContents;
      wc.setWindowOpenHandler(({ url }) => {
        resolvePublicHttpUrl(url, { dnsLookup, allowTestLoopback }).then((res) => {
          if (res.ok && !wc.isDestroyed()) wc.loadURL(res.url).catch(() => {});
        });
        return { action: 'deny' };
      });
      const guardNav = async (event, targetUrl) => {
        const res = validatePublicHttpUrl(targetUrl, { allowTestLoopback });
        if (!res.ok) {
          event.preventDefault();
          return;
        }
        const dnsRes = await resolvePublicHttpUrl(targetUrl, { dnsLookup, allowTestLoopback });
        if (!dnsRes.ok && !wc.isDestroyed()) {
          wc.stop();
        }
      };
      wc.on('will-navigate', (event, targetUrl) => {
        const res = validatePublicHttpUrl(targetUrl, { allowTestLoopback });
        if (!res.ok) {
          event.preventDefault();
          return;
        }
        guardNav(event, targetUrl).catch(() => {});
      });
      wc.on('will-redirect', (event, targetUrl) => {
        const res = validatePublicHttpUrl(targetUrl, { allowTestLoopback });
        if (!res.ok) {
          event.preventDefault();
          return;
        }
        guardNav(event, targetUrl).catch(() => {});
      });
      wc.on('did-navigate', (_e, navUrl) => {
        publishState({ url: navUrl, title: wc.getTitle() || '' });
      });
      wc.on('page-title-updated', (_e, title) => {
        publishState({ title: title || '' });
      });
      wc.setAudioMuted(true);
    }

    const win = typeof getWindow === 'function' ? getWindow() : null;
    if (win && !win.isDestroyed() && mountedWindow !== win) {
      win.contentView.addChildView(view);
      mountedWindow = win;
    }
    if (currentBounds.width > 0 && currentBounds.height > 0) {
      view.setBounds({
        x: Math.round(currentBounds.x),
        y: Math.round(currentBounds.y),
        width: Math.round(currentBounds.width),
        height: Math.round(currentBounds.height),
      });
    }
    view.setVisible(visible);
    return view;
  }

  function setBounds(rect) {
    if (!rect) return;
    currentBounds = {
      x: Math.max(0, Number(rect.x) || 0),
      y: Math.max(0, Number(rect.y) || 0),
      width: Math.max(0, Number(rect.width) || 0),
      height: Math.max(0, Number(rect.height) || 0),
    };
    visible = currentBounds.width > 20 && currentBounds.height > 20;
    if (view && !view.webContents.isDestroyed()) {
      view.setBounds({
        x: Math.round(currentBounds.x),
        y: Math.round(currentBounds.y),
        width: Math.round(currentBounds.width),
        height: Math.round(currentBounds.height),
      });
      view.setVisible(visible);
    }
  }

  function hide() {
    visible = false;
    if (view && !view.webContents.isDestroyed()) {
      view.setVisible(false);
    }
    publishState({ visible: false });
  }

  async function withTimeoutAndSignal(fn, signal) {
    const localAc = new AbortController();
    activeRunAbort = localAc;
    const onExternalAbort = () => localAc.abort();
    if (signal) {
      if (signal.aborted) localAc.abort();
      else signal.addEventListener('abort', onExternalAbort, { once: true });
    }
    let timer;
    try {
      return await Promise.race([
        fn(localAc.signal),
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            localAc.abort();
            reject(new Error('Browser action timed out after 20 seconds.'));
          }, actionTimeoutMs);
        }),
      ]);
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onExternalAbort);
      if (activeRunAbort === localAc) activeRunAbort = null;
    }
  }

  async function waitForLoad(wc, targetUrl, signal) {
    if (signal.aborted) throw new Error('Stopped by user.');
    await new Promise((resolve, reject) => {
      const cleanup = () => {
        wc.off('did-stop-loading', onDone);
        wc.off('did-fail-load', onFail);
        signal.removeEventListener('abort', onAbort);
      };
      const onDone = () => { cleanup(); resolve(); };
      const onFail = (_e, code, desc, _url, isMainFrame) => {
        if (!isMainFrame || code === -3) return;
        cleanup();
        reject(new Error(`Failed to load page (${desc || code}).`));
      };
      const onAbort = () => {
        cleanup();
        try { wc.stop(); } catch {}
        reject(new Error('Stopped by user.'));
      };
      wc.on('did-stop-loading', onDone);
      wc.on('did-fail-load', onFail);
      signal.addEventListener('abort', onAbort, { once: true });
      wc.loadURL(targetUrl).catch((err) => {
        cleanup();
        reject(err);
      });
    });
  }

  async function readSnapshot(maxChars = 10000) {
    const v = ensureView();
    const wc = v.webContents;
    let attachedHere = false;
    try {
      if (!wc.debugger.isAttached()) {
        wc.debugger.attach('1.3');
        attachedHere = true;
      }
      await wc.debugger.sendCommand('Accessibility.enable');
      const { nodes } = await wc.debugger.sendCommand('Accessibility.getFullAXTree');
      const extracted = extractTextAndRefsFromAXTree(nodes || [], maxChars);
      refToNodeMap = extracted.refToNode;
      const curUrl = wc.getURL() || '';
      const curTitle = wc.getTitle() || '';
      const elementsClean = extracted.elements.map(({ ref, role, name }) => ({ ref, role, name }));
      return {
        ok: true,
        url: curUrl,
        title: curTitle,
        elements: elementsClean,
        pageContent: wrapUntrustedPageContent({
          url: curUrl,
          title: curTitle,
          text: extracted.text,
          elements: elementsClean,
        }),
      };
    } finally {
      if (attachedHere) {
        try { wc.debugger.detach(); } catch {}
      }
    }
  }

  async function open({ url, signal = null } = {}) {
    return withTimeoutAndSignal(async (runSig) => {
      const check = await resolvePublicHttpUrl(url, { dnsLookup, allowTestLoopback });
      if (!check.ok) return { ok: false, error: check.error };
      const v = ensureView();
      publishState({ status: 'browsing', url: check.url, title: '' });
      try {
        await waitForLoad(v.webContents, check.url, runSig);
        const snap = await readSnapshot();
        publishState({ status: 'idle', url: snap.url, title: snap.title });
        return snap;
      } catch (err) {
        publishState({ status: 'idle' });
        return { ok: false, error: err.message };
      }
    }, signal);
  }

  async function search({ query, signal = null } = {}) {
    const q = String(query || '').trim();
    if (!q) return { ok: false, error: 'Search query is required.' };
    const target = `${searchBaseUrl}${encodeURIComponent(q)}`;
    return open({ url: target, signal });
  }

  async function read({ maxChars = 10000, signal = null } = {}) {
    return withTimeoutAndSignal(async () => {
      if (!view || view.webContents.isDestroyed()) {
        return { ok: false, error: 'No webpage is open in the AI browser yet.' };
      }
      publishState({ status: 'browsing' });
      try {
        const snap = await readSnapshot(maxChars);
        publishState({ status: 'idle', url: snap.url, title: snap.title });
        return snap;
      } catch (err) {
        publishState({ status: 'idle' });
        return { ok: false, error: err.message };
      }
    }, signal);
  }

  async function click({ ref, signal = null } = {}) {
    return withTimeoutAndSignal(async (runSig) => {
      const key = String(ref || '').trim().toLowerCase();
      const backendNodeId = refToNodeMap.get(key);
      if (!backendNodeId || !view || view.webContents.isDestroyed()) {
        return { ok: false, error: `Unknown element ref "${ref}". Call browser_read first.` };
      }
      const wc = view.webContents;
      publishState({ status: 'browsing' });
      let attachedHere = false;
      try {
        if (!wc.debugger.isAttached()) {
          wc.debugger.attach('1.3');
          attachedHere = true;
        }
        await wc.debugger.sendCommand('DOM.enable');
        try { await wc.debugger.sendCommand('DOM.scrollIntoViewIfNeeded', { backendNodeId }); } catch {}
        const box = await wc.debugger.sendCommand('DOM.getBoxModel', { backendNodeId });
        const quad = box?.model?.border || box?.model?.content;
        if (!Array.isArray(quad) || quad.length < 8) {
          return { ok: false, error: `Element "${ref}" has no visible layout bounds.` };
        }
        const x = Math.round((quad[0] + quad[2] + quad[4] + quad[6]) / 4);
        const y = Math.round((quad[1] + quad[3] + quad[5] + quad[7]) / 4);
        wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
        wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
        await new Promise((r) => setTimeout(r, 700));
        if (wc.isLoading() && !runSig.aborted) {
          await new Promise((resolve) => {
            const done = () => { wc.off('did-stop-loading', done); resolve(); };
            wc.on('did-stop-loading', done);
            setTimeout(done, 4000);
          });
        }
        const snap = await readSnapshot();
        publishState({ status: 'idle', url: snap.url, title: snap.title });
        return snap;
      } catch (err) {
        publishState({ status: 'idle' });
        return { ok: false, error: err.message };
      } finally {
        if (attachedHere) {
          try { wc.debugger.detach(); } catch {}
        }
      }
    }, signal);
  }

  async function back({ signal = null } = {}) {
    return withTimeoutAndSignal(async (runSig) => {
      if (!view || view.webContents.isDestroyed() || !view.webContents.navigationHistory.canGoBack()) {
        return { ok: false, error: 'Cannot go back; no previous page in AI browser history.' };
      }
      const wc = view.webContents;
      publishState({ status: 'browsing' });
      try {
        await new Promise((resolve) => {
          const onDone = () => { wc.off('did-stop-loading', onDone); resolve(); };
          const onAbort = () => { wc.off('did-stop-loading', onDone); resolve(); };
          wc.on('did-stop-loading', onDone);
          runSig.addEventListener('abort', onAbort, { once: true });
          wc.navigationHistory.goBack();
          setTimeout(onDone, 5000);
        });
        const snap = await readSnapshot();
        publishState({ status: 'idle', url: snap.url, title: snap.title });
        return snap;
      } catch (err) {
        publishState({ status: 'idle' });
        return { ok: false, error: err.message };
      }
    }, signal);
  }

  async function stop() {
    if (activeRunAbort) {
      try { activeRunAbort.abort(); } catch {}
      activeRunAbort = null;
    }
    if (view && !view.webContents.isDestroyed()) {
      try { view.webContents.stop(); } catch {}
    }
    publishState({ status: 'idle' });
    return { stopped: true };
  }

  async function destroy() {
    await stop();
    visible = false;
    if (view && !view.webContents.isDestroyed()) {
      try {
        if (mountedWindow && !mountedWindow.isDestroyed()) {
          mountedWindow.contentView.removeChildView(view);
        }
        view.webContents.close();
      } catch {}
    }
    view = null;
    mountedWindow = null;
    if (browserSession && typeof browserSession.clearStorageData === 'function') {
      try { await browserSession.clearStorageData(); } catch {}
    }
    if (logger) logger.info('ai.browser', { destroyed: true }, 'ok');
  }

  return {
    open,
    search,
    read,
    click,
    back,
    stop,
    setBounds,
    hide,
    destroy,
    getState: () => ({ visible, ...lastSnapshot }),
    getSession: () => browserSession,
    getView: () => view,
  };
}

module.exports = {
  DEFAULT_TIMEOUT_MS,
  isPrivateIp,
  isLocalHostname,
  validatePublicHttpUrl,
  resolvePublicHttpUrl,
  wrapUntrustedPageContent,
  extractTextAndRefsFromAXTree,
  createAiBrowserManager,
};
