// Deskhub startup and shutdown (Box 1 4.7, Box 2 02-2.10).
// Wires the modules together and owns the one main window. It holds no feature logic.

const { app, BrowserWindow, WebContentsView, ipcMain, session, shell, clipboard, dialog, net, screen, powerSaveBlocker, Menu, safeStorage, nativeTheme, nativeImage } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { WINDOW_DEFAULTS } = require('../shared/constants');
const { describeError } = require('../shared/error-catalogue');
const { resolveRoot, ensureTree } = require('./app-paths');
const { createLogger } = require('./logger');
const { createSettingsStore } = require('./settings-store');
const { createPlatformRegistry } = require('./platform-registry');
const { createAccountManager } = require('./account-manager');
const { createLibraryStore } = require('./library-store');
const { createFfmpegWrapper } = require('./ffmpeg-wrapper');
const { createSessionManager } = require('./session-manager');
const { createViewManager } = require('./view-manager');
const { registerIpcHandlers } = require('./ipc-handlers');
const { applyPendingReset } = require('./data-maintenance');
const { pickWindowBounds } = require('./window-state');
const { shellWebPreferences } = require('./view-options');
const { attachShortcuts } = require('./shortcuts');
const { createSupabaseConfig } = require('./oauth/supabase-config');
const { createSupabaseAuthClient } = require('./oauth/supabase-client');
const { createSignInService } = require('./oauth/sign-in-service');
const { setAuthTraceDir } = require('./oauth/auth-trace');
const { createAiBrowserManager } = require('./ai-browser-manager');
const { createAiBridge } = require('../ai/gateway/ipc-bridge');
const { createNotificationsService, createDevFixtureItems } = require('./notifications-service');
const { createSessionVault } = require('./session-vault');
const { createHomeStore } = require('./home-store');
const { createPlatformIconFetcher } = require('./platform-icon-fetcher');
const { createPeekStore } = require('./peek-store');
const platformIconRegistry = require('../renderer/assets/platforms/registry.json');

const projectDir = path.join(__dirname, '..', '..');
const version = app.getVersion();
let mainWindow = null;
let shellView = null;
let railOverlayView = null;
let railOverlayVisible = false;
let railOverlayOpen = false;
let railOverlayPinned = false;
let railShrinkTimer = null;
let powerBlockerId = null;
let overlayActive = false;
const pendingBanners = [];

app.setName('Deskhub');

function showStartupDialog(code, extraButtons) {
  const info = describeError(code, '');
  const buttons = [info.primary.label, info.secondary ? info.secondary.label : null].filter(Boolean);
  return dialog.showMessageBoxSync({ type: 'error', title: 'Deskhub', message: info.title, detail: info.body, buttons, noLink: true, ...extraButtons });
}

// Steps 1 to 4 of the startup order run before the app is ready (the data folder must be set early).
function prepareFolders() {
  const overrideRoot = !app.isPackaged && process.env.DESKHUB_ROOT_OVERRIDE;
  let choice = overrideRoot
    ? { root: overrideRoot, reason: 'test-override' }
    : resolveRoot({ isPackaged: app.isPackaged, projectDir, documentsDir: app.getPath('documents'), localAppDataDir: process.env.LOCALAPPDATA || app.getPath('appData') });
  let paths;
  try {
    fs.mkdirSync(choice.root, { recursive: true });
    applyPendingReset(choice.root);
    paths = ensureTree(choice.root);
  } catch (error) {
    // Box 1 4.2.1: fall back to the local application data folder.
    choice = { root: path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'Deskhub'), reason: 'fallback' };
    applyPendingReset(choice.root);
    paths = ensureTree(choice.root);
  }
  app.setPath('userData', paths.internalDir);
  return { choice, paths };
}

function emit(eventName, payload) {
  if (eventName === 'shortcut' && payload.name === 'fullscreen') {
    if (mainWindow) mainWindow.setFullScreen(!mainWindow.isFullScreen());
    return;
  }
  if (shellView && !shellView.webContents.isDestroyed()) shellView.webContents.send(`event:${eventName}`, payload);
}

function titleBarOverlayOptions(theme) {
  return theme === 'dark'
    ? { color: '#0A0A0A', symbolColor: '#E3E5E8', height: 44 }
    : { color: '#F4F5F7', symbolColor: '#3C4043', height: 44 };
}

function fitRailOverlay() {
  if (!mainWindow || mainWindow.isDestroyed() || !railOverlayView || railOverlayView.webContents.isDestroyed()) return;
  if (!railOverlayVisible) {
    railOverlayView.setVisible(false);
    return;
  }
  const [, height] = mainWindow.getContentSize();
  if (railOverlayOpen) {
    railOverlayView.setBounds({ x: 0, y: 0, width: railOverlayPinned ? 224 : 256, height });
  } else {
    railOverlayView.setBounds({ x: 0, y: 44, width: 56, height: Math.max(0, height - 44) });
  }
  railOverlayView.setVisible(true);
}

function bringRailOverlayToTop() {
  if (!mainWindow || mainWindow.isDestroyed() || !railOverlayView || railOverlayView.webContents.isDestroyed()) return;
  try {
    mainWindow.contentView.addChildView(railOverlayView);
  } catch (_) {}
  fitRailOverlay();
}

function createMainWindow(settings, initialTheme = 'dark') {
  const saved = settings.get().window;
  const bounds = pickWindowBounds(saved, screen.getAllDisplays().map((display) => display.workArea));
  mainWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.centred ? undefined : bounds.x,
    y: bounds.centred ? undefined : bounds.y,
    center: bounds.centred,
    minWidth: WINDOW_DEFAULTS.minWidth,
    minHeight: WINDOW_DEFAULTS.minHeight,
    title: 'DeskHub',
    icon: path.join(__dirname, '..', '..', 'assets', 'icon.ico'),
    backgroundColor: initialTheme === 'dark' ? '#0A0A0A' : '#F4F5F7',
    titleBarStyle: 'hidden',
    ...(process.platform === 'win32' ? { titleBarOverlay: titleBarOverlayOptions(initialTheme) } : {}),
    show: false,
  });
  if (bounds.maximised) mainWindow.maximize();
  shellView = new WebContentsView({
    webPreferences: shellWebPreferences(
      path.join(__dirname, '..', 'preload', 'preload.js'),
      [`--deskhub-theme=${initialTheme}`],
    ),
  });
  railOverlayView = new WebContentsView({
    webPreferences: shellWebPreferences(
      path.join(__dirname, '..', 'preload', 'preload.js'),
      [`--deskhub-theme=${initialTheme}`],
    ),
  });
  railOverlayView.setBackgroundColor('#00000000');
  railOverlayView.setVisible(false);
  mainWindow.contentView.addChildView(shellView);
  mainWindow.contentView.addChildView(railOverlayView);
  const fitShell = () => {
    const [width, height] = mainWindow.getContentSize();
    shellView.setBounds({ x: 0, y: 0, width, height });
    fitRailOverlay();
  };
  fitShell();
  mainWindow.on('resize', fitShell);
  mainWindow.on('maximize', fitShell);
  mainWindow.on('unmaximize', fitShell);
  shellView.webContents.on('will-navigate', (event) => event.preventDefault());
  shellView.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  railOverlayView.webContents.on('will-navigate', (event) => event.preventDefault());
  railOverlayView.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  attachShortcuts(shellView.webContents, (name) => emit('shortcut', { name }), () => settings.get().shortcuts, () => overlayActive);
  const devUrl = !app.isPackaged && process.env.DESKHUB_DEV_URL;
  if (devUrl) {
    shellView.webContents.loadURL(devUrl);
    railOverlayView.webContents.loadURL(`${devUrl}${devUrl.includes('?') ? '&' : '?'}mode=rail`);
  } else {
    shellView.webContents.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
    railOverlayView.webContents.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'), { query: { mode: 'rail' } });
  }
  shellView.webContents.once('did-finish-load', () => {
    mainWindow.show();
    shellView.webContents.focus();
  });
  return mainWindow;
}

function start() {
  const isIsolatedTest = !app.isPackaged && Boolean(process.env.DESKHUB_ROOT_OVERRIDE);
  if (!isIsolatedTest && !app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }
  const { choice, paths } = prepareFolders();
  setAuthTraceDir(paths.logsDir);
  const logger = createLogger({ logsDir: paths.logsDir });
  try {
    logger.info('app.start', { version, root: choice.reason }, 'ok');
    logger.deleteOldFiles();
    const storeOptions = { settingsDir: paths.settingsDir, backupsDir: paths.backupsDir, logger };
    const settings = createSettingsStore(storeOptions);
    const registry = createPlatformRegistry(storeOptions);
    const containersDir = path.join(paths.root, 'containers');
    const accounts = createAccountManager({ ...storeOptions, containersDir });
    const library = createLibraryStore({ root: paths.root, logger });
    const ffmpeg = createFfmpegWrapper({ projectDir, logger });
    const loadedSettings = settings.load();
    if (loadedSettings.newer) {
      app.whenReady().then(() => {
        const pressed = showStartupDialog('E-DATA-003');
        if (pressed === 1) shell.openPath(paths.root);
        app.quit();
      });
      return;
    }
    accounts.load();
    library.load();
    pendingBanners.push(...loadedSettings.events, ...registry.load());
    if (choice.reason === 'onedrive') logger.warn('app.root', { reason: 'onedrive' }, 'using local application data folder');
    if (settings.hasSaveFailed()) pendingBanners.push('E-DISK-001');

    const sessions = createSessionManager({
      electronSession: session,
      containersDir,
      logger,
      allowMicrophone: () => settings.get().privacy.allowMicrophone,
      onDownload: ({ containerId, url, originalName, mimeType, buffer }) => {
        const acct = accounts.list().find((a) => a.containerId === containerId);
        let hostPlat = 'unknown';
        try {
          const h = new URL(url).hostname;
          const matched = registry.list().find((p) => p.allowedHosts.some((ah) => h === ah || h.endsWith(`.${ah}`)));
          if (matched) hostPlat = matched.id;
        } catch (_) {}
        library.addDownload({ accountId: acct ? acct.id : null, platformId: hostPlat, originalName, buffer, mimeType });
        emit('toast', { code: 'saved', params: { text: 'Saved to your Library.' } });
      },
    });
    const homeStore = createHomeStore({ settingsDir: paths.settingsDir, logger });
    homeStore.load();
    const bundledHosts = new Set(Object.keys(platformIconRegistry || {}));
    const iconFetcher = createPlatformIconFetcher({
      userDataDir: paths.internalDir,
      electronSession: session,
      bundledHosts,
      logger,
    });
    const peekStore = createPeekStore({ userDataDir: paths.internalDir, logger });

    const electronParts = { WebContentsView, shell, net };
    const views = createViewManager({
      electron: electronParts,
      getWindow: () => mainWindow,
      registry,
      sessions,
      accounts,
      settings,
      logger,
      emit,
      onFaviconUpdated: ({ host, favicons }) => {
        iconFetcher.saveFromFaviconList(host, favicons).then((dataUrl) => {
          if (dataUrl) emit('platformIconUpdated', { host: host.replace(/^www\./, ''), dataUrl });
        }).catch(() => {});
      },
      onBeforeDestroy: ({ webContents, platformId, accountId }) => {
        const enabled = settings.get().privacy?.showPagePreviews !== false && homeStore.get().prefs?.showPagePreviews !== false;
        peekStore.capture({ webContents, platformId, accountId, enabled }).catch(() => {});
      },
      onChildViewAdded: () => bringRailOverlayToTop(),
    });
    const wrappedViews = {
      ...views,
      setSuppressed: (active) => {
        overlayActive = Boolean(active);
        return views.setSuppressed(active);
      },
    };
    const supabaseConfig = createSupabaseConfig({ settingsDir: paths.settingsDir, isPackaged: app.isPackaged });
    const supabaseClient = createSupabaseAuthClient({
      configProvider: supabaseConfig,
      settingsDir: paths.settingsDir,
      logger,
    });
    const signInService = createSignInService({
      configProvider: supabaseConfig,
      supabaseClient,
      accounts,
      shell,
      electron: { BrowserWindow, session },
      getWindow: () => mainWindow,
      logger,
      emit,
      debug: process.env.DESKHUB_DEBUG_AUTH === '1',
    });

    const applyKeepAwake = () => {
      const wanted = settings.get().system.keepScreenAwake && mainWindow && mainWindow.isFocused();
      if (wanted && powerBlockerId === null) powerBlockerId = powerSaveBlocker.start('prevent-display-sleep');
      if (!wanted && powerBlockerId !== null) {
        powerSaveBlocker.stop(powerBlockerId);
        powerBlockerId = null;
      }
    };

    const aiBrowser = createAiBrowserManager({
      electron: { WebContentsView, session },
      getWindow: () => mainWindow,
      logger,
      emit,
    });

    const aiBridge = createAiBridge({
      root: paths.root,
      userDataDir: paths.internalDir,
      logger,
      clipboard,
      views,
      library,
      aiBrowser,
      emit,
      dialog,
      shell,
      safeStorage,
      getWindow: () => mainWindow,
      isPackaged: app.isPackaged,
    });

    const resolveTheme = () => {
      const stored = settings.get().appearance?.theme;
      if (stored === 'light' || stored === 'dark') return stored;
      const detected = nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
      settings.setInternal('appearance.theme', detected);
      return detected;
    };
    const applyTheme = (theme) => {
      nativeTheme.themeSource = theme;
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setBackgroundColor(theme === 'dark' ? '#0A0A0A' : '#F4F5F7');
        if (process.platform === 'win32' && typeof mainWindow.setTitleBarOverlay === 'function') {
          mainWindow.setTitleBarOverlay(titleBarOverlayOptions(theme));
        }
      }
    };

    // Phase 1: Offline-first Notifications service (spec 15).
    const devNotifMode = !app.isPackaged ? process.env.DESKHUB_DEV_NOTIFICATIONS : null;
    const notifFixtureProvider = devNotifMode
      ? (nowMs) => {
        if (devNotifMode === 'empty') return [];
        const iso = (offsetMs) => new Date(nowMs - offsetMs).toISOString();
        if (devNotifMode === 'one') return [createDevFixtureItems(nowMs)[0]];
        if (devNotifMode === 'two') return createDevFixtureItems(nowMs).slice(0, 2);
        if (devNotifMode === 'xss') {
          return [{
            id: 'xss-001',
            source: 'remote',
            type: 'info',
            title: '<script>alert("xss")</script> Safe Title',
            body: '<img src=x onerror=alert(1)> Rendered as plain text only.',
            createdAt: iso(60000),
            expiresAt: null,
            url: 'javascript:alert(1)',
            readAt: null,
          }];
        }
        if (devNotifMode === 'malformed') {
          return [
            { id: '', title: 'Missing id' },
            { id: 'too-long', title: 'A'.repeat(120), createdAt: iso(1000) },
            { id: 'bad-date', title: 'Bad date', createdAt: 'not-a-date' },
            { id: 'valid-001', type: 'unknown-type', title: 'Valid fallback record', body: 'Still renders cleanly.', createdAt: iso(10000), url: 'http://insecure.example.com' },
          ];
        }
        if (devNotifMode === 'ten' || devNotifMode === 'hundred') {
          const total = devNotifMode === 'hundred' ? 120 : 10; // test cap at 100
          return Array.from({ length: total }, (_, idx) => ({
            id: `fixture-n-${idx + 1}`,
            source: 'remote',
            type: ['app-update', 'info', 'warning', 'download'][idx % 4],
            title: `Update notice ${idx + 1}`,
            body: `Synthetic notification body for testing item ${idx + 1} in the carousel.`,
            createdAt: iso((idx + 1) * 60 * 1000),
            expiresAt: null,
            url: idx === 0 ? 'https://example.com/release' : null,
            readAt: idx >= total - 1 ? iso(1000) : null,
          }));
        }
        return createDevFixtureItems(nowMs);
      }
      : null;

    const notifications = createNotificationsService({
      settingsDir: paths.settingsDir,
      logger,
      endpointUrl: process.env.DESKHUB_NOTIFICATIONS_URL || null,
      fixtureProvider: notifFixtureProvider,
      onUpdate: (state) => emit('notificationsUpdated', state),
    });
    notifications.load();

    // Phase 1: Encrypted multi-account SessionVault (spec 14 §4, §6 & spec 16).
    const sessionVault = createSessionVault({
      settingsDir: paths.settingsDir,
      userDataDir: paths.internalDir,
      safeStorage,
      logger,
    });
    sessionVault.load();

    // Dev-only synthetic accounts fixture (strictly disabled in packaged builds, spec 17 §6).
    const devAccountCount = !app.isPackaged ? Number(process.env.DESKHUB_DEV_ACCOUNTS || 0) : 0;
    let devAccounts = null;
    if (devAccountCount > 0) {
      const SAMPLE_NAMES = [
        'Mansoor',
        'Aarav Patel',
        'María García',
        'Alexandria Bartholomew-Montgomery The Third of DeskHub Testing',
        '佐藤 健太',
        'محمد علي',
        'Liam Chen',
        'Sofia Lindqvist',
        'Noah Okafor',
        'Priya Sharma',
        'Lucas Meyer',
        'Hannah Kim',
      ];
      devAccounts = Array.from({ length: Math.min(devAccountCount, 12) }, (_, i) => ({
        id: `dev-acct-${i + 1}`,
        displayName: process.env.DESKHUB_DEV_FIRST_NAME && i === 0
          ? process.env.DESKHUB_DEV_FIRST_NAME
          : SAMPLE_NAMES[i % SAMPLE_NAMES.length],
        email: `user${i + 1}@example.com`,
        avatarUrl: null,
        needsReauth: false,
        current: i === 0,
      }));
    }

    const getPublicAccounts = () => {
      if (devAccounts) return devAccounts.map((a) => ({ ...a }));
      const vaultList = sessionVault.listPublicAccounts();
      if (vaultList.length > 0) return vaultList;
      return accounts.list().map((a, idx) => ({
        id: a.id,
        email: a.email || '',
        displayName: a.nickname,
        avatarUrl: null,
        needsReauth: false,
        current: idx === 0,
      }));
    };

    // Sync Supabase session changes into encrypted SessionVault (spec 16 §4).
    if (supabaseClient && typeof supabaseClient.onAuthStateChange === 'function') {
      supabaseClient.onAuthStateChange((event, session) => {
        if (session && session.user && session.access_token && session.refresh_token) {
          const u = session.user;
          const meta = u.user_metadata || {};
          sessionVault.upsertSession({
            userId: u.id,
            email: u.email || '',
            displayName: meta.full_name || meta.name || meta.given_name || (u.email ? u.email.split('@')[0] : 'Account'),
            session: {
              access_token: session.access_token,
              refresh_token: session.refresh_token,
              expires_at: session.expires_at ?? null,
            },
            makeActive: true,
          });
          emit('accountsUpdated', { accounts: getPublicAccounts() });
        } else if (event === 'TOKEN_REFRESHED' && !session) {
          const activeId = sessionVault.getActiveUserId();
          if (activeId) sessionVault.markNeedsReauth(activeId, true);
          emit('accountsUpdated', { accounts: getPublicAccounts() });
        }
      });
    }

    const accountsBridge = {
      list: getPublicAccounts,
      async switchTo(userId) {
        if (devAccounts) {
          const found = devAccounts.find((a) => a.id === userId);
          if (!found) return { ok: false, reason: 'Account not found.' };
          devAccounts = devAccounts.map((a) => ({ ...a, current: a.id === userId }));
          const list = getPublicAccounts();
          emit('accountsUpdated', { accounts: list });
          return { ok: true, accounts: list };
        }
        const target = sessionVault.getEntryWithSession(userId);
        if (!target) return { ok: false, reason: 'Account not found.' };
        // Persist active session before switching.
        try {
          const cur = await supabaseClient.client.auth.getSession();
          if (cur?.data?.session?.user) {
            const s = cur.data.session;
            sessionVault.upsertSession({
              userId: s.user.id,
              email: s.user.email || '',
              displayName: (s.user.user_metadata && (s.user.user_metadata.full_name || s.user.user_metadata.name)) || '',
              session: { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at ?? null },
              makeActive: false,
            });
          }
        } catch {}
        if (target.session && target.session.access_token && target.session.refresh_token) {
          try {
            const { error } = await supabaseClient.client.auth.setSession({
              access_token: target.session.access_token,
              refresh_token: target.session.refresh_token,
            });
            if (error) {
              sessionVault.markNeedsReauth(userId, true);
            } else {
              sessionVault.markNeedsReauth(userId, false);
            }
          } catch {
            sessionVault.markNeedsReauth(userId, true);
          }
        }
        sessionVault.setActive(userId);
        const list = getPublicAccounts();
        emit('accountsUpdated', { accounts: list });
        return { ok: true, accounts: list };
      },
      async logoutCurrent() {
        if (devAccounts) {
          const remaining = devAccounts.filter((a) => !a.current);
          devAccounts = remaining.map((a, idx) => ({ ...a, current: idx === 0 }));
          const list = getPublicAccounts();
          emit('accountsUpdated', { accounts: list });
          return { ok: true, accounts: list };
        }
        const activeId = sessionVault.getActiveUserId();
        try {
          await supabaseClient.client.auth.signOut({ scope: 'local' });
        } catch {}
        if (activeId) {
          peekStore.deleteForAccount(activeId);
          const rem = sessionVault.remove(activeId);
          if (rem.nextActiveUserId) {
            const next = sessionVault.getEntryWithSession(rem.nextActiveUserId);
            if (next?.session) {
              try {
                await supabaseClient.client.auth.setSession({
                  access_token: next.session.access_token,
                  refresh_token: next.session.refresh_token,
                });
              } catch {
                sessionVault.markNeedsReauth(rem.nextActiveUserId, true);
              }
            }
          }
        }
        const list = getPublicAccounts();
        emit('accountsUpdated', { accounts: list });
        return { ok: true, accounts: list };
      },
      async add(method) {
        const res = await signInService.signIn({ method });
        if (res.ok) {
          const list = getPublicAccounts();
          emit('accountsUpdated', { accounts: list });
          return { ok: true, accounts: list };
        }
        return { ok: false, reason: res.reason || 'Sign-in did not complete.' };
      },
      async chooseAvatar() {
        const win = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
        const pick = await dialog.showOpenDialog(win, {
          title: 'Choose avatar image',
          properties: ['openFile'],
          filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
        });
        if (pick.canceled || !pick.filePaths || pick.filePaths.length === 0) {
          return { ok: true, canceled: true };
        }
        const filePath = pick.filePaths[0];
        if (devAccounts) {
          const cur = devAccounts.find((a) => a.current) || devAccounts[0];
          if (!cur) return { ok: false, reason: 'No active account.' };
          const saved = sessionVault.saveAvatar(cur.id, filePath, nativeImage);
          if (!saved.ok) return { ok: false, reason: saved.reason };
          devAccounts = devAccounts.map((a) => (a.id === cur.id ? { ...a, avatarUrl: saved.avatarUrl } : a));
          const list = getPublicAccounts();
          emit('accountsUpdated', { accounts: list });
          return { ok: true, avatarUrl: saved.avatarUrl, accounts: list };
        }
        const activeId = sessionVault.getActiveUserId();
        if (!activeId) return { ok: false, reason: 'Sign in first to change your avatar.' };
        const saved = sessionVault.saveAvatar(activeId, filePath, nativeImage);
        if (!saved.ok) return { ok: false, reason: saved.reason };
        const list = getPublicAccounts();
        emit('accountsUpdated', { accounts: list });
        return { ok: true, avatarUrl: saved.avatarUrl, accounts: list };
      },
    };

    registerIpcHandlers({
      ipcMain, logger, registry, accounts, library, ffmpeg, sessions, settings, views: wrappedViews, shell, clipboard, emit, applyKeepAwake,
      getTheme: resolveTheme, applyTheme, notifications, accountsBridge,
      homeStore, iconFetcher, peekStore,
      supabaseConfig, signInService, isPackaged: app.isPackaged, aiBridge, aiBrowser,
      root: paths.root,
      backupsDir: paths.backupsDir,
      shellContents: () => (shellView ? shellView.webContents : null),
      railContents: () => (railOverlayView && !railOverlayView.webContents.isDestroyed() ? railOverlayView.webContents : null),
      syncRailOverlay: (payload) => {
        railOverlayVisible = Boolean(payload.visible);
        railOverlayPinned = Boolean(payload.pinned);
        if (railOverlayPinned) railOverlayOpen = true;
        if (railOverlayView && !railOverlayView.webContents.isDestroyed()) {
          railOverlayView.webContents.send('event:railState', payload);
        }
        bringRailOverlayToTop();
      },
      setRailOverlayOpen: (open) => {
        if (railShrinkTimer) { clearTimeout(railShrinkTimer); railShrinkTimer = null; }
        if (open || railOverlayPinned) {
          railOverlayOpen = true;
          fitRailOverlay();
        } else {
          railShrinkTimer = setTimeout(() => {
            railShrinkTimer = null;
            railOverlayOpen = false;
            fitRailOverlay();
          }, 190);
        }
      },
      getWindow: () => mainWindow,
      quit: () => app.quit(),
      restartAsNew: () => {
        app.releaseSingleInstanceLock();
        app.relaunch();
        app.exit(0);
      },
      getInfo: () => ({
        name: 'Deskhub',
        version,
        buildDate: fs.statSync(__filename).mtime.toISOString().slice(0, 10),
        windowsVersion: os.release(),
        rootReason: choice.reason,
        banners: pendingBanners.slice(),
      }),
      getDiagnostics: () => [`Deskhub ${version}`, `Windows ${os.release()}`, '', ...logger.lastLines(50)].join('\n'),
    });

    app.whenReady().then(() => {
      Menu.setApplicationMenu(null);
      // The shell makes no network calls of its own (R-CODE-13): refuse web requests in its session.
      // In dev mode only, allow localhost:5179 for Vite live-reloading.
      const devUrl = !app.isPackaged && process.env.DESKHUB_DEV_URL;
      session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
        if (devUrl && /^https?:\/\/localhost:5179\b|^ws:\/\/localhost:5179\b/i.test(details.url)) {
          callback({ cancel: false });
          return;
        }
        callback({ cancel: /^https?:|^wss?:/i.test(details.url) });
      });
      const initialTheme = resolveTheme();
      nativeTheme.themeSource = initialTheme;
      createMainWindow(settings, initialTheme);
      mainWindow.on('focus', () => {
        applyKeepAwake();
        emit('windowFocus', { focused: true });
      });
      mainWindow.on('blur', () => {
        applyKeepAwake();
        emit('windowFocus', { focused: false });
      });
      mainWindow.on('minimize', () => notifications.setMinimized(true));
      mainWindow.on('restore', () => notifications.setMinimized(false));
      notifications.startSchedule();
      mainWindow.on('close', () => {
        notifications.stopSchedule();
        const normal = mainWindow.getNormalBounds();
        settings.setWindowState({ x: normal.x, y: normal.y, width: normal.width, height: normal.height, maximised: mainWindow.isMaximized() });
        views.closeAll();
        sessions.wipeAllGuests();
      });
      setInterval(() => views.sleepIdle(settings.get().memory.sleepAfterMinutes), 30 * 1000);
      setInterval(() => logger.deleteOldFiles(), 24 * 60 * 60 * 1000);
    }).catch((error) => failStart(logger, error));

    app.on('second-instance', () => {
      logger.info('app.second-instance', {}, 'focused existing window');
      if (!mainWindow) return;
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    });
    app.on('window-all-closed', () => app.quit());
    app.on('will-quit', () => {
      aiBrowser.destroy().catch(() => {});
      aiBridge.shutdown().catch(() => {});
      logger.info('app.stop', { version }, 'ok');
    });
  } catch (error) {
    failStart(logger, error);
  }
}

function failStart(logger, error) {
  logger.error('app.start', { code: 'E-APP-002', reason: error.message }, 'failed');
  app.whenReady().then(() => {
    const pressed = showStartupDialog('E-APP-002');
    if (pressed === 1) clipboard.writeText(`E-APP-002 ${new Date().toISOString()} ${error.message}`);
    app.exit(1);
  });
}

start();
