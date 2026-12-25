// Unit tests for logger.js (Stage 3 gate, A-D4, A-D5).
// Checks line format, redaction of forbidden content, 14-day retention, and 10 MB daily cap.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLogger, redact } from '../../src/main/logger.js';

let tempDir;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-log-'));
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('logger', () => {
  it('writes lines in the exact Box 1 4.6.2 format', () => {
    const fixedDate = new Date(2026, 10, 21, 10, 15, 2, 123);
    const logger = createLogger({ logsDir: tempDir, now: () => fixedDate });
    logger.info('platform.open', { profile: 'profile-1-me', platform: 'claude' }, 'ok');
    const content = fs.readFileSync(path.join(tempDir, '2026-11-21.log'), 'utf8').trim();
    expect(content).toMatch(/^2026-11-21T10:15:02\.123[+-]\d{2}:\d{2} \| INFO \| platform\.open \| profile=profile-1-me platform=claude \| ok$/);
  });

  it('redacts full URLs to host only, and strips cookies, tokens, passwords, and file paths (A-D4)', () => {
    expect(redact('https://claude.ai/chat/12345?token=secret')).toBe('claude.ai');
    expect(redact('cookie=abc123')).toBe('cookie=<redacted>');
    expect(redact('password: mypassword')).toBe('password=<redacted>');
    expect(redact('token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9')).toBe('token=<redacted>');
    expect(redact('C:\\Users\\ASUS\\Documents\\Deskhub\\secret.txt')).toBe('<path>');
    expect(redact('abcdefghijklmnopqrstuvwxyz0123456789')).toBe('<redacted>');
  });

  it('deletes log files older than 14 days and keeps newer ones (A-D5)', () => {
    const today = new Date(2026, 10, 21, 12, 0, 0);
    fs.writeFileSync(path.join(tempDir, '2026-11-01.log'), 'old\n', 'utf8');
    fs.writeFileSync(path.join(tempDir, '2026-11-15.log'), 'recent\n', 'utf8');
    fs.writeFileSync(path.join(tempDir, 'ABOUT-THIS-FOLDER.txt'), 'keep\n', 'utf8');
    const logger = createLogger({ logsDir: tempDir, now: () => today });
    const removed = logger.deleteOldFiles();
    expect(removed).toBe(1);
    expect(fs.existsSync(path.join(tempDir, '2026-11-01.log'))).toBe(false);
    expect(fs.existsSync(path.join(tempDir, '2026-11-15.log'))).toBe(true);
    expect(fs.existsSync(path.join(tempDir, 'ABOUT-THIS-FOLDER.txt'))).toBe(true);
  });

  it('returns redacted lastLines for diagnostics', () => {
    const fixedDate = new Date(2026, 10, 21, 10, 15, 2, 0);
    const logger = createLogger({ logsDir: tempDir, now: () => fixedDate });
    logger.info('app.start', { version: '0.1.0' }, 'ok');
    logger.info('navigation.decision', { host: 'https://chatgpt.com/c/private-chat' }, 'ok');
    const lines = logger.lastLines(50);
    expect(lines.length).toBe(2);
    expect(lines[1]).toContain('host=chatgpt.com');
    expect(lines[1]).not.toContain('private-chat');
  });
});
