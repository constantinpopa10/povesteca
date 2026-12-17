import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/comic.jsx', import.meta.url), 'utf8');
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
assert.match(savedComics, /const thumb = savedStoryThumbnail\(story, savedByStory\.get\(story\.id\), initialStyle\)/,
  'each saved-comic card resolves the story thumbnail from its saved comics and the viewer style');
assert.match(savedComics, /<Cover src=\{thumb\}/,
  'the existing story thumbnail is shown when the story has one');
assert.match(savedComics, /data-initial=\{story\.title\[0\]\}/,
  'a story without any existing thumbnail gets only a neutral initial placeholder');
assert.match(source, /function savedStoryThumbnail\(story, saved = \[\], initialStyle = DEFAULT_COMIC_STYLE\)[\s\S]*?item\?\.thumbnail[\s\S]*?item\.styleId === initialStyle[\s\S]*?storyCover\(story, 180\)[\s\S]*?cover\(v, 180\)/,
  'cards use the existing artwork opened by the viewer, then an existing catalog cover');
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
