// Low-level HTTP/NDJSON client for Desk Hub's local Ollama instance (127.0.0.1 only).
// Calls Node fetch/ReadableStream only. Called by engine/index.js, models manager, and gateway.

'use strict';

const { Readable } = require('node:stream');
const { ENGINE_LIMITS } = require('../config/limits');
const { LOOPBACK_HOST } = require('../config/ports');

function validateLoopbackBaseUrl(baseUrl) {
  const parsed = new URL(baseUrl);
  if (parsed.protocol !== 'http:' || parsed.hostname !== LOOPBACK_HOST) {
    throw new Error(`Engine client only talks to http://${LOOPBACK_HOST}, got: ${baseUrl}`);
  }
  return baseUrl.replace(/\/+$/, '');
}

async function* iterateNdjsonStream(body, { signal = null, firstChunkTimeoutMs, idleTimeoutMs } = {}) {
  const nodeStream = typeof body?.getReader === 'function' ? Readable.fromWeb(body) : body;
  const iterator = nodeStream[Symbol.asyncIterator]();
  let buffer = '';
  let receivedFirst = false;

  const closeStreamCleanly = () => {
    if (body && typeof body.cancel === 'function') {
      body.cancel().catch(() => {});
    } else if (nodeStream && typeof nodeStream.destroy === 'function') {
      nodeStream.destroy();
    }
  };

  const nextWithTimeout = () => {
    const ms = receivedFirst ? idleTimeoutMs : firstChunkTimeoutMs;
    if (!ms || ms <= 0) return iterator.next();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        closeStreamCleanly();
        const err = new Error(receivedFirst ? 'Engine stream stalled before finishing.' : 'Engine took too long to send first response.');
        err.code = receivedFirst ? 'STREAM_IDLE_TIMEOUT' : 'FIRST_CHUNK_TIMEOUT';
        reject(err);
      }, ms);
      const onAbort = () => {
        clearTimeout(timer);
        closeStreamCleanly();
        const err = new Error('Request aborted.');
        err.name = 'AbortError';
        reject(err);
      };
      if (signal) {
        if (signal.aborted) return onAbort();
        signal.addEventListener('abort', onAbort, { once: true });
      }
      iterator.next().then(
        (res) => {
          clearTimeout(timer);
          if (signal) signal.removeEventListener('abort', onAbort);
          resolve(res);
        },
        (err) => {
          clearTimeout(timer);
          if (signal) signal.removeEventListener('abort', onAbort);
          reject(err);
        },
      );
    });
  };

  try {
    while (true) {
      const { value, done } = await nextWithTimeout();
      if (done) break;
      receivedFirst = true;
      buffer += Buffer.isBuffer(value) ? value.toString('utf8') : String(value);
      let idx = buffer.indexOf('\n');
      while (idx !== -1) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (line) yield JSON.parse(line);
        idx = buffer.indexOf('\n');
      }
    }
    const tail = buffer.trim();
    if (tail) yield JSON.parse(tail);
  } finally {
    closeStreamCleanly();
  }
}

function createOllamaClient({
  baseUrl = 'http://127.0.0.1:11500',
  fetchImpl = global.fetch,
  httpTimeoutMs = ENGINE_LIMITS.httpTimeoutMs,
  firstChunkTimeoutMs = ENGINE_LIMITS.firstChunkTimeoutMs,
  streamIdleTimeoutMs = ENGINE_LIMITS.streamIdleTimeoutMs,
  pullStallTimeoutMs = ENGINE_LIMITS.pullStallTimeoutMs,
} = {}) {
  const cleanBase = validateLoopbackBaseUrl(baseUrl);

  async function requestJson(urlPath, { method = 'GET', body = null, timeoutMs = httpTimeoutMs, signal = null } = {}) {
    const controller = new AbortController();
    const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;
    const onExternalAbort = () => controller.abort();
    if (signal) {
      if (signal.aborted) controller.abort();
      else signal.addEventListener('abort', onExternalAbort, { once: true });
    }
    try {
      const opts = { method, signal: controller.signal, headers: {} };
      if (body !== null && body !== undefined) {
        opts.headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify(body);
      }
      const res = await fetchImpl(`${cleanBase}${urlPath}`, opts);
      if (!res || !res.ok) {
        const txt = res && res.text ? await res.text().catch(() => '') : '';
        const err = new Error(`Ollama API ${method} ${urlPath} failed (${res ? res.status : 'no-res'}): ${txt}`);
        err.status = res ? res.status : 0;
        throw err;
      }
      const text = res.text ? await res.text() : '';
      return text ? JSON.parse(text) : {};
    } finally {
      if (timer) clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onExternalAbort);
    }
  }

  async function version() {
    return requestJson('/api/version', { method: 'GET' });
  }

  async function list() {
    const data = await requestJson('/api/tags', { method: 'GET' });
    return Array.isArray(data.models) ? data.models : [];
  }

  async function ps() {
    const data = await requestJson('/api/ps', { method: 'GET' });
    return Array.isArray(data.models) ? data.models : [];
  }

  async function show(model) {
    return requestJson('/api/show', { method: 'POST', body: { model } });
  }

  async function deleteModel(model) {
    return requestJson('/api/delete', { method: 'DELETE', body: { model } });
  }

  async function unload(model) {
    // Setting keep_alive=0 on empty generate/chat unloads the model cleanly from RAM.
    return requestJson('/api/generate', {
      method: 'POST',
      body: { model, prompt: '', stream: false, keep_alive: 0 },
      timeoutMs: 10000,
    });
  }

  async function* pull(model, { signal = null } = {}) {
    const res = await fetchImpl(`${cleanBase}/api/pull`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, stream: true }),
      signal,
    });
    if (!res || !res.ok) {
      const txt = res && res.text ? await res.text().catch(() => '') : '';
      throw new Error(`Model pull failed for ${model} (${res ? res.status : 0}): ${txt}`);
    }
    for await (const chunk of iterateNdjsonStream(res.body, {
      signal,
      firstChunkTimeoutMs: pullStallTimeoutMs,
      idleTimeoutMs: pullStallTimeoutMs,
    })) {
      if (chunk.error) throw new Error(chunk.error);
      yield chunk;
    }
  }

  async function* chatStream(payload, { signal = null, chunkTimeoutMs = firstChunkTimeoutMs, idleTimeoutMs = streamIdleTimeoutMs } = {}) {
    const body = { ...payload, stream: true };
    const res = await fetchImpl(`${cleanBase}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
    if (!res || !res.ok) {
      const txt = res && res.text ? await res.text().catch(() => '') : '';
      const err = new Error(`Chat failed (${res ? res.status : 0}): ${txt}`);
      err.status = res ? res.status : 0;
      throw err;
    }
    for await (const item of iterateNdjsonStream(res.body, {
      signal,
      firstChunkTimeoutMs: chunkTimeoutMs,
      idleTimeoutMs,
    })) {
      if (item.error) throw new Error(item.error);
      yield item;
    }
  }

  async function chat(payload, opts = {}) {
    if (payload && payload.stream) {
      return chatStream(payload, opts);
    }
    return requestJson('/api/chat', {
      method: 'POST',
      body: { ...payload, stream: false },
      timeoutMs: opts.timeoutMs ?? Math.max(firstChunkTimeoutMs, streamIdleTimeoutMs),
      signal: opts.signal || null,
    });
  }

  return {
    baseUrl: cleanBase,
    version,
    list,
    ps,
    show,
    deleteModel,
    unload,
    pull,
    chatStream,
    chat,
  };
}

module.exports = {
  createOllamaClient,
  iterateNdjsonStream,
  validateLoopbackBaseUrl,
};
