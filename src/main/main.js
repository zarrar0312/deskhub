// Deskhub startup and shutdown (Box 1 4.7, Box 2 02-2.10).
// Wires the modules together and owns the one main window. It holds no feature logic.

const { app, BrowserWindow, WebContentsView, ipcMain, session, shell, clipboard, dialog, net, screen, powerSaveBlocker, Menu, safeStorage } = require('electron');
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

const projectDir = path.join(__dirname, '..', '..');
const version = app.getVersion();
let mainWindow = null;
let shellView = null;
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

function createMainWindow(settings) {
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
    title: 'Deskhub',
    icon: path.join(__dirname, '..', '..', 'assets', 'icon.ico'),
    backgroundColor: '#0E0E10',
    show: false,
  });
  if (bounds.maximised) mainWindow.maximize();
  shellView = new WebContentsView({ webPreferences: shellWebPreferences(path.join(__dirname, '..', 'preload', 'preload.js')) });
  mainWindow.contentView.addChildView(shellView);
  const fitShell = () => {
    const [width, height] = mainWindow.getContentSize();
    shellView.setBounds({ x: 0, y: 0, width, height });
  };
  fitShell();
  mainWindow.on('resize', fitShell);
  mainWindow.on('maximize', fitShell);
  mainWindow.on('unmaximize', fitShell);
  shellView.webContents.on('will-navigate', (event) => event.preventDefault());
  shellView.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  attachShortcuts(shellView.webContents, (name) => emit('shortcut', { name }), () => settings.get().shortcuts, () => overlayActive);
  const devUrl = !app.isPackaged && process.env.DESKHUB_DEV_URL;
  if (devUrl) shellView.webContents.loadURL(devUrl);
  else shellView.webContents.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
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

    registerIpcHandlers({
      ipcMain, logger, registry, accounts, library, ffmpeg, sessions, settings, views: wrappedViews, shell, clipboard, emit, applyKeepAwake,
      supabaseConfig, signInService, isPackaged: app.isPackaged, aiBridge, aiBrowser,
      root: paths.root,
      backupsDir: paths.backupsDir,
      shellContents: () => (shellView ? shellView.webContents : null),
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
      createMainWindow(settings);
      mainWindow.on('focus', applyKeepAwake);
      mainWindow.on('blur', applyKeepAwake);
      mainWindow.on('close', () => {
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
