// Supabase-centric Google Sign-In Service (Desk Hub -> Supabase Auth -> Google OAuth -> Supabase Auth -> Desk Hub):
//   Method A ('loopback'): OS default browser + 127.0.0.1 one-shot listener
//   Method B ('builtin'):  Temporary non-persistent BrowserWindow (honest UA)
// Both use supabase.auth.signInWithOAuth({ provider: 'google', skipBrowserRedirect: true })
// and supabase.auth.exchangeCodeForSession(code), persisting sessions via Supabase Auth.

const crypto = require('crypto');
const http = require('http');
const { startLoopbackListener, DEFAULT_TIMEOUT_MS } = require('./loopback-server');
const { openExternalSafe } = require('./open-external');
const { traceAuth, safeUrlMeta } = require('./auth-trace');

const BUILTIN_ALLOWED_HOSTS = [
  'supabase.co',
  'accounts.google.com',
  'accounts.youtube.com',
  'consent.google.com',
  'apis.google.com',
  'content.googleapis.com',
  'ogs.google.com',
  'policies.google.com',
  'support.google.com',
  'gds.google.com',
  'myaccount.google.com',
  'ssl.gstatic.com',
  'www.gstatic.com',
  'fonts.gstatic.com',
  'lh3.googleusercontent.com',
];

function pingLoopback(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/ping', timeout: 1500 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

function hostAllowed(hostname, allowedHosts) {
  const lower = String(hostname || '').toLowerCase();
  return allowedHosts.some((h) => lower === h || lower.endsWith(`.${h}`));
}

function defaultNicknameFromUser(user) {
  const meta = (user && user.user_metadata) || {};
  const raw = meta.given_name || meta.full_name || meta.name || (user && user.email ? user.email.split('@')[0] : '');
  const firstPart = String(raw || '').trim().split(/\s+/)[0] || '';
  return firstPart.replace(/[^\p{L}\p{N} -]/gu, '').trim().slice(0, 24);
}

function createSignInService({
  configProvider,
  supabaseClient,
  accounts,
  shell,
  electron,
  getWindow,
  logger,
  emit = () => {},
  timeoutMs = DEFAULT_TIMEOUT_MS,
  debug = false,
  now = () => new Date(),
}) {
  let activeAttempt = null;

  function emitState(statePayload) {
    try {
      emit('authState', statePayload);
    } catch {}
  }

  function emitSession(summary) {
    try {
      emit('authSession', summary);
    } catch {}
  }

  function focusMain() {
    try {
      const win = typeof getWindow === 'function' ? getWindow() : null;
      if (win && !win.isDestroyed()) {
        if (win.isMinimized()) win.restore();
        win.show();
        win.focus();
      }
    } catch {}
  }

  async function cancelCurrent() {
    if (!activeAttempt) return { ok: true, wasActive: false };
    const attempt = activeAttempt;
    try {
      await attempt.cancel('login.cancelled', 'cancelled');
    } catch {}
    return { ok: true, wasActive: true };
  }

  async function logout() {
    const res = await supabaseClient.signOut();
    const summary = await supabaseClient.getSessionSummary();
    emitSession(summary);
    return res;
  }

  async function signIn({ method = 'loopback' } = {}) {
    traceAuth('auth.click', { method, hasActiveAttempt: Boolean(activeAttempt) });
    if (activeAttempt) {
      focusMain();
      activeAttempt.focusWaiting?.();
      emitState({ stage: 'waiting', method: activeAttempt.method });
      return activeAttempt.promise;
    }

    const chosenMethod = method === 'builtin' ? 'builtin' : 'loopback';
    const config = configProvider.getConfig();
    if (!config.configured) {
      if (logger) logger.warn('auth.signIn', { method: chosenMethod, reason: 'not-configured' }, 'missing Supabase config');
      return {
        ok: false,
        errorKey: 'login.notConfigured',
        reason: 'not-configured',
      };
    }

    const run = async () => {
      let listener = null;
      let builtinWin = null;
      let tempSession = null;
      let closedByBlock = false;
      let cancelledExternally = false;

      const cleanup = async () => {
        if (builtinWin && !builtinWin.isDestroyed()) {
          try {
            builtinWin.destroy();
          } catch {}
        }
        builtinWin = null;
        if (tempSession && typeof tempSession.clearStorageData === 'function') {
          try {
            await tempSession.clearStorageData();
          } catch {}
        }
        tempSession = null;
        if (listener) {
          try {
            await listener.cancel();
          } catch {}
          listener = null;
        }
      };

      activeAttempt = {
        method: chosenMethod,
        focusWaiting: () => {
          if (builtinWin && !builtinWin.isDestroyed()) builtinWin.focus();
        },
        cancel: async (errKey = 'login.cancelled', reason = 'cancelled') => {
          cancelledExternally = true;
          if (listener) await listener.cancel(errKey, reason);
          if (builtinWin && !builtinWin.isDestroyed()) builtinWin.close();
        },
        promise: null,
      };

      try {
        try {
          listener = await startLoopbackListener({ expectedState: null, timeoutMs, logger });
        } catch {
          if (logger) logger.error('auth.signIn', { method: chosenMethod, reason: 'port-failed' }, 'loopback bind failed');
          return {
            ok: false,
            errorKey: 'login.portFailed',
            reason: 'port-failed',
            offerMethod: chosenMethod === 'loopback' ? 'builtin' : undefined,
          };
        }

        const { data: oauthData, error: oauthError } = await supabaseClient.client.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: listener.redirectUri,
            skipBrowserRedirect: true,
            queryParams: {
              prompt: 'select_account',
            },
          },
        });

        if (oauthError || !oauthData || !oauthData.url) {
          await cleanup();
          if (logger) logger.warn('auth.supabase', { reason: oauthError?.message || 'no-url' }, 'signInWithOAuth failed');
          return {
            ok: false,
            errorKey: 'login.clientRejected',
            reason: 'supabase-oauth-init-failed',
          };
        }

        const authUrl = oauthData.url;
        const testOrigin = config.isTestOverride ? new URL(config.supabaseUrl).host : null;

        if (chosenMethod === 'loopback') {
          const healthy = await pingLoopback(listener.port);
          traceAuth('loopback.ping', { port: listener.port, healthy });
          if (!healthy) {
            await cleanup();
            emitState({ stage: 'idle', method: null });
            return {
              ok: false,
              errorKey: 'login.portFailed',
              reason: 'ping-failed',
              offerMethod: 'builtin',
            };
          }
          emitState({ stage: 'waiting', method: 'loopback' });
          const allowedOAuthHosts = testOrigin ? ['supabase.co', testOrigin.split(':')[0]] : ['supabase.co'];
          const openRes = await openExternalSafe({
            shell,
            url: authUrl,
            caller: 'sign-in-service:supabase-loopback',
            mode: 'oauth',
            allowedHosts: allowedOAuthHosts,
            allowHttpTest: Boolean(config.isTestOverride),
            logger,
            debug,
          });
          if (!openRes.ok) {
            await cleanup();
            emitState({ stage: 'idle', method: null });
            return {
              ok: false,
              errorKey: 'login.browserFailed',
              reason: openRes.reason,
              offerMethod: 'builtin',
            };
          }
        } else {
          if (!electron || !electron.BrowserWindow || !electron.session) {
            await cleanup();
            emitState({ stage: 'idle', method: null });
            return {
              ok: false,
              errorKey: 'login.builtinBlocked',
              reason: 'no-electron',
              offerMethod: 'loopback',
            };
          }
          emitState({ stage: 'waiting', method: 'builtin' });
          const partition = `deskhub-signin-${crypto.randomBytes(6).toString('hex')}`;
          tempSession = electron.session.fromPartition(partition, { cache: false });

          const parentWin = typeof getWindow === 'function' ? getWindow() : null;
          builtinWin = new electron.BrowserWindow({
            parent: parentWin || undefined,
            modal: Boolean(parentWin),
            width: 520,
            height: 680,
            autoHideMenuBar: true,
            title: 'Sign in with Google',
            webPreferences: {
              session: tempSession,
              contextIsolation: true,
              nodeIntegration: false,
              sandbox: true,
              webSecurity: true,
            },
          });

          const isAllowedNav = (targetUrl) => {
            try {
              const u = new URL(targetUrl);
              if (u.origin === new URL(listener.redirectUri).origin) return true;
              if (config.isTestOverride && u.host === testOrigin) return true;
              return u.protocol === 'https:' && hostAllowed(u.hostname, BUILTIN_ALLOWED_HOSTS);
            } catch {
              return false;
            }
          };

          const looksBlockedUrl = (targetUrl) => {
            try {
              const u = new URL(targetUrl);
              if (/\/signin\/rejected/i.test(u.pathname)) return true;
              const errParam = (u.searchParams.get('error') || '').toLowerCase();
              if (errParam === 'disallowed_useragent') return true;
              return false;
            } catch {
              return false;
            }
          };

          const triggerBuiltinBlock = async (reason) => {
            if (closedByBlock) return;
            closedByBlock = true;
            traceAuth('builtin.blocked', { reason });
            if (logger) logger.warn('auth.builtin', { reason }, 'embedded sign-in blocked');
            if (listener) await listener.cancel('login.builtinBlocked', reason);
            if (builtinWin && !builtinWin.isDestroyed()) builtinWin.close();
          };

          tempSession.webRequest.onCompleted((details) => {
            if (details.resourceType !== 'mainFrame') return;
            try {
              const u = new URL(details.url);
              const isAuthHost = hostAllowed(u.hostname, ['accounts.google.com', 'supabase.co']) || (config.isTestOverride && u.host === testOrigin);
              if (isAuthHost && (details.statusCode === 403 || (details.statusCode === 400 && u.hostname.includes('google')) || details.statusCode >= 500)) {
                traceAuth('builtin.http_block', { statusCode: details.statusCode, ...safeUrlMeta(details.url) });
                triggerBuiltinBlock(`http-${details.statusCode}`);
              }
            } catch {}
          });

          const wc = builtinWin.webContents;
          traceAuth('builtin.open', safeUrlMeta(authUrl));
          wc.setWindowOpenHandler(({ url: popupUrl }) => {
            if (isAllowedNav(popupUrl)) {
              return {
                action: 'allow',
                overrideBrowserWindowOptions: {
                  parent: builtinWin,
                  modal: true,
                  width: 500,
                  height: 640,
                  autoHideMenuBar: true,
                  webPreferences: {
                    session: tempSession,
                    contextIsolation: true,
                    nodeIntegration: false,
                    sandbox: true,
                    webSecurity: true,
                  },
                },
              };
            }
            return { action: 'deny' };
          });
          wc.on('will-navigate', (event, targetUrl) => {
            traceAuth('builtin.will_navigate', safeUrlMeta(targetUrl));
            if (looksBlockedUrl(targetUrl)) {
              event.preventDefault();
              triggerBuiltinBlock('disallowed_useragent');
              return;
            }
            if (!isAllowedNav(targetUrl)) event.preventDefault();
          });
          wc.on('will-redirect', (event, targetUrl) => {
            traceAuth('builtin.will_redirect', safeUrlMeta(targetUrl));
            if (looksBlockedUrl(targetUrl)) {
              event.preventDefault();
              triggerBuiltinBlock('disallowed_useragent');
              return;
            }
            if (!isAllowedNav(targetUrl)) event.preventDefault();
          });
          wc.on('did-navigate', (_event, targetUrl) => {
            traceAuth('builtin.did_navigate', safeUrlMeta(targetUrl));
            if (looksBlockedUrl(targetUrl)) triggerBuiltinBlock('disallowed_useragent');
          });
          wc.on('did-finish-load', () => {
            try {
              const title = String(wc.getTitle() || '');
              const curUrl = String(wc.getURL() || '');
              if (hostAllowed(new URL(curUrl).hostname, ['accounts.google.com']) && /disallowed_useragent|couldn.?t sign you in|not secure|\b403\b/i.test(title)) {
                traceAuth('builtin.title_block', { title, ...safeUrlMeta(curUrl) });
                triggerBuiltinBlock('google-rejected-title');
              }
            } catch {}
          });
          wc.on('did-fail-load', (_event, errorCode, _desc, validatedUrl, isMainFrame) => {
            if (!isMainFrame || errorCode === -3 || closedByBlock) return;
            traceAuth('builtin.did_fail_load', { errorCode, ...safeUrlMeta(validatedUrl) });
            if (listener) listener.cancel('login.builtinBlocked', `load-${errorCode}`);
            if (builtinWin && !builtinWin.isDestroyed()) builtinWin.close();
          });
          wc.on('render-process-gone', (_event, details) => {
            traceAuth('builtin.render_gone', { reason: details?.reason || 'unknown' });
            if (!closedByBlock) triggerBuiltinBlock(`crash-${details?.reason || 'gone'}`);
          });
          builtinWin.on('closed', () => {
            traceAuth('builtin.closed', { closedByBlock });
            if (!closedByBlock && listener) {
              listener.cancel('login.cancelled', 'window-closed');
            }
          });

          builtinWin.loadURL(authUrl).catch(() => {
            if (!closedByBlock && listener) listener.cancel('login.offline', 'load-failed');
          });
        }

        const cb = await listener.waitForCallback();
        if (closedByBlock) {
          await cleanup();
          emitState({ stage: 'idle', method: null });
          return {
            ok: false,
            errorKey: 'login.builtinBlocked',
            reason: 'disallowed-useragent',
            offerMethod: 'loopback',
          };
        }

        if (!cb.ok) {
          await cleanup();
          emitState({ stage: 'idle', method: null });
          return {
            ok: false,
            errorKey: cancelledExternally ? 'login.cancelled' : (cb.errorKey || 'login.cancelled'),
            reason: cb.reason || 'cancelled',
          };
        }

        if (builtinWin && !builtinWin.isDestroyed()) {
          try {
            builtinWin.close();
          } catch {}
        }

        emitState({ stage: 'verifying', method: chosenMethod });
        const { data: sessionData, error: exchangeError } = await supabaseClient.client.auth.exchangeCodeForSession(cb.code);
        cb.code = '';

        if (exchangeError || !sessionData || !sessionData.session || !sessionData.session.user) {
          await cleanup();
          emitState({ stage: 'idle', method: null });
          const msg = String(exchangeError?.message || '').toLowerCase();
          if (msg.includes('fetch') || msg.includes('network')) {
            return { ok: false, errorKey: 'login.offline', reason: 'network-error' };
          }
          if (logger) logger.warn('auth.supabase', { reason: exchangeError?.status || 'exchange-failed' }, 'exchangeCodeForSession failed');
          return {
            ok: false,
            errorKey: 'login.denied',
            reason: 'exchange-failed',
          };
        }

        const user = sessionData.session.user;
        const email = typeof user.email === 'string' ? user.email.trim() : '';
        const verifiedFlag = Boolean(user.email_confirmed_at || user.confirmed_at || user.user_metadata?.email_verified !== false);
        if (!email || !email.includes('@') || !verifiedFlag) {
          await supabaseClient.signOut();
          await cleanup();
          emitState({ stage: 'idle', method: null });
          return {
            ok: false,
            errorKey: 'login.noEmail',
            reason: 'email-unverified',
          };
        }

        const containerId = `c_${crypto.randomBytes(8).toString('hex')}`;
        const loginEvidence = {
          provider: 'supabase-google',
          sub: user.id,
          emailVerified: true,
          method: chosenMethod,
          at: now().toISOString(),
        };

        const suggestedNickname = defaultNicknameFromUser(user);
        const created = accounts.createAccount({
          email,
          nickname: suggestedNickname,
          loginEvidence,
          containerId,
        });

        await cleanup();
        emitState({ stage: 'idle', method: null });

        const summary = await supabaseClient.getSessionSummary();
        emitSession(summary);

        if (!created.ok) {
          if (created.reason === 'duplicate') {
            return {
              ok: false,
              errorKey: 'login.duplicate',
              reason: 'duplicate',
              existingAccount: created.existingAccount,
            };
          }
          return {
            ok: false,
            errorKey: 'login.clientRejected',
            reason: created.reason || 'account-create-failed',
          };
        }

        focusMain();
        if (logger) logger.info('auth.signIn', { method: chosenMethod, outcome: 'created', accountId: created.data.id }, 'supabase account created');
        return {
          ok: true,
          account: created.data,
          session: summary,
        };
      } finally {
        await cleanup();
        emitState({ stage: 'idle', method: null });
      }
    };

    const promise = run().finally(() => {
      activeAttempt = null;
    });
    if (activeAttempt) activeAttempt.promise = promise;
    return promise;
  }

  return {
    signIn,
    cancelCurrent,
    logout,
    getSession: () => supabaseClient.getSessionSummary(),
    isActive: () => Boolean(activeAttempt),
  };
}

module.exports = {
  BUILTIN_ALLOWED_HOSTS,
  defaultNicknameFromUser,
  createSignInService,
};
