import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const dir = await mkdtemp(path.join(process.env.LOCALAPPDATA || process.env.TMP, 'Temp', 'opencode', 'comic-cancel-test-'));
const versions = JSON.parse(await readFile(path.resolve('catalog/versions.json'), 'utf8'));
const version = versions.find(item => item.storyId === 'basmaluta-rosie');
assert.ok(version, 'Need a catalog recording for the cancellation test');
const port = 19700 + Math.floor(Math.random() * 400);
const hook = pathToFileURL(path.resolve('scripts/test-comic-cancel-fetch-hook.mjs')).href;
const env = {
  ...process.env,
  NVIDIA_API_KEY:'test-only-not-sent',
  POVESTECA_TEST_HOLD_TEXT:'1',
  POVESTECA_PORT:String(port),
  POVESTECA_DATA_DIR:dir,
  POVESTECA_ROOT:path.resolve('dist'),
  POVESTECA_CATALOG:path.resolve('catalog/versions.json'),
  POVESTECA_STORIES:path.resolve('catalog/stories.json'),
  NODE_OPTIONS:`--import=${hook}`,
};
const server = spawn(process.execPath, ['scripts/povesteca-server.mjs'], { env, stdio:['ignore','pipe','pipe'] });
let stderr = '';
server.stderr.on('data', chunk => { stderr += chunk; });
const base = `http://127.0.0.1:${port}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  let ready = false;
  for (let i=0; i<100; i++) {
    try { if ((await fetch(base + '/api/health')).ok) { ready = true; break; } } catch {}
    await wait(100);
  }
  assert.ok(ready, 'Isolated cancel test server did not start: ' + stderr);
  const started = await fetch(base + '/api/comics', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({
      storyId:version.storyId, versionId:version.id, styleId:'acuarela',
      transcript:'O poveste de test cu destule cuvinte pentru a începe generarea unui comic.',
    }),
  });
  assert.equal(started.status, 202);
  assert.equal((await started.json()).comic.status, 'generating');

  const cancelled = await fetch(base + '/api/comics', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({
      storyId:version.storyId, versionId:version.id, styleId:'acuarela', action:'cancel',
    }),
  });
  assert.equal(cancelled.status, 202);

  let comic;
  for (let i=0; i<80; i++) {
    comic = (await (await fetch(base
      + `/api/comics?story=${encodeURIComponent(version.storyId)}&style=acuarela`)).json()).comic;
    if (comic?.status !== 'generating') break;
    await wait(50);
  }
  assert.equal(comic.status, 'cancelled', 'the cancel endpoint aborts the held provider request');
  assert.equal(comic.pages.length, 0, 'cancelling before the script response does not invent or lose panels');
  const saved = JSON.parse(await readFile(path.join(dir, 'comics.json'), 'utf8'));
  assert.equal(saved[version.storyId].acuarela.status, 'cancelled', 'cancellation persists for reloads');
  console.log('Comic server cancellation: active provider request was aborted and cancelled status persisted.');
} finally {
  server.kill();
  await rm(dir, { recursive:true, force:true });
}
