// Ordering for the saved-comic stories on “Benzi desenate”. The page opens with the newest
// generated comic first; picking another option only changes the order of the list.
export const DEFAULT_COMIC_SORT = 'noi';

// stories: the stories in their original order (objects with an id).
// savedByStory: Map(storyId -> saved comic items from GET /api/comics).
// minutesOf: (storyId) -> story length in minutes, as fmtDur shows it.
// Story date: generatedAt from the server, the latest createdAt of the styles whose generation
// was actually carried out (complete comic with every artwork file present). When an older
// server does not send generatedAt, the latest createdAt/updatedAt of the saved comics is used.
// Style count: generatedStyleCount from the server, counted with the same criterion as the date.
// Ties keep the default order (newest generated first).
export function sortSavedComicStories(stories, sort, { savedByStory, minutesOf }) {
  const metrics = new Map(stories.map((story, index) => {
    const saved = savedByStory.get(story.id) || [];
    const generated = saved.map(item => item.generatedAt).filter(Boolean);
    const date = saved.length
      ? (generated.length ? Math.max(...generated)
        : Math.max(...saved.map(item => item.createdAt || item.updatedAt || 0)))
      : 0;
    return [story.id, {
      index,
      date,
      styles: saved[0]?.generatedStyleCount ?? saved.length,
      length: minutesOf(story.id),
    }];
  }));
  const defaultOrder = [...stories].sort((x, y) => {
    const a = metrics.get(x.id), b = metrics.get(y.id);
    return (b.date - a.date) || (a.index - b.index);
  });
  const rank = new Map(defaultOrder.map((story, index) => [story.id, index]));
  const compare = {
    vechi: (a, b) => a.date - b.date,
    'stiluri-multe': (a, b) => b.styles - a.styles,
    'stiluri-putine': (a, b) => a.styles - b.styles,
    lungi: (a, b) => b.length - a.length,
    scurte: (a, b) => a.length - b.length,
  }[sort];
  if (!compare) return defaultOrder;
  return [...stories].sort((x, y) => {
    const a = metrics.get(x.id), b = metrics.get(y.id);
    return compare(a, b) || (rank.get(x.id) - rank.get(y.id));
  });
}
