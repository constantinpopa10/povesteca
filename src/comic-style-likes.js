import { isComicStyle } from './comic-styles.js';

export function normalizeComicStyleLikes(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value)
    .filter(([storyId, styles]) => typeof storyId === 'string' && Array.isArray(styles))
    .map(([storyId, styles]) => [
      storyId,
      [...new Set(styles.filter(isComicStyle))],
    ])
    .filter(([, styles]) => styles.length));
}

export function toggleComicStyleLike(likes, storyId, styleId) {
  if (typeof storyId !== 'string' || !isComicStyle(styleId)) return normalizeComicStyleLikes(likes);
  const next = normalizeComicStyleLikes(likes);
  const styles = new Set(next[storyId] || []);
  if (styles.has(styleId)) styles.delete(styleId);
  else styles.add(styleId);
  if (styles.size) next[storyId] = [...styles];
  else delete next[storyId];
  return next;
}

export function comicStyleLikesToOps(previous, next, at) {
  const before = normalizeComicStyleLikes(previous);
  const after = normalizeComicStyleLikes(next);
  const ops = [];
  for (const storyId of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const oldStyles = new Set(before[storyId] || []);
    const newStyles = new Set(after[storyId] || []);
    for (const styleId of new Set([...oldStyles, ...newStyles])) {
      const value = newStyles.has(styleId);
      if (value !== oldStyles.has(styleId))
        ops.push({ type:'comicStyleLike', storyId, styleId, value, at:at() });
    }
  }
  return ops;
}

export function missingComicStyleLikeOps(localLikes, sharedLikes, at) {
  const local = normalizeComicStyleLikes(localLikes);
  const ops = [];
  for (const [storyId, styles] of Object.entries(local)) {
    for (const styleId of styles) {
      if (!sharedLikes?.[storyId]?.[styleId])
        ops.push({ type:'comicStyleLike', storyId, styleId, value:true, at:at() });
    }
  }
  return ops;
}

export function comicStyleLikesFromShared(sharedLikes) {
  const likes = {};
  for (const [storyId, styles] of Object.entries(sharedLikes || {})) {
    if (!styles || typeof styles !== 'object' || Array.isArray(styles)) continue;
    const ordered = Object.entries(styles)
      .filter(([styleId, entry]) => isComicStyle(styleId) && entry?.value === true && Number.isFinite(entry.at))
      .sort((a, b) => b[1].at - a[1].at)
      .map(([styleId]) => styleId);
    if (ordered.length) likes[storyId] = ordered;
  }
  return normalizeComicStyleLikes(likes);
}

export function orderComicStylesByLikes(styles, likedStyleIds) {
  const liked = new Set(likedStyleIds);
  return [...styles].sort((a, b) => Number(liked.has(b.id)) - Number(liked.has(a.id)));
}
