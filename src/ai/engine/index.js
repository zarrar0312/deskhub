// Public entry point for Desk Hub's private AI engine (P0 §6 contract).
// Coordinates installer, supervisor, and loopback Ollama client for gateway and model manager.

'use strict';

const { installOllama, PINNED_OLLAMA } = require('./installer');
const { createOllamaSupervisor } = require('./supervisor');
const { createOllamaClient } = require('./client');
const { pullOciDirect } = require('./oci-pull');

function createEngineService(options = {}) {
  const supervisor = createOllamaSupervisor(options);
  const client = createOllamaClient({
    baseUrl: supervisor.baseUrl,
    fetchImpl: options.fetchImpl || global.fetch,
  });

  async function ensureReady() {
    await installOllama(options);
    return supervisor.ensureReady();
  }

  async function start() {
    return supervisor.start();
  }

  async function stop() {
    return supervisor.stop();
  }

  function status() {
    return supervisor.status();
  }

  async function pull(id, onProgress = null, opts = {}) {
    await supervisor.ensureReady();
    let finalEvent = null;
    try {
      for await (const evt of client.pull(id, opts)) {
        finalEvent = evt;
        if (onProgress) onProgress(evt);
      }
      return finalEvent;
    } catch (err) {
      const msg = String(err && err.message ? err.message : '');
      const hasCustomCa = Boolean(process.env.NODE_EXTRA_CA_CERTS || process.env.SSL_CERT_FILE);
      if (hasCustomCa && /x509: certificate signed by unknown authority/i.test(msg)) {
        return pullOciDirect({
          modelTag: id,
          modelsDir: supervisor.paths.modelsDir,
          onProgress,
          fetchImpl: options.fetchImpl || global.fetch,
          signal: opts.signal || null,
        });
      }
      throw err;
    }
  }

  async function unload(tag) {
    return client.unload(tag);
  }

  async function list() {
    return client.list();
  }

  async function ps() {
    return client.ps();
  }

  async function show(tag) {
    return client.show(tag);
  }

  async function deleteModel(tag) {
    return client.deleteModel(tag);
  }

  return {
    PINNED_OLLAMA,
    supervisor,
    client,
    ensureReady,
    start,
    stop,
    status,
    pull,
    unload,
    list,
    ps,
    show,
    deleteModel,
  };
}

module.exports = {
  createEngineService,
  installOllama,
  createOllamaSupervisor,
  createOllamaClient,
};
