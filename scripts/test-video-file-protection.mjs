import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStoryVideoFileProtection, removeUnreferencedStoryVideos } from './story-video-store.mjs';

const root = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'Temp', 'opencode');
await mkdir(root, { recursive:true });
const dir = await mkdtemp(path.join(root, 'video-file-protection-'));
try {
  const filename = 'a'.repeat(64) + '.mp4';
  const ref = `asset:${filename}`;
  await writeFile(path.join(dir, filename), 'original');
  const protection = createStoryVideoFileProtection();
  const releaseFirst = protection.protect([ref]);
  const releaseSecond = protection.protect([ref]);

  // The replacement's previousVideo was removed from memory for an in-flight commit. A
  // concurrent cleanup for another video sees no record reference to the shared old file.
  const replacement = { status:'complete', clips:[] };
  const videos = { first:{ style:replacement } };
  let rejectCommit;
  const commit = new Promise((_, reject) => { rejectCommit = reject; });
  const restored = commit.catch(() => { videos.first.style = { status:'complete', clips:[{ file:ref }] }; });
  await removeUnreferencedStoryVideos([ref], videos, dir, protection);
  assert.equal(await readFile(path.join(dir, filename), 'utf8'), 'original');
  releaseFirst();
  releaseFirst();
  await removeUnreferencedStoryVideos([ref], videos, dir, protection);
  assert.equal(await readFile(path.join(dir, filename), 'utf8'), 'original', 'second in-flight holder protects it');
  rejectCommit(new Error('simulated failed commit'));
  await restored;
  releaseSecond();
  await removeUnreferencedStoryVideos([ref], videos, dir, protection);
  assert.equal(await readFile(path.join(dir, filename), 'utf8'), 'original', 'restored record protects it');
  videos.first.style.clips = [];
  await removeUnreferencedStoryVideos([ref], videos, dir, protection);
  await assert.rejects(readFile(path.join(dir, filename)), { code:'ENOENT' });
} finally {
  await rm(dir, { recursive:true, force:true });
}
console.log('Concurrent shared-video protection passed.');
