import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { DEFAULT_AI_SETTINGS } from './ai-settings.mjs';
import { deflateSync } from 'node:zlib';
import { pngCrc32 } from './cli-image-artifact.mjs';

const root = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'Temp', 'opencode');
await mkdir(root, { recursive:true });
const dir = await mkdtemp(path.join(root, 'povesteca-cli-admin-test-'));
const hook = path.join(dir, 'mock.mjs');
const capture = path.join(dir, 'calls.jsonl');
const quiz = { questions:Array.from({ length:10 }, (_, i) =>
  ({ question:`Question ${i}?`, options:['one', 'two', 'three'], answer:0 })), openQuestion:'Why?' };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const content = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(pngCrc32(content));
  return Buffer.concat([len, content, crc]);
}
const header = Buffer.alloc(13);
header.writeUInt32BE(1, 0); header.writeUInt32BE(1, 4); header[8] = 8; header[9] = 6;
const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
  chunk('IDAT', deflateSync(Buffer.from([0, 0, 0, 0, 255]))), chunk('IEND', Buffer.alloc(0))]);
await writeFile(hook, `
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { appendFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { PassThrough, Writable } from 'node:stream';
globalThis.fetch = async () => { throw new Error('No external network in test'); };
childProcess.spawn = (command, args, options) => {
  if (!['codex', 'agy'].includes(command)) throw new Error('Unexpected executable');
  const child = new EventEmitter();
  child.stdout = new PassThrough(); child.stderr = new PassThrough();
  let input = '';
  child.stdin = new Writable({ write(chunk, enc, done) { input += chunk; done(); } });
  child.kill = () => true;
  child.stdin.on('finish', () => {
    if (args[0] === 'login') child.stderr.write(command === 'codex'
      ? 'Logged in using ChatGPT\\n' : 'Signed in as test@example.invalid (Google OAuth).\\n');
    else {
      appendFileSync(process.env.TEST_CLI_CAPTURE, command + '\\n');
      if (input.includes('result.png'))
        writeFileSync(path.join(options.cwd, 'result.png'), Buffer.from('${png.toString('base64')}', 'base64'));
      child.stdout.write(command === 'codex' ? ${JSON.stringify(JSON.stringify(quiz))}
        : JSON.stringify({ event:'result', result:{ status:'SUCCESS', response:${JSON.stringify(JSON.stringify(quiz))} } }) + '\\n');
    }
    child.emit('close', 0);
  });
  return child;
};
syncBuiltinESMExports();
`);
const port = 27000 + Math.floor(Math.random() * 10000);
const server = spawn(process.execPath, ['scripts/povesteca-server.mjs'], {
  env:{ ...process.env, NODE_OPTIONS:`--import=${pathToFileURL(hook).href}`,
    TEST_CLI_CAPTURE:capture, POVESTECA_PORT:String(port), POVESTECA_DATA_DIR:dir,
    POVESTECA_ADMIN_PASSWORD:'test-password', POVESTECA_ROOT:path.resolve('dist'),
    POVESTECA_CATALOG:path.resolve('catalog/versions.json'),
    POVESTECA_STORIES:path.resolve('catalog/stories.json') },
  stdio:['ignore', 'ignore', 'pipe'],
});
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
  assert.ok(ready, stderr);
  const login = await fetch(base + '/api/admin/login', { method:'POST',
    headers:{ 'content-type':'application/json' }, body:JSON.stringify({ password:'test-password' }) });
  const { token } = await login.json();
  assert.ok(token);
  const headers = { 'content-type':'application/json', authorization:`Bearer ${token}` };
  const models = await (await fetch(base + '/api/admin/ai-models', { headers })).json();
  assert.ok(models.models.text.some(item => item.provider === 'codex-cli' && item.id === 'codex-default'));
  const save = await fetch(base + '/api/admin/ai-settings', { method:'POST', headers,
    body:JSON.stringify({ ...DEFAULT_AI_SETTINGS, textProvider:'codex-cli', textModel:'codex-default' }) });
  assert.equal(save.status, 200);
  const test = await fetch(base + '/api/admin/test-text', { method:'POST', headers,
    body:JSON.stringify({ provider:'codex-cli', model:'codex-default',
      messages:[{ role:'user', content:'test' }] }) });
  assert.equal(test.status, 200);
  const versions = JSON.parse(await readFile('catalog/versions.json', 'utf8'));
  const stories = JSON.parse(await readFile('catalog/stories.json', 'utf8'));
  const ids = new Set(stories.map(item => item.id));
  const version = versions.find(item => ids.has(item.storyId));
  const generated = await fetch(base + '/api/quiz', { method:'POST',
    headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ versionId:version.id, transcript:'A sufficiently long transcript containing test story details.' }) });
  assert.equal(generated.status, 200);
  assert.equal((await generated.json()).quiz.questions.length, 10);
  assert.equal((await readFile(capture, 'utf8')).trim().split('\n').length, 2);
  assert.ok(models.models.text.some(item => item.provider === 'antigravity-cli' && item.id === 'antigravity-default'));
  const saveAgy = await fetch(base + '/api/admin/ai-settings', { method:'POST', headers,
    body:JSON.stringify({ ...DEFAULT_AI_SETTINGS, textProvider:'antigravity-cli', textModel:'antigravity-default' }) });
  assert.equal(saveAgy.status, 200);
  const agyTest = await fetch(base + '/api/admin/test-text', { method:'POST', headers,
    body:JSON.stringify({ provider:'antigravity-cli', model:'antigravity-default',
      messages:[{ role:'user', content:'test' }] }) });
  assert.equal(agyTest.status, 200);
  const agyQuiz = await fetch(base + '/api/quiz', { method:'POST',
    headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ versionId:version.id, transcript:'A sufficiently long transcript containing test story details.' }) });
  assert.equal(agyQuiz.status, 200);
  assert.equal((await agyQuiz.json()).quiz.questions.length, 10);
  assert.deepEqual((await readFile(capture, 'utf8')).trim().split('\n'), ['codex', 'codex', 'agy', 'agy']);
  for (const [provider, model] of [['codex-cli', 'codex-image-default'],
    ['antigravity-cli', 'antigravity-image-default']]) {
    assert.ok(models.models.image.some(item => item.provider === provider && item.id === model));
    const saved = await fetch(base + '/api/admin/ai-settings', { method:'POST', headers,
      body:JSON.stringify({ ...DEFAULT_AI_SETTINGS, textProvider:'antigravity-cli',
        textModel:'antigravity-default', imageProvider:provider, imageModel:model }) });
    assert.equal(saved.status, 200);
    const imageTest = await fetch(base + '/api/admin/test-image', { method:'POST', headers,
      body:JSON.stringify({ provider, model, prompt:'A small tree' }) });
    assert.equal(imageTest.status, 200);
    assert.match((await imageTest.json()).artwork, /^data:image\/png;base64,/);
    const reward = await fetch(base + '/api/quiz-reward-image', { method:'POST',
      headers:{ 'content-type':'application/json' },
      body:JSON.stringify({ versionId:version.id, answers:Array(10).fill(0) }) });
    assert.equal(reward.status, 200);
  }
  console.log('CLI model selection, admin test and ordinary quiz use simulated CLI.');
} finally {
  server.kill();
}
