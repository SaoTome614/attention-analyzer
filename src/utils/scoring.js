const MIN_RT_MS = 200;
const MAX_RT_MS = 1200;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function formatPercentage(value) {
  return value.toFixed(1);
}

export function reactionTimeToScore(reactionMs) {
  if (!Number.isFinite(reactionMs) || reactionMs <= 0) {
    return 0;
  }

  const normalized = 1 - ((reactionMs - MIN_RT_MS) / (MAX_RT_MS - MIN_RT_MS));
  return Math.round(clamp(normalized, 0, 1) * 1000) / 10;
}

export function buildInhibitoryComposite(averageReactionMs, redIgnoreRate) {
  const rtScore = reactionTimeToScore(averageReactionMs);
  return Math.round(((rtScore * 0.5) + (clamp(redIgnoreRate, 0, 100) * 0.5)) * 10) / 10;
}

export function buildSustainedComposite(averageReactionMs, accuracyRate) {
  const rtScore = reactionTimeToScore(averageReactionMs);
  return Math.round(((rtScore * 0.5) + (clamp(accuracyRate, 0, 100) * 0.5)) * 10) / 10;
}

export function buildMultiTaskComposite(clickScore, pushScore) {
  return Math.round(((clamp(clickScore, 0, 100) * 0.5) + (clamp(pushScore, 0, 100) * 0.5)) * 10) / 10;
}
