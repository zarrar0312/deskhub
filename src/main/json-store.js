// Reads and writes JSON files safely. Every write is atomic: a temporary file in
// the same folder is written first, then it replaces the target (Box 1 4.7.4).
// It does not know what the files mean; schemas live in the stores.

const fs = require('fs');
const path = require('path');

function readJson(filePath, fsImpl = fs) {
  let text;
  try {
    text = fsImpl.readFileSync(filePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return { ok: false, reason: 'missing' };
    return { ok: false, reason: 'unreadable', error };
  }
  try {
    const data = JSON.parse(text.replace(/^\uFEFF/, ''));
    return { ok: true, data };
  } catch (error) {
    return { ok: false, reason: 'invalid-json', error };
  }
}

// Throws on failure (disk full, no permission). The caller turns that into E-DISK-001.
function writeJsonAtomic(filePath, data, fsImpl = fs) {
  const temporaryPath = `${filePath}.tmp-${process.pid}`;
  const text = `${JSON.stringify(data, null, 2)}\n`;
  try {
    fsImpl.writeFileSync(temporaryPath, text, 'utf8');
    fsImpl.renameSync(temporaryPath, filePath);
  } catch (error) {
    try {
      fsImpl.rmSync(temporaryPath, { force: true });
    } catch (cleanupError) {
      // The temporary file may not exist; the target file is untouched either way.
    }
    throw error;
  }
}

// Used before every repair or migration (R-DATA-07). Name: <base>-before-repair-YYYY-MM-DD-HHMM.json
function backupFile(filePath, backupsDir, label, now = new Date(), fsImpl = fs) {
  fsImpl.mkdirSync(backupsDir, { recursive: true });
  const pad = (value) => String(value).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  const base = path.basename(filePath, '.json');
  const target = path.join(backupsDir, `${base}-${label}-${stamp}.json`);
  fsImpl.copyFileSync(filePath, target);
  return target;
}

module.exports = { readJson, writeJsonAtomic, backupFile };
