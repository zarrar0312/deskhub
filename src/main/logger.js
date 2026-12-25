// Writes the runtime log (Box 1 4.6): one file per day, one event per line, redacted.
// It never logs page content, cookies, tokens, passwords, full URLs or file paths.

const fs = require('fs');
const path = require('path');
const { LIMITS } = require('../shared/constants');

const LEVELS = { DEBUG: 10, INFO: 20, WARN: 30, ERROR: 40 };

function pad(value, width = 2) {
  return String(value).padStart(width, '0');
}

function dateStamp(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function isoLocal(date) {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const absolute = Math.abs(offsetMinutes);
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
  return `${dateStamp(date)}T${time}${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`;
}

// Keeps only the host of any web address; removes file paths, secrets and long tokens.
function redact(text) {
  return String(text)
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/(?:[^\s/@]*@)?([^\s/?#:]+)(?::\d+)?[^\s|]*/gi, '$1')
    .replace(/\b(cookie|set-cookie|token|password|passwd|secret|authorization|bearer|session|key)\s*[=:]\s*\S+/gi, '$1=<redacted>')
    .replace(/[A-Za-z]:\\[^\s|]*/g, '<path>')
    .replace(/\\\\[^\s|]+/g, '<path>')
    .replace(/[A-Za-z0-9_-]{32,}/g, '<redacted>');
}

function formatPairs(fields) {
  return Object.entries(fields || {})
    .map(([key, value]) => `${key}=${redact(String(value)).replace(/[\s|]+/g, '_')}`)
    .join(' ');
}

function createLogger({ logsDir, fsImpl = fs, now = () => new Date(), minimumLevel = 'INFO' }) {
  let todayStamp = null;
  let bytesToday = 0;
  let capReached = false;
  let retryAfter = 0;

  function startNewDayIfNeeded(date) {
    const stamp = dateStamp(date);
    if (stamp === todayStamp) return;
    todayStamp = stamp;
    capReached = false;
    try {
      bytesToday = fsImpl.statSync(path.join(logsDir, `${stamp}.log`)).size;
    } catch (error) {
      bytesToday = 0;
    }
  }

  function write(level, event, fields, outcome) {
    if (LEVELS[level] < LEVELS[minimumLevel]) return;
    const date = now();
    if (date.getTime() < retryAfter) return;
    startNewDayIfNeeded(date);
    if (capReached && LEVELS[level] < LEVELS.WARN) return;
    const line = `${isoLocal(date)} | ${level} | ${event} | ${formatPairs(fields)} | ${redact(outcome)}\n`;
    try {
      fsImpl.mkdirSync(logsDir, { recursive: true });
      const file = path.join(logsDir, `${todayStamp}.log`);
      if (!capReached && bytesToday + line.length > LIMITS.logDailyCapBytes) {
        capReached = true;
        const warning = `${isoLocal(date)} | WARN | log.cap | limit=10MB | stopped logging debug and info for today\n`;
        fsImpl.appendFileSync(file, warning);
        return;
      }
      fsImpl.appendFileSync(file, line);
      bytesToday += line.length;
    } catch (error) {
      // Logging must never disturb the app. Try again after one minute (Box 1 4.6.7).
      retryAfter = date.getTime() + 60 * 1000;
    }
  }

  function deleteOldFiles() {
    const cutoff = now().getTime() - LIMITS.logRetentionDays * 24 * 60 * 60 * 1000;
    let removed = 0;
    let names = [];
    try {
      names = fsImpl.readdirSync(logsDir);
    } catch (error) {
      return 0;
    }
    for (const name of names) {
      const match = /^(\d{4})-(\d{2})-(\d{2})\.log$/.exec(name);
      if (!match) continue;
      const fileDate = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 59);
      if (fileDate.getTime() < cutoff) {
        try {
          fsImpl.rmSync(path.join(logsDir, name), { force: true });
          removed += 1;
        } catch (error) {
          retryAfter = 0;
        }
      }
    }
    return removed;
  }

  function lastLines(count) {
    try {
      const file = path.join(logsDir, `${dateStamp(now())}.log`);
      const lines = fsImpl.readFileSync(file, 'utf8').split('\n').filter(Boolean);
      return lines.slice(-count).map(redact);
    } catch (error) {
      return [];
    }
  }

  return {
    debug: (event, fields, outcome = 'ok') => write('DEBUG', event, fields, outcome),
    info: (event, fields, outcome = 'ok') => write('INFO', event, fields, outcome),
    warn: (event, fields, outcome = 'ok') => write('WARN', event, fields, outcome),
    error: (event, fields, outcome = 'failed') => write('ERROR', event, fields, outcome),
    deleteOldFiles,
    lastLines,
  };
}

module.exports = { createLogger, redact, isoLocal, dateStamp };
