import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { activitiesEarlyAvailable, generatedComicStoryIds } from '../src/activity-availability.js';

const ids = generatedComicStoryIds([
  { storyId:'a', generatedStyleCount:2 },
  { storyId:'a', generatedStyleCount:2 },
  { storyId:'b', generatedStyleCount:0 },
  { storyId:'c' },
  { storyId:'d', generatedStyleCount:'1' },
  null,
  { storyId:42, generatedStyleCount:3 },
]);
assert.deepEqual(ids, ['a', 'd'], 'only stories with generatedStyleCount above zero count, once each');
assert.deepEqual(generatedComicStoryIds(null), [], 'a missing comic list means no generated stories');
assert.deepEqual(generatedComicStoryIds({ comics:[] }), [], 'a non-list payload has no generated stories');

assert.equal(activitiesEarlyAvailable(false, false), false);
assert.equal(activitiesEarlyAvailable(true, false), true);
assert.equal(activitiesEarlyAvailable(false, true), true, 'a generated comic makes the activities available early');
assert.equal(activitiesEarlyAvailable(true, true), true);

const read = file => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
const [store, main, pages, player, comic] = await Promise.all([
  read('store.js'), read('main.jsx'), read('pages.jsx'), read('player.jsx'), read('comic.jsx'),
]);
assert.match(store, /generatedComicStories: \[\],/,
  'generated comic stories live in application state');
assert.equal(/const DEFAULTS = \{[\s\S]*?\};/.exec(store)?.[0].includes('generatedComicStories'), false,
  'the generated-comic list is not persisted with personal settings');
assert.match(store, /export async function loadGeneratedComicStories\(\)[\s\S]*?fetch\('\/api\/comics'\)[\s\S]*?generatedComicStoryIds\(body\.comics\)/,
  'the global list is built from /api/comics with the shared criterion');
assert.match(main, /useEffect\(\(\) => \{ void loadGeneratedComicStories\(\); \}, \[\]\)/,
  'the application loads the generated-comic list on start');
assert.equal((pages.match(/activitiesEarlyAvailable\(s\.showActivitiesEarly,/g) || []).length, 2,
  'the story and recording pages both ignore the setting for stories with a generated comic');
assert.equal(pages.includes('const comicAvailable = s.showActivitiesEarly'), false,
  'no page reads the administration setting directly anymore');
assert.match(player, /const activitiesEarly = Boolean\(story\) && activitiesEarlyAvailable\(s\.showActivitiesEarly,[\s\S]*?s\.generatedComicStories\.includes\(story\.id\)\)/,
  'the player derives early activities from the setting or an existing generated comic');
assert.match(player, /const comicEligible = Boolean\(story\) && \(p\.status === 'ended' \|\| activitiesEarly\)/,
  'the comic button in the player uses the early activities rule');
assert.match(player, /\{?\(p\.status === 'ended' \|\| activitiesEarly\) && <button type="button" class="btn ghost small cast-button quiz-launch"/,
  'the questions button in the player uses the same early activities rule');
assert.equal(player.includes('s.showActivitiesEarly)'), false,
  'the player no longer checks the administration setting at each button');
assert.match(comic, /setPage\(0\);\s*void loadGeneratedComicStories\(\);/,
  'deleting comic images refreshes the generated-comic list');
assert.match(comic, /void loadGeneratedComicStories\(\);[\s\S]*?\}, \[comic\?\.status, story\.id, selectedStyleId\]\)/,
  'finishing a comic generation refreshes the generated-comic list');

console.log('Activity availability: existing generated comics keep activities early regardless of the setting.');
