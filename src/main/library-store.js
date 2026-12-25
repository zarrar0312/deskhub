// Local Library store for Captures & Downloads (content-carrier.md, downloads.md).
// Stores metadata in <root>\library\library.json and files in <root>\library\files\.
// Detects file types by magic bytes; never executes downloaded files.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { readJson, writeJsonAtomic } = require('./json-store');

function detectTypeFromBuffer(buf, ext = '') {
  if (!buf || buf.length < 4) return 'text';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image';
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return 'image';
  if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return 'image';
  if (buf.slice(0, 4).toString('ascii') === '%PDF') return 'document';
  if (buf.slice(4, 8).toString('ascii') === 'ftyp' || (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3)) return 'video';
  const cleanExt = ext.toLowerCase();
  if (['.json', '.csv'].includes(cleanExt)) return 'data';
  if (['.md', '.txt', '.html', '.js', '.py', '.ts'].includes(cleanExt)) return 'text';
  // Heuristic: printable UTF-8 text
  const sample = buf.slice(0, 512);
  let binaryBytes = 0;
  for (let i = 0; i < sample.length; i += 1) {
    if (sample[i] === 0) binaryBytes += 1;
  }
  return binaryBytes === 0 ? 'text' : 'other';
}

function sanitizeFileName(name) {
  return String(name || 'item').replace(/[^a-zA-Z0-9 ._-]/g, '_').slice(0, 80).trim() || 'item';
}

function createLibraryStore({ root, logger, fsImpl = fs, now = () => new Date() }) {
  const libDir = path.join(root, 'library');
  const filesDir = path.join(libDir, 'files');
  const indexFile = path.join(libDir, 'library.json');
  let items = [];

  const save = () => {
    fsImpl.mkdirSync(filesDir, { recursive: true });
    writeJsonAtomic(indexFile, { schemaVersion: 1, items }, fsImpl);
  };

  function load() {
    fsImpl.mkdirSync(filesDir, { recursive: true });
    const res = readJson(indexFile, fsImpl);
    if (res.ok && Array.isArray(res.data.items)) {
      items = res.data.items;
    } else {
      items = [];
      save();
    }
    return items.length;
  }

  function addCapture({ accountId = null, platformId, title, sourceUrl = '', markdown }) {
    const stamp = now();
    const dateStr = stamp.toISOString().slice(0, 10);
    const displayName = sanitizeFileName(`${platformId} - ${title || 'Chat'} - ${dateStr}`);
    const id = `cap_${crypto.randomBytes(6).toString('hex')}`;
    const fileName = `${id}.md`;
    const filePath = path.join(filesDir, fileName);
    const content = String(markdown || '');
    fsImpl.mkdirSync(filesDir, { recursive: true });
    fsImpl.writeFileSync(filePath, content, 'utf8');
    const row = {
      id,
      kind: 'capture',
      accountId: accountId || null,
      platformId,
      displayName,
      sourceUrl,
      detectedType: 'text',
      mimeType: 'text/markdown',
      sizeBytes: Buffer.byteLength(content, 'utf8'),
      sha256: crypto.createHash('sha256').update(content).digest('hex'),
      fileName,
      createdAt: stamp.toISOString(),
    };
    items.unshift(row);
    save();
    logger.info('library.capture', { id, platform: platformId }, 'saved');
    return row;
  }

  function addDownload({ accountId = null, platformId, originalName, buffer, mimeType = '' }) {
    const stamp = now();
    const ext = path.extname(originalName || '') || '';
    const detectedType = detectTypeFromBuffer(buffer, ext);
    const id = `dl_${crypto.randomBytes(6).toString('hex')}`;
    const safeExt = ext.replace(/[^a-zA-Z0-9.]/g, '').slice(0, 10);
    const fileName = `${id}${safeExt}`;
    const filePath = path.join(filesDir, fileName);
    fsImpl.mkdirSync(filesDir, { recursive: true });
    fsImpl.writeFileSync(filePath, buffer);
    const row = {
      id,
      kind: 'download',
      accountId: accountId || null,
      platformId: platformId || 'unknown',
      displayName: sanitizeFileName(path.basename(originalName || 'download', ext)),
      originalName: sanitizeFileName(originalName || 'download'),
      detectedType,
      mimeType: mimeType || 'application/octet-stream',
      sizeBytes: buffer.length,
      sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
      fileName,
      createdAt: stamp.toISOString(),
    };
    items.unshift(row);
    save();
    logger.info('library.download', { id, detectedType }, 'saved');
    return row;
  }

  function readItem(id) {
    const row = items.find((i) => i.id === id);
    if (!row) return null;
    const filePath = path.join(filesDir, row.fileName);
    if (!fsImpl.existsSync(filePath)) return null;
    const buffer = fsImpl.readFileSync(filePath);
    return { row, filePath, buffer, text: row.detectedType === 'text' || row.detectedType === 'data' ? buffer.toString('utf8') : null };
  }

  function rename(id, displayName) {
    const row = items.find((i) => i.id === id);
    if (!row) return null;
    row.displayName = sanitizeFileName(displayName);
    save();
    return { ...row };
  }

  function remove(id) {
    const row = items.find((i) => i.id === id);
    if (!row) return false;
    try {
      fsImpl.rmSync(path.join(filesDir, row.fileName), { force: true });
    } catch (_) {}
    items = items.filter((i) => i.id !== id);
    save();
    return true;
  }

  return {
    load,
    list: () => items.map((i) => ({ ...i })),
    addCapture,
    addDownload,
    readItem,
    rename,
    remove,
    filesDir,
  };
}

module.exports = { createLibraryStore, detectTypeFromBuffer, sanitizeFileName };
