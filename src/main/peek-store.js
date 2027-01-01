// Privacy-respecting Peek preview store (spec 05-smart-moves.md §10).
// Saves 592x328 JPEG (quality 70) in userData/peek/<platformId>__<accountId>.jpg.
// Never captures Guest sessions. Deletes folder when "Show page previews" is turned off.

const fs = require('fs');
const path = require('path');

const TARGET_W = 592;
const TARGET_H = 328;
const JPEG_QUALITY = 70;

function safePart(v) {
  return String(v || '').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function createPeekStore({ userDataDir, logger, fsImpl = fs }) {
  const peekDir = path.join(userDataDir, 'peek');

  function fileFor(platformId, accountId) {
    if (!platformId || !accountId) return null;
    return path.join(peekDir, `${safePart(platformId)}__${safePart(accountId)}.jpg`);
  }

  async function capture({ webContents, platformId, accountId, enabled = true }) {
    if (!enabled || !platformId || !accountId || accountId === 'guest') return false;
    if (!webContents || webContents.isDestroyed()) return false;
    const outPath = fileFor(platformId, accountId);
    if (!outPath) return false;
    try {
      const img = await webContents.capturePage();
      if (!img || img.isEmpty()) return false;
      const { width, height } = img.getSize();
      if (!width || !height) return false;
      // Cover crop from the top to exact 592:328 ratio.
      const targetRatio = TARGET_W / TARGET_H;
      const srcRatio = width / height;
      let cropRect = { x: 0, y: 0, width, height };
      if (srcRatio > targetRatio) {
        const cropW = Math.round(height * targetRatio);
        cropRect = { x: Math.floor((width - cropW) / 2), y: 0, width: cropW, height };
      } else {
        const cropH = Math.round(width / targetRatio);
        cropRect = { x: 0, y: 0, width, height: Math.min(height, cropH) };
      }
      const cropped = img.crop(cropRect);
      const resized = cropped.resize({ width: TARGET_W, height: TARGET_H, quality: 'good' });
      const jpeg = resized.toJPEG(JPEG_QUALITY);
      fsImpl.mkdirSync(peekDir, { recursive: true });
      fsImpl.writeFileSync(outPath, jpeg);
      return true;
    } catch (err) {
      if (logger) logger.warn('peek.capture', { reason: err.message }, 'failed');
      return false;
    }
  }

  function get(platformId, accountId) {
    if (!platformId || !accountId || accountId === 'guest') return null;
    const file = fileFor(platformId, accountId);
    if (!file) return null;
    try {
      if (!fsImpl.existsSync(file)) return null;
      const stat = fsImpl.statSync(file);
      const buf = fsImpl.readFileSync(file);
      return {
        dataUrl: `data:image/jpeg;base64,${buf.toString('base64')}`,
        capturedAt: stat.mtime.toISOString(),
      };
    } catch {
      return null;
    }
  }

  function deleteForPlatform(platformId) {
    if (!platformId) return;
    const prefix = `${safePart(platformId)}__`;
    try {
      if (!fsImpl.existsSync(peekDir)) return;
      for (const f of fsImpl.readdirSync(peekDir)) {
        if (f.startsWith(prefix)) fsImpl.rmSync(path.join(peekDir, f), { force: true });
      }
    } catch {}
  }

  function deleteForAccount(accountId) {
    if (!accountId) return;
    const suffix = `__${safePart(accountId)}.jpg`;
    try {
      if (!fsImpl.existsSync(peekDir)) return;
      for (const f of fsImpl.readdirSync(peekDir)) {
        if (f.endsWith(suffix)) fsImpl.rmSync(path.join(peekDir, f), { force: true });
      }
    } catch {}
  }

  function clearAll() {
    try {
      if (fsImpl.existsSync(peekDir)) fsImpl.rmSync(peekDir, { recursive: true, force: true });
    } catch {}
  }

  return {
    capture,
    get,
    deleteForPlatform,
    deleteForAccount,
    clearAll,
    peekDir,
  };
}

module.exports = { createPeekStore, TARGET_W, TARGET_H, JPEG_QUALITY };
