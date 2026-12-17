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
