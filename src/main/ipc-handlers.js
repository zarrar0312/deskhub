  // Registers every bridge function (Box 2 02-2.6). Each one checks its inputs
// (R-SEC-03), answers { ok: true, data } or { ok: false, errorCode }, and logs failures.
// Only the shell window may call these; an unknown caller is refused and logged.

const { CHANNELS } = require('../shared/constants');
const { requestClearEverything } = require('./data-maintenance');
const { SHELL_WRITABLE_KEYS } = require('./settings-store');

const isString = (value, max) => typeof value === 'string' && value.length <= max;
const isBoolean = (value) => typeof value === 'boolean';
const isTheme = (value) => value === 'light' || value === 'dark';

function isAllowedSenderUrl(url, allowDevServer) {
  if (typeof url !== 'string' || !url) return false;
  if (url.startsWith('file://')) return true;
  if (allowDevServer && /^http:\/\/(localhost|127\.0\.0\.1):5179(\/|$|\?)/i.test(url)) return true;
  return false;
}

function registerIpcHandlers(ctx) {
  const { ipcMain, logger } = ctx;
  const registry = ctx.registry;
  const registered = new Set();
  let lastPlatformId = null;

  const fail = (errorCode = 'E-APP-002') => ({ ok: false, errorCode });
  const ok = (data) => ({ ok: true, data });
  const knownPlatform = (id) => isString(id, 40) && Boolean(registry.get(id));

  function handle(channel, work) {
    registered.add(channel);
    ipcMain.handle(channel, async (event, ...args) => {
      if (event.sender !== ctx.shellContents()) {
        logger.warn('ipc.refused', { channel }, 'unknown caller');
        return fail();
      }
      if (event.senderFrame && typeof event.senderFrame.url === 'string' && event.senderFrame.url) {
        if (!isAllowedSenderUrl(event.senderFrame.url, !ctx.isPackaged)) {
          logger.warn('ipc.refused', { channel }, 'unexpected sender frame');
          return fail();
        }
      }
      try {
        return await work(...args);
      } catch (error) {
        logger.error('ipc.error', { channel, code: 'E-APP-002', reason: error.code || error.message }, 'failed');
        return fail();
      }
    });
  }

  // No profiles in V1; accounts are the only identity layer.
  function switchTo(accountId) {
    const account = ctx.accounts.get(accountId);
    if (!account) return { ok: false, errorCode: 'E-APP-002' };
    return ok({ profile: { ...account, displayName: account.nickname, initial: account.nickname.charAt(0).toUpperCase() }, openPlatforms: [], lastPlatformId: null });
  }

  handle('app:getInfo', () => ok(ctx.getInfo()));
  handle('app:getDiagnostics', () => ok({ text: ctx.getDiagnostics() }));
  handle('app:openDataFolder', async (which) => {
    const target = which === 'backups' ? ctx.backupsDir : ctx.root;
    await ctx.shell.openPath(target);
    return ok({});
  });
  handle('app:quit', () => {
    ctx.quit();
    return ok({});
  });
  handle('app:setTitle', (text) => {
    if (!isString(text, 80)) return fail();
    ctx.getWindow().setTitle(text);
    return ok({});
  });
  handle('app:copyText', (text) => {
    if (!isString(text, 4000)) return fail();
    ctx.clipboard.writeText(text);
    return ok({});
  });

  handle('settings:get', () => ok(ctx.settings.get()));
  handle('settings:set', (key, value) => {
    if (!isString(key, 60) || !SHELL_WRITABLE_KEYS.includes(key)) return fail();
    const result = ctx.settings.set(key, value);
    if (!result.ok) return fail(result.errorCode);
    if (key === 'system.keepScreenAwake') ctx.applyKeepAwake();
    if (!result.saved) ctx.emit('banner', { code: 'E-DISK-001' });
    return ok({ saved: result.saved });
  });
  handle('settings:resetToDefaults', () => {
    const result = ctx.settings.resetToDefaults();
    ctx.applyKeepAwake();
    return result.ok ? ok(ctx.settings.get()) : fail(result.errorCode);
  });

  handle('theme:get', () => {
    const current = ctx.getTheme ? ctx.getTheme() : ctx.settings.get().appearance?.theme;
    const theme = isTheme(current) ? current : 'dark';
    return ok({ theme });
  });
  handle('theme:set', (value) => {
    if (!isTheme(value)) return fail();
    const result = ctx.settings.set('appearance.theme', value);
    if (!result.ok) return fail(result.errorCode);
    if (ctx.applyTheme) ctx.applyTheme(value);
    if (!result.saved) ctx.emit('banner', { code: 'E-DISK-001' });
    return ok({ theme: value, saved: result.saved });
  });

  // Notifications IPC (spec 09, 14, 15)
  handle('notifications:list', () => {
    if (!ctx.notifications) return ok({ items: [], unreadCount: 0, lastCheckedAt: null, loading: false, configured: false });
    return ok(ctx.notifications.getState());
  });
  handle('notifications:refresh', async () => {
    if (!ctx.notifications) return ok({ items: [], unreadCount: 0, lastCheckedAt: null, loading: false, configured: false });
    return ok(await ctx.notifications.refresh());
  });
  handle('notifications:markRead', (id) => {
    if (!isString(id, 120)) return fail();
    if (!ctx.notifications) return ok({ items: [], unreadCount: 0, lastCheckedAt: null, loading: false, configured: false });
    return ok(ctx.notifications.markRead(id));
  });
  handle('notifications:markAllRead', () => {
    if (!ctx.notifications) return ok({ items: [], unreadCount: 0, lastCheckedAt: null, loading: false, configured: false });
    return ok(ctx.notifications.markAllRead());
  });
  handle('notifications:openUrl', async (id) => {
    if (!isString(id, 120)) return fail();
    if (!ctx.notifications) return fail();
    const safeUrl = ctx.notifications.resolveOpenableUrl(id);
    if (!safeUrl) return fail();
    await ctx.shell.openExternal(safeUrl);
    return ok({ opened: true });
  });

  // Multi-account SessionVault & avatar IPC (spec 11, 14 §7, 16)
  handle('accounts:list', () => {
    if (ctx.accountsBridge) return ok({ accounts: ctx.accountsBridge.list() });
    const legacy = ctx.accounts.list().map((a, idx) => ({
      id: a.id,
      email: a.email || '',
      displayName: a.nickname,
      avatarUrl: null,
      needsReauth: false,
      current: idx === 0,
    }));
    return ok({ accounts: legacy });
  });
  handle('accounts:switch', async (userId) => {
    if (!isString(userId, 120)) return fail();
    if (!ctx.accountsBridge) return fail();
    const res = await ctx.accountsBridge.switchTo(userId);
    if (!res.ok) return { ok: false, errorCode: res.errorCode || 'E-APP-002', reason: res.reason };
    return ok({ accounts: res.accounts });
  });
  handle('accounts:logoutCurrent', async () => {
    if (!ctx.accountsBridge) return fail();
    const res = await ctx.accountsBridge.logoutCurrent();
    if (!res.ok) return { ok: false, errorCode: res.errorCode || 'E-APP-002', reason: res.reason };
    return ok({ accounts: res.accounts });
  });
  handle('accounts:add', async (opts) => {
    if (!ctx.accountsBridge) return fail();
    const method = opts && opts.method === 'builtin' ? 'builtin' : (ctx.settings.get().auth?.defaultMethod || 'loopback');
    const res = await ctx.accountsBridge.add(method);
    if (!res.ok) return { ok: false, errorCode: res.errorCode || 'E-APP-002', reason: res.reason };
    return ok({ accounts: res.accounts });
  });
  handle('profile:chooseAvatar', async () => {
    if (!ctx.accountsBridge) return { ok: false, errorCode: 'E-APP-002', reason: 'No active account.' };
    const res = await ctx.accountsBridge.chooseAvatar();
    if (!res.ok) return { ok: false, errorCode: 'E-APP-002', reason: res.reason };
    return ok(res);
  });

  const formatAccount = (a) => ({ ...a, displayName: a.nickname, initial: a.nickname.charAt(0).toUpperCase() });
  handle('profiles:list', () => ok({ profiles: ctx.accounts.list().map(formatAccount), currentId: null }));
  handle('profiles:create', () => ({ ok: false, errorCode: 'E-APP-002', reason: 'login-required' }));
  handle('profiles:rename', (id, name) => {
    if (!isString(id, 60)) return fail();
    const result = ctx.accounts.renameAccount(id, name);
    return result.ok ? ok(formatAccount(result.data)) : { ok: false, errorCode: result.errorCode, reason: result.reason };
  });
  handle('profiles:remove', async (id) => {
    if (!isString(id, 60)) return fail();
    const acct = ctx.accounts.get(id);
    if (!acct) return fail();
    for (const item of ctx.views.listOpen()) {
      ctx.views.close(item.platformId);
    }
    await ctx.sessions.wipeContainer(acct.containerId);
    const result = ctx.accounts.removeAccount(id);
    return result.ok ? ok({ switchedTo: null }) : { ok: false, errorCode: result.errorCode };
  });
  handle('profiles:select', (id) => {
    if (!isString(id, 60)) return fail();
    return switchTo(id);
  });
  handle('profiles:loginGoogle', async (opts) => {
    const method = opts && opts.method === 'builtin' ? 'builtin' : (ctx.settings.get().auth?.defaultMethod || 'loopback');
    const res = await ctx.signInService.signIn({ method });
    if (res.ok) return ok(formatAccount(res.account));
    return {
      ok: false,
      errorCode: 'E-APP-002',
      errorKey: res.errorKey,
      reason: res.reason,
      offerMethod: res.offerMethod || null,
      existingAccount: res.existingAccount ? formatAccount(res.existingAccount) : null,
    };
  });

  handle('auth:configStatus', () => ok(ctx.supabaseConfig.safeDescribe()));

  handle('auth:getSession', async () => ok(await ctx.signInService.getSession()));

  handle('auth:logout', async () => {
    await ctx.signInService.logout();
    return ok({ authenticated: false, user: null });
  });

  handle('auth:signIn', async (method) => {
    const chosen = method === 'builtin' ? 'builtin' : 'loopback';
    ctx.settings.set('auth.lastMethod', chosen);
    const res = await ctx.signInService.signIn({ method: chosen });
    if (res.ok) return ok({ account: formatAccount(res.account) });
    return {
      ok: false,
      errorCode: 'E-APP-002',
      errorKey: res.errorKey,
      reason: res.reason,
      offerMethod: res.offerMethod || null,
      existingAccount: res.existingAccount ? formatAccount(res.existingAccount) : null,
    };
  });

  handle('auth:cancel', async () => {
    await ctx.signInService.cancelCurrent();
    return ok({});
  });

  handle('platforms:list', () => ok(registry.list()));
  handle('platforms:addUrl', (url, nickname) => {
    if (!isString(url, 2048)) return fail();
    if (nickname !== undefined && nickname !== null && !isString(nickname, 40)) return fail();
    const res = registry.addCustom(url, nickname);
    return res.ok ? ok(res.data) : { ok: false, errorCode: 'E-APP-002', reason: res.reason };
  });
  handle('platforms:openOfficialSite', async (id) => {
    if (!knownPlatform(id)) return fail();
    const { openExternalSafe } = require('./oauth/open-external');
    await openExternalSafe({
      shell: ctx.shell,
      url: registry.get(id).officialSite,
      caller: 'ipc:openOfficialSite',
      mode: 'general',
      logger,
      debug: process.env.DESKHUB_DEBUG_AUTH === '1',
    });
    return ok({});
  });
  handle('platforms:rename', (id, name) => {
    if (!isString(id, 60) || !isString(name, 48)) return fail();
    const res = registry.renameById(id, name);
    return res.ok ? ok(res.data) : fail();
  });
  handle('platforms:remove', (id) => {
    if (!isString(id, 60)) return fail();
    const res = registry.removeById(id);
    if (!res.ok) return fail();
    if (ctx.peekStore) ctx.peekStore.deleteForPlatform(id);
    if (ctx.iconFetcher && res.removed?.startUrl) {
      try { ctx.iconFetcher.deleteForHost(new URL(res.removed.startUrl).hostname); } catch {}
    }
    return ok({ removed: res.removed, isCustom: res.isCustom });
  });
  handle('platforms:restore', (saved) => {
    if (!saved || typeof saved !== 'object' || !isString(saved.id, 60)) return fail();
    const res = registry.restoreEntry(saved);
    return res.ok ? ok(res.data) : fail();
  });

  // Home redesign persistent state (specs 02–07)
  handle('home:getState', () => ok(ctx.homeStore ? ctx.homeStore.get() : null));
  handle('home:setPrefs', (patch) => {
    if (!ctx.homeStore || !patch || typeof patch !== 'object') return fail();
    const next = ctx.homeStore.setPrefs(patch);
    if (patch.showPagePreviews === false && ctx.peekStore) ctx.peekStore.clearAll();
    return ok(next);
  });
  handle('home:addCategory', (name) => {
    if (!ctx.homeStore || !isString(name, 24)) return fail();
    const res = ctx.homeStore.addCategory(name);
    return res.ok ? ok(res) : { ok: false, errorCode: 'E-APP-002', reason: res.reason };
  });
  handle('home:renameCategory', (oldName, newName) => {
    if (!ctx.homeStore || !isString(oldName, 24) || !isString(newName, 24)) return fail();
    const res = ctx.homeStore.renameCategory(oldName, newName);
    return res.ok ? ok(res) : { ok: false, errorCode: 'E-APP-002', reason: res.reason };
  });
  handle('home:moveCategory', (name, delta) => {
    if (!ctx.homeStore || !isString(name, 24) || !Number.isFinite(delta)) return fail();
    const res = ctx.homeStore.moveCategory(name, delta);
    return res.ok ? ok(res) : fail();
  });
  handle('home:deleteCategory', (name) => {
    if (!ctx.homeStore || !isString(name, 24)) return fail();
    const res = ctx.homeStore.deleteCategory(name);
    return res.ok ? ok(res) : fail();
  });
  handle('home:updateMeta', (platformId, patch) => {
    if (!ctx.homeStore || !isString(platformId, 60) || !patch || typeof patch !== 'object') return fail();
    return ok(ctx.homeStore.updatePlatformMeta(platformId, patch));
  });
  handle('home:setOrder', (orderedIds) => {
    if (!ctx.homeStore || !Array.isArray(orderedIds) || orderedIds.length > 200) return fail();
    return ok(ctx.homeStore.setPlatformOrder(orderedIds));
  });
  handle('home:setHidden', (platformId, hidden) => {
    if (!ctx.homeStore || !isString(platformId, 60) || !isBoolean(hidden)) return fail();
    return ok(ctx.homeStore.setHidden(platformId, hidden));
  });
  handle('home:saveLayout', (payload) => {
    if (!ctx.homeStore || !payload || typeof payload !== 'object') return fail();
    const res = ctx.homeStore.saveLayout(payload);
    return res.ok ? ok(res) : fail();
  });
  handle('home:renameLayout', (id, name) => {
    if (!ctx.homeStore || !isString(id, 40) || !isString(name, 40)) return fail();
    const res = ctx.homeStore.renameLayout(id, name);
    return res.ok ? ok(res) : fail();
  });
  handle('home:deleteLayout', (id) => {
    if (!ctx.homeStore || !isString(id, 40)) return fail();
    const res = ctx.homeStore.deleteLayout(id);
    return res.ok ? ok(res) : fail();
  });
  handle('home:pushRewind', (payload) => {
    if (!ctx.homeStore || !payload || typeof payload !== 'object') return fail();
    return ok(ctx.homeStore.pushRewindSnapshot(payload));
  });
  handle('home:setAskPair', (pair) => {
    if (!ctx.homeStore || !Array.isArray(pair)) return fail();
    return ok(ctx.homeStore.setAskPair(pair));
  });
  handle('home:readClipboardUrl', () => {
    const raw = String(ctx.clipboard.readText() || '').trim();
    if (!raw || raw.length > 2048 || /\s/.test(raw)) return ok({ url: null });
    if (/^(file|javascript|data|mailto):/i.test(raw)) return ok({ url: null });
    const candidate = /^https?:\/\//i.test(raw) ? raw : (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(raw) ? `https://${raw}` : '');
    if (!candidate) return ok({ url: null });
    try {
      const u = new URL(candidate);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return ok({ url: null });
      const host = u.hostname.toLowerCase();
      if (!host.includes('.') || host === 'localhost' || /^127\.|^10\.|^192\.168\./.test(host)) return ok({ url: null });
      return ok({ url: u.toString(), host: host.replace(/^www\./, '') });
    } catch {
      return ok({ url: null });
    }
  });
  handle('icons:listCached', () => ok(ctx.iconFetcher ? ctx.iconFetcher.listCached() : {}));
  handle('icons:fetchForUrl', async (rawUrl) => {
    if (!isString(rawUrl, 2048) || !ctx.iconFetcher) return ok({ dataUrl: null });
    const dataUrl = await ctx.iconFetcher.fetchIconForUrl(rawUrl);
    return ok({ dataUrl });
  });
  handle('peek:get', (platformId, accountId) => {
    if (!isString(platformId, 60) || !isString(accountId, 80) || !ctx.peekStore) return ok(null);
    return ok(ctx.peekStore.get(platformId, accountId));
  });
  handle('peek:clearAll', () => {
    if (ctx.peekStore) ctx.peekStore.clearAll();
    return ok({});
  });

  handle('rail:syncState', (payload) => {
    if (!payload || typeof payload !== 'object') return fail();
    if (ctx.syncRailOverlay) ctx.syncRailOverlay(payload);
    return ok({});
  });

  // rail:setOpen and rail:command accept only the trusted railOverlayView sender (never websites).
  for (const ch of ['rail:setOpen', 'rail:command']) {
    registered.add(ch);
    ipcMain.handle(ch, async (event, arg) => {
      const railWc = ctx.railContents ? ctx.railContents() : null;
      if (!railWc || event.sender !== railWc) {
        logger.warn('ipc.refused', { channel: ch }, 'unknown rail caller');
        return fail();
      }
      if (ch === 'rail:setOpen' && ctx.setRailOverlayOpen) ctx.setRailOverlayOpen(Boolean(arg));
      if (ch === 'rail:command' && arg && typeof arg === 'object') ctx.emit('railCommand', arg);
      return ok({});
    });
  }

  handle('views:open', (id, profileId) => {
    if (!knownPlatform(id)) return fail();
    if (profileId !== undefined && profileId !== null) {
      const lookedUp = isString(profileId, 60) ? ctx.accounts.get(profileId) : null;
      if (process.env.DESKHUB_TRACE === '1') {
        console.log('[DESKHUB_TRACE][b:registry_lookup]', JSON.stringify({
          platformId: id,
          passedAccountId: profileId,
          found: Boolean(lookedUp),
          email: lookedUp?.email || null,
          containerId: lookedUp?.containerId || null,
        }));
      }
      if (!lookedUp) {
        logger.warn('views.open', { platform: id, reason: 'unknown-account' }, 'rejected unknown account');
        return { ok: false, errorCode: 'E-APP-002', reason: 'unknown-account' };
      }
    } else if (process.env.DESKHUB_TRACE === '1') {
      console.log('[DESKHUB_TRACE][b:registry_lookup]', JSON.stringify({ platformId: id, passedAccountId: profileId ?? null, found: false, containerId: null }));
    }
    lastPlatformId = id;
    return ctx.views.open(id, profileId);
  });
  handle('views:show', (id) => {
    if (!knownPlatform(id)) return fail();
    lastPlatformId = id;
    return ctx.views.show(id);
  });
  handle('views:close', (id) => (knownPlatform(id) ? ctx.views.close(id) : fail()));
  handle('views:sleep', (id) => (knownPlatform(id) ? ctx.views.sleep(id) : fail()));
  handle('views:wake', (id) => (knownPlatform(id) ? ctx.views.wake(id) : fail()));
  handle('views:reload', (id) => (knownPlatform(id) ? ctx.views.reload(id) : fail()));
  handle('views:captureTab', async (id) => {
    if (!knownPlatform(id)) return fail();
    const res = await ctx.views.captureTab(id);
    if (!res.ok) return { ok: false, errorCode: 'E-APP-002', reason: res.reason, platformName: res.platformName };
    const saved = ctx.library.addCapture(res.data);
    return ok(saved);
  });
  handle('views:setBounds', (rect) => {
    const valid = rect && ['x', 'y', 'width', 'height'].every((key) => Number.isFinite(rect[key]) && rect[key] >= 0 && rect[key] <= 20000);
    if (!valid) return fail();
    ctx.views.setBounds(rect);
    return ok({});
  });
  handle('views:setLayout', (panes) => {
    if (!Array.isArray(panes) || panes.length > 8) return fail();
    const valid = panes.every((p) => p && (p.platformId === null || knownPlatform(p.platformId)) && p.rect && ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(p.rect[k]) && p.rect[k] >= 0 && p.rect[k] <= 20000));
    if (!valid) return fail();
    ctx.views.setLayout(panes);
    return ok({});
  });
  handle('views:zoom', (id, direction) => {
    if (!knownPlatform(id) || !['in', 'out', 'reset'].includes(direction)) return fail();
    return ctx.views.zoom(id, direction);
  });
  handle('views:listOpen', () => ok(ctx.views.listOpen()));
  handle('views:openInBrowser', (id) => (knownPlatform(id) ? ctx.views.openInBrowser(id) : fail()));
  handle('views:loadAuthUrl', (id, url) => (knownPlatform(id) && isString(url, 2048) ? ctx.views.loadAuthUrl(id, url) : fail()));
  handle('views:hideAll', () => {
    ctx.views.showNothing();
    return ok({});
  });

  handle('data:clearLogins', async () => {
    ctx.views.closeAll();
    await ctx.sessions.wipeAllGuests();
    return ok({ profileName: 'Guest' });
  });
  handle('data:clearEverything', (confirmText) => {
    if (!isString(confirmText, 20)) return fail();
    const result = requestClearEverything(ctx.root, confirmText);
    if (!result.ok) return fail(result.errorCode);
    logger.warn('data.clear-everything', {}, 'restarting as new');
    ctx.restartAsNew();
    return ok({});
  });
  handle('overlay:setOverlayActive', (active) => {
    if (!isBoolean(active)) return fail();
    ctx.views.setSuppressed(active);
    return ok({});
  });

  handle('library:list', () => ok(ctx.library.list()));
  handle('library:read', (id) => {
    if (!isString(id, 40)) return fail();
    const found = ctx.library.readItem(id);
    if (!found) return fail();
    const dataUrl = found.row.detectedType === 'image' ? `data:${found.row.mimeType};base64,${found.buffer.toString('base64')}` : null;
    return ok({ row: found.row, text: found.text, dataUrl, filePath: found.filePath });
  });
  handle('library:addText', (payload) => {
    if (!payload || !isString(payload.platformId, 40) || !isString(payload.markdown, 500000)) return fail();
    const row = ctx.library.addCapture({
      accountId: payload.accountId || null,
      platformId: payload.platformId,
      title: payload.title || 'Capture',
      sourceUrl: payload.sourceUrl || '',
      markdown: payload.markdown,
    });
    return ok(row);
  });
  handle('library:saveEditedImage', (payload) => {
    if (!payload || !isString(payload.dataUrl, 20000000)) return fail();
    const base64 = payload.dataUrl.split(',')[1] || '';
    const buffer = Buffer.from(base64, 'base64');
    const row = ctx.library.addDownload({
      accountId: payload.accountId || null,
      platformId: payload.platformId || 'editor',
      originalName: `${payload.name || 'image'} (edited).png`,
      buffer,
      mimeType: 'image/png',
    });
    return ok(row);
  });
  handle('library:rename', (id, name) => {
    if (!isString(id, 40) || !isString(name, 80)) return fail();
    const row = ctx.library.rename(id, name);
    return row ? ok(row) : fail();
  });
  handle('library:remove', (id) => {
    if (!isString(id, 40)) return fail();
    return ctx.library.remove(id) ? ok({}) : fail();
  });
  handle('library:copy', (id) => {
    if (!isString(id, 40)) return fail();
    const found = ctx.library.readItem(id);
    if (!found) return fail();
    if (found.text !== null) ctx.clipboard.writeText(found.text);
    else if (found.row.detectedType === 'image') {
      const { nativeImage } = require('electron');
      ctx.clipboard.writeImage(nativeImage.createFromBuffer(found.buffer));
    } else {
      ctx.clipboard.writeText(found.filePath);
    }
    return ok({});
  });
  handle('library:downloadFormats', async (id, baseName, formats) => {
    if (!isString(id, 40) || !Array.isArray(formats) || formats.length === 0) return fail();
    const found = ctx.library.readItem(id);
    if (!found) return fail();
    const { dialog, nativeImage } = require('electron');
    const fs = require('fs');
    const path = require('path');
    const picked = await dialog.showOpenDialog(ctx.getWindow(), { properties: ['openDirectory', 'createDirectory'], title: 'Choose folder to save' });
    if (picked.canceled || !picked.filePaths[0]) return ok({ canceled: true });
    const dir = picked.filePaths[0];
    const cleanBase = String(baseName || found.row.displayName).replace(/[^a-zA-Z0-9 ._-]/g, '_');
    const saved = [];
    for (const fmt of formats) {
      const target = path.join(dir, `${cleanBase}.${fmt}`);
      if (found.text !== null) {
        if (fmt === 'md' || fmt === 'txt') fs.writeFileSync(target, found.text, 'utf8');
        else if (fmt === 'json') fs.writeFileSync(target, JSON.stringify({ title: cleanBase, content: found.text }, null, 2), 'utf8');
        else if (fmt === 'html') fs.writeFileSync(target, `<!doctype html><html><body><pre>${found.text.replace(/</g, '&lt;')}</pre></body></html>`, 'utf8');
        else if (fmt === 'pdf') {
          const { BrowserWindow } = require('electron');
          const pdfWin = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
          await pdfWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><html><body style="font-family:sans-serif;padding:32px;white-space:pre-wrap">${found.text.replace(/</g, '&lt;')}</body></html>`)}`);
          const pdfBuf = await pdfWin.webContents.printToPDF({});
          fs.writeFileSync(target, pdfBuf);
          pdfWin.destroy();
        }
      } else if (found.row.detectedType === 'image') {
        const img = nativeImage.createFromBuffer(found.buffer);
        if (fmt === 'png') fs.writeFileSync(target, img.toPNG());
        else if (fmt === 'jpg') fs.writeFileSync(target, img.toJPEG(92));
        else fs.writeFileSync(target, found.buffer);
      } else {
        fs.writeFileSync(target, found.buffer);
      }
      saved.push(target);
    }
    return ok({ saved });
  });
  handle('library:print', () => {
    const win = ctx.getWindow();
    if (win) win.webContents.print();
    return ok({});
  });
  handle('library:trimVideo', async (payload) => {
    if (!payload || !isString(payload.itemId, 40) || !isString(payload.jobId, 40)) return fail();
    const found = ctx.library.readItem(payload.itemId);
    if (!found) return fail();
    const fs = require('fs');
    const path = require('path');
    const ext = ['mp4', 'webm', 'gif'].includes(payload.format) ? payload.format : 'mp4';
    const outPath = path.join(ctx.library.filesDir, `vid_${Date.now()}.${ext}`);
    const res = await ctx.ffmpeg.runJob({
      jobId: payload.jobId,
      inputPath: found.filePath,
      outputPath: outPath,
      startSec: Number(payload.startSec) || 0,
      endSec: Number(payload.endSec) || 0,
      rotateDeg: Number(payload.rotateDeg) || 0,
      mute: Boolean(payload.mute),
      format: ext,
    });
    if (!res.ok) return { ok: false, reason: res.reason };
    const buf = fs.readFileSync(outPath);
    try { fs.rmSync(outPath, { force: true }); } catch (_) {}
    const row = ctx.library.addDownload({
      accountId: found.row.accountId,
      platformId: found.row.platformId,
      originalName: `${found.row.displayName} (edited).${ext}`,
      buffer: buf,
      mimeType: ext === 'gif' ? 'image/gif' : `video/${ext}`,
    });
    return ok(row);
  });
  handle('library:cancelVideo', (jobId) => {
    if (!isString(jobId, 40)) return fail();
    return ok({ canceled: ctx.ffmpeg.cancelJob(jobId) });
  });

  if (ctx.aiBridge && typeof ctx.aiBridge.registerHandlers === 'function') {
    ctx.aiBridge.registerHandlers({ handle, ok, fail });
  }

  handle('aiBrowser:setBounds', (rect) => {
    const valid = rect && ['x', 'y', 'width', 'height'].every((key) => Number.isFinite(rect[key]) && rect[key] >= 0 && rect[key] <= 20000);
    if (!valid) return fail();
    if (ctx.aiBrowser) ctx.aiBrowser.setBounds(rect);
    return ok({});
  });
  handle('aiBrowser:hide', () => {
    if (ctx.aiBrowser) ctx.aiBrowser.hide();
    return ok({});
  });
  handle('aiBrowser:stop', async () => {
    if (ctx.aiBrowser) await ctx.aiBrowser.stop();
    return ok({ stopped: true });
  });

  const missing = CHANNELS.filter((channel) => !registered.has(channel));
  if (missing.length > 0) throw new Error(`Bridge channels without a handler: ${missing.join(', ')}`);
  return { switchTo, getLastPlatformId: () => lastPlatformId };
}

module.exports = { registerIpcHandlers };
