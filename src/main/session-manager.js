// Isolated Chromium session containers (04.2.1.4, 08.2).
// One persistent container per account (<root>\containers\<containerId>\),
// plus ephemeral guest containers wiped when closed or at exit.

const fs = require('fs');
const path = require('path');

function createSessionManager({ electronSession, containersDir, logger, allowMicrophone, onDownload, fsImpl = fs }) {
  const opened = new Map();
  const guestContainers = new Set();

  function attachDownloadInterceptor(containerSession, containerId) {
    if (!onDownload) return;
    containerSession.on('will-download', (event, item, webContents) => {
      const originalName = item.getFilename();
      const mimeType = item.getMimeType();
      const totalBytes = item.getTotalBytes();
      const tmpDir = path.join(containersDir, '_tmp');
      fsImpl.mkdirSync(tmpDir, { recursive: true });
      const tmpPath = path.join(tmpDir, `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
      item.setSavePath(tmpPath);
      item.once('done', (_e, state) => {
        if (state === 'completed' && fsImpl.existsSync(tmpPath)) {
          try {
            const buffer = fsImpl.readFileSync(tmpPath);
            onDownload({ containerId, url: webContents ? webContents.getURL() : '', originalName, mimeType, totalBytes, buffer });
          } catch (_) {}
        }
        try { fsImpl.rmSync(tmpPath, { force: true }); } catch (_) {}
      });
    });
  }

  function applyPermissionPolicy(profileSession) {
    const isMicrophoneOnly = (permission, details) => {
      if (permission !== 'media') return false;
      const types = (details && details.mediaTypes) || [];
      return types.length > 0 && types.every((type) => type === 'audio');
    };
    profileSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
      const allowed = allowMicrophone() && isMicrophoneOnly(permission, details);
      logger.info('permission.request', { permission, decision: allowed ? 'allow' : 'deny' }, 'handled');
      callback(allowed);
    });
    profileSession.setPermissionCheckHandler((webContents, permission, origin, details) => allowMicrophone() && isMicrophoneOnly(permission, details));
  }

  function sessionForContainer(containerId, isGuest = false) {
    if (process.env.DESKHUB_TRACE === '1') {
      console.log('[DESKHUB_TRACE][d:sessionForContainer]', JSON.stringify({ containerId, isGuest, folder: path.join(containersDir, containerId) }));
    }
    if (opened.has(containerId)) return opened.get(containerId);
    const folder = path.join(containersDir, containerId);
    fsImpl.mkdirSync(folder, { recursive: true });
    const containerSession = electronSession.fromPath(folder);
    applyPermissionPolicy(containerSession);
    attachDownloadInterceptor(containerSession, containerId);
    opened.set(containerId, containerSession);
    if (isGuest) guestContainers.add(containerId);
    return containerSession;
  }

  async function wipeContainer(containerId) {
    if (opened.has(containerId)) {
      const containerSession = opened.get(containerId);
      try {
        await containerSession.clearStorageData();
        await containerSession.clearCache();
        await containerSession.clearAuthCache();
      } catch (_) {}
      opened.delete(containerId);
    }
    guestContainers.delete(containerId);
    const folder = path.join(containersDir, containerId);
    try {
      fsImpl.rmSync(folder, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    } catch (error) {
      logger.warn('session.wipe', { containerId, reason: error.code || 'unknown' }, 'some files left');
    }
  }

  async function wipeAllGuests() {
    for (const id of [...guestContainers]) {
      await wipeContainer(id);
    }
  }

  return {
    sessionForContainer,
    wipeContainer,
    wipeAllGuests,
    isGuest: (containerId) => guestContainers.has(containerId),
  };
}

module.exports = { createSessionManager };
