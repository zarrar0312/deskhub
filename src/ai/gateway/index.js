// Lifecycle wrapper for Desk Hub's local AI Gateway (127.0.0.1:11501).
// Coordinates SQLite DB, ToolRegistry, per-run bearer token in runtime.json, and Fastify server.

'use strict';

const { ensureAiTree } = require('../config/paths');
const { LOOPBACK_HOST, resolvePorts, assertLoopbackHost } = require('../config/ports');
const { createEngineService } = require('../engine');
const { createModelManager } = require('../models');
const { createDefaultToolRegistry } = require('../tools');
const { createAiDatabase } = require('./db');
const { buildFastifyGateway } = require('./server');
const { generateBearerToken, writeRuntimeState, clearRuntimeState } = require('./runtime-state');

function createGatewayService({
  aiRoot = null,
  modelsRoot = null,
  port = null,
  host = LOOPBACK_HOST,
  engine = null,
  toolRegistry = null,
  modelManager = null,
  onPersistModelsDir = null,
  providers = {},
  pipelineHooks = {},
  mcpManager = null,
  skillsManager = null,
} = {}) {
  assertLoopbackHost(host);
  const paths = ensureAiTree({ aiRoot, modelsRoot });
  const ports = resolvePorts({ runtimeJsonPath: paths.runtimeJsonPath, overrides: port ? { gateway: port } : {} });
  const boundPort = port === 0 ? 0 : ports.gateway;

  const ownedEngine = engine || createEngineService({ aiRoot: paths.root, modelsRoot: paths.modelsDir, port: ports.ollama });
  const registry = toolRegistry || createDefaultToolRegistry();
  const ownedModelManager = modelManager || createModelManager({ engine: ownedEngine, paths, onPersistModelsDir });
  const db = createAiDatabase({ sqlitePath: paths.sqlitePath });

  // Bind search_ltm provider cleanly to db without tools importing gateway.
  const mergedProviders = {
    searchLtm: async ({ query, limit }) => db.searchLtmNotes({ query, limit }),
    ...providers,
  };

  let bearerToken = generateBearerToken();
  const built = buildFastifyGateway({
    port: boundPort,
    host,
    bearerToken,
    engine: ownedEngine,
    db,
    toolRegistry: registry,
    modelManager: ownedModelManager,
    providers: mergedProviders,
    pipelineHooks,
    mcpManager,
    skillsManager,
  });

  let runningAddress = null;

  async function start() {
    if (runningAddress) return status();
    bearerToken = generateBearerToken();
    built.rotateBearerToken(bearerToken);
    let addr;
    try {
      addr = await built.fastify.listen({ port: boundPort, host });
    } catch (listenErr) {
      if (boundPort !== 0 && listenErr && listenErr.code === 'EADDRINUSE') {
        addr = await built.fastify.listen({ port: 0, host });
      } else {
        throw listenErr;
      }
    }
    runningAddress = addr;
    const actualPort = built.fastify.server.address().port;
    writeRuntimeState(paths.runtimeJsonPath, {
      pid: process.pid,
      host,
      ports: { ...ports, gateway: actualPort },
      bearerToken,
      startedAt: new Date().toISOString(),
    });
    return status();
  }

  async function stop() {
    clearRuntimeState(paths.runtimeJsonPath);
    if (runningAddress) {
      if (built.fastify.server && typeof built.fastify.server.closeAllConnections === 'function') {
        built.fastify.server.closeAllConnections();
      }
      await built.fastify.close();
      runningAddress = null;
    }
    db.close();
  }

  function status() {
    const addr = built.fastify.server.address();
    return {
      running: Boolean(runningAddress),
      host,
      port: addr && typeof addr === 'object' ? addr.port : boundPort,
      baseUrl: runningAddress || `http://${host}:${boundPort}`,
      sqlitePath: paths.sqlitePath,
    };
  }

  return {
    paths,
    db,
    engine: ownedEngine,
    toolRegistry: registry,
    modelManager: ownedModelManager,
    providers: mergedProviders,
    fastify: built.fastify,
    pipeline: built.pipeline,
    getBearerToken: () => bearerToken,
    start,
    stop,
    status,
  };
}

module.exports = {
  createGatewayService,
};
