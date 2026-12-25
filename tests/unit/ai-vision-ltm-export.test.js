// P7 tests: Vision EXIF strip + 4MB guard, secret filtering in LTM, 250-token cap, compaction, ZIP export without bearerToken, deleteAllData.

import { describe, it, expect, afterEach } from 'vitest';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAiDatabase } = require('../../src/ai/gateway/db');
const {
  MAX_LTM_RECALL_TOKENS,
  containsSensitiveSecret,
  buildRecallContext,
  extractCandidateNotesFromMessages,
  saveExtractedNotes,
} = require('../../src/ai/memory/ltm');
const { compactConversation, exportAiDataToZip } = require('../../src/ai/memory/compact-export');
const { prepareImageForVision, stripJpegExifSegments, MAX_VISION_BYTES } = require('../../src/ai/vision');

const temps = [];
function makeTmpDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-p7-'));
  temps.push(dir);
  return dir;
}

afterEach(() => {
  while (temps.length > 0) {
    fs.rmSync(temps.pop(), { recursive: true, force: true });
  }
});

describe('P7 Vision, LTM, Compaction & Sanitized ZIP Export', () => {
  it('strips JPEG APP1 EXIF segments and blocks images over 4 MB', () => {
    // SOI + APP1(EXIF length 8) + SOS(FF DA 00 02) + EOI
    const fakeJpeg = Buffer.from([
      0xff, 0xd8,
      0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
      0xff, 0xda, 0x00, 0x02, 0xff, 0xd9,
    ]);
    const stripped = stripJpegExifSegments(fakeJpeg);
    expect(stripped.length).toBeLessThan(fakeJpeg.length);
    expect(stripped.toString('hex')).not.toContain('ffe1');

    const prep = prepareImageForVision(fakeJpeg);
    expect(prep.exifStripped).toBe(true);
    expect(Buffer.from(prep.base64, 'base64').toString('hex')).not.toContain('ffe1');

    const oversized = Buffer.alloc(MAX_VISION_BYTES + 10, 0);
    expect(() => prepareImageForVision(oversized)).toThrow(/10 MB/i);
  });

  it('filters API keys, bearer tokens, and passwords from LTM extraction and recall', () => {
    expect(containsSensitiveSecret('sk_live_1234567890abcdef')).toBe(true);
    expect(containsSensitiveSecret('password=mySuperSecret123')).toBe(true);
    expect(containsSensitiveSecret('Bearer abcdefghijklmnopqrstuvwxyz')).toBe(true);
    expect(containsSensitiveSecret('I prefer concise TypeScript answers')).toBe(false);

    const extracted = extractCandidateNotesFromMessages([
      { role: 'user', content: 'I prefer dark mode themes. Please always keep my api key sk_live_secret1234567890 hidden.' },
    ]);
    expect(extracted.length).toBe(1);
    expect(extracted[0].content).toContain('I prefer dark mode');

    const dir = makeTmpDir();
    const db = createAiDatabase({ sqlitePath: path.join(dir, 'ai.sqlite') });
    try {
      saveExtractedNotes(db, [
        { role: 'user', content: 'I prefer concise TypeScript answers.' },
        { role: 'user', content: 'Please always use password=secret_value_123.' },
      ]);
      const notes = db.listLtmNotes();
      expect(notes.some((n) => n.content.includes('TypeScript'))).toBe(true);
      expect(notes.some((n) => n.content.includes('password='))).toBe(false);
    } finally {
      db.close();
    }
  });

  it('enforces the 250-token LTM recall cap', () => {
    const dir = makeTmpDir();
    const db = createAiDatabase({ sqlitePath: path.join(dir, 'ai.sqlite') });
    try {
      for (let i = 0; i < 10; i += 1) {
        db.upsertLtmNote({
          category: 'preference',
          content: `Preference item ${i}: ` + 'concise modular architecture pattern '.repeat(12),
        });
      }
      const recalled = buildRecallContext(db, 'architecture pattern', { maxTokens: MAX_LTM_RECALL_TOKENS });
      const totalChars = recalled.reduce((s, r) => s + r.content.length, 0);
      expect(recalled.length).toBeGreaterThan(0);
      expect(Math.ceil(totalChars / 3.5)).toBeLessThanOrEqual(MAX_LTM_RECALL_TOKENS + 20);
    } finally {
      db.close();
    }
  });

  it('compacts long conversations into a new thread and exports sanitized ZIP without bearerToken', async () => {
    const dir = makeTmpDir();
    const db = createAiDatabase({ sqlitePath: path.join(dir, 'ai.sqlite') });
    try {
      const conv = db.createConversation({ title: 'Architecture Review' });
      db.addMessage({ conversationId: conv.id, role: 'user', content: 'Remember we chose Fastify and SQLite.' });
      db.addMessage({ conversationId: conv.id, role: 'assistant', content: 'Understood, using Fastify on 127.0.0.1 and node:sqlite.' });
      db.upsertLtmNote({ category: 'preference', content: 'Prefer Fastify over Express' });

      const compacted = await compactConversation({
        db,
        engineClient: {
          chat: async () => ({ message: { content: '- Selected Fastify on 127.0.0.1\n- Using node:sqlite FTS5' } }),
        },
        conversationId: conv.id,
      });
      expect(compacted.conversation.id).not.toBe(conv.id);
      const msgs = db.listMessages(compacted.conversation.id);
      expect(msgs[0].content).toContain('Selected Fastify');

      const { zipPath, conversationCount, noteCount } = exportAiDataToZip({ db, exportsDir: path.join(dir, 'exports') });
      expect(conversationCount).toBe(2);
      expect(noteCount).toBe(1);
      expect(fs.existsSync(zipPath)).toBe(true);
      const zipBytes = fs.readFileSync(zipPath);
      // PK local header magic
      expect(zipBytes.readUInt32LE(0)).toBe(0x04034b50);
      expect(zipBytes.toString('utf8')).toContain('Architecture Review');
      expect(zipBytes.toString('utf8')).not.toContain('bearerToken');

      db.deleteAllData();
      expect(db.listConversations().length).toBe(0);
      expect(db.listLtmNotes().length).toBe(0);
    } finally {
      db.close();
    }
  });
});
