import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'Temp', 'opencode');
await mkdir(root, { recursive:true });
const suite = await mkdtemp(path.join(root, 'video-recovery-'));
const hook = path.join(suite, 'hook.mjs');
await writeFile(hook, String.raw`
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const original = fs.promises.rename;
fs.promises.rename = async (from, to) => {
  if (process.env.TEST_FAIL_RECOVERY === '1' && String(to).endsWith('videos.json'))
    throw Object.assign(new Error('simulated recovery write failure'), { code:'EIO' });
  return original(from, to);
};
syncBuiltinESMExports();
globalThis.fetch = async () => { throw new Error('No external network in recovery test'); };
`);

const old = 'a'.repeat(64) + '.mp4';
const orphan = 'b'.repeat(64) + '.mp4';
const shared = 'c'.repeat(64) + '.mp4';
const unpublished = 'd'.repeat(64) + '.mp4';
const untracked = 'e'.repeat(64) + '.mp4';
const ref = name => 'asset:' + name;
const initial = {
  story1:{
    pixel:{ status:'generating', clips:[{ file:ref(orphan) }, { file:ref(shared) }],
      previousVideo:{ status:'complete', clips:[{ file:ref(old) }] } },
  },
  story2:{ acuarela:{ status:'complete', clips:[{ file:ref(shared) }] } },
};
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function runCase(fail, alreadyRestored = false) {
  const dir = await mkdtemp(path.join(suite, fail ? 'fail-' : 'success-'));
  const videoDir = path.join(dir, 'story-videos');
  await mkdir(videoDir);
  for (const filename of [old, orphan, shared, unpublished, untracked])
    await writeFile(path.join(videoDir, filename), filename);
  const snapshot = alreadyRestored
    ? { story1:{ pixel:{ status:'complete', clips:[{ file:ref(old) }] } }, story2:initial.story2 }
    : initial;
  await writeFile(path.join(dir, 'videos.json'), JSON.stringify(snapshot));
  // `unpublished` represents a clip published after journaling but before its record was saved.
  await writeFile(path.join(dir, 'video-cleanup-journal.json'),
    JSON.stringify([ref(orphan), ref(shared), ref(unpublished)]));
  const port = 27000 + Math.floor(Math.random() * 10000);
  const env = {
    ...process.env, TEST_FAIL_RECOVERY:fail ? '1' : '0',
    NODE_OPTIONS:[process.env.NODE_OPTIONS, `--import=${pathToFileURL(hook).href}`].filter(Boolean).join(' '),
    POVESTECA_PORT:String(port), POVESTECA_DATA_DIR:dir, POVESTECA_ROOT:path.resolve('dist'),
    POVESTECA_CATALOG:path.resolve('catalog/versions.json'),
    POVESTECA_STORIES:path.resolve('catalog/stories.json'),
  };
  const server = spawn(process.execPath, ['scripts/povesteca-server.mjs'], { env, stdio:['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  server.stderr.on('data', chunk => { stderr += chunk; });
  const base = `http://127.0.0.1:${port}`;
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      try { if ((await fetch(base + '/api/health')).ok) { ready = true; break; } } catch {}
      await delay(50);
    }
    assert.ok(ready, `Isolated server did not start: ${stderr}`);
    const disk = JSON.parse(await readFile(path.join(dir, 'videos.json'), 'utf8'));
    const filenames = (await readdir(videoDir)).sort();
    if (fail) {
      assert.deepEqual(disk, initial, 'a failed durable restore leaves the previous snapshot intact');
      assert.deepEqual(filenames, [old, orphan, shared, unpublished, untracked].sort(),
        'no journaled or untracked file is deleted on write failure');
      assert.match(stderr, /Could not persist recovered story videos/);
    } else {
      assert.equal(disk.story1.pixel.status, 'complete');
      if (!alreadyRestored) assert.equal(disk.story1.pixel.error, 'interrupted');
      assert.deepEqual(disk.story1.pixel.clips, [{ file:ref(old) }]);
      assert.equal(disk.story1.pixel.previousVideo, undefined);
      assert.deepEqual(filenames, [old, shared, untracked].sort(),
        'journaled orphans are removed; referenced and untracked files remain');
      assert.deepEqual(JSON.parse(await readFile(path.join(dir, 'video-cleanup-journal.json'), 'utf8')), []);
    }
    const view = await (await fetch(base + '/api/videos?story=story1&style=pixel')).json();
    assert.equal(view.video.clips[0].url, '/api/story-videos/' + old);
    assert.equal((await fetch(base + view.video.clips[0].url)).status, 200);
  } finally {
    server.kill();
    await new Promise(resolve => {
      if (server.exitCode !== null) return resolve();
      server.once('exit', resolve);
      setTimeout(resolve, 3000);
    });
  }
}

try {
  await runCase(false);
  await runCase(true);
  await runCase(false, true);
  console.log('Isolated restart recovery: durable restore, safe cleanup and write failure passed.');
} finally {
  await rm(suite, { recursive:true, force:true });
}
