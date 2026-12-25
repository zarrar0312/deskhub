// Supabase-centric Auth tests (Desk Hub -> Supabase Auth -> Google OAuth -> Supabase Auth -> Desk Hub):
// Tests supabase-config, real @supabase/supabase-js PKCE signInWithOAuth + exchangeCodeForSession +
// persisted session + signOut, loopback listener, open-external allowlist, and error handling.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';

import { base64url, makeVerifier, challengeFrom } from '../../src/main/oauth/pkce.js';
import { redactUrlForLog, validateExternalUrl } from '../../src/main/oauth/open-external.js';
import { createSupabaseConfig, DEFAULT_SUPABASE_URL } from '../../src/main/oauth/supabase-config.js';
import { createSupabaseAuthClient } from '../../src/main/oauth/supabase-client.js';
import { startLoopbackListener } from '../../src/main/oauth/loopback-server.js';
import { createSignInService } from '../../src/main/oauth/sign-in-service.js';
import { createAccountManager } from '../../src/main/account-manager.js';
import { createLogger } from '../../src/main/logger.js';

function makeFakeJwt(payload) {
  const hdr = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64url(JSON.stringify(payload));
  return `${hdr}.${body}.fakesig`;
}

function canConnect(port) {
  return new Promise((resolve) => {
    const sock = net.createConnection({ host: '127.0.0.1', port }, () => {
      sock.destroy();
      resolve(true);
    });
    sock.on('error', () => resolve(false));
  });
}

describe('Supabase Config & External URL Unit Tests', () => {
  it('uses configured Supabase project URL and publishable key without exposing secrets', () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-supa-cfg-'));
    try {
      const cfg = createSupabaseConfig({ settingsDir: temp, env: {}, isPackaged: false });
      expect(cfg.getConfig().configured).toBe(true);
      expect(cfg.getConfig().supabaseUrl).toBe(DEFAULT_SUPABASE_URL);
      expect(cfg.getConfig().publishableKey).toMatch(/^sb_publishable_/);
      expect(JSON.stringify(cfg.safeDescribe())).not.toContain('service_role');
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });

  it('passes RFC 7636 PKCE vector and redacts sensitive URL params', () => {
    expect(challengeFrom('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'))
      .toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
    expect(makeVerifier().length).toBeGreaterThanOrEqual(43);

    const logged = redactUrlForLog('https://eghxravovsozsrbqluwk.supabase.co/auth/v1/authorize?provider=google&code_challenge=sec&code=abc&state=st');
    expect(logged.params.provider).toBe('google');
    expect(logged.params.code_challenge).toBe('[REDACTED]');
    expect(logged.params.code).toBe('[REDACTED]');
    expect(logged.params.state).toBe('[REDACTED]');

    expect(validateExternalUrl('http://eghxravovsozsrbqluwk.supabase.co/auth/v1/authorize', { mode: 'oauth' }).ok).toBe(false);
    expect(validateExternalUrl('https://evil.example.com/auth', { mode: 'oauth' }).ok).toBe(false);
    expect(validateExternalUrl('https://eghxravovsozsrbqluwk.supabase.co/auth/v1/authorize', { mode: 'oauth' }).ok).toBe(true);
  });
});

describe('Loopback Listener Tests', () => {
  it('binds 127.0.0.1:0, serves 404 on /favicon.ico, accepts callback once, and closes port', async () => {
    const listener = await startLoopbackListener({ expectedState: null, timeoutMs: 5000 });
    expect(listener.port).toBeGreaterThan(0);

    const fav = await fetch(`http://127.0.0.1:${listener.port}/favicon.ico`);
    expect(fav.status).toBe(404);

    const cbRes = await fetch(`http://127.0.0.1:${listener.port}/callback?code=supa-code-123`);
    expect(cbRes.status).toBe(200);
    const result = await listener.waitForCallback();
    expect(result).toEqual({ ok: true, code: 'supa-code-123', state: '' });
    expect(await canConnect(listener.port)).toBe(false);
  });

  it('rejects access_denied, wrong Host header, timeout, and cancel cleanly', async () => {
    const l1 = await startLoopbackListener({ expectedState: null, timeoutMs: 5000 });
    await fetch(`http://127.0.0.1:${l1.port}/callback?error=access_denied`);
    const r1 = await l1.waitForCallback();
    expect(r1.errorKey).toBe('login.denied');
    expect(await canConnect(l1.port)).toBe(false);

    const l2 = await startLoopbackListener({ expectedState: null, timeoutMs: 5000 });
    const badHost = await new Promise((resolve) => {
      const s = net.createConnection({ host: '127.0.0.1', port: l2.port }, () => {
        s.write(`GET /callback?code=1 HTTP/1.1\r\nHost: evil-rebind.local:${l2.port}\r\nConnection: close\r\n\r\n`);
      });
      let chunks = '';
      s.on('data', (d) => { chunks += d.toString('utf8'); });
      s.on('end', () => resolve(chunks.split('\r\n')[0]));
    });
    expect(badHost).toContain('403');
    await l2.cancel();
    expect(await canConnect(l2.port)).toBe(false);

    const lTime = await startLoopbackListener({ expectedState: null, timeoutMs: 50 });
    expect((await lTime.waitForCallback()).errorKey).toBe('login.timeout');
    expect(await canConnect(lTime.port)).toBe(false);
  });
});

describe('Supabase Auth PKCE End-to-End Integration Tests (Fake Supabase Auth Server)', () => {
  let tempDir;
  let fakeSupabase;
  let fakeBase;
  let scenario;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-supa-int-'));
    scenario = { mode: 'success', email: 'alice@example.com', confirmed: true, sub: 'supa-user-1' };

    fakeSupabase = http.createServer(async (req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      if (u.pathname === '/auth/v1/authorize') {
        const redirectTo = u.searchParams.get('redirect_to');
        expect(u.searchParams.get('provider')).toBe('google');
        expect(u.searchParams.get('code_challenge_method')).toBe('s256');
        if (scenario.mode === 'denied') {
          res.writeHead(302, { Location: `${redirectTo}?error=access_denied` });
          res.end();
          return;
        }
        res.writeHead(302, { Location: `${redirectTo}?code=supa-pkce-code-777` });
        res.end();
        return;
      }

      if (u.pathname === '/auth/v1/token' && req.method === 'POST') {
        if (scenario.mode === 'token_fail') {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'invalid_grant', error_description: 'Bad PKCE code' }));
          return;
        }
        const nowSec = Math.floor(Date.now() / 1000);
        const userObj = {
          id: scenario.sub,
          aud: 'authenticated',
          role: 'authenticated',
          email: scenario.email,
          email_confirmed_at: scenario.confirmed ? new Date().toISOString() : null,
          user_metadata: { given_name: 'Alice', email_verified: scenario.confirmed },
        };
        const jwt = makeFakeJwt({ sub: scenario.sub, email: scenario.email, exp: nowSec + 3600 });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          access_token: jwt,
          token_type: 'bearer',
          expires_in: 3600,
          refresh_token: 'fake-refresh-token-123',
          user: userObj,
        }));
        return;
      }

      if (u.pathname === '/auth/v1/user' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          id: scenario.sub,
          email: scenario.email,
          email_confirmed_at: new Date().toISOString(),
          user_metadata: { given_name: 'Alice', email_verified: true },
        }));
        return;
      }

      if (u.pathname === '/auth/v1/logout' && req.method === 'POST') {
        res.writeHead(204);
        res.end();
        return;
      }

      res.writeHead(404);
      res.end();
    });

    await new Promise((resolve) => fakeSupabase.listen(0, '127.0.0.1', resolve));
    fakeBase = `http://127.0.0.1:${fakeSupabase.address().port}`;
  });

  afterEach(async () => {
    await new Promise((resolve) => fakeSupabase.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('completes signInWithOAuth -> exchangeCodeForSession -> persisted session -> logout', async () => {
    const settingsDir = path.join(tempDir, 'settings');
    const containersDir = path.join(tempDir, 'containers');
    const backupsDir = path.join(tempDir, 'backups');
    const logsDir = path.join(tempDir, 'logs');
    fs.mkdirSync(settingsDir, { recursive: true });
    fs.mkdirSync(containersDir, { recursive: true });
    fs.mkdirSync(backupsDir, { recursive: true });
    fs.mkdirSync(logsDir, { recursive: true });

    const logger = createLogger({ logsDir });
    const accounts = createAccountManager({ settingsDir, containersDir, backupsDir, logger });
    accounts.load();

    const cfgProvider = createSupabaseConfig({
      settingsDir,
      env: { DESKHUB_TEST_SUPABASE_URL: fakeBase },
      isPackaged: false,
    });
    const supabaseClient = createSupabaseAuthClient({ configProvider: cfgProvider, settingsDir, logger });

    const shell = {
      openExternal: async (authUrl) => {
        setTimeout(() => {
          fetch(authUrl, { redirect: 'follow' }).catch(() => {});
        }, 15);
      },
    };

    const service = createSignInService({
      configProvider: cfgProvider,
      supabaseClient,
      accounts,
      shell,
      electron: null,
      getWindow: () => null,
      logger,
      timeoutMs: 4000,
      debug: true,
    });

    const res = await service.signIn({ method: 'loopback' });
    expect(res.ok).toBe(true);
    expect(res.account.email).toBe('alice@example.com');
    expect(res.account.loginEvidence).toMatchObject({ provider: 'supabase-google', sub: 'supa-user-1', method: 'loopback' });
    expect(res.session.authenticated).toBe(true);
    expect(accounts.list().length).toBe(1);

    // Session persistence across new client instance
    const reloadedClient = createSupabaseAuthClient({ configProvider: cfgProvider, settingsDir, logger });
    const persisted = await reloadedClient.getSessionSummary();
    expect(persisted.authenticated).toBe(true);
    expect(persisted.user.email).toBe('alice@example.com');

    // Duplicate sign-in rejected calmly
    const dup = await service.signIn({ method: 'loopback' });
    expect(dup.ok).toBe(false);
    expect(dup.errorKey).toBe('login.duplicate');
    expect(accounts.list().length).toBe(1);

    // Logout clears persisted session
    await service.logout();
    const afterLogout = await reloadedClient.getSessionSummary();
    expect(afterLogout.authenticated).toBe(false);
    expect(afterLogout.user).toBeNull();
  });
});
