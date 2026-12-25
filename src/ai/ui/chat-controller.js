// Pure host controller helpers for Desk Hub Local AI Chat UI (Track B, P5/P7).
// Calls shared/markdown only (never touches tools or engine directly per P0 layer rule).

'use strict';

const markdown = require('../../shared/markdown');

const CONTEXT_WARN_RATIO = 0.80;

function computeContextGauge({ messages = [], numCtx = 4096, lastPromptTokens = 0, lastCompletionTokens = 0 } = {}) {
  const safeCtx = Math.max(1024, Number(numCtx) || 4096);
  let usedTokens = Number(lastPromptTokens || 0) + Number(lastCompletionTokens || 0);
  if (usedTokens === 0 && Array.isArray(messages) && messages.length > 0) {
    const totalChars = messages.reduce((sum, m) => sum + String(m.content || '').length + 24, 0);
    usedTokens = Math.ceil(totalChars / 3.7);
  }
  const ratio = Math.min(1, Math.max(0, usedTokens / safeCtx));
  const percent = Math.round(ratio * 100);
  return {
    usedTokens,
    numCtx: safeCtx,
    percent,
    nearLimit: ratio >= CONTEXT_WARN_RATIO,
  };
}

function renderMessageHtml(text, { streaming = false } = {}) {
  return streaming ? markdown.renderStreaming(text) : markdown.render(text);
}

function exportMessageAsFile(text, title = 'AI Response') {
  return markdown.toFile(text, { title });
}

function extractFirstCodeBlock(markdownText) {
  const match = /```[a-zA-Z0-9_-]*\n([\s\S]*?)```/.exec(String(markdownText || ''));
  return match ? match[1] : null;
}

module.exports = {
  CONTEXT_WARN_RATIO,
  computeContextGauge,
  renderMessageHtml,
  exportMessageAsFile,
  extractFirstCodeBlock,
};
