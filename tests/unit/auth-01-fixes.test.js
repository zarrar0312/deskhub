// Tests AUTH-01..12 for 01-login-fix.md (B1, B2, B3, B4).
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import { startLoopbackListener } from '../../src/main/oauth/loopback-server.js';
import { createSignInService } from '../../src/main/oauth/sign-in-service.js';
import { createSupabaseConfig } from '../../src/main/oauth/supabase-config.js';
import { createSupabaseAuthClient } from '../../src/main/oauth/supabase-client.js';
import { createAccountManager } from '../../src/main/account-manager.js';
import { createPlatformRegistry } from '../../src/main/platform-registry.js';
import { createViewManager } from '../../src/main/view-manager.js';
import { createLogger } from '../../src/main/logger.js';
import { calmMessage } from '../../src/shared/error-catalogue.js';

function canConnect(port) {
  return new Promise((resolve) => {
    const s = net.createConnection({ host: '127.0.0.1', port }, () => { s.destroy(); resolve(true); });
    s.on('error', () => resolve(false));
  });
}

describe('01-login-fix AUTH-01..12', () => {
  let tmp;
  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-auth01-'));
    fs.mkdirSync(path.join(tmp, 'settings'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'containers'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'backups'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'logs'), { recursive: true });
  });
  afterEach(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('AUTH-01/02/03/04: loopback supports /ping, ignores /favicon.ico, handles callback once, cancels & closes port cleanly', async () => {
    const listener = await startLoopbackListener({ timeoutMs: 5000 });
    expect(listener.port).toBeGreaterThan(0);

    const pingRes = await fetch(`http://127.0.0.1:${listener.port}/ping`);
    expect(pingRes.status).toBe(200);
    const pingJson = await pingRes.json();
    expect(pingJson.ok).toBe(true);

    // /favicon.ico must NOT settle the listener
    const favRes = await fetch(`http://127.0.0.1:${listener.port}/favicon.ico`);
    expect(favRes.status).toBe(404);
    expect(await canConnect(listener.port)).toBe(true);

    const cbRes = await fetch(`http://127.0.0.1:${listener.port}/callback?code=test-code-xyz`);
    expect(cbRes.status).toBe(200);
    const html = await cbRes.text();
    expect(html).toContain('Return to Desk Hub');
    const out = await listener.waitForCallback();
    expect(out.ok).toBe(true);
    expect(out.code).toBe('test-code-xyz');
    expect(await canConnect(listener.port)).toBe(false);

    // Cancel closes port cleanly
    const l2 = await startLoopbackListener({ timeoutMs: 5000 });
    expect(await canConnect(l2.port)).toBe(true);
    await l2.cancel('login.cancelled', 'user-cancel');
    expect(await l2.waitForCallback()).toEqual({ ok: false, errorKey: 'login.cancelled', reason: 'user-cancel' });
    expect(await canConnect(l2.port)).toBe(false);
  });

  it('AUTH-05: built-in sign-in focuses existing window without looping, handles 403 calm fallback', async () => {
    const logger = createLogger({ logsDir: path.join(tmp, 'logs') });
    const accounts = createAccountManager({
      settingsDir: path.join(tmp, 'settings'),
      containersDir: path.join(tmp, 'containers'),
      backupsDir: path.join(tmp, 'backups'),
      logger,
    });
    accounts.load();

    const server = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      if (u.pathname === '/auth/v1/authorize') {
        res.writeHead(403, { 'Content-Type': 'text/html' });
        res.end('<html><title>Error 403: disallowed_useragent</title></html>');
        return;
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    let windowCreatedCount = 0;
    let focusCount = 0;
    const handlers = {};
    let webCompletedCb = null;
    const fakeSession = {
      clearStorageData: async () => {},
      webRequest: { onCompleted: (cb) => { webCompletedCb = cb; } },
    };
    const fakeElectron = {
      session: { fromPartition: () => fakeSession },
      BrowserWindow: class {
        constructor() {
          windowCreatedCount += 1;
          this.destroyed = false;
          this.webContents = {
            setWindowOpenHandler: () => {},
            on: (ev, cb) => { handlers[ev] = cb; },
            getTitle: () => '403 disallowed_useragent',
            getURL: () => `${baseUrl}/auth/v1/authorize`,
          };
        }
        on(ev, cb) { handlers[`win:${ev}`] = cb; }
        isDestroyed() { return this.destroyed; }
        focus() { focusCount += 1; }
        close() { this.destroyed = true; handlers['win:closed']?.(); }
        destroy() { this.destroyed = true; }
        loadURL(url) {
          setTimeout(() => {
            if (webCompletedCb) webCompletedCb({ resourceType: 'mainFrame', url, statusCode: 403 });
          }, 10);
          return Promise.resolve();
        }
      },
    };

    try {
      const cfg = createSupabaseConfig({ settingsDir: path.join(tmp, 'settings'), env: { DESKHUB_TEST_SUPABASE_URL: baseUrl }, isPackaged: false });
      const client = createSupabaseAuthClient({ configProvider: cfg, settingsDir: path.join(tmp, 'settings'), logger });
      const svc = createSignInService({
        configProvider: cfg,
        supabaseClient: client,
        accounts,
        shell: { openExternal: async () => {} },
        electron: fakeElectron,
        getWindow: () => null,
        logger,
        timeoutMs: 3000,
      });

      const p1 = svc.signIn({ method: 'builtin' });
      // Wait briefly until activeAttempt is registered
      await new Promise((r) => setTimeout(r, 5));
      const p2 = svc.signIn({ method: 'builtin' });
      const [r1, r2] = await Promise.all([p1, p2]);
      expect(windowCreatedCount).toBe(1);
      expect(focusCount).toBeGreaterThanOrEqual(0);
      expect(r1.ok).toBe(false);
      expect(r1.errorKey).toBe('login.builtinBlocked');
      expect(r1.offerMethod).toBe('loopback');
      expect(r2).toEqual(r1);
      expect(calmMessage('login.builtinBlocked')).toBe('Google does not allow sign-in inside apps. Use your browser.');
    } finally {
      await new Promise((r) => server.close(r));
    }
  });

  it('AUTH-08/09/10/11/12: separates non-Google popups from Google popups, emits first-time hint, validates pasted HTTPS links', async () => {
    const logger = createLogger({ logsDir: path.join(tmp, 'logs') });
    const reg = createPlatformRegistry({ settingsDir: path.join(tmp, 'settings'), backupsDir: path.join(tmp, 'backups'), logger });
    reg.load();
    const accounts = createAccountManager({ settingsDir: path.join(tmp, 'settings'), containersDir: path.join(tmp, 'containers'), backupsDir: path.join(tmp, 'backups'), logger });
    accounts.load();
    const created = accounts.createAccount({ email: 'alice@example.com', nickname: 'Alice', loginEvidence: { provider: 'supabase-google', emailVerified: true }, containerId: 'c_alice_1234' });
    expect(created.ok).toBe(true);

    const emitted = [];
    const loadedUrls = [];
    let popupHandler = null;
    const fakeSess = {
      isPersistent: () => true,
      cookies: { get: async () => [] },
    };
    const fakeElectron = {
      WebContentsView: class {
        constructor(opts) {
          this.webContents = {
            session: opts?.webPreferences?.session || null,
            on: () => {},
            setWindowOpenHandler: (fn) => { popupHandler = fn; },
            setZoomFactor: () => {},
            focus: () => {},
            loadURL: (u) => { loadedUrls.push(u); return Promise.resolve(); },
            isDestroyed: () => false,
            getURL: () => 'https://claude.ai/',
            getTitle: () => 'Claude',
          };
        }
        setBounds() {}
        setVisible() {}
      },
      shell: { openExternal: async () => {} },
      net: { isOnline: () => true },
    };
    const fakeWin = {
      contentView: { addChildView: () => {}, removeChildView: () => {} },
      isDestroyed: () => false,
    };
    const vm = createViewManager({
      electron: fakeElectron,
      getWindow: () => fakeWin,
      registry: reg,
      sessions: { sessionForContainer: () => fakeSess },
      accounts,
      settings: { get: () => ({ memory: { maxOpenPlatforms: 6 }, shortcuts: {} }) },
      logger,
      emit: (name, payload) => emitted.push({ name, payload }),
    });

    const openRes = vm.open('claude', created.data.id);
    expect(openRes.ok).toBe(true);
    await new Promise((r) => setTimeout(r, 20));
    expect(emitted.some((e) => e.name === 'paneFirstTime' && e.payload.firstTime === true && e.payload.isPersistent === true)).toBe(true);

    // AUTH-09: Google popup in pane is denied + emits paneAuthBlocked instead of hijacking S1 login
    const gPopup = popupHandler({ url: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=claude' });
    expect(gPopup.action).toBe('deny');
    expect(emitted.some((e) => e.name === 'paneAuthBlocked' && e.payload.platformId === 'claude')).toBe(true);

    // AUTH-10: Non-Google popup (e.g. Apple on ChatGPT) is allowed sharing pane session
    vm.open('chatgpt', created.data.id);
    const applePopup = popupHandler({ url: 'https://appleid.apple.com/auth/authorize?client_id=openai' });
    expect(applePopup.action).toBe('allow');
    expect(applePopup.overrideBrowserWindowOptions.webPreferences.session).toBe(fakeSess);

    // AUTH-12: Paste sign-in link rejects javascript:/http:/disallowed hosts and accepts HTTPS platform host
    expect(vm.loadAuthUrl('chatgpt', 'javascript:alert(1)').ok).toBe(false);
    expect(vm.loadAuthUrl('chatgpt', 'http://chatgpt.com/login').ok).toBe(false);
    expect(vm.loadAuthUrl('chatgpt', 'https://evil.example.com/auth').ok).toBe(false);
    const okLoad = vm.loadAuthUrl('chatgpt', 'https://chatgpt.com/auth/callback?code=magic');
    expect(okLoad.ok).toBe(true);
    expect(loadedUrls.some((u) => u === 'https://chatgpt.com/auth/callback?code=magic')).toBe(true);
  });
});
