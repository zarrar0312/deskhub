// Spec 12 — Local deterministic matching engine for Desk Hub top search bar.
// Order: exact -> prefix -> word start -> typo (1 edit for 4-7 letters, 2 for 8+) -> most used.
// No AI, no embeddings, no network calls. Use counts stay strictly in localStorage.

const USE_COUNTS_KEY = 'deskhub.searchUseCounts.v1';

function loadSearchUseCounts() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(USE_COUNTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function recordToolUse(id) {
  const counts = loadSearchUseCounts();
  if (!id || typeof id !== 'string') return counts;
  const next = { ...counts, [id]: (Number(counts[id]) || 0) + 1 };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(USE_COUNTS_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota/privacy mode failures; keep in-memory counts for this render.
  }
  return next;
}

function getHostname(item) {
  if (!item) return '';
  if (item.kind === 'local' || item.isLocal) {
    return String(item.domain || 'On this PC 127.0.0.1').toLowerCase();
  }
  try {
    return new URL(item.startUrl).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return String(item.startUrl || '').toLowerCase();
  }
}

// Optimal string alignment (Damerau-Levenshtein) treats adjacent transpositions like "cluade" as 1 edit.
function editDistance(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

function typoScore(query, name, words) {
  const len = query.length;
  if (len < 4) return 0;
  const maxEdits = len <= 7 ? 1 : 2;
  const candidates = [name, ...words];
  let bestDist = Infinity;

  for (const cand of candidates) {
    if (!cand || Math.abs(cand.length - len) > maxEdits) continue;
    const dist = editDistance(query, cand);
    if (dist <= maxEdits && dist < bestDist) {
      bestDist = dist;
    }
  }

  if (bestDist === Infinity) return 0;
  // 1 edit -> 270, 2 edits -> 240 (always below word start 300)
  return 300 - bestDist * 30;
}

function scoreToolMatch(item, rawQuery) {
  const query = String(rawQuery || '').trim().toLowerCase();
  if (!query) return 1;

  const name = String(item?.name || '').toLowerCase();
  const words = name.split(/[\s.-]+/).filter(Boolean);

  // 1. Exact
  if (name === query) return 500;
  // 2. Prefix
  if (name.startsWith(query)) return 400;
  // 3. Word start
  if (words.some((w) => w.startsWith(query))) return 300;
  // 4. Typo (1 edit for 4-7 letters, 2 edits for 8+)
  const typo = typoScore(query, name, words);
  if (typo > 0) return typo;

  return 0;
}

function rankAndFilterTools(items, rawQuery, useCounts = {}) {
  const list = Array.isArray(items) ? items : [];
  const query = String(rawQuery || '').trim();
  const counts = useCounts && typeof useCounts === 'object' ? useCounts : {};

  if (!query) {
    return list;
  }

  const scored = [];
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    const score = scoreToolMatch(item, query);
    if (score > 0) {
      scored.push({
        item,
        score,
        uses: Number(counts[item?.id]) || 0,
        index: i,
      });
    }
  }

  scored.sort((a, b) => (b.score - a.score) || (b.uses - a.uses) || (a.index - b.index));
  return scored.map((entry) => entry.item);
}

function buildDemoQueries(items = []) {
  const preferred = ['Claude', 'ChatGPT'];
  const existingNames = new Set((items || []).map((i) => String(i?.name || '').trim()).filter(Boolean));
  const picked = preferred.filter((name) => existingNames.has(name));
  return [...(picked.length > 0 ? picked : preferred), 'Press Ctrl+K'];
}

export {
  USE_COUNTS_KEY,
  loadSearchUseCounts,
  recordToolUse,
  getHostname,
  editDistance,
  scoreToolMatch,
  rankAndFilterTools,
  buildDemoQueries,
};
