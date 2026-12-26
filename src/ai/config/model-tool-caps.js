// Editable model tool & skill caps (06-mcp-servers-and-tool-picker.md STEP 4 & 07-skills.md STEP 2).
// Starting caps only; adjust here as evaluation data warrants.

'use strict';

const DEFAULT_TOOL_CAP = 4;
const DEFAULT_SKILL_CAP_SMALL = 3;
const DEFAULT_SKILL_CAP_MEDIUM = 5;

const MODEL_TOOL_CAPS = Object.freeze({
  // Tier 4 (small models & default)
  'qwen3.5:2b': 4,
  'qwen3.5:4b': 4,
  'llama3.2:3b': 4,
  'phi4-mini': 4,
  'gemma4:e2b': 4,

  // Tier 5 (medium models)
  'gemma4:e4b': 5,
  'qwen3.5:9b': 5,
  'granite4.1:8b': 5,
  'granite4.2:8b': 5,
  'ministral-3:8b': 5,

  // Tier 10 (larger models)
  'gemma4:12b': 10,
  'gemma4:26b': 10,
  'gemma4:31b': 10,
  'qwen3.5:27b': 10,
  'qwen3.5:35b': 10,
  'granite4.2:30b': 10,
  'muse-glimmer:30b': 10,
  'devstral-small-2:24b': 10,
});

function getToolCapForModel(modelTag) {
  const clean = String(modelTag || '').trim().toLowerCase();
  if (!clean) return DEFAULT_TOOL_CAP;
  if (Object.prototype.hasOwnProperty.call(MODEL_TOOL_CAPS, clean)) {
    return MODEL_TOOL_CAPS[clean];
  }
  const base = clean.replace(/:latest$/, '');
  if (Object.prototype.hasOwnProperty.call(MODEL_TOOL_CAPS, base)) {
    return MODEL_TOOL_CAPS[base];
  }
  return DEFAULT_TOOL_CAP;
}

function getSkillCapForModel(modelTag) {
  const toolCap = getToolCapForModel(modelTag);
  return toolCap >= 5 ? DEFAULT_SKILL_CAP_MEDIUM : DEFAULT_SKILL_CAP_SMALL;
}

function modelSupportsTools(modelTag, capabilities = null) {
  if (Array.isArray(capabilities) && capabilities.length > 0) {
    const lower = capabilities.map((c) => String(c || '').toLowerCase());
    if (lower.includes('tools')) return true;
    return false;
  }
  const clean = String(modelTag || '').trim().toLowerCase();
  if (!clean) return true;
  if (clean.includes('vl') && !clean.includes('qwen3.5')) return false;
  return true;
}

module.exports = {
  DEFAULT_TOOL_CAP,
  DEFAULT_SKILL_CAP_SMALL,
  DEFAULT_SKILL_CAP_MEDIUM,
  MODEL_TOOL_CAPS,
  getToolCapForModel,
  getSkillCapForModel,
  modelSupportsTools,
};
