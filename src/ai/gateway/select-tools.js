// Deterministic rule-based tool pre-selector (P3 §3.3).
// Selects 0..5 candidate tools for the current prompt to maximize precision and KV speed.

'use strict';

const MAX_TOOL_CANDIDATES = 5;

const TOOL_RULES = {
  get_time: {
    positive: [
      /\b(what\s+time|current\s+time|current\s+date|time\s+is\s+it|time\s+in|today'?s\s+(?:current\s+)?date|date\s+and\s+time|what\s+day|what\s+date|clock|utc\s+time|timezone)\b/i,
    ],
    negative: [/\b(time\s+complexity|runtime|big\s+o|story\s+time)\b/i],
    scoreBoost: 3,
  },
  calculate: {
    positive: [
      /\b(calculate|calculator|compute|evaluate|math|percentage|percent|sum|multiply|divide|square\s+root|sqrt|tip\s+on)\b/i,
      /(?:^|\s)[\d.]+\s*[+\-*/^%]\s*[\d.]+/,
      /\bwhat\s+is\s+\d+\s*(%|\+|-|\*|x|\/|plus|minus|times|divided)\b/i,
    ],
    negative: [/\bcalculate\s+time\s+complexity\b/i],
    scoreBoost: 3,
  },
  clipboard_read: {
    positive: [
      /\b(clipboard|copied\s+text|what\s+i\s+copied|just\s+copied|paste\s+buffer|on\s+my\s+clipboard|in\s+my\s+clipboard)\b/i,
    ],
    negative: [],
    scoreBoost: 3,
  },
  list_open_chats: {
    positive: [
      /\b(open\s+chats?|open\s+tabs?|chat\s+tabs?|active\s+tabs?|what\s+tabs|which\s+chats|which\s+platforms\s+are\s+open|open\s+splits|open\s+windows\s+in\s+desk\s*hub)\b/i,
    ],
    negative: [],
    scoreBoost: 3,
  },
  read_capture: {
    positive: [
      /\b(capture|captured\s+chat|saved\s+chat|library\s+capture|cap-[a-z0-9-]+|last\s+capture|latest\s+capture)\b/i,
    ],
    negative: [/\bscreenshot\s+capture\s+tool\b/i],
    scoreBoost: 3,
  },
  list_downloads: {
    positive: [
      /\b(downloads?|downloaded\s+files?|recent\s+files\s+i\s+saved|library\s+downloads|files\s+downloaded)\b/i,
    ],
    negative: [/\bdownload\s+link\s+for\b/i],
    scoreBoost: 3,
  },
  search_ltm: {
    positive: [
      /\b(remember|long[- ]term\s+memory|what\s+do\s+you\s+know\s+about\s+me|my\s+preferences?|did\s+i\s+tell\s+you|recall\s+(?:my|saved)|search\s+(?:my\s+|saved\s+)?memory|saved\s+memory|from\s+memory)\b/i,
    ],
    negative: [/\bcomputer\s+memory\b|\bram\s+memory\b/i],
    scoreBoost: 3,
  },
  browser_search: {
    positive: [
      /\b(search\s+(?:the\s+)?web|search\s+online|look\s+up\s+online|google|duckduckgo|browse|latest\s+news|current\s+price|weather\s+in|docs?\s+online|internet|web\s+page)\b/i,
      /\bhttps?:\/\/\S+/i,
    ],
    negative: [/\blocal\s+memory\b|\bopen\s+chats?\b|\blibrary\s+downloads?\b/i],
    scoreBoost: 4,
  },
  browser_open: {
    positive: [
      /\bhttps?:\/\/\S+/i,
      /\b(open\s+(?:url|link|website|page|site)|visit\s+https?:|go\s+to\s+https?:|check\s+(?:website|url)|browse|search\s+(?:the\s+)?web|look\s+up\s+online)\b/i,
    ],
    negative: [],
    scoreBoost: 4,
  },
  browser_read: {
    positive: [
      /\bhttps?:\/\/\S+/i,
      /\b(read\s+(?:that|this|the)?\s*(?:page|website|article|url)|summarize\s+(?:that|this|the)?\s*(?:page|website|url)|what\s+does\s+(?:the|that)\s+page\s+say|browse|search\s+(?:the\s+)?web|look\s+up\s+online)\b/i,
    ],
    negative: [/\bread\s+(?:my\s+)?(?:latest\s+|last\s+)?capture\b|\bclipboard\b/i],
    scoreBoost: 3,
  },
  browser_click: {
    positive: [
      /\b(click\s+(?:on\s+)?(?:e\d+|link|button|result|ref)|press\s+(?:link|button)\s+e\d+|open\s+(?:result|link)\s+e?\d+|follow\s+link)\b/i,
    ],
    negative: [],
    scoreBoost: 4,
  },
  browser_back: {
    positive: [
      /\b(go\s+back|previous\s+page|browser\s+back|back\s+to\s+results)\b/i,
    ],
    negative: [],
    scoreBoost: 4,
  },
};

function scoreToolForPrompt(toolId, promptText) {
  const rule = TOOL_RULES[toolId];
  if (!rule) return 0;
  for (const neg of rule.negative) {
    if (neg.test(promptText)) return 0;
  }
  let score = 0;
  for (const pos of rule.positive) {
    if (pos.test(promptText)) {
      score += rule.scoreBoost;
    }
  }
  return score;
}

function selectTools({ messages = [], toolRegistry = null, toolsEnabled = true, maxCandidates = MAX_TOOL_CANDIDATES } = {}) {
  if (!toolsEnabled || !toolRegistry) return [];
  const registered = toolRegistry.list();
  if (registered.length === 0) return [];

  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const promptText = String(lastUser?.content || '').trim();
  if (!promptText) return [];

  const scored = [];
  for (const tool of registered) {
    const score = scoreToolForPrompt(tool.id, promptText);
    if (score > 0) {
      scored.push({ id: tool.id, score });
    }
  }

  scored.sort((a, b) => (b.score - a.score) || a.id.localeCompare(b.id));
  return scored.slice(0, Math.min(maxCandidates, MAX_TOOL_CANDIDATES)).map((s) => s.id);
}

module.exports = {
  MAX_TOOL_CANDIDATES,
  TOOL_RULES,
  scoreToolForPrompt,
  selectTools,
};
