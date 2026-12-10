import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COMIC_PILOT } from './comic-pilot.mjs';

const stories = JSON.parse(await readFile(new URL('../catalog/stories.json', import.meta.url), 'utf8'));
const versions = JSON.parse(await readFile(new URL('../catalog/versions.json', import.meta.url), 'utf8'));
assert.ok(COMIC_PILOT.length >= 5 && COMIC_PILOT.length <= 10);
for (const id of COMIC_PILOT) {
  const story = stories.find(item => item.id === id);
  assert.ok(story, `Missing pilot story ${id}`);
  assert.ok(story.summary?.ro?.trim().length >= 400, `Pilot summary too short: ${id}`);
  assert.ok(versions.some(item => item.storyId === id), `No playable recording for ${id}`);
}
console.log(`Comic pilot passed: ${COMIC_PILOT.length} curated stories have substantial summaries and recordings.`);
