import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  activitiesEarlyAvailable, generatedComicStoryIds, generatedVideoStoryIds, videoEarlyAvailable,
} from '../src/activity-availability.js';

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

const videoIds = generatedVideoStoryIds([
  { storyId:'a', generatedVideoCount:1 },
  { storyId:'a', generatedVideoCount:1 },
  { storyId:'b', generatedVideoCount:0 },
  { storyId:'c' },
  { storyId:'d', generatedVideoCount:'2' },
  null,
  { storyId:42, generatedVideoCount:3 },
]);
assert.deepEqual(videoIds, ['a', 'd'], 'only stories with generatedVideoCount above zero count, once each');
assert.deepEqual(generatedVideoStoryIds(null), [], 'a missing video list means no generated stories');
assert.deepEqual(generatedVideoStoryIds({ videos:[] }), [], 'a non-list payload has no generated stories');

assert.equal(activitiesEarlyAvailable(false, false), false);
assert.equal(activitiesEarlyAvailable(true, false), true);
assert.equal(activitiesEarlyAvailable(false, true), true, 'a generated comic makes the activities available early');
assert.equal(activitiesEarlyAvailable(true, true), true);

assert.equal(videoEarlyAvailable(false, false), false);
assert.equal(videoEarlyAvailable(true, false), true);
assert.equal(videoEarlyAvailable(false, true), true, 'a generated video makes the video button available early');
assert.equal(videoEarlyAvailable(true, true), true);

const read = file => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
const [store, main, pages, player, comic, video] = await Promise.all([
  read('store.js'), read('main.jsx'), read('pages.jsx'), read('player.jsx'), read('comic.jsx'), read('video.jsx'),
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
assert.match(comic, /if \(body\.comic\?\.status !== 'generating'\) void loadGeneratedComicStories\(\);[\s\S]*?\}, \[generatingStyleIds, story\.id, selectedStyleId\]\)/,
  'finishing a comic generation refreshes the generated-comic list');

assert.match(store, /generatedVideoStories: \[\],/,
  'generated video stories live in application state');
assert.equal(/const DEFAULTS = \{[\s\S]*?\};/.exec(store)?.[0].includes('generatedVideoStories'), false,
  'the generated-video list is not persisted with personal settings');
assert.match(store, /export async function loadGeneratedVideoStories\(\)[\s\S]*?fetch\('\/api\/videos'\)[\s\S]*?generatedVideoStoryIds\(body\.videos\)/,
  'the global list is built from /api/videos with the shared criterion');
assert.match(main, /useEffect\(\(\) => \{ void loadGeneratedVideoStories\(\); \}, \[\]\)/,
  'the application loads the generated-video list on start');
assert.equal((pages.match(/videoEarlyAvailable\(s\.showActivitiesEarly,/g) || []).length, 2,
  'the story and recording pages both ignore the setting for stories with a generated video');
// the player's bar keeps the room it had: the video button sits on the story and recording pages,
// next to the comic one, and never in the dock
assert.equal(/video-launch|StoryVideo|videoEarlyAvailable/.test(player), false,
  'the player has no video button and no video dialog');
assert.equal((pages.match(/\{videoAvailable && <button type="button" class="btn ghost" title=\{t\.videoOpen\} onClick=\{\(\) => setVideoOpen\(true\)\}>\{t\.videoOpenShort\}<\/button>\}/g) || []).length, 2,
  'the story and recording pages show the video button next to the comic one');
assert.equal((video.match(/void loadGeneratedVideoStories\(\);/g) || []).length, 2,
  'finishing and deleting a video refresh the generated-video list');
assert.match(video, /setError\(messageFor\(payload\.video\?\.error, payload\.video\?\.diagnostic\)\);/,
  'cancelling a generation says that it was stopped and what was kept');
assert.match(video, /video\.status === 'complete' && !video\.error \? ui\.videoTimingTitle : ui\.videoTimingLastAttempt/,
  'the time summary is the generation time only for a run that finished without an error');
assert.match(video, /videoErrorMessage\(code, lang, diagnostic \|\| \{\}, ui\)/,
  'a saved video without a diagnostic (null) shows no failure message');

console.log('Activity availability: existing generated comics and videos keep their buttons early regardless of the setting.');
