// Dynamic Ollama chat model discovery (/api/tags + /api/show) and live RAM usage (/api/ps) (03-local-ai-picker-and-ram.md).

'use strict';

const EXCLUDED_NAME_RE = /(?:^|[-_:/])(whisper|piper|kokoro|tts|stt|parakeet|embed|embedding|bge|nomic-embed|mxbai-embed)(?:[-_:/]|$)/i;

function isChatCapableModel(tag, capabilities = null) {
  const cleanTag = String(tag || '').trim();
  if (!cleanTag) return false;
  if (EXCLUDED_NAME_RE.test(cleanTag)) return false;
  if (!Array.isArray(capabilities) || capabilities.length === 0) return true;
  const lower = capabilities.map((c) => String(c || '').toLowerCase());
  if (lower.includes('completion') || lower.includes('tools') || lower.includes('thinking') || lower.includes('vision')) {
    return true;
  }
  if (lower.includes('embedding') || lower.includes('speech') || lower.includes('audio')) {
    return false;
  }
  return true;
}

function formatAiModelsRam(totalBytes) {
  const n = Number(totalBytes) || 0;
  if (n <= 0) return 'AI models: 0 GB';
  const gb = n / (1024 ** 3);
  return `AI models: ${(gb < 0.05 ? 0.1 : gb).toFixed(1)} GB`;
}

function createChatModelDiscovery({ client, cache = new Map() } = {}) {
  async function listChatModels() {
    if (!client || typeof client.list !== 'function') return [];
    let tags = [];
    try {
      tags = await client.list();
    } catch {
      return [];
    }
    if (!Array.isArray(tags)) return [];

    const results = [];
    for (const item of tags) {
      const tag = String(item?.name || item?.model || '').trim();
      if (!tag) continue;
      if (EXCLUDED_NAME_RE.test(tag)) continue;

      const cacheKey = `${tag}|${item?.modified_at || ''}`;
      let caps = cache.get(cacheKey) || null;
      if (!caps && typeof client.show === 'function') {
        try {
          const info = await client.show(tag);
          caps = Array.isArray(info?.capabilities) ? info.capabilities : [];
          cache.set(cacheKey, caps);
        } catch {
          caps = [];
        }
      }
      if (!isChatCapableModel(tag, caps)) continue;
      results.push({
        tag,
        name: tag,
        sizeBytes: Number(item?.size || 0),
        capabilities: caps || [],
      });
    }
    return results;
  }

  async function getLiveRamStats() {
    if (!client || typeof client.ps !== 'function') {
      return { totalBytes: 0, runningModels: [], label: 'AI models: 0 GB' };
    }
    try {
      const psList = await client.ps();
      const rows = Array.isArray(psList) ? psList : [];
      const totalBytes = rows.reduce((sum, m) => sum + Number(m?.size || m?.size_vram || 0), 0);
      return {
        totalBytes,
        runningModels: rows.map((m) => ({
          name: m.name || m.model || '',
          sizeBytes: Number(m.size || m.size_vram || 0),
        })),
        label: formatAiModelsRam(totalBytes),
      };
    } catch {
      return { totalBytes: 0, runningModels: [], label: 'AI models: 0 GB' };
    }
  }

  return {
    listChatModels,
    getLiveRamStats,
  };
}

module.exports = {
  isChatCapableModel,
  formatAiModelsRam,
  createChatModelDiscovery,
};
