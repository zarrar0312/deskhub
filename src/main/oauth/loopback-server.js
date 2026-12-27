// One-shot HTTP loopback callback listener for Desktop OAuth 2.0 (RFC 8252).
// Binds strictly to 127.0.0.1 on an OS-assigned port, validates Host header and
// constant-time state, returns a calm static HTML response, and closes sockets immediately.

const http = require('http');
const { safeEqual } = require('./pkce');
const { traceAuth } = require('./auth-trace');

const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;

function staticHtml(title, body) {
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    `<title>${title}</title>`,
    '<style>',
    'body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#f7f7f8;color:#111827;margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh}',
    '.card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:28px 32px;max-width:420px;text-align:center}',
    'h1{font-size:18px;margin:0 0 8px}p{font-size:14px;color:#4b5563;margin:0;line-height:1.5}',
    '</style>',
    '</head>',
    '<body>',
    `<div class="card"><h1>${title}</h1><p>${body}</p></div>`,
    '</body>',
    '</html>',
  ].join('');
}

function sendHtml(res, status, title, body) {
  const html = staticHtml(title, body);
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Pragma': 'no-cache',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
    'X-Content-Type-Options': 'nosniff',
    'Connection': 'close',
  });
  res.end(html);
}

async function startLoopbackListener({ expectedState = null, timeoutMs = DEFAULT_TIMEOUT_MS, logger = null, host = '127.0.0.1', port = 0 } = {}) {

  const sockets = new Set();
  let settled = false;
  let timer = null;
  let assignedPort = 0;
  let resolveWait;

  const waitPromise = new Promise((resolve) => {
    resolveWait = resolve;
  });

  function closeAll() {
    traceAuth('loopback.close', { port: assignedPort });
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    for (const socket of sockets) {
      try {
        socket.destroy();
      } catch {}
    }
    sockets.clear();
    try {
      if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    } catch {}
    return new Promise((resolve) => {
      try {
        server.close(() => resolve());
      } catch {
        resolve();
      }
    });
  }

  function finish(result) {
    if (settled) return;
    settled = true;
    closeAll().then(() => resolveWait(result));
  }

  const server = http.createServer((req, res) => {
    if (settled) {
      sendHtml(res, 410, 'Sign-in finished', 'This sign-in step has already ended. You can close this tab.');
      return;
    }

    const reqHost = String(req.headers.host || '').toLowerCase();
    const expectedHost = `${host}:${assignedPort}`;
    const altLocalHost = `localhost:${assignedPort}`;
    if (reqHost !== expectedHost && reqHost !== altLocalHost) {
      traceAuth('loopback.request', { port: assignedPort, rejectedHost: true, path: req.url });
      if (logger) logger.warn('oauth.loopback', { port: assignedPort, reason: 'bad-host' }, 'rejected non-loopback Host header');
      sendHtml(res, 403, 'Request rejected', 'This local sign-in step only accepts direct callbacks.');
      return;
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(req.url || '/', `http://${expectedHost}`);
    } catch {
      sendHtml(res, 400, 'Invalid request', 'Desk Hub could not read that sign-in callback.');
      return;
    }

    traceAuth('loopback.request', {
      port: assignedPort,
      method: req.method,
      path: parsedUrl.pathname,
      queryKeys: [...parsedUrl.searchParams.keys()],
    });

    if (parsedUrl.pathname === '/ping') {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Connection': 'close',
      });
      res.end(JSON.stringify({ ok: true, port: assignedPort }));
      return;
    }

    if ((req.method !== 'GET' && req.method !== 'HEAD') || parsedUrl.pathname !== '/callback') {
      res.writeHead(404, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'Connection': 'close',
      });
      res.end('Not found');
      return;
    }

    if (req.method === 'HEAD') {
      res.writeHead(204, { 'Cache-Control': 'no-store', 'Connection': 'close' });
      res.end();
      return;
    }

    const oauthError = parsedUrl.searchParams.get('error');
    if (oauthError) {
      const errorKey = oauthError === 'access_denied' ? 'login.denied' : 'login.cancelled';
      if (logger) logger.info('oauth.loopback', { port: assignedPort, outcome: oauthError }, 'oauth error callback received');
      sendHtml(res, 200, 'Sign-in not completed', 'No account was added. You can return to Desk Hub.');
      finish({ ok: false, errorKey, reason: oauthError });
      return;
    }

    const state = parsedUrl.searchParams.get('state') || '';
    const code = parsedUrl.searchParams.get('code') || '';

    if (expectedState !== null && !safeEqual(state, expectedState)) {
      if (logger) logger.warn('oauth.loopback', { port: assignedPort, outcome: 'state-mismatch' }, 'state mismatch');
      sendHtml(res, 400, 'Sign-in did not match', 'That sign-in did not match the one Desk Hub started. Please return to Desk Hub and try again.');
      finish({ ok: false, errorKey: 'login.stateMismatch', reason: 'state_mismatch' });
      return;
    }

    if (!code) {
      if (logger) logger.warn('oauth.loopback', { port: assignedPort, outcome: 'missing-code' }, 'missing code');
      sendHtml(res, 400, 'Sign-in incomplete', 'Google did not complete sign-in. You can return to Desk Hub and try again.');
      finish({ ok: false, errorKey: 'login.denied', reason: 'missing_code' });
      return;
    }

    if (logger) logger.info('oauth.loopback', { port: assignedPort, outcome: 'code-received' }, 'callback ok');
    sendHtml(res, 200, 'Sign-in complete', 'Return to Desk Hub. You can close this tab.');
    finish({ ok: true, code, state });
  });

  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });

  await new Promise((resolve, reject) => {
    const onErr = (err) => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onErr);
      assignedPort = server.address().port;
      traceAuth('loopback.listen', { host, port: assignedPort });
      resolve();
    };
    server.once('error', onErr);
    server.once('listening', onListening);
    server.listen(Number.isInteger(port) && port > 0 ? port : 0, host);
  });

  timer = setTimeout(() => {
    if (logger) logger.info('oauth.loopback', { port: assignedPort, outcome: 'timeout' }, 'loopback wait timed out');
    finish({ ok: false, errorKey: 'login.timeout', reason: 'timeout' });
  }, timeoutMs);
  if (typeof timer.unref === 'function') timer.unref();

  return {
    port: assignedPort,
    redirectUri: `http://${host}:${assignedPort}/callback`,
    waitForCallback: () => waitPromise,
    cancel: async (errorKey = 'login.cancelled', reason = 'cancelled') => {
      if (settled) return;
      settled = true;
      await closeAll();
      resolveWait({ ok: false, errorKey, reason });
    },
  };
}

module.exports = {
  DEFAULT_TIMEOUT_MS,
  startLoopbackListener,
};
