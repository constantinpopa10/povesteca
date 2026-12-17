import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DEFAULT_COMIC_SORT, sortSavedComicStories } from '../src/comic-sort.js';
import { DICT } from '../src/i18n.js';

const source = await readFile(new URL('../src/comic.jsx', import.meta.url), 'utf8');
const data = await readFile(new URL('../src/data.js', import.meta.url), 'utf8');
const pages = await readFile(new URL('../src/pages.jsx', import.meta.url), 'utf8');
const server = await readFile(new URL('./povesteca-server.mjs', import.meta.url), 'utf8');
const savedComics = source.match(
  /export function SavedComics\([\s\S]*?(?=\nexport function ComicLibrary\()/,
)?.[0];

assert.ok(savedComics, 'SavedComics component exists');
assert.match(savedComics, /const\s+\[ui\]\s*=\s*useT\(\)/,
  'SavedComics obtains the UI strings before rendering localized labels');
assert.match(savedComics, /ui\.comicReplayAudio/,
  'the saved-comic replay label is localized');
assert.match(savedComics, /ui\.comicViewSaved/,
  'the saved-comic view label is localized');
assert.match(savedComics, /aria-label=\{`\$\{story\.title\}: \$\{ui\.comicViewSaved\}`\}/,
  'each repeated view action names its story for assistive technology');
assert.match(savedComics, /class="btn ghost comic-saved-view"[\s\S]*?\{ui\.comicViewShort\}/,
  'the visible action is short instead of repeating the full label in every card');
assert.match(savedComics, /fetch\('\/api\/comics'\)[\s\S]*?fetch\('\/api\/app-settings'\)/,
  'the saved-comics page loads the same initial style settings as the comic viewer');
assert.match(savedComics, /const thumb = savedStoryThumbnail\(story, savedByStory\.get\(story\.id\), initialStyle, ratings\)/,
  'each saved-comic card resolves the story thumbnail from the story page cover and its saved comics');
assert.match(savedComics, /<Cover src=\{thumb\}/,
  'the existing story thumbnail is shown when the story has one');
assert.match(savedComics, /data-initial=\{story\.title\[0\]\}/,
  'a story without any existing thumbnail gets only a neutral initial placeholder');
assert.match(source, /function savedStoryThumbnail\(story, saved = \[\], initialStyle = DEFAULT_COMIC_STYLE, ratings = \{\}\)[\s\S]*?storyPageCover\(story, ratings\)[\s\S]*?cover\(v, 240\)[\s\S]*?item\?\.thumbnail[\s\S]*?item\.styleId === initialStyle/,
  'cards show the cover of the story page first, then a real catalog cover, then the existing artwork opened by the viewer');
assert.match(source, /import \{[^}]*storyPageCover[^}]*\} from '\.\/data\.js'/,
  'the card takes the cover from the helper the story page uses');
assert.match(data, /export function storyPageCover\(story, ratings = \{\}, all = false, size = 240\)[\s\S]*?best \? cover\(best, size\) : storyCover\(story, size\)/,
  'the shared helper returns exactly the picture of the story page');
assert.match(pages, /<Cover src=\{storyPageCover\(story, s\.ratings, all, 240\)\}/,
  'the story page shows its cover through the shared helper');
assert.match(source, /function enabledComicStyles\(settings = \{\}\)/,
  'viewer and cards share one enabled-style computation');
assert.match(source, /function initialComicStyleId\(styles\)/,
  'viewer and cards share one initial-style selection');
assert.match(source, /const initialStyle = initialComicStyleId\(styles\)/,
  'the comic viewer picks its initial style with the shared helper');
assert.match(server, /function firstComicArtwork\(comic\)[\s\S]*?comicImageUrl\(panel\.artwork\)/,
  'the saved-comic list resolves the first artwork of each saved comic');
assert.match(server, /const thumbnail = await firstComicArtwork\(item\)/,
  'the saved-comic list checks artwork availability before returning a thumbnail');
assert.match(server, /\.\.\.\(thumbnail \? \{ thumbnail \} : \{\}\)/,
  'saved-comic list items include their existing thumbnail');

// Saved-comic sorting: one control beside the list, newest generated first by default, labels in both languages.
assert.match(savedComics, /const \[sort, setSort\] = useState\(DEFAULT_COMIC_SORT\)/,
  'the saved-comics list starts on the default order');
assert.match(savedComics, /sortSavedComicStories\(available, sort, \{[\s\S]*?savedByStory,[\s\S]*?minutesOf:[\s\S]*?versionById\.get\(replayByStory\.get\(storyId\)\)[\s\S]*?bestVersion\(storyId, ratings\)[\s\S]*?Math\.round\(\(version\?\.duration \|\| 0\) \/ 60\)/,
  'the list is ordered by the shared helper from the saved comics and the story minutes as fmtDur shows them');
assert.match(savedComics, /<Pick label=\{ui\.sortBy\} value=\{sort\} items=\{Object\.entries\(ui\.comicSorts\)\} onPick=\{setSort\} \/>/,
  'one localized sort control sits beside the saved-comics heading');
assert.match(savedComics, /<ul class="comic-saved-list">\{shownStories\.map\(story => \{/,
  'the cards render in the chosen order');
const sortKeys = ['noi', 'vechi', 'stiluri-multe', 'stiluri-putine', 'lungi', 'scurte'];
assert.equal(DEFAULT_COMIC_SORT, 'noi', 'the page opens with the newest generated comics first');
assert.deepEqual(Object.keys(DICT.ro.comicSorts), sortKeys, 'Romanian sort labels cover every criterion and direction');
assert.deepEqual(Object.keys(DICT.en.comicSorts), sortKeys, 'English sort labels cover the same choices');
assert.match(server, /async function isEffectivelyGeneratedComic\(comic\)[\s\S]*?comic\?\.status !== 'complete'[\s\S]*?panels\.some\(panel => typeof panel\?\.artwork !== 'string' \|\| !panel\.artwork\)[\s\S]*?fs\.access\(path\.join\(COMIC_IMAGES_DIR, filename\)\)[\s\S]*?checks\.every\(Boolean\)/,
  'a style counts only when its comic is complete and every panel artwork file exists on the server');
assert.match(server, /async function generatedComicStats\(storyId\)[\s\S]*?createdAt \|\| comic\.updatedAt \|\| 0[\s\S]*?Math\.max\(\.\.\.times\)/,
  'the story date is the latest generation among its effectively generated styles');
assert.match(server, /createdAt:item\.createdAt,[\s\S]*?generatedAt:stat\.generatedAt,[\s\S]*?generatedStyleCount:stat\.generatedStyleCount,[\s\S]*?\.\.\.\(thumbnail \? \{ thumbnail \} : \{\}\)/,
  'the list carries the story generation date and its generated-style count');

const stories = ['a', 'b', 'c', 'd'].map(id => ({ id }));
const savedByStory = new Map([
  ['a', [{ generatedAt: 30, generatedStyleCount: 2 }]],
  ['b', [{ generatedAt: 10, generatedStyleCount: 5 }]],
  ['c', [{ createdAt: 20, generatedAt: 25, generatedStyleCount: 1 }, { createdAt: 21, generatedAt: 25, generatedStyleCount: 1 }]],
  ['d', [{ updatedAt: 5, generatedStyleCount: 3 }]],
]);
const minutes = { a: 7, b: 3, c: 15, d: 3 };
const opts = { savedByStory, minutesOf: (id) => minutes[id] };
const ids = (list) => list.map(story => story.id);
assert.deepEqual(ids(sortSavedComicStories(stories, DEFAULT_COMIC_SORT, opts)), ['a', 'c', 'b', 'd'],
  'the default order is the newest generated comic first, falling back to updatedAt when generatedAt is missing');
assert.notEqual(sortSavedComicStories(stories, DEFAULT_COMIC_SORT, opts), stories,
  'sorting returns a new list instead of reusing the server array');
assert.deepEqual(ids(sortSavedComicStories(stories, 'noi', opts)), ['a', 'c', 'b', 'd'],
  'newest first');
assert.deepEqual(ids(sortSavedComicStories(stories, 'vechi', opts)), ['d', 'b', 'c', 'a'],
  'oldest first');
assert.deepEqual(ids(sortSavedComicStories(stories, 'stiluri-multe', opts)), ['b', 'd', 'a', 'c'],
  'most effectively generated styles first');
assert.deepEqual(ids(sortSavedComicStories(stories, 'stiluri-putine', opts)), ['c', 'a', 'd', 'b'],
  'fewest effectively generated styles first');
assert.deepEqual(ids(sortSavedComicStories(stories, 'lungi', opts)), ['c', 'a', 'b', 'd'],
  'longest stories first in minutes, equal lengths keep the default newest order');
assert.deepEqual(ids(sortSavedComicStories(stories, 'scurte', opts)), ['b', 'd', 'a', 'c'],
  'shortest stories first in minutes, equal lengths keep the default newest order');
assert.deepEqual(ids(stories), ['a', 'b', 'c', 'd'], 'sorting never changes the source list');

console.log('Comic library: localized saved-comic labels, existing story thumbnails and sorting are in place.');
