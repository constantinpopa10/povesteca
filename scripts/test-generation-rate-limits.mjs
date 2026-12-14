import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const tempRoot = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'Temp', 'opencode');
await mkdir(tempRoot, { recursive:true });
const dir = await mkdtemp(path.join(tempRoot, 'generation-rate-test-'));
const versions = JSON.parse(await readFile(path.resolve('catalog/versions.json'), 'utf8'));
const stories = JSON.parse(await readFile(path.resolve('catalog/stories.json'), 'utf8'));
const storyIds = new Set(stories.map(story => story.id));
const version = versions.find(item => storyIds.has(item.storyId)
  && item.links.some(link => link.type === 'audio' || link.type === 'archive'));
assert.ok(version, 'Need a catalog recording with an audio or archive source');

const providerHook = path.join(dir, 'mock-provider.mjs');
const quiz = {
  questions:Array.from({ length:10 }, (_, index) => ({
    question:`Întrebare de test ${index + 1}?`,
    options:[`Răspuns A ${index}`, `Răspuns B ${index}`, `Răspuns C ${index}`],
    answer:0,
  })),
  openQuestion:'Ce ai fi făcut?',
};
await writeFile(providerHook, `
const quiz = ${JSON.stringify(quiz)};
globalThis.fetch = async input => {
  const url = typeof input === 'string' ? input : input?.url;
  if (url !== 'https://integrate.api.nvidia.com/v1/chat/completions')
    throw new Error('Unexpected network request in the generation rate-limit test');
  return Response.json({
    choices:[{ finish_reason:'stop', message:{ content:JSON.stringify(quiz) } }],
  });
};
`);

const port = 26000 + Math.floor(Math.random() * 10000);
const env = {
  ...process.env,
  NVIDIA_API_KEY:'test-key',
  CLOUDFLARE_API_TOKEN:'',
  CLOUDFLARE_ACCOUNT_ID:'',
  EDEN_AI:'',
  POLLINATIONS_AI:'',
  MINIMAX_API_KEY:'',
  PUTER_AUTH_TOKEN:'',
  PUTER_JS:'',
  NODE_OPTIONS:[process.env.NODE_OPTIONS, `--import=${pathToFileURL(providerHook).href}`]
    .filter(Boolean).join(' '),
  POVESTECA_PORT:String(port),
  POVESTECA_DATA_DIR:dir,
  POVESTECA_ADMIN_PASSWORD:'test-password',
  POVESTECA_ROOT:path.resolve('dist'),
  POVESTECA_CATALOG:path.resolve('catalog/versions.json'),
  POVESTECA_STORIES:path.resolve('catalog/stories.json'),
};
const server = spawn(process.execPath, ['scripts/povesteca-server.mjs'], {
  env, stdio:['ignore', 'ignore', 'pipe'],
});
let stderr = '';
server.stderr.on('data', chunk => { stderr += chunk; });
const base = `http://127.0.0.1:${port}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

try {
  let ready = false;
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      if ((await fetch(base + '/api/health')).ok) { ready = true; break; }
    } catch {}
    await wait(100);
  }
  assert.ok(ready, `Isolated server did not start: ${stderr}`);

  for (let attempt = 1; attempt <= 6; attempt++) {
    const response = await fetch(base + '/api/transcribe', {
      method:'POST',
      headers:{ 'content-type':'application/json' },
      body:JSON.stringify({ versionId:version.id }),
    });
    assert.equal(response.status, 503, `transcription attempt ${attempt} must not be blocked by an app cap`);
    assert.equal((await response.json()).error, 'transcription_not_configured');
  }

  for (let attempt = 1; attempt <= 11; attempt++) {
    const transcript = `Transcriere de test ${attempt}: copilul găsește o comoară lângă un stejar și se întoarce acasă vesel.`;
    const response = await fetch(base + '/api/quiz', {
      method:'POST',
      headers:{ 'content-type':'application/json' },
      body:JSON.stringify({ versionId:version.id, transcript }),
    });
    assert.equal(response.status, 200, `question attempt ${attempt} must not be blocked by an app cap`);
    assert.equal((await response.json()).quiz.questions.length, 10);
  }

  console.log('generation rate limits: six transcription attempts and eleven question sets are not app-blocked');
} finally {
  server.kill();
}
