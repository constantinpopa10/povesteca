// How many pages a comic has and how many panels sit on each page. The defaults keep the original
// four pages of four panels, so an installation that never touches these settings generates exactly
// what it did before.
export const DEFAULT_COMIC_PAGES = 4;
export const DEFAULT_COMIC_PANELS_PER_PAGE = 4;
export const DEFAULT_COMIC_MAX_PAGES = 20;
// Safety ceilings for the administration settings: the user maximum can be lowered or raised up to this.
export const COMIC_PAGES_LIMIT = 50;
export const COMIC_PANELS_PER_PAGE_LIMIT = 12;

export function isComicPages(value, max = COMIC_PAGES_LIMIT) {
  return Number.isInteger(value) && value >= 1 && value <= max;
}

export function isComicPanelsPerPage(value) {
  return Number.isInteger(value) && value >= 1 && value <= COMIC_PANELS_PER_PAGE_LIMIT;
}

// What someone typed into a page or panel box: digits only, with nothing else around them.
export function parseComicCount(text) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!/^[0-9]{1,4}$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= 1 ? value : null;
}
