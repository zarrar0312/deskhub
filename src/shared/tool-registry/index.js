// Tool contract validator and registry for Desk Hub AI (P0 §6, P2 Step 5, P3 Step 3).
// Uses Ajv to validate tool definitions and runtime tool call inputs against JSON Schemas.

'use strict';

const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const definitionSchema = require('./schema.json');

function createAjvInstance() {
  const ajv = new Ajv({ allErrors: true, strict: false, coerceTypes: false });
  addFormats(ajv);
  return ajv;
}

function createToolRegistry() {
  const ajv = createAjvInstance();
  const validateDef = ajv.compile(definitionSchema);
  const tools = new Map();

  function register(tool) {
    if (!tool || typeof tool !== 'object') {
      throw new Error('Tool must be an object.');
    }
    const { execute, ...metadata } = tool;
    if (typeof execute !== 'function') {
      throw new Error(`Tool "${tool.id || 'unknown'}" must provide an execute() function.`);
    }
    const ok = validateDef(metadata);
    if (!ok) {
      const msg = ajv.errorsText(validateDef.errors, { separator: '; ' });
      throw new Error(`Tool definition "${tool.id || 'unknown'}" invalid: ${msg}`);
    }
    if (tools.has(tool.id)) {
      throw new Error(`Duplicate tool id: ${tool.id}`);
    }

    const validateInput = ajv.compile(tool.inputSchema);
    tools.set(tool.id, {
      ...metadata,
      execute,
      validateInput,
    });
    return metadata;
  }

  function get(id) {
    return tools.get(id) || null;
  }

  function has(id) {
    return tools.has(id);
  }

  function unregister(id) {
    return tools.delete(id);
  }

  function list() {
    return [...tools.values()].map(({ execute: _e, validateInput: _v, ...meta }) => meta);
  }

  function validateArgs(id, args) {
    const entry = tools.get(id);
    if (!entry) return { ok: false, error: `Unknown tool: ${id}` };
    const candidate = args && typeof args === 'object' ? args : {};
    const ok = entry.validateInput(candidate);
    if (!ok) {
      return {
        ok: false,
        error: ajv.errorsText(entry.validateInput.errors, { separator: '; ' }),
      };
    }
    return { ok: true, value: candidate };
  }

  async function invoke(id, args, ctx = {}) {
    const entry = tools.get(id);
    if (!entry) {
      const err = new Error(`Unknown tool: ${id}`);
      err.code = 'UNKNOWN_TOOL';
      throw err;
    }
    const check = validateArgs(id, args);
    if (!check.ok) {
      const err = new Error(`Invalid arguments for ${id}: ${check.error}`);
      err.code = 'INVALID_TOOL_ARGS';
      throw err;
    }

    const timeoutMs = entry.timeoutMs || 5000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await entry.execute(check.value, { ...ctx, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  function toOllamaTools(ids = null) {
    const entries = ids
      ? ids.map((id) => tools.get(id)).filter(Boolean)
      : [...tools.values()];
    return entries.map((t) => ({
      type: 'function',
      function: {
        name: t.id,
        description: t.description,
        parameters: t.inputSchema,
      },
    }));
  }

  return {
    register,
    unregister,
    has,
    get,
    list,
    validateArgs,
    invoke,
    toOllamaTools,
  };
}

module.exports = {
  createToolRegistry,
  definitionSchema,
};
