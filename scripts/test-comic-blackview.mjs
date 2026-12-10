// Isolated Blackview smoke test: resumes one missing real image, never touches
// production data or playback. Requires the staged server and sample.jpg.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';

const dir = await mkdtemp(path.join(process.cwd(), 'test-data-'));
const sample = await readFile('sample.jpg');
const panel = {
  scene:'A child on a cloud with a small bird and a snowdrop.',
  alt:'Un copil pe un nor, lângă o pasăre și un ghiocel.',
  caption:'Copilul și pasărea văd un ghiocel.', dialogue:[],
  artwork:'data:image/jpeg;base64,' + sample.toString('base64'),
};
const panels = Array.from({ length:16 }, () => ({ ...panel }));
delete panels[15].artwork;
const pages = Array.from({ length:4 }, (_, i) => ({ panels:panels.slice(i * 4, i * 4 + 4) }));
await writeFile(path.join(dir, 'comics.json'), JSON.stringify({
  trandafirii:{ storyId:'trandafirii', storyTitle:'Trandafirii', status:'failed', pages },
}));
const port = 19080;
const env = { ...process.env, POVESTECA_PORT:String(port), POVESTECA_DATA_DIR:dir };
const server = spawn(process.execPath, ['povesteca-server.mjs'], { env, stdio:['ignore','pipe','pipe'] });
let stderr = '';
server.stderr.on('data', chunk => { stderr += chunk; });
const base = `http://127.0.0.1:${port}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  let ready = false;
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(base + '/api/health')).ok) { ready = true; break; } } catch {}
    await wait(100);
  }
  assert.ok(ready, 'Staging server did not start: ' + stderr);
  const start = () => fetch(base + '/api/comics', {
    method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({ storyId:'trandafirii' }),
  });
  const started = await Promise.all([start(), start()]);
  assert.ok(started.every(r => r.status === 202));
  let result;
  for (let i = 0; i < 150; i++) {
    result = (await (await fetch(base + '/api/comics?story=trandafirii')).json()).comic;
    if (result.status !== 'generating') break;
    await wait(1000);
  }
  assert.equal(result.status, 'complete', JSON.stringify({ status:result.status, error:result.error, stderr }));
  assert.ok(result.pages[3].panels[3].artwork.startsWith('data:image/jpeg;base64,'));
  const saved = JSON.parse(await readFile(path.join(dir, 'comics.json'), 'utf8'));
  assert.equal(saved.trandafirii.status, 'complete');
  assert.equal((await (await fetch(base + '/api/comics')).json()).comics.length, 1);
  console.log('BLACKVIEW_SMOKE_OK: resumed one panel, deduplicated requests and verified saved comic.');
} finally {
  server.kill();
}
