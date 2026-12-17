import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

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

console.log('Comic library: localized saved-comic labels and existing story thumbnails are rendered.');
