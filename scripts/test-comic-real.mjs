// Isolated live-provider test; no story playback and no production data.
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';

const dir = await mkdtemp(path.join(process.cwd(), 'real-test-'));
const storyId = 'basmaluta-rosie'; // outside the old pilot, with a substantial summary
const env = { ...process.env, POVESTECA_PORT:'19083', POVESTECA_DATA_DIR:dir };
const server = spawn(process.execPath, ['povesteca-server.mjs'], { env, stdio:['ignore','pipe','pipe'] });
let stderr = '';
server.stderr.on('data', chunk => { stderr += chunk; });
const base = 'http://127.0.0.1:19083';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  let ready = false;
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(base + '/api/health')).ok) { ready = true; break; } } catch {}
    await wait(100);
  }
  assert.ok(ready, 'Staging server did not start: ' + stderr);
  const response = await fetch(base + '/api/comics', {
    method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({ storyId }),
  });
  assert.equal(response.status, 202);
  let result;
  for (let i = 0; i < 180; i++) {
    result = (await (await fetch(base + '/api/comics?story=' + storyId)).json()).comic;
    if (result.status !== 'generating') break;
    await wait(2000);
  }
  const count = result?.pages?.flatMap(page => page.panels).filter(panel => panel.artwork).length || 0;
  console.log(JSON.stringify({ status:result?.status, error:result?.error, panels:count, directory:dir, log:stderr }));
  assert.equal(result.status, 'complete');
  assert.equal(count, 12);
  const saved = JSON.parse(await readFile(path.join(dir, 'comics.json'), 'utf8'));
  assert.equal(saved[storyId].status, 'complete');
  assert.equal((await (await fetch(base + '/api/comics')).json()).comics.length, 1);
  console.log('REAL_COMIC_SAVED_OK');
} finally {
  server.kill();
}
