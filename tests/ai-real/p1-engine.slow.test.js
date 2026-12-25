// @slow Real-engine integration checks AI-S-08..12 against private Ollama on 127.0.0.1:11500.
// Run via: vitest run --config vitest.ai-real.config.js

import { describe, it, expect, afterAll } from 'vitest';
import net from 'node:net';
import zlib from 'node:zlib';
import engineMod from '../../src/ai/engine/index.js';
import catMod from '../../src/ai/models/catalog.js';

const { createEngineService } = engineMod;
const { loadCatalog, resolveTagForRole } = catMod;

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function make42PngBase64() {
  const w = 140;
  const h = 70;
  const rows = Buffer.alloc(h * (1 + w * 3), 255);
  for (let y = 0; y < h; y++) rows[y * (1 + w * 3)] = 0;
  const rect = (rx, ry, rw, rh) => {
    for (let y = ry; y < ry + rh; y++) {
      for (let x = rx; x < rx + rw; x++) {
        const idx = y * (1 + w * 3) + 1 + x * 3;
        rows[idx] = 0;
        rows[idx + 1] = 0;
        rows[idx + 2] = 0;
      }
    }
  };
  rect(22, 12, 8, 28);
  rect(22, 34, 30, 8);
  rect(42, 12, 8, 46);
  rect(72, 12, 30, 8);
  rect(94, 12, 8, 24);
  rect(72, 30, 30, 8);
  rect(72, 30, 8, 24);
  rect(72, 50, 30, 8);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(rows)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]).toString('base64');
}

function isPortOpen(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const s = net.connect({ port, host });
    s.once('connect', () => {
      s.destroy();
      resolve(true);
    });
    s.once('error', () => {
      s.destroy();
      resolve(false);
    });
  });
}

describe('@slow P1 real Ollama checks (AI-S-08..12)', () => {
  const engine = createEngineService();
  const catalog = loadCatalog();
  const chatTag = resolveTagForRole('chat-default', catalog);
  const visionTag = resolveTagForRole('vision-default', catalog);

  afterAll(async () => {
    await engine.stop();
  });

  it('AI-S-08: chat-default responds READY on local Ollama', async () => {
    await engine.ensureReady();
    const res = await engine.client.chat({
      model: chatTag,
      messages: [{ role: 'user', content: 'Say READY and nothing else.' }],
      options: { temperature: 0, num_ctx: 2048 },
      think: false,
    });
    expect(res.message.content.toUpperCase()).toContain('READY');
  }, 60000);

  it('AI-S-11: unload clears chat-default from ps()', async () => {
    await engine.unload(chatTag);
    const running = await engine.ps();
    expect(running.some((m) => m.name === chatTag)).toBe(false);
  }, 20000);

  it('AI-S-09: vision-default reads "42" from synthetic PNG', async () => {
    const res = await engine.client.chat({
      model: visionTag,
      messages: [{ role: 'user', content: 'What two-digit number is written in this image? Reply with digits only.', images: [make42PngBase64()] }],
      options: { temperature: 0, num_ctx: 2048 },
      keep_alive: 0,
    });
    expect(res.message.content).toContain('42');
  }, 60000);

  it('AI-S-12: stop terminates daemon and frees loopback port 11500', async () => {
    await engine.stop();
    expect(engine.status().state).toBe('stopped');
    const stillOpen = await isPortOpen(11500);
    expect(stillOpen).toBe(false);
  }, 20000);
});
