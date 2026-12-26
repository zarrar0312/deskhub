// Local Fastify HTTP + SSE gateway on 127.0.0.1:11501 (P2).
// Handles OpenAI-compatible completions, Desk Hub local data routes, backpressure, and abort cleanup.

'use strict';

const Fastify = require('fastify');
const { assertLoopbackHost, LOOPBACK_HOST } = require('../config/ports');
const { loadCatalog } = require('../models/catalog');
const { attachGatewayAuth } = require('./auth');
const { createGatewayPipeline } = require('./pipeline');

function writeSseChunk(rawRes, payloadObj) {
  return new Promise((resolve, reject) => {
    if (rawRes.destroyed || rawRes.writableEnded) return resolve(false);
    const frame = `data: ${JSON.stringify(payloadObj)}\n\n`;
    const ok = rawRes.write(frame);
    if (ok) return resolve(true);
    rawRes.once('drain', () => resolve(true));
    rawRes.once('error', reject);
  });
}

function buildFastifyGateway({
  port = 11501,
  host = LOOPBACK_HOST,
  bearerToken,
  engine,
  db,
  toolRegistry,
  modelManager = null,
  providers = {},
  pipelineHooks = {},
  mcpManager = null,
  skillsManager = null,
} = {}) {
  assertLoopbackHost(host);
  if (!bearerToken) throw new Error('Gateway requires a non-empty per-run bearer token.');

  const fastify = Fastify({ logger: false, bodyLimit: 10 * 1024 * 1024 });
  let currentToken = bearerToken;

  attachGatewayAuth(fastify, {
    port,
    getPort: () => {
      const addr = fastify.server && fastify.server.address ? fastify.server.address() : null;
      return addr && typeof addr === 'object' ? addr.port : port;
    },
    getBearerToken: () => currentToken,
  });

  const pipeline = createGatewayPipeline({
    engineClient: engine.client,
    db,
    toolRegistry,
    modelManager,
    providers,
    hooks: pipelineHooks,
    mcpManager,
    skillsManager,
    getCatalog: () => loadCatalog(engine.supervisor ? { aiRoot: engine.supervisor.paths.root, modelsRoot: engine.supervisor.paths.modelsDir } : {}),
  });

  fastify.setErrorHandler((err, _req, reply) => {
    const status = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
    reply.code(status).send({
      error: {
        code: err.code || 'GATEWAY_ERROR',
        message: err.message || 'Desk Hub local gateway encountered an error.',
      },
    });
  });

  fastify.get('/desk/health', async () => {
    return {
      ok: true,
      service: 'deskhub-ai-gateway',
      host,
      port,
      engine: engine.status(),
      schemaVersion: db ? db.getSchemaVersion() : null,
      toolsCount: toolRegistry ? toolRegistry.list().length : 0,
    };
  });

  fastify.get('/desk/status', async () => {
    let runningModels = [];
    try {
      if (engine.status().state === 'ready') runningModels = await engine.ps();
    } catch {
      runningModels = [];
    }
    return {
      ok: true,
      engine: engine.status(),
      runningModels,
      tools: toolRegistry ? toolRegistry.list().map((t) => t.id) : [],
    };
  });

  fastify.get('/v1/models', async () => {
    const aiRoot = engine.supervisor?.paths?.root;
    const cat = loadCatalog(aiRoot ? { aiRoot } : {});
    return {
      object: 'list',
      data: cat.models.map((m) => ({
        id: m.id,
        object: 'model',
        owned_by: 'deskhub-local',
        tag: m.tag,
        display_name: m.displayName,
        capabilities: m.capabilities,
      })),
    };
  });

  fastify.post('/v1/chat/completions', async (request, reply) => {
    const body = request.body || {};
    const wantsStream = body.stream !== false;
    const ac = new AbortController();

    request.raw.on('aborted', () => ac.abort());
    reply.raw.on('close', () => {
      if (!reply.raw.writableEnded) {
        ac.abort();
      }
    });

    if (!wantsStream) {
      if (engine.ensureReady) await engine.ensureReady();
      const result = await pipeline.runCompletion({ ...body, stream: false }, { signal: ac.signal });
      return {
        id: result.id,
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: result.model,
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: result.content },
            finish_reason: 'stop',
          },
        ],
        usage: result.usage,
      };
    }

    reply.hijack();
    const rawRes = reply.raw;
    rawRes.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'close',
    });

    const completionId = body.requestId || `chatcmpl-${Date.now()}`;
    const created = Math.floor(Date.now() / 1000);

    try {
      if (engine.ensureReady) await engine.ensureReady();
      await pipeline.runCompletion(
        { ...body, stream: true, requestId: completionId },
        {
          signal: ac.signal,
          onToken: async ({ delta, done, modelRole }) => {
            if (ac.signal.aborted || rawRes.destroyed) return;
            await writeSseChunk(rawRes, {
              id: completionId,
              object: 'chat.completion.chunk',
              created,
              model: modelRole,
              choices: [
                {
                  index: 0,
                  delta: done ? {} : { content: delta },
                  finish_reason: done ? 'stop' : null,
                },
              ],
            });
          },
        },
      );
      if (!ac.signal.aborted && !rawRes.destroyed) {
        rawRes.write('data: [DONE]\n\n');
        rawRes.end();
      } else if (!rawRes.destroyed && !rawRes.writableEnded) {
        rawRes.end();
      }
    } catch (err) {
      if (!ac.signal.aborted && !rawRes.destroyed) {
        await writeSseChunk(rawRes, {
          error: {
            code: err.code || 'STREAM_ERROR',
            message: err.message || 'Local generation stopped unexpectedly.',
          },
        }).catch(() => {});
        rawRes.write('data: [DONE]\n\n');
        rawRes.end();
      } else if (!rawRes.destroyed && !rawRes.writableEnded) {
        rawRes.end();
      }
    }
    return reply;
  });

  // Conversation endpoints
  fastify.get('/desk/conversations', async (request) => {
    const mode = request.query?.mode || null;
    return { conversations: db.listConversations({ mode }) };
  });

  fastify.post('/desk/conversations', async (request) => {
    const conv = db.createConversation(request.body || {});
    return { conversation: conv };
  });

  fastify.patch('/desk/conversations/:id', async (request, reply) => {
    const { title, expectedVersion } = request.body || {};
    const res = db.updateConversationTitle(request.params.id, title, {
      expectedVersion: typeof expectedVersion === 'number' ? expectedVersion : null,
    });
    if (!res.ok) {
      reply.code(res.reason === 'not-found' ? 404 : 409);
      return { ok: false, reason: res.reason, current: res.current || null };
    }
    return res;
  });

  fastify.delete('/desk/conversations/:id', async (request) => {
    return { ok: db.deleteConversation(request.params.id) };
  });

  fastify.get('/desk/conversations/:id/messages', async (request) => {
    return { messages: db.listMessages(request.params.id) };
  });

  // Tool inspection & direct invocation endpoint
  fastify.get('/desk/tools', async () => {
    return { tools: toolRegistry.list() };
  });

  fastify.post('/desk/tools/:id/execute', async (request, reply) => {
    const start = Date.now();
    try {
      const result = await toolRegistry.invoke(request.params.id, request.body || {}, { providers });
      if (db) {
        db.recordToolCall({
          toolId: request.params.id,
          args: request.body || {},
          result,
          ok: true,
          durationMs: Date.now() - start,
        });
      }
      return { ok: true, result };
    } catch (err) {
      if (db) {
        db.recordToolCall({
          toolId: request.params.id,
          args: request.body || {},
          result: { error: err.message },
          ok: false,
          durationMs: Date.now() - start,
        });
      }
      reply.code(err.code === 'UNKNOWN_TOOL' ? 404 : 400);
      return { ok: false, error: { code: err.code || 'TOOL_ERROR', message: err.message } };
    }
  });

  // LTM endpoints
  fastify.get('/desk/ltm', async (request) => {
    const q = request.query?.q || '';
    const notes = q ? db.searchLtmNotes({ query: q }) : db.listLtmNotes();
    return { notes };
  });

  fastify.post('/desk/ltm', async (request) => {
    const note = db.upsertLtmNote(request.body || {});
    return { note };
  });

  fastify.delete('/desk/ltm/:id', async (request) => {
    return { ok: db.deleteLtmNote(request.params.id) };
  });

  // Artifacts endpoints
  fastify.get('/desk/artifacts', async () => {
    return { artifacts: db.listArtifacts() };
  });

  fastify.post('/desk/artifacts', async (request) => {
    const artifact = db.addArtifact(request.body || {});
    return { artifact };
  });

  fastify.delete('/desk/artifacts/:id', async (request) => {
    return { ok: db.deleteArtifact(request.params.id) };
  });

  // Model Manager & Memory Budget endpoints (P4)
  fastify.get('/desk/models', async (_request, reply) => {
    if (!modelManager) {
      reply.code(503);
      return { ok: false, error: { message: 'Model manager not initialised.' } };
    }
    return modelManager.listModels();
  });

  fastify.post('/desk/models/:id/pull', async (request, reply) => {
    if (!modelManager) {
      reply.code(503);
      return { ok: false, error: { message: 'Model manager not initialised.' } };
    }
    return modelManager.installModel(request.params.id);
  });

  fastify.delete('/desk/models/:id', async (request, reply) => {
    if (!modelManager) {
      reply.code(503);
      return { ok: false, error: { message: 'Model manager not initialised.' } };
    }
    try {
      return await modelManager.removeModel(request.params.id, {
        allowDefaultRemoval: Boolean(request.query?.force === 'true'),
      });
    } catch (err) {
      reply.code(400);
      return { ok: false, error: { code: err.code || 'MODEL_DELETE_ERROR', message: err.message } };
    }
  });

  fastify.post('/desk/models/unload', async (request) => {
    const tag = request.body?.tag;
    if (tag && engine.unload) await engine.unload(tag);
    return { ok: true };
  });

  fastify.post('/desk/models/storage/move', async (request, reply) => {
    if (!modelManager) {
      reply.code(503);
      return { ok: false };
    }
    const targetDir = request.body?.targetDir;
    if (!targetDir) {
      reply.code(400);
      return { ok: false, error: { message: 'Destination folder is required.' } };
    }
    return modelManager.relocateModelsFolder(targetDir);
  });

  return {
    fastify,
    pipeline,
    rotateBearerToken(nextToken) {
      currentToken = nextToken;
    },
  };
}

module.exports = {
  buildFastifyGateway,
  writeSseChunk,
};
