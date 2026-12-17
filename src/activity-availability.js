// A story with at least one effectively generated comic keeps the activity buttons available
// before the story ends, regardless of the administration setting. The list comes from /api/comics,
// where generatedStyleCount uses the same effective-generation criterion as the saved-comics sorting.
export function generatedComicStoryIds(comics = []) {
  if (!Array.isArray(comics)) return [];
  return [...new Set(comics
    .filter(item => item && typeof item.storyId === 'string' && Number(item.generatedStyleCount) > 0)
    .map(item => item.storyId))];
}

export function activitiesEarlyAvailable(showActivitiesEarly, hasGeneratedComic) {
  return Boolean(showActivitiesEarly) || Boolean(hasGeneratedComic);
}

