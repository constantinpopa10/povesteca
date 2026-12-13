import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/comic.jsx', import.meta.url), 'utf8');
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

console.log('Comic library: localized saved-comic labels have a UI context.');
