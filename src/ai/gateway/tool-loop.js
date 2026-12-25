// Constrained tool-calling execution loop with Ajv validation, retry/repair,
// confirmation gate for mutating tools, and structured-format 2-pass fallback (P3 §3.4).

'use strict';

const DEFAULT_MAX_STEPS = 6;

function parseToolArguments(rawArgs) {
  if (rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)) {
    return { ok: true, value: rawArgs };
  }
  if (typeof rawArgs === 'string') {
    const trimmed = rawArgs.trim();
    if (!trimmed) return { ok: true, value: {} };
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { ok: true, value: parsed };
      }
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }
  return { ok: false, error: 'Tool arguments must be a JSON object.' };
}

function extractInlineToolJson(text) {
  const str = String(text || '').trim();
  const match = /\{[\s\S]*"name"\s*:\s*"[^"]+"[\s\S]*\}/.exec(str);
  if (!match) return null;
  try {
    const obj = JSON.parse(match[0]);
    if (obj && typeof obj.name === 'string') {
      return [{ function: { name: obj.name, arguments: obj.arguments || {} } }];
    }
  } catch {
    // Ignore invalid inline JSON
  }
  return null;
}

async function runToolLoop({
  engineClient,
  route,
  messages,
  selectedToolIds,
  toolRegistry,
  ollamaTools,
  options,
  providers = {},
  db = null,
  conversationId = null,
  signal = null,
  onToken = null,
  onToolEvent = null,
  onConfirmTool = null,
  startedAt = Date.now(),
  maxSteps = DEFAULT_MAX_STEPS,
} = {}) {
  const workingMessages = messages.map((m) => ({ ...m }));
  const executedCalls = [];
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  let totalCachedTokens = 0;
  let firstTokenAt = null;
  let finalText = '';
  let repairedOnce = false;

  for (let step = 0; step < maxSteps; step += 1) {
    const res = await engineClient.chat(
      {
        model: route.ollamaTag,
        messages: workingMessages,
        tools: ollamaTools,
        options,
        keep_alive: route.keepAlive,
        think: route.think,
        stream: false,
      },
      { signal },
    );

    totalPromptTokens += res?.prompt_eval_count || 0;
    totalCompletionTokens += res?.eval_count || 0;
    totalCachedTokens += res?.prompt_eval_cached_count || 0;

    const assistantMsg = res?.message || { role: 'assistant', content: '' };
    let toolCalls = Array.isArray(assistantMsg.tool_calls) && assistantMsg.tool_calls.length > 0
      ? assistantMsg.tool_calls
      : extractInlineToolJson(assistantMsg.content);

    // If model emitted neither native tool_calls nor plain text, trigger 2-pass format extraction.
    if ((!toolCalls || toolCalls.length === 0) && !String(assistantMsg.content || '').trim() && !repairedOnce) {
      repairedOnce = true;
      const fallbackRes = await engineClient.chat(
        {
          model: route.ollamaTag,
          messages: [
            ...workingMessages,
            {
              role: 'user',
              content: `Choose one tool from [${selectedToolIds.join(', ')}] or return tool="none".`,
            },
          ],
          format: {
            type: 'object',
            properties: {
              tool: { type: 'string' },
              arguments: { type: 'object' },
            },
            required: ['tool', 'arguments'],
          },
          options: { ...options, temperature: 0 },
          keep_alive: route.keepAlive,
          think: false,
          stream: false,
        },
        { signal },
      );
      try {
        const picked = JSON.parse(fallbackRes?.message?.content || '{}');
        if (picked.tool && picked.tool !== 'none' && selectedToolIds.includes(picked.tool)) {
          toolCalls = [{ function: { name: picked.tool, arguments: picked.arguments || {} } }];
        }
      } catch {
        // Continue cleanly to normal response if fallback JSON wasn't usable
      }
    }

    if (!toolCalls || toolCalls.length === 0) {
      finalText = String(assistantMsg.content || '');
      if (firstTokenAt === null) firstTokenAt = Date.now();
      break;
    }

    // Single-step execution (process one validated call per step to prevent runaway loops)
    const call = toolCalls[0];
    const toolId = call?.function?.name;
    const rawArgs = call?.function?.arguments;
    const parsedArgs = parseToolArguments(rawArgs);

    const validation = parsedArgs.ok
      ? toolRegistry.validateArgs(toolId, parsedArgs.value)
      : { ok: false, error: parsedArgs.error };

    if (!validation.ok) {
      if (!repairedOnce) {
        repairedOnce = true;
        workingMessages.push({
          role: 'assistant',
          content: assistantMsg.content || '',
          tool_calls: [call],
        });
        workingMessages.push({
          role: 'tool',
          content: JSON.stringify({
            error: `Tool "${toolId}" arguments were invalid: ${validation.error}. Either fix the JSON arguments or answer without calling the tool.`,
          }),
        });
        continue;
      }
      finalText = `I couldn't run ${toolId || 'that tool'} cleanly (${validation.error}). Please rephrase or check the input.`;
      break;
    }

    const toolMeta = toolRegistry.get(toolId);
    if (toolMeta && toolMeta.safetyLevel !== 'read-only') {
      const approved = typeof onConfirmTool === 'function'
        ? await onConfirmTool({ tool: toolMeta, arguments: validation.value })
        : false;
      if (!approved) {
        finalText = `Action "${toolMeta.name}" requires confirmation and was not executed.`;
        break;
      }
    }

    const callStart = Date.now();
    if (onToolEvent) onToolEvent({ phase: 'start', toolId, arguments: validation.value });
    let toolResult;
    let ok = true;
    try {
      toolResult = await toolRegistry.invoke(toolId, validation.value, { providers, signal });
    } catch (err) {
      ok = false;
      toolResult = { error: err.message || 'Tool execution failed.' };
    }
    const callMs = Date.now() - callStart;
    if (onToolEvent) onToolEvent({ phase: 'finish', toolId, ok, durationMs: callMs, result: toolResult });

    if (db) {
      db.recordToolCall({
        conversationId,
        toolId,
        args: validation.value,
        result: toolResult,
        ok,
        durationMs: callMs,
      });
    }
    executedCalls.push({ toolId, arguments: validation.value, ok, durationMs: callMs, result: toolResult });

    workingMessages.push({
      role: 'assistant',
      content: assistantMsg.content || '',
      tool_calls: [{ function: { name: toolId, arguments: validation.value } }],
    });
    workingMessages.push({
      role: 'tool',
      tool_name: toolId,
      content: JSON.stringify(toolResult),
    });
  }

  // After final tool turn, stream/emit the final assistant response to the client cleanly.
  if (onToken && finalText) {
    await onToken({ delta: finalText, done: false, modelRole: route.modelRole });
    await onToken({ delta: '', done: true, modelRole: route.modelRole });
  }

  const durationMs = Date.now() - startedAt;
  const ttftMs = firstTokenAt ? firstTokenAt - startedAt : durationMs;

  if (db) {
    if (conversationId) {
      const lastUser = [...messages].reverse().find((m) => m.role === 'user');
      if (lastUser) db.addMessage({ conversationId, role: 'user', content: lastUser.content });
      db.addMessage({
        conversationId,
        role: 'assistant',
        content: finalText,
        toolCalls: executedCalls,
        meta: { modelRole: route.modelRole, ttftMs, durationMs },
      });
    }
    db.recordUsage({
      conversationId,
      modelRole: route.modelRole,
      promptTokens: totalPromptTokens,
      completionTokens: totalCompletionTokens,
      cachedTokens: totalCachedTokens,
      ttftMs,
      durationMs,
    });
  }

  return {
    id: `chatcmpl-${Date.now()}`,
    model: route.modelRole,
    ollamaTag: route.ollamaTag,
    content: finalText,
    toolCalls: executedCalls,
    usage: {
      prompt_tokens: totalPromptTokens,
      completion_tokens: totalCompletionTokens,
      total_tokens: totalPromptTokens + totalCompletionTokens,
      cached_tokens: totalCachedTokens,
    },
    ttftMs,
    durationMs,
  };
}

module.exports = {
  DEFAULT_MAX_STEPS,
  parseToolArguments,
  extractInlineToolJson,
  runToolLoop,
};
