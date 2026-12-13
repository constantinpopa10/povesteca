export const DEFAULT_COMIC_STORY_FREEDOM = 'faithful';

export const COMIC_STORY_FREEDOM_LEVELS = Object.freeze([
  { id:'faithful', labelKey:'adminComicStoryFreedomFaithful' },
  { id:'light', labelKey:'adminComicStoryFreedomLight' },
  { id:'medium', labelKey:'adminComicStoryFreedomMedium' },
  { id:'high', labelKey:'adminComicStoryFreedomHigh' },
  { id:'unrelated', labelKey:'adminComicStoryFreedomUnrelated' },
]);

export function isComicStoryFreedom(id) {
  return COMIC_STORY_FREEDOM_LEVELS.some(level => level.id === id);
}
