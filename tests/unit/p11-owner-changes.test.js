// P11 tests covering Items A (no Guest fallback + container isolation + pane browser auth),
// B (vertical split snap math), D (phone call screen labels), and E (live speed meter math).

import { describe, it, expect, afterEach } from 'vitest';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAccountManager } = require('../../src/main/account-manager');
const { createViewManager } = require('../../src/main/view-manager');
const { CALM_MESSAGES, calmMessage } = require('../../src/shared/error-catalogue');

// Import ESM UI pure helpers cleanly via dynamic import in tests
const temps = [];
function tmpDir() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-p11-'));
  temps.push(d);
  return d;
}

afterEach(() => {
  while (temps.length > 0) fs.rmSync(temps.pop(), { recursive: true, force: true });
});

describe('P11 Owner Changes (Items A, D, E)', () => {
  it('AI-G-A1..A4: rejects missing containerId with no Guest fallback, routes pane popups to browser, keeps isolated partitions', () => {
    const dir = tmpDir();
    const settingsDir = path.join(dir, 'settings');
    const containersDir = path.join(dir, 'containers');
    const backupsDir = path.join(dir, 'backups');
    fs.mkdirSync(settingsDir, { recursive: true });

    const noopLogger = { info: () => {}, warn: () => {}, error: () => {} };
    const accounts = createAccountManager({ settingsDir, containersDir, backupsDir, logger: noopLogger });
    accounts.load();

    const a1 = accounts.createAccount({ email: 'alice@example.com', loginEvidence: 'google', containerId: 'c_alice_1' }).data;
    const a2 = accounts.createAccount({ email: 'bob@example.com', loginEvidence: 'google', containerId: 'c_bob_2' }).data;
    expect(a1.containerId).toBe('c_alice_1');
    expect(a2.containerId).toBe('c_bob_2');

    const usedContainers = [];
    let paneAuthRequested = null;
    const fakeWin = {
      contentView: { addChildView: () => {}, removeChildView: () => {} },
    };
    const fakeWc = () => {
      const listeners = {};
      let openHandler = null;
      return {
        on: (ev, fn) => { listeners[ev] = fn; },
        setWindowOpenHandler: (fn) => { openHandler = fn; },
        setZoomFactor: () => {},
        loadURL: async () => {},
        focus: () => {},
        getURL: () => 'https://chatgpt.com',
        isDestroyed: () => false,
        close: () => {},
        triggerPopup: (url) => openHandler({ url }),
      };
    };
    const createdWcs = [];
    const views = createViewManager({
      electron: {
        WebContentsView: function FakeView() {
          const wc = fakeWc();
          createdWcs.push(wc);
          return { webContents: wc, setBounds: () => {}, setVisible: () => {} };
        },
        shell: { openExternal: async () => {} },
        net: { isOnline: () => true },
      },
      getWindow: () => fakeWin,
      registry: {
        get: (id) => ({ id, name: 'ChatGPT', enabled: true, startUrl: 'https://chatgpt.com', allowedHosts: ['chatgpt.com'], authHosts: ['accounts.google.com'] }),
      },
      sessions: {
        sessionForContainer: (cid, isGuest) => {
          usedContainers.push({ cid, isGuest });
          return { getStoragePath: () => cid };
        },
      },
      accounts,
      settings: { get: () => ({ memory: { maxOpenPlatforms: 6 }, shortcuts: {} }) },
      logger: noopLogger,
      emit: (ev, payload) => { if (ev === 'paneAuthBlocked') paneAuthRequested = payload; },
    });

    const r1 = views.open('chatgpt', a1.id);
    expect(r1.ok).toBe(true);
    expect(r1.data.containerId).toBe('c_alice_1');
    expect(usedContainers[0]).toEqual({ cid: 'c_alice_1', isGuest: false });

    const r2 = views.open('chatgpt', a2.id);
    expect(r2.ok).toBe(true);
    expect(r2.data.containerId).toBe('c_bob_2');
    expect(usedContainers[1]).toEqual({ cid: 'c_bob_2', isGuest: false });

    // Explicit unknown account must NOT silently open Guest
    const bad = views.open('chatgpt', 'non-existent-id');
    expect(bad.ok).toBe(false);
    expect(usedContainers.some((u) => u.isGuest)).toBe(false);

    // 01-login-fix overrides P11 A.5: Google pane popups emit paneAuthBlocked (calm over-pane panel) & deny child window
    const popupDecision = createdWcs[createdWcs.length - 1].triggerPopup('https://accounts.google.com/o/oauth2/v2/auth');
    expect(popupDecision.action).toBe('deny');
    expect(paneAuthRequested.platformId).toBe('chatgpt');
    expect(calmMessage('login.paneWaiting')).toContain('Finish signing in in your browser');
    expect(CALM_MESSAGES['account.missingContainer']).toContain('Sign in again');
  });

  it('AI-D-02 & AI-E-01..03: computes live/final speed meter metrics and Call status labels accurately', async () => {
    const { statusLabelForCallState } = await import('../../src/renderer/components/AiCallScreen.jsx');
    const { computeLiveSpeed } = await import('../../src/renderer/components/AiSpeedMeter.jsx');

    expect(statusLabelForCallState('listening', false)).toBe('Listening…');
    expect(statusLabelForCallState('thinking', false)).toBe('Thinking…');
    expect(statusLabelForCallState('ai_speaking', false)).toBe('Speaking…');
    expect(statusLabelForCallState('ai_speaking', true)).toBe('Muted');

    const streaming = computeLiveSpeed({ isStreaming: true, startedAt: 1000, streamChunks: 20, nowMs: 3000 });
    expect(streaming.tokens).toBe(20);
    expect(streaming.elapsedSec).toBe(2.0);
    expect(streaming.tokPerSec).toBe(10.0);
    expect(streaming.isFinal).toBe(false);

    const done = computeLiveSpeed({
      isStreaming: false,
      startedAt: 1000,
      streamChunks: 20,
      finalEvalCount: 25,
      finalEvalDurationNs: 2_000_000_000,
      finalWallMs: 2500,
    });
    expect(done.tokens).toBe(25);
    expect(done.elapsedSec).toBe(2.5);
    expect(done.tokPerSec).toBe(12.5);
    expect(done.isFinal).toBe(true);
  });
});
