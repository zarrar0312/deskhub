// Pure horizontal stage calculation & snapping math (E-23).
// Splits are grouped into screen-width stages (max 4 per stage);
// the last stage is always pinned flush right so there is never an empty right gap.

const DEFAULT_MAX_PER_STAGE = 4;
const DEFAULT_MIN_PANE_WIDTH = 250;
const RESIZER_WIDTH = 4;

function computeStageMetrics({
  totalSplits,
  viewportWidth,
  minPaneWidth = DEFAULT_MIN_PANE_WIDTH,
  maxPerStage = DEFAULT_MAX_PER_STAGE,
  resizerWidth = RESIZER_WIDTH,
}) {
  const n = Math.max(0, Number(totalSplits) || 0);
  const vp = Math.max(0, Number(viewportWidth) || 0);
  if (n === 0 || vp <= 0) {
    return {
      totalSplits: n,
      viewportWidth: vp,
      visiblePerStage: 1,
      totalStages: 1,
      paneWidth: vp,
      totalContentWidth: vp,
    };
  }

  const capacity = Math.max(1, Math.min(maxPerStage, Math.floor(vp / minPaneWidth) || 1));
  const visiblePerStage = Math.min(n, capacity);
  const totalStages = Math.max(1, Math.ceil(n / visiblePerStage));
  const gapsInStage = Math.max(0, visiblePerStage - 1) * resizerWidth;
  const paneWidth = Math.max(120, (vp - gapsInStage) / visiblePerStage);
  const totalGaps = Math.max(0, n - 1) * resizerWidth;
  const totalContentWidth = n * paneWidth + totalGaps;

  return {
    totalSplits: n,
    viewportWidth: vp,
    visiblePerStage,
    totalStages,
    paneWidth,
    totalContentWidth,
  };
}

function getStageRange(stageIndex, metrics) {
  const { totalSplits, visiblePerStage, totalStages } = metrics;
  if (totalSplits <= 0) return { start: 0, end: 0 };
  const clamped = Math.max(0, Math.min(totalStages - 1, stageIndex));
  if (clamped === totalStages - 1) {
    const start = Math.max(0, totalSplits - visiblePerStage);
    return { start, end: totalSplits - 1 };
  }
  const start = clamped * visiblePerStage;
  const end = Math.min(totalSplits - 1, start + visiblePerStage - 1);
  return { start, end };
}

function getStageScrollLeft(stageIndex, metrics, resizerWidth = RESIZER_WIDTH) {
  const { viewportWidth, totalStages, paneWidth, totalContentWidth } = metrics;
  if (totalStages <= 1 || totalContentWidth <= viewportWidth) return 0;
  const clamped = Math.max(0, Math.min(totalStages - 1, stageIndex));
  const maxScroll = Math.max(0, totalContentWidth - viewportWidth);
  if (clamped === totalStages - 1) return maxScroll;
  const { start } = getStageRange(clamped, metrics);
  return Math.min(maxScroll, Math.round(start * (paneWidth + resizerWidth)));
}

function findNearestStage(scrollLeft, metrics, resizerWidth = RESIZER_WIDTH) {
  let bestStage = 0;
  let bestDist = Infinity;
  for (let s = 0; s < metrics.totalStages; s += 1) {
    const pos = getStageScrollLeft(s, metrics, resizerWidth);
    const dist = Math.abs(scrollLeft - pos);
    if (dist < bestDist) {
      bestDist = dist;
      bestStage = s;
    }
  }
  return bestStage;
}

function stageForSplitIndex(splitIndex, currentStage, metrics) {
  if (metrics.totalSplits <= 0 || metrics.totalStages <= 1) return 0;
  const idx = Math.max(0, Math.min(metrics.totalSplits - 1, splitIndex));
  const cur = Math.max(0, Math.min(metrics.totalStages - 1, currentStage));

  // If the target split is already fully visible in the current stage, do not move.
  const curRange = getStageRange(cur, metrics);
  if (idx >= curRange.start && idx <= curRange.end) {
    return cur;
  }

  let bestStage = cur;
  let bestDist = Infinity;
  for (let s = 0; s < metrics.totalStages; s += 1) {
    const r = getStageRange(s, metrics);
    if (idx >= r.start && idx <= r.end) {
      const dist = Math.abs(s - cur);
      if (dist < bestDist) {
        bestDist = dist;
        bestStage = s;
      }
    }
  }
  return bestStage;
}

module.exports = {
  DEFAULT_MAX_PER_STAGE,
  DEFAULT_MIN_PANE_WIDTH,
  RESIZER_WIDTH,
  computeStageMetrics,
  getStageRange,
  getStageScrollLeft,
  findNearestStage,
  stageForSplitIndex,
};
