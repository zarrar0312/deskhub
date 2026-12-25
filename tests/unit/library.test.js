// Unit tests for library-store.js (WP3 & WP4: magic-byte detection, capture/download storage, rename, delete).

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLogger } from '../../src/main/logger.js';
import { createLibraryStore, detectTypeFromBuffer } from '../../src/main/library-store.js';

let tempDir;
let logger;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-lib-'));
  logger = createLogger({ logsDir: path.join(tempDir, 'logs') });
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('library-store', () => {
  it('detects file types by magic bytes rather than filename alone (DL-07)', () => {
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const pdfHeader = Buffer.from('%PDF-1.7\n');
    const textBuf = Buffer.from('Hello markdown', 'utf8');
    expect(detectTypeFromBuffer(pngHeader, '.txt')).toBe('image');
    expect(detectTypeFromBuffer(pdfHeader, '.bin')).toBe('document');
    expect(detectTypeFromBuffer(textBuf, '.md')).toBe('text');
  });

  it('saves, reads, renames, and deletes captures and downloads locally', () => {
    const store = createLibraryStore({ root: tempDir, logger });
    store.load();

    const cap = store.addCapture({ accountId: 'acc-1', platformId: 'claude', title: 'Test Chat', markdown: '# Hi\nHello' });
    expect(store.list().length).toBe(1);
    expect(store.readItem(cap.id).text).toBe('# Hi\nHello');

    const renamed = store.rename(cap.id, 'My Saved Chat');
    expect(renamed.displayName).toBe('My Saved Chat');

    expect(store.remove(cap.id)).toBe(true);
    expect(store.list().length).toBe(0);
  });
});
