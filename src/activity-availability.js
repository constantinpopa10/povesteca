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

// The same rule for videos: a story with at least one effectively generated video keeps the video
// button available before the story ends, whatever the administration setting says. The list
// comes from /api/videos, where generatedVideoCount counts only complete videos whose clip files
// are still on disk.
export function generatedVideoStoryIds(videos = []) {
  if (!Array.isArray(videos)) return [];
  return [...new Set(videos
    .filter(item => item && typeof item.storyId === 'string' && Number(item.generatedVideoCount) > 0)
    .map(item => item.storyId))];
}

// Only the video button: a saved video never unlocks the questions or the comic.
export function videoEarlyAvailable(showActivitiesEarly, hasGeneratedVideo) {
  return Boolean(showActivitiesEarly) || Boolean(hasGeneratedVideo);
}

