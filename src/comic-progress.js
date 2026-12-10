export function getComicImageProgress(comic) {
  const panels = comic?.pages?.flatMap(page => page.panels || []) || [];
  const total = panels.length || comic?.panelCount || 0;
  const generated = panels.filter(panel => Boolean(panel?.artwork)).length;
  const firstMissing = panels.findIndex(panel => !panel?.artwork);
  const currentImage = Number.isInteger(comic?.currentImage) && comic.currentImage > 0 && total > 0
    ? Math.min(comic.currentImage, total) : firstMissing >= 0 ? firstMissing + 1 : null;
  return { generated, total, remaining:Math.max(0, total - generated), currentImage };
}
