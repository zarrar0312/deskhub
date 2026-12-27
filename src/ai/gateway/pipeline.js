// Nine-stage request pipeline for Desk Hub AI Gateway (P2 Step 3, extended in P3/P7):
// normalise -> routeRequest -> selectTools -> recall -> buildPrompt -> budget -> call -> toolLoop -> finish.

'use strict';

const crypto = require('node:crypto');
const { computeDefaultThreads, CONTEXT_WINDOWS, KEEP_ALIVE_POLICY } = require('../config/limits');
const { resolveModelEntry, resolveTagForRole, loadCatalog } = require('../models/catalog');
const { buildSixBlockMessages } = require('./prompt-builder');
const { selectTools: defaultSelectTools } = require('./select-tools');
const { runToolLoop: defaultRunToolLoop } = require('./tool-loop');
const { resolveEffortConfig } = require('../models/effort');
const { buildRecallContext, saveExtractedNotes } = require('../memory/ltm');
const { prepareImageForVision } = require('../vision');

function normaliseStage(rawBody = {}, defaults = {}) {
  const messages = Array.isArray(rawBody.messages)
    ? rawBody.messages
        .filter((m) => m && typeof m.role === 'string')
        .map((m) => ({
          role: m.role,
          content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content || ''),
          images: Array.isArray(m.images)
            ? m.images.map((img) => prepareImageForVision(img).base64)
            : undefined,
        }))
    : [];

  return {
    requestId: rawBody.requestId || `chatcmpl-${crypto.randomUUID()}`,
    conversationId: rawBody.conversationId || null,
    requestedModel: rawBody.model || defaults.model || 'chat-default',
    effort: ['low', 'medium', 'high'].includes(rawBody.effort) ? rawBody.effort : 'medium',
    stream: rawBody.stream !== false,
    temperature: typeof rawBody.temperature === 'number' ? rawBody.temperature : 0.7,
    maxTokens: typeof rawBody.max_tokens === 'number' ? rawBody.max_tokens : undefined,
    numCtx: typeof rawBody.num_ctx === 'number' ? rawBody.num_ctx : CONTEXT_WINDOWS.defaultChatNumCtx,
    toolsEnabled: rawBody.toolsEnabled !== false,
    ltmEnabled: rawBody.ltmEnabled !== false,
    messages,
  };
}

function routeRequestStage(norm, { catalog, installedTags = null } = {}) {
  const cat = catalog || loadCatalog();
  const hasImages = norm.messages.some((m) => Array.isArray(m.images) && m.images.length > 0);
  const requested = hasImages && (!norm.requestedModel || norm.requestedModel === 'chat-default')
    ? 'vision-default'
    : norm.requestedModel;
  const eff = resolveEffortConfig({
    effort: norm.effort,
    requestedModel: requested,
    catalog: cat,
    installedTags,
  });

  return {
    modelRole: eff.modelRole,
    ollamaTag: eff.ollamaTag,
    keepAlive: eff.keepAlive,
    hasImages,
    think: eff.think,
    effort: eff.effort,
    temperature: norm.temperature !== undefined ? norm.temperature : eff.temperature,
    highModelMissing: eff.highModelMissing,
    offerDownloadRole: eff.offerDownloadRole,
  };
}

function createGatewayPipeline({
  engineClient,
  db = null,
  toolRegistry = null,
  modelManager = null,
  providers = {},
  hooks = {},
  getCatalog = null,
  mcpManager = null,
  skillsManager = null,
} = {}) {
  async function runCompletion(rawBody, { signal = null, onToken = null, installedTags = null } = {}) {
    const startedAt = Date.now();
    const norm = normaliseStage(rawBody);
    const catalog = getCatalog ? getCatalog() : loadCatalog();

    let tagsList = installedTags;
    if (!tagsList && engineClient && typeof engineClient.list === 'function' && norm.effort === 'high') {
      try {
        tagsList = (await engineClient.list()).map((m) => m.name);
      } catch {
        tagsList = null;
      }
    }

    const route = routeRequestStage(norm, { catalog, installedTags: tagsList });

    if (modelManager && modelManager.memory) {
      await modelManager.memory.ensureFitForModel({ tag: route.ollamaTag, numCtx: norm.numCtx });
    }
    const releasePin = modelManager && modelManager.memory
      ? modelManager.memory.pinModel(route.ollamaTag)
      : () => {};

    try {

    const ctx = {
      norm,
      route,
      catalog,
      db,
      toolRegistry,
      providers,
      signal,
    };

    // Stages 3..6 allow P3 & P7 extensions cleanly without rewriting pipeline flow.
    const selectedToolIds = hooks.selectTools
      ? await hooks.selectTools(ctx)
      : defaultSelectTools({ messages: norm.messages, toolRegistry, toolsEnabled: norm.toolsEnabled });
    const lastUserForRecall = [...norm.messages].reverse().find((m) => m.role === 'user');
    const recalledNotes = hooks.recall
      ? await hooks.recall(ctx)
      : (db && norm.ltmEnabled && lastUserForRecall
          ? buildRecallContext(db, lastUserForRecall.content)
          : []);
    const selectedToolDefs = toolRegistry
      ? selectedToolIds.map((id) => toolRegistry.get(id)).filter(Boolean)
      : [];

    // Merge selected per-project MCP, Plugin & Connector tools (bounded by model tool cap) + progressive-disclosure skills
    const projectId = rawBody.projectId || norm.conversationId || 'default';
    const selectedMcpTools = [];
    const pickedRegistryIds = [];
    let toolCap = null;
    if (mcpManager && norm.toolsEnabled) {
      const pickerSt = mcpManager.getToolPickerState(projectId, route.ollamaTag);
      toolCap = pickerSt.cap;
      if (pickerSt.supportsTools && !pickerSt.overCap) {
        const pickedSet = new Set(pickerSt.selectedTools.slice(0, pickerSt.cap));
        for (const grp of pickerSt.groups) {
          for (const t of grp.tools) {
            if (!pickedSet.has(t.key)) continue;
            if (String(t.key).startsWith('mcp:')) {
              selectedMcpTools.push({ ...t, serverId: grp.serverId, safetyLevel: t.safetyLevel });
            } else if (toolRegistry && toolRegistry.get(t.key)) {
              pickedRegistryIds.push(t.key);
            }
          }
        }
      }
    }

    const combinedRegistryIds = [...new Set([...pickedRegistryIds, ...selectedToolIds])];
    const cappedRegistryIds = toolCap !== null
      ? combinedRegistryIds.slice(0, Math.max(0, toolCap - selectedMcpTools.length))
      : combinedRegistryIds;
    const selectedRegistryDefs = toolRegistry
      ? cappedRegistryIds.map((id) => toolRegistry.get(id)).filter(Boolean)
      : [];

    const lastUserPrompt = [...norm.messages].reverse().find((m) => m.role === 'user')?.content || '';
    const skillsCtx = skillsManager
      ? skillsManager.getPromptSkillsContext(projectId, lastUserPrompt)
      : { summaries: [], loadedSkills: [] };

    const builtMessages = hooks.buildPrompt
      ? await hooks.buildPrompt({ ...ctx, selectedToolIds: cappedRegistryIds, recalledNotes })
      : buildSixBlockMessages({
          selectedTools: [...selectedRegistryDefs, ...selectedMcpTools.map((t) => ({ id: t.key, description: t.description || t.name }))],
          recalledNotes,
          messages: norm.messages,
          skillSummaries: skillsCtx.summaries,
          loadedSkills: skillsCtx.loadedSkills,
        });
    const budgetedMessages = hooks.budget
      ? await hooks.budget({ ...ctx, messages: builtMessages })
      : builtMessages;

    const options = {
      temperature: norm.temperature,
      num_ctx: norm.numCtx,
      num_thread: computeDefaultThreads(),
    };
    if (norm.maxTokens !== undefined) options.num_predict = norm.maxTokens;

    const allSelectedIds = [...cappedRegistryIds, ...selectedMcpTools.map((t) => t.key)];
    const effectiveRegistry = selectedMcpTools.length > 0 && mcpManager
      ? {
          get: (id) => {
            const mcp = selectedMcpTools.find((t) => t.key === id);
            if (mcp) {
              return {
                id: mcp.key,
                name: `${mcp.serverName || mcp.serverId}: ${mcp.name}`,
                description: mcp.description || mcp.name,
                safetyLevel: mcp.safetyLevel || 'read-only',
                inputSchema: mcp.inputSchema || { type: 'object', properties: {} },
              };
            }
            return toolRegistry ? toolRegistry.get(id) : null;
          },
          validateArgs: (id, args) => {
            const mcp = selectedMcpTools.find((t) => t.key === id);
            if (mcp) {
              return args && typeof args === 'object' && !Array.isArray(args)
                ? { ok: true, value: args }
                : { ok: false, error: 'Arguments must be an object.' };
            }
            return toolRegistry ? toolRegistry.validateArgs(id, args) : { ok: false, error: 'Unknown tool' };
          },
          toOllamaTools: (ids) => {
            const localIds = ids.filter((id) => !id.startsWith('mcp:'));
            const localTools = toolRegistry && localIds.length > 0 ? toolRegistry.toOllamaTools(localIds) : [];
            const mcpSchemas = selectedMcpTools
              .filter((t) => ids.includes(t.key))
              .map((t) => ({
                type: 'function',
                function: {
                  name: t.key,
                  description: t.description || t.name,
                  parameters: t.inputSchema || { type: 'object', properties: {} },
                },
              }));
            return [...localTools, ...mcpSchemas];
          },
          invoke: async (id, args, ctxArg) => {
            const mcp = selectedMcpTools.find((t) => t.key === id);
            if (mcp) {
              return mcpManager.callTool(mcp.serverId, mcp.name, args, { approved: true });
            }
            return toolRegistry.invoke(id, args, ctxArg);
          },
        }
      : toolRegistry;

    const ollamaTools = effectiveRegistry && allSelectedIds.length > 0
      ? effectiveRegistry.toOllamaTools(allSelectedIds)
      : undefined;

    if (allSelectedIds.length > 0 && (hooks.toolLoop || effectiveRegistry)) {
      const loopRunner = hooks.toolLoop || ((loopCtx) => defaultRunToolLoop({
        engineClient,
        route: loopCtx.route,
        messages: loopCtx.messages,
        selectedToolIds: loopCtx.selectedToolIds,
        toolRegistry: effectiveRegistry,
        ollamaTools: loopCtx.ollamaTools,
        options: loopCtx.options,
        providers,
        db,
        conversationId: loopCtx.norm.conversationId,
        signal: loopCtx.signal,
        onToken: loopCtx.onToken,
        onConfirmTool: hooks.onConfirmTool,
        startedAt: loopCtx.startedAt,
      }));
      return loopRunner({
        ...ctx,
        messages: budgetedMessages,
        selectedToolIds: allSelectedIds,
        ollamaTools,
        options,
        onToken,
        startedAt,
      });
    }

    const payload = {
      model: route.ollamaTag,
      messages: budgetedMessages,
      tools: ollamaTools,
      options,
      keep_alive: route.keepAlive,
      think: route.think,
    };

    let content = '';
    let firstTokenAt = null;
    let finalStats = null;

    if (norm.stream && onToken) {
      for await (const chunk of engineClient.chatStream(payload, { signal })) {
        if (signal && signal.aborted) {
          const abortErr = new Error('Client closed stream');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        const delta = chunk && chunk.message && chunk.message.content ? chunk.message.content : '';
        if (delta) {
          if (firstTokenAt === null) firstTokenAt = Date.now();
          content += delta;
          await onToken({ delta, done: false, modelRole: route.modelRole, ollamaTag: route.ollamaTag });
        }
        if (chunk && chunk.done) {
          finalStats = chunk;
        }
      }
      await onToken({ delta: '', done: true, modelRole: route.modelRole, ollamaTag: route.ollamaTag, finalStats });
    } else {
      const res = await engineClient.chat(payload, { signal });
      content = res && res.message && res.message.content ? res.message.content : '';
      firstTokenAt = Date.now();
      finalStats = res;
    }

    const durationMs = Date.now() - startedAt;
    const ttftMs = firstTokenAt ? firstTokenAt - startedAt : durationMs;

    if (db) {
      if (norm.conversationId) {
        const lastUser = [...norm.messages].reverse().find((m) => m.role === 'user');
        if (lastUser) {
          db.addMessage({ conversationId: norm.conversationId, role: 'user', content: lastUser.content });
        }
        db.addMessage({
          conversationId: norm.conversationId,
          role: 'assistant',
          content,
          meta: { modelRole: route.modelRole, ttftMs, durationMs },
        });
      }
      db.recordUsage({
        conversationId: norm.conversationId,
        modelRole: route.modelRole,
        promptTokens: finalStats?.prompt_eval_count || 0,
        completionTokens: finalStats?.eval_count || 0,
        cachedTokens: finalStats?.prompt_eval_cached_count || 0,
        ttftMs,
        durationMs,
      });
      saveExtractedNotes(db, norm.messages, {
        conversationId: norm.conversationId,
        enabled: norm.ltmEnabled,
      });
    }

    return {
      id: norm.requestId,
      model: route.modelRole,
      ollamaTag: route.ollamaTag,
      content,
      usage: {
        prompt_tokens: finalStats?.prompt_eval_count || 0,
        completion_tokens: finalStats?.eval_count || 0,
        total_tokens: (finalStats?.prompt_eval_count || 0) + (finalStats?.eval_count || 0),
        cached_tokens: finalStats?.prompt_eval_cached_count || 0,
      },
      ttftMs,
      durationMs,
      highModelMissing: route.highModelMissing,
      offerDownloadRole: route.offerDownloadRole,
    };
    } finally {
      releasePin();
    }
  }

  return {
    runCompletion,
    normaliseStage,
    routeRequestStage,
  };
}

module.exports = {
  normaliseStage,
  routeRequestStage,
  createGatewayPipeline,
};
