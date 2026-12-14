import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { DEFAULT_AI_SETTINGS, saveAISettings } from './ai-settings.mjs';

const tempRoot = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'Temp', 'opencode');
await mkdir(tempRoot, { recursive:true });
const dir = await mkdtemp(path.join(tempRoot, 'quiz-reward-image-test-'));
const captureFile = path.join(dir, 'image-requests.jsonl');
const versions = JSON.parse(await readFile(path.resolve('catalog/versions.json'), 'utf8'));
const stories = JSON.parse(await readFile(path.resolve('catalog/stories.json'), 'utf8'));
const storyIds = new Set(stories.map(story => story.id));
const version = versions.find(item => storyIds.has(item.storyId)
  && item.links.some(link => link.type === 'audio' || link.type === 'archive'));
const story = stories.find(item => item.id === version?.storyId);
assert.ok(version && story, 'Need a catalog recording and story');

const quiz = {
  questions:Array.from({ length:10 }, (_, index) => ({
    question:`Întrebare de test ${index + 1}?`,
    options:[`Răspuns corect ${index}`, `Variantă greșită ${index}`, `Altă variantă ${index}`],
    answer:0,
  })),
  openQuestion:'Ce ai fi făcut?',
};
const providerHook = path.join(dir, 'mock-provider.mjs');
await writeFile(providerHook, `
import { appendFileSync } from 'node:fs';
const quiz = ${JSON.stringify(quiz)};
let imageCalls = 0;
globalThis.fetch = async (input, options = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  if (url.origin === 'https://integrate.api.nvidia.com'
      && url.pathname === '/v1/chat/completions') {
    return Response.json({
      choices:[{ finish_reason:'stop', message:{ content:JSON.stringify(quiz) } }],
    });
  }
  if (url.origin === 'https://gen.pollinations.ai') {
    imageCalls++;
    appendFileSync(process.env.QUIZ_REWARD_TEST_CAPTURE, JSON.stringify({
      call:imageCalls, model:url.searchParams.get('model'),
      prompt:decodeURIComponent(url.pathname.slice('/image/'.length)),
    }) + '\\n');
    return new Response(Buffer.from('89504e470d0a1a0a', 'hex'), {
      status:200, headers:{ 'content-type':'image/png' },
    });
  }
  throw new Error('Unexpected network request in the quiz reward image test');
};
`);
await saveAISettings(path.join(dir, 'ai-settings.json'), {
  ...DEFAULT_AI_SETTINGS,
  imageProvider:'pollinations',
  imageModel:'pollinations:black-forest-labs/flux.1-schnell',
});

const port = 26000 + Math.floor(Math.random() * 10000);
const env = {
  ...process.env,
  NVIDIA_API_KEY:'test-key',
  CLOUDFLARE_API_TOKEN:'',
  CLOUDFLARE_ACCOUNT_ID:'',
  EDEN_AI:'',
  POLLINATIONS_AI:'test-key',
  MINIMAX_API_KEY:'',
  PUTER_AUTH_TOKEN:'',
  PUTER_JS:'',
  NODE_OPTIONS:[process.env.NODE_OPTIONS, `--import=${pathToFileURL(providerHook).href}`]
    .filter(Boolean).join(' '),
  QUIZ_REWARD_TEST_CAPTURE:captureFile,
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

  const transcript = 'Copiii ajung pe planeta Zizin, găsesc cheia de aur și îi ajută pe prieteni să se întoarcă acasă.';
  const quizResponse = await fetch(base + '/api/quiz', {
    method:'POST',
    headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ versionId:version.id, transcript }),
  });
  assert.equal(quizResponse.status, 200);
  const savedQuiz = (await quizResponse.json()).quiz;
  const answers = savedQuiz.questions.map(question => question.answer);
  const wrongAnswers = [...answers];
  wrongAnswers[0] = (wrongAnswers[0] + 1) % savedQuiz.questions[0].options.length;
  const postReward = answers => fetch(base + '/api/quiz-reward-image', {
    method:'POST',
    headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ versionId:version.id, answers }),
  });

  const wrongResponse = await postReward(wrongAnswers);
  assert.equal(wrongResponse.status, 422, 'image generation is only available after a perfect quiz');
  assert.equal((await readFile(captureFile, 'utf8').catch(() => '')).trim(), '',
    'wrong answers must not call the image provider');

  for (let attempt = 1; attempt <= 2; attempt++) {
    const response = await postReward(answers);
    assert.equal(response.status, 200, `perfect quiz image generation ${attempt} should succeed`);
    const result = await response.json();
    assert.match(result.artwork, /^data:image\/png;base64,/);
  }

  const imageRequests = (await readFile(captureFile, 'utf8')).trim().split(/\r?\n/).map(line => JSON.parse(line));
  assert.equal(imageRequests.length, 2, 'each perfect quiz completion generates a new image');
  for (const request of imageRequests) {
    assert.equal(request.model, 'black-forest-labs/flux.1-schnell');
    assert.match(request.prompt, new RegExp(story.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.match(request.prompt, /Întrebare de test 1\?/);
    assert.match(request.prompt, /Răspuns corect 0/);
    assert.doesNotMatch(request.prompt, /Variantă greșită 0/);
    assert.match(request.prompt, /no lettering|no text/i);
  }
  console.log('quiz reward image: 10/10 gate, comic image model, story outline and fresh image per perfect quiz passed');
} finally {
  server.kill();
}
