// The reader sees how long the current request has been running and how long the whole generation
// has taken; older comics without these marks simply show no elapsed time.
export function getComicProgressTiming(comic, now = Date.now()) {
  const startedAt = Number(comic?.startedAt);
  const stepStartedAt = Number(comic?.stepStartedAt);
  return {
    step:Number.isFinite(stepStartedAt) && stepStartedAt > 0 ? Math.max(0, now - stepStartedAt) : null,
    total:Number.isFinite(startedAt) && startedAt > 0 ? Math.max(0, now - startedAt) : null,
  };
}

export function formatComicDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '';
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  if (hours) return `${hours} h ${String(minutes).padStart(2, '0')} min`;
  if (minutes) return `${minutes} min ${String(rest).padStart(2, '0')} s`;
  return `${rest} s`;
}

export function getComicImageProgress(comic) {
  const panels = comic?.pages?.flatMap(page => page.panels || []) || [];
  const total = panels.length || comic?.panelCount || 0;
  const generated = panels.filter(panel => Boolean(panel?.artwork)).length;
  const firstMissing = panels.findIndex(panel => !panel?.artwork);
  const currentImage = Number.isInteger(comic?.currentImage) && comic.currentImage > 0 && total > 0
    ? Math.min(comic.currentImage, total) : firstMissing >= 0 ? firstMissing + 1 : null;
  return { generated, total, remaining:Math.max(0, total - generated), currentImage };
}

const IMAGE_ESTIMATES_KEY = 'povesteca.comic-image-estimates.v1';
const DEFAULT_IMAGE_ESTIMATE_MS = 90_000;

function estimateKey(provider, model) {
  return `${provider || 'unknown'}:${model || 'unknown'}`;
}

export function getComicImageEstimate(provider, model, storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage?.getItem(IMAGE_ESTIMATES_KEY) || '{}');
    const value = saved[estimateKey(provider, model)];
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_IMAGE_ESTIMATE_MS;
  } catch { return DEFAULT_IMAGE_ESTIMATE_MS; }
}

export function rememberComicImageDuration(provider, model, durationMs, storage = globalThis.localStorage) {
  if (!Number.isFinite(durationMs) || durationMs < 1000) return;
  try {
    const saved = JSON.parse(storage?.getItem(IMAGE_ESTIMATES_KEY) || '{}');
    const key = estimateKey(provider, model);
    // Smooth out unusually fast/slow requests rather than letting one dominate.
    saved[key] = Math.round(saved[key] ? saved[key] * 0.7 + durationMs * 0.3 : durationMs);
    storage?.setItem(IMAGE_ESTIMATES_KEY, JSON.stringify(saved));
  } catch { /* Storage can be disabled or full; progress remains usable with the fallback. */ }
}

export function getComicPanelProgress(comic, panelIndex, now, estimateMs) {
  const panels = comic?.pages?.flatMap(page => page.panels || []) || [];
  const panel = panels[panelIndex];
  if (panel?.artwork) return 100;
  if (comic?.status !== 'generating' || comic?.phase !== 'illustrating'
      || comic?.currentImage !== panelIndex + 1) return 0;
  if (Number.isFinite(comic.currentImageProgress))
    return Math.max(0, Math.min(99, Math.floor(comic.currentImageProgress)));
  const startedAt = Number(comic?.stepStartedAt);
  if (!Number.isFinite(startedAt) || startedAt <= 0) return 0;
  return Math.min(95, Math.floor(Math.max(0, now - startedAt) / estimateMs * 100));
}
