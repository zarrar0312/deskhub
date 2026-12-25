// KV cache size estimator derived from /api/show model_info metadata (P1 Step 8, P4 memory budget).
// Calls nothing external. Called by model manager, memory budget, and tests.

'use strict';

function bytesPerElementForKv(kvType = 'q8_0') {
  const norm = String(kvType || 'q8_0').toLowerCase();
  if (norm === 'f16' || norm === 'fp16') return 2;
  if (norm === 'q4_0') return 0.625;
  // Empirical Ollama llamacpp q8_0 + block metadata overhead (~102,400 / 73,728 = 1.388x elem)
  // Using conservative 1.4 bytes/elem avoids underestimating KV growth on long contexts.
  return 1.4;
}

function extractKvGeometry(modelInfo = {}) {
  const entries = Object.entries(modelInfo || {});
  const findNum = (suffix) => {
    const match = entries.find(([k, v]) => k.endsWith(suffix) && Number.isFinite(Number(v)));
    return match ? Number(match[1]) : null;
  };
  const layers = findNum('.block_count') || 32;
  const heads = findNum('.attention.head_count') || 32;
  const kvHeads = findNum('.attention.head_count_kv') || heads;
  const emb = findNum('.embedding_length') || 2560;
  const keyLen = findNum('.attention.key_length') || Math.floor(emb / heads);
  const valLen = findNum('.attention.value_length') || keyLen;
  return { layers, heads, kvHeads, keyLen, valLen };
}

function estimateKvBytes({ modelInfo = {}, numCtx = 4096, kvType = 'q8_0' } = {}) {
  const { layers, kvHeads, keyLen, valLen } = extractKvGeometry(modelInfo);
  const perTokenElements = layers * kvHeads * (keyLen + valLen);
  const bytesPerElem = bytesPerElementForKv(kvType);
  return Math.ceil(perTokenElements * bytesPerElem * numCtx);
}

module.exports = {
  bytesPerElementForKv,
  extractKvGeometry,
  estimateKvBytes,
};
