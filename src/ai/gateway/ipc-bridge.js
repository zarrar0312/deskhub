// Electron main-process bridge connecting safe IPC channels to Desk Hub's AI Gateway & Model Manager.
// Keeps bearerToken strictly inside main; renderer receives typed state & stream events only.

'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createGatewayService } = require('./index');
const { createSttService, writePcm16Wav } = require('../speech/stt');
const { createTtsService } = require('../speech/tts');
const { createWorkService } = require('../work');
const { createChatModelDiscovery } = require('../models/chat-discovery');
const { createPage5ModelService } = require('../models/page5-service');
const { registerWorkAndDataHandlers } = require('./ipc-work-and-data');

const IDLE_UNLOAD_MS = 10 * 60 * 1000;

function createAiBridge({
  root,
  userDataDir = null,
  logger,
  clipboard = null,
  views = null,
  library = null,
  aiBrowser = null,
  emit = null,
  isPackaged = false,
} = {}) {
  let service = null;
  let startPromise = null;
  let sttService = null;
  let ttsService = null;
  let workService = null;
  let idleTimer = null;
  const activeRuns = new Map(); // requestId -> AbortController

  function touchActivity() {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(async () => {
      if (activeRuns.size > 0 || !service) return;
      try { await service.engine.stop(); } catch {}
    }, IDLE_UNLOAD_MS);
    if (idleTimer.unref) idleTimer.unref();
  }

  function getWorkService() {
    if (!workService) {
      workService = createWorkService({
        aiRoot: resolveAiRoot(),
        onApprovalRequest: (req) => {
          if (emit) emit('aiStream', { kind: 'work-approval', request: req });
        },
      });
    }
    return workService;
  }

  function getStt() {
    if (!sttService) sttService = createSttService({ aiRoot: resolveAiRoot() });
    return sttService;
  }

  function getTts() {
    if (!ttsService) ttsService = createTtsService({ aiRoot: resolveAiRoot() });
    return ttsService;
  }

  function resolveAiRoot() {
    if (!isPackaged && !process.env.DESKHUB_AI_ROOT && process.env.DESKHUB_ROOT_OVERRIDE) {
      return path.join(root, 'ai-local');
    }
    return process.env.DESKHUB_AI_ROOT || null;
  }

  function buildProviders() {
    return {
      clipboardRead: async () => (clipboard ? clipboard.readText() : ''),
      listOpenChats: async () => {
        if (!views || typeof views.listOpen !== 'function') return [];
        return views.listOpen().map((v) => ({
          platformId: v.platformId,
          accountId: v.accountId || null,
          title: v.title || v.platformId,
          url: v.url || '',
        }));
      },
      readCapture: async (captureId) => {
        if (!library || typeof library.list !== 'function') return null;
        const rows = library.list().filter((r) => r.kind === 'capture' || r.type === 'Text');
        const hit = captureId ? rows.find((r) => r.id === captureId) : rows[0];
        if (!hit) return null;
        const body = library.readBody ? library.readBody(hit.id) : null;
        return {
          id: hit.id,
          title: hit.displayName || hit.originalName,
          platform: hit.platformId,
          content: body ? body.text || '' : '',
        };
      },
      listDownloads: async ({ limit = 20, query = '' } = {}) => {
        if (!library || typeof library.list !== 'function') return [];
        const q = String(query || '').toLowerCase();
        return library
          .list()
          .filter((r) => !q || String(r.displayName || r.originalName || '').toLowerCase().includes(q))
          .slice(0, limit)
          .map((r) => ({
            id: r.id,
            name: r.displayName || r.originalName,
            type: r.type,
            sizeBytes: r.sizeBytes || 0,
            platformId: r.platformId || null,
          }));
      },
      browserOpen: async ({ url, signal }) => (aiBrowser ? aiBrowser.open({ url, signal }) : { ok: false, error: 'AI browser unavailable.' }),
      browserSearch: async ({ query, signal }) => (aiBrowser ? aiBrowser.search({ query, signal }) : { ok: false, error: 'AI browser unavailable.' }),
      browserRead: async ({ maxChars, signal }) => (aiBrowser ? aiBrowser.read({ maxChars, signal }) : { ok: false, error: 'AI browser unavailable.' }),
      browserClick: async ({ ref, signal }) => (aiBrowser ? aiBrowser.click({ ref, signal }) : { ok: false, error: 'AI browser unavailable.' }),
      browserBack: async ({ signal }) => (aiBrowser ? aiBrowser.back({ signal }) : { ok: false, error: 'AI browser unavailable.' }),
    };
  }

  async function ensureStarted() {
    if (service && service.status().running) return service;
    if (startPromise) return startPromise;

    startPromise = (async () => {
      const gw = createGatewayService({
        aiRoot: resolveAiRoot(),
        port: !isPackaged && process.env.DESKHUB_ROOT_OVERRIDE ? 0 : null,
        providers: buildProviders(),
      });
      await gw.start();
      service = gw;
      if (logger) logger.info('ai.gateway.start', { port: gw.status().port }, 'ok');
      return service;
    })();

    try {
      return await startPromise;
    } finally {
      startPromise = null;
    }
  }

  async function shutdown() {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    if (workService) workService.stopActiveTask();
    for (const ac of activeRuns.values()) {
      try { ac.abort(); } catch {}
    }
    activeRuns.clear();
    if (service) {
      const s = service;
      service = null;
      await s.stop().catch(() => {});
      await s.engine.stop().catch(() => {});
    }
  }

  function registerHandlers({ handle, ok, fail }) {
    handle('ai:getStatus', async () => {
      const gw = await ensureStarted();
      const models = await gw.modelManager.listModels();
      return ok({
        gateway: gw.status(),
        engine: gw.engine.status(),
        models: models.models,
        memory: models.memory,
        modelsDir: models.modelsDir,
      });
    });

    handle('ai:conversationsList', async (mode = null) => {
      const gw = await ensureStarted();
      return ok({ conversations: gw.db.listConversations({ mode: mode || null }) });
    });

    handle('ai:conversationCreate', async (payload = {}) => {
      const gw = await ensureStarted();
      const conversation = gw.db.createConversation(payload || {});
      return ok({ conversation });
    });

    handle('ai:conversationMessages', async (conversationId) => {
      const gw = await ensureStarted();
      return ok({ messages: gw.db.listMessages(conversationId) });
    });

    handle('ai:conversationRename', async (payload = {}) => {
      const gw = await ensureStarted();
      return ok(gw.db.updateConversationTitle(payload.id, payload.title, {
        expectedVersion: typeof payload.expectedVersion === 'number' ? payload.expectedVersion : null,
      }));
    });

    handle('ai:conversationDelete', async (conversationId) => {
      const gw = await ensureStarted();
      return ok({ deleted: gw.db.deleteConversation(conversationId) });
    });

    handle('ai:chatStart', async (payload = {}) => {
      const gw = await ensureStarted();
      const requestId = payload.requestId || `req_${crypto.randomUUID()}`;
      const ac = new AbortController();
      activeRuns.set(requestId, ac);

      let sentDone = false;
      // Run asynchronously while pushing incremental tokens over event:aiStream
      (async () => {
        try {
          await gw.engine.ensureReady();
          const result = await gw.pipeline.runCompletion(
            { ...payload, requestId, stream: true },
            {
              signal: ac.signal,
              onToken: async ({ delta, done, modelRole, ollamaTag, finalStats }) => {
                if (done) sentDone = true;
                if (emit) {
                  emit('aiStream', {
                    requestId,
                    conversationId: payload.conversationId || null,
                    delta,
                    done,
                    modelRole,
                    ollamaTag,
                    usage: finalStats ? {
                      prompt_tokens: finalStats.prompt_eval_count || 0,
                      completion_tokens: finalStats.eval_count || 0,
                      eval_duration: finalStats.eval_duration || 0,
                      cached_tokens: finalStats.prompt_eval_cached_count || 0,
                    } : undefined,
                  });
                }
              },
            },
          );
          if (emit && result && !sentDone) {
            emit('aiStream', {
              requestId,
              conversationId: payload.conversationId || null,
              delta: '',
              done: true,
              modelRole: result.model,
              usage: result.usage,
              highModelMissing: result.highModelMissing,
              offerDownloadRole: result.offerDownloadRole,
            });
          }
        } catch (err) {
          if (emit && !ac.signal.aborted) {
            emit('aiStream', {
              requestId,
              conversationId: payload.conversationId || null,
              done: true,
              error: err && err.message ? err.message : 'Local AI request failed.',
            });
          }
        } finally {
          activeRuns.delete(requestId);
        }
      })();

      return ok({ requestId });
    });

    handle('ai:chatStop', async (requestId) => {
      const ac = activeRuns.get(requestId);
      if (aiBrowser && typeof aiBrowser.stop === 'function') {
        await aiBrowser.stop().catch(() => {});
      }
      if (!ac) return ok({ stopped: false });
      ac.abort();
      activeRuns.delete(requestId);
      return ok({ stopped: true });
    });

    handle('ai:modelsList', async () => {
      const gw = await ensureStarted();
      return ok(await gw.modelManager.listModels());
    });

    const discoveryCache = new Map();
    handle('ai:listChatModels', async () => {
      const gw = await ensureStarted();
      if (gw.paths?.ollamaExe && fs.existsSync(gw.paths.ollamaExe)) {
        await gw.engine.ensureReady().catch(() => {});
      }
      const disc = createChatModelDiscovery({ client: gw.engine.client, cache: discoveryCache });
      const models = await disc.listChatModels();
      return ok({ models });
    });

    handle('ai:getRamStats', async () => {
      if (!service) return ok({ totalBytes: 0, runningModels: [], label: 'AI models: 0 GB' });
      const disc = createChatModelDiscovery({ client: service.engine.client, cache: discoveryCache });
      return ok(await disc.getLiveRamStats());
    });

    handle('ai:conversationSetModel', async (payload = {}) => {
      const gw = await ensureStarted();
      if (!payload || !payload.id) return fail('E-APP-002');
      const conv = gw.db.updateConversationModel(payload.id, payload.modelRole);
      return ok({ conversation: conv });
    });

    let page5Svc = null;
    let reconciledOnce = false;
    const getPage5 = async () => {
      const gw = await ensureStarted();
      if (gw.paths?.ollamaExe && fs.existsSync(gw.paths.ollamaExe)) {
        await gw.engine.ensureReady().catch(() => {});
      }
      if (!page5Svc) {
        page5Svc = createPage5ModelService({
          engine: gw.engine,
          paths: gw.paths,
          userDataDir: userDataDir || (root ? path.join(root, 'app-internal') : gw.paths?.dataDir),
          emit,
          getDefaultModelTagsFn: () => {
            try {
              const cat = gw.modelManager.loadCatalog();
              return (cat.models || []).filter((m) => m.defaultInstall || m.id === 'chat-default' || m.id === 'vision-default').map((m) => m.tag);
            } catch {
              return [];
            }
          },
          onModelStateChange: () => discoveryCache.clear(),
        });
      }
      if (!reconciledOnce) {
        reconciledOnce = true;
        await page5Svc.reconcileWithEngine().catch(() => {});
      }
      return page5Svc;
    };

    handle('ai:page5State', async () => {
      const svc = await getPage5();
      return ok(await svc.getState());
    });

    handle('ai:page5Download', async (tag) => {
      const svc = await getPage5();
      const res = await svc.startDownload(tag);
      return res.ok ? ok(res) : { ok: false, errorCode: 'E-APP-002', error: res.error };
    });

    handle('ai:page5CancelDownload', async (tag) => {
      const svc = await getPage5();
      return ok(svc.cancelDownload(tag));
    });

    handle('ai:page5Remove', async (tag) => {
      const svc = await getPage5();
      const res = await svc.removeModel(tag);
      return res.ok ? ok(res) : { ok: false, errorCode: 'E-APP-002', error: res.error };
    });

    handle('ai:modelsPull', async (idOrTag) => {
      const gw = await ensureStarted();
      const res = await gw.modelManager.installModel(idOrTag, {
        onProgress: (ev) => {
          if (emit) emit('aiStream', { kind: 'modelPull', id: idOrTag, ...ev });
        },
      });
      return ok(res);
    });

    handle('ai:modelsDelete', async (payload = {}) => {
      const gw = await ensureStarted();
      try {
        const res = await gw.modelManager.removeModel(payload.id, { allowDefaultRemoval: Boolean(payload.force) });
        return ok(res);
      } catch (err) {
        return fail(err.code || 'E-APP-002');
      }
    });

    handle('ai:artifactsList', async () => {
      const gw = await ensureStarted();
      return ok({ artifacts: gw.db.listArtifacts() });
    });

    handle('ai:ltmList', async (query = '') => {
      const gw = await ensureStarted();
      const notes = query ? gw.db.searchLtmNotes({ query }) : gw.db.listLtmNotes();
      return ok({ notes });
    });

    handle('ai:ltmSave', async (note = {}) => {
      const gw = await ensureStarted();
      return ok({ note: gw.db.upsertLtmNote(note) });
    });

    handle('ai:ltmDelete', async (id) => {
      const gw = await ensureStarted();
      return ok({ deleted: gw.db.deleteLtmNote(id) });
    });

    handle('ai:speechTranscribe', async (payload = {}) => {
      const stt = getStt();
      if (payload.wavPath) {
        return ok(await stt.transcribeWavFile(payload.wavPath, {
          dictation: payload.dictation !== false,
          language: payload.language || 'en',
        }));
      }
      if (payload.pcmBase64) {
        const tmpWav = path.join(os.tmpdir(), `dh-dict-${Date.now()}.wav`);
        try {
          writePcm16Wav(Buffer.from(payload.pcmBase64, 'base64'), payload.sampleRate || 16000, tmpWav);
          return ok(await stt.transcribeWavFile(tmpWav, { dictation: true, language: payload.language || 'en' }));
        } finally {
          try { fs.rmSync(tmpWav, { force: true }); } catch {}
        }
      }
      return fail('E-APP-002');
    });

    handle('ai:speechSpeak', async (payload = {}) => {
      const tts = getTts();
      const chunks = [];
      for await (const ch of tts.speakStream(payload.text || '', { voice: payload.voice })) {
        chunks.push(ch);
      }
      return ok({ chunks });
    });

    handle('ai:speechStop', async () => {
      const tts = getTts();
      return ok({ stopped: tts.stop() });
    });

    registerWorkAndDataHandlers({
      handle: (ch, fn) => handle(ch, (...a) => { touchActivity(); return fn(...a); }),
      ok,
      fail,
      ensureStarted: async () => {
        touchActivity();
        return ensureStarted();
      },
      getWorkService,
      library,
      emit,
    });
  }

  return {
    ensureStarted,
    shutdown,
    registerHandlers,
    getService: () => service,
  };
}

module.exports = {
  createAiBridge,
};
