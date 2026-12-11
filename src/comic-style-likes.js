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

export function orderComicStylesByLikes(styles, likedStyleIds) {
  const liked = new Set(likedStyleIds);
  return [...styles].sort((a, b) => Number(liked.has(b.id)) - Number(liked.has(a.id)));
}
