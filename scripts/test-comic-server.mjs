import assert from 'node:assert/strict';
import { IMAGE_MODELS, TEXT_MODELS } from '../src/ai-models.js';
import { DEFAULT_AI_SETTINGS } from './ai-settings.mjs';
import { copyFile, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Isolated server and temporary data only. No provider calls are made.
const dir = await mkdtemp(path.join(process.env.LOCALAPPDATA || process.env.TMP, 'Temp', 'opencode', 'comic-test-'));
const panel = () => ({ scene:'Un ghiocel', alt:'Un ghiocel', caption:'Un ghiocel înflorește.', dialogue:[], search:'snowdrop illustration' });
const appVersion = JSON.parse(await readFile(path.resolve('package.json'), 'utf8')).version;
const catalogVersions = JSON.parse(await readFile(path.resolve('catalog/versions.json'), 'utf8'));
const liveText = process.env.COMIC_LIVE_TEXT === '1';
const liveYoutube = process.env.YOUTUBE_CAPTIONS_LIVE === '1';
const resumeFile = process.env.COMIC_RESUME_FILE;
const storyId = (liveText || resumeFile) ? (process.env.COMIC_STORY_ID || 'trandafirii') : 'basmaluta-rosie';
const versionId = catalogVersions.find(item => item.storyId === storyId)?.id;
assert.ok(versionId, `No recording found for test story ${storyId}`);
const storedVersion = catalogVersions.find(item => item.storyId !== storyId);
assert.ok(storedVersion, 'Need a second recording for persistence tests');
const storedStoryId = storedVersion.storyId;
const comic = { storyId, storyTitle:'Poveste de test', status:'failed', pages:Array.from({ length:4 }, () => ({ panels:Array.from({ length:4 }, panel) })) };
comic.pages[0].panels[0].artwork = 'data:image/jpeg;base64,/9j/AAAC';
if (resumeFile) await copyFile(resumeFile, path.join(dir, 'comics.json'));
else await writeFile(path.join(dir, 'comics.json'), JSON.stringify(liveText ? {} : {
  [storyId]:comic,
  [storedStoryId]:{
    acuarela:{
      storyId:storedStoryId, storyTitle:'Comic persistent', sourceVersionId:storedVersion.id,
      styleId:'acuarela', status:'complete', error:'invalid_response', phase:'shorter-comic',
      imageProvider:'pollinations', imageBilling:'free',
      attempt:5, totalAttempts:5, updatedAt:Date.now(),
      pages:[{ panels:[{ ...panel(), artwork:'data:image/jpeg;base64,/9j/AAAA' }] }],
    },
    manga:{
      storyId:storedStoryId, storyTitle:'Comic persistent', sourceVersionId:storedVersion.id,
      styleId:'manga', status:'complete', updatedAt:Date.now(),
      imageProvider:'cloudflare', imageBilling:'free',
      pages:[{ panels:[{ ...panel(), artwork:'data:image/jpeg;base64,/9j/AAAB' }] }],
    },
  },
}));
const savedQuiz = {
  questions:Array.from({ length:10 }, (_, index) => ({
    question:`Întrebare persistentă ${index + 1}?`,
    options:[`Da ${index}`, `Nu ${index}`, `Poate ${index}`],
    answer:0,
  })),
  openQuestion:'Ce ai observat?',
};
await writeFile(path.join(dir, 'quizzes.json'), JSON.stringify({
  'seeded-quiz':{ versionId:storedVersion.id, model:TEXT_MODELS[1].id, quiz:savedQuiz, updatedAt:Date.now() },
}));
const savedTranscript = {
  transcript:'Transcriere deja salvată, disponibilă și pe celălalt dispozitiv.',
  source:'cloudflare-whisper',
};
await writeFile(path.join(dir, 'transcripts.json'), JSON.stringify({
  [storedVersion.id]:savedTranscript,
}));
const port = 19120 + Math.floor(Math.random() * 500);
const mockProviders = !liveText && !liveYoutube && !resumeFile;
const mockHook = path.join(dir, 'mock-comic-providers.mjs');
const mockImageModel = 'black-forest-labs/flux.1-schnell';
const mockTextCalls = path.join(dir, 'mock-comic-text-calls');
if (mockProviders) await writeFile(mockHook, `
import { appendFile } from 'node:fs/promises';
const localFetch = globalThis.fetch;
const panel = ${JSON.stringify({ ...panel(), visual:'A small snowdrop grows in a garden.' })};
const panels = Array.from({ length:4 }, (_, i) => i ? panel : {
  ...panel, imagePrompt:'A close-up of the first spring flower.', dialogue:['Ana: Ce frumos!'],
});
let imageNumber = 0;
globalThis.fetch = async (input, options) => {
  const url = new URL(input);
  if (url.hostname === '127.0.0.1') return localFetch(input, options);
  if (url.href === 'https://api.deepseek.com/v1/chat/completions') {
    await appendFile(${JSON.stringify(mockTextCalls)}, 'text\\n');
    const body = JSON.parse(options.body);
    let requestPanels;
    try { requestPanels = JSON.parse(body.messages[1].content).panels; } catch {}
    const result = requestPanels ? { panels:requestPanels } : { pages:[{ panels }] };
    return Response.json({
      choices:[{ finish_reason:'stop', message:{ content:JSON.stringify(result) } }],
      usage:requestPanels
        ? { prompt_tokens:30, completion_tokens:6, completion_tokens_details:{ reasoning_tokens:2 }, prompt_cache_hit_tokens:10 }
        : { prompt_tokens:100, completion_tokens:20, prompt_tokens_details:{ cached_tokens:40 } },
    });
  }
  if (url.href === 'https://models.dev/api.json')
    return Response.json({ deepseek:{ models:{ 'deepseek-flash':{
      cost:{ input:0.15, output:0.6, cache_read:0.003 },
    } } } });
  if (url.href === 'https://gen.pollinations.ai/image/models')
    return Response.json([{
      name:${JSON.stringify(mockImageModel)}, title:'Mock Flux', paid_only:false, flat_rate:true,
      pricing:{ completionImageTokens:'0.002' },
      category:'image', input_modalities:['text'], output_modalities:['image'], supported_endpoints:['/image/{prompt}'],
    }]);
  if (url.hostname === 'gen.pollinations.ai' && url.pathname.startsWith('/image/')) {
    await new Promise(resolve => setTimeout(resolve, 80));
    return new Response(Buffer.from([255, 216, 255, 7, ++imageNumber]), { headers:{ 'content-type':'image/jpeg' } });
  }
  return new Response(null, { status:503 });
};
`);
const env = {
  ...process.env, NVIDIA_API_KEY:liveText ? process.env.NVIDIA_API_KEY : '',
  ...(mockProviders ? {
    DEEPSEEK_API_KEY:'mock-deepseek', POLLINATIONS_AI:'mock-pollinations',
    NODE_OPTIONS:[process.env.NODE_OPTIONS, `--import=${pathToFileURL(mockHook).href}`].filter(Boolean).join(' '),
  } : {}),
  PUTER_AUTH_TOKEN:'', PUTER_JS:'',
  CLOUDFLARE_API_TOKEN:'', CLOUDFLARE_ACCOUNT_ID:'',
  POVESTECA_PORT:String(port), POVESTECA_DATA_DIR:dir, POVESTECA_ADMIN_PASSWORD:'test-password',
  POVESTECA_ROOT:path.resolve('dist'), POVESTECA_CATALOG:path.resolve('catalog/versions.json'),
  POVESTECA_STORIES:path.resolve('catalog/stories.json') };
const server = spawn(process.execPath, ['scripts/povesteca-server.mjs'], { env, stdio:['ignore','pipe','pipe'] });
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
  assert.ok(ready, 'Isolated server did not start: ' + stderr);
  const health = await fetch(base + '/api/health');
  if (mockProviders) {
    const records = JSON.parse(await readFile(path.join(dir, 'comics.json'), 'utf8'));
    assert.equal(records[storedStoryId].acuarela.imageBilling, null);
    assert.equal(records[storedStoryId].manga.imageBilling, 'free');
  }
  assert.deepEqual(await health.json(), { ok:true, version:appVersion });
  const styleSample = await fetch(base + '/comic-style-samples/acuarela.jpg');
  assert.equal(styleSample.status, 200, 'style samples ship in the application build');
  assert.equal(styleSample.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(await (await fetch(base + '/api/comics/prompt?story='
    + encodeURIComponent(storedStoryId) + '&style=acuarela')).json(), { requests:[] },
  'no in-flight prompt is reported for an idle style');
  assert.equal((await fetch(base + '/api/comics/prompt?story=x&style=not-a-style')).status, 400);
  assert.deepEqual(await (await fetch(base + '/api/admin/session')).json(),
    { configured:true, authenticated:false, passwordRequired:true });
  const unauthorizedSettings = await fetch(base + '/api/admin/ai-settings');
  assert.equal(unauthorizedSettings.status, 401, 'administration data requires authentication');
  const wrongLogin = await fetch(base + '/api/admin/login', {
    method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({ password:'wrong' }),
  });
  assert.equal(wrongLogin.status, 401);
  const login = await fetch(base + '/api/admin/login', {
    method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({ password:'test-password' }),
  });
  assert.equal(login.status, 200);
  const adminToken = (await login.json()).token;
  assert.match(adminToken, /^[a-f0-9]{64}$/);
  const adminHeaders = (headers = {}) => ({ authorization:`Bearer ${adminToken}`, ...headers });
  assert.deepEqual(await (await fetch(base + '/api/admin/session', { headers:adminHeaders() })).json(),
    { configured:true, authenticated:true, passwordRequired:true });
  const defaultSettingsResponse = await fetch(base + '/api/admin/ai-settings', { headers:adminHeaders() });
  assert.equal(defaultSettingsResponse.status, 200);
  assert.deepEqual((await defaultSettingsResponse.json()).settings, {
    adminRequirePassword:true,
    textModel:'nvidia/nemotron-3.5-bolt-e4b',
    textProvider:'nvidia',
    textTokenLimits:{},
    imageModel:'@cf/black-forest-labs/flux-1-schnell',
    imageProvider:'cloudflare',
    comfyuiSampler:'euler',
    comfyuiScheduler:'kl_optimal',
    comfyuiSteps:8,
    comfyuiCfg:2,
    comfyuiPresetRanks:{ flux:1, xlturbo:1, lcm:1 },
    comfyuiTimeoutSeconds:300,
    comfyuiRefinePass:true,
    videoProvider:'pollinations',
    videoModel:'kwaivgi/kling-v4.0-flash',
    videoSeconds:5,
    videoSoundtrack:DEFAULT_AI_SETTINGS.videoSoundtrack,
      imagePrompt:DEFAULT_AI_SETTINGS.imagePrompt,
      comicImageResolution:DEFAULT_AI_SETTINGS.comicImageResolution,
       comicContinuityEnabled:DEFAULT_AI_SETTINGS.comicContinuityEnabled,
       comicMergeProofreading:DEFAULT_AI_SETTINGS.comicMergeProofreading,
    comicToneRewriteEnabled:DEFAULT_AI_SETTINGS.comicToneRewriteEnabled,
       comicShowTextOnVerifyFail:DEFAULT_AI_SETTINGS.comicShowTextOnVerifyFail,
        comicStoryFreedom:DEFAULT_AI_SETTINGS.comicStoryFreedom,
        comicEnabledStoryFreedoms:DEFAULT_AI_SETTINGS.comicEnabledStoryFreedoms,
    transcriptionModel:'@cf/openai/whisper-large-v3-turbo',
    transcriptionProvider:'cloudflare',
    showActivitiesEarly:false,
    comicPages:4,
    comicPanelsPerPage:4,
    comicMaxPages:20,
    comicRetries:3,
    textTimeoutSeconds:120,
      quizPrompt:DEFAULT_AI_SETTINGS.quizPrompt,
      quizRulesPrompt:DEFAULT_AI_SETTINGS.quizRulesPrompt,
      comicPrompt:DEFAULT_AI_SETTINGS.comicPrompt,
      comicContinuityPrompt:DEFAULT_AI_SETTINGS.comicContinuityPrompt,
      comicRulesPrompt:DEFAULT_AI_SETTINGS.comicRulesPrompt,
      comicLanguagePrompt:DEFAULT_AI_SETTINGS.comicLanguagePrompt,
      comicFormatPrompt:DEFAULT_AI_SETTINGS.comicFormatPrompt,
      comicRetryPrompt:DEFAULT_AI_SETTINGS.comicRetryPrompt,
      comicFinalPrompt:DEFAULT_AI_SETTINGS.comicFinalPrompt,
      comicStylePrompts:DEFAULT_AI_SETTINGS.comicStylePrompts,
      comicStyleOrder:DEFAULT_AI_SETTINGS.comicStyleOrder,
      comicEnabledStyles:DEFAULT_AI_SETTINGS.comicEnabledStyles,
      comicProofreadingPrompt:DEFAULT_AI_SETTINGS.comicProofreadingPrompt,
      comicToneOrder:DEFAULT_AI_SETTINGS.comicToneOrder,
      defaultComicTone:DEFAULT_AI_SETTINGS.defaultComicTone,
      comicTonePrompts:DEFAULT_AI_SETTINGS.comicTonePrompts,
  });
  const publicSettings = await fetch(base + '/api/app-settings');
  assert.deepEqual(await publicSettings.json(), {
    showActivitiesEarly:false,
    comicPages:4,
    comicPanelsPerPage:4,
    comicMaxPages:20,
    comicStoryFreedom:DEFAULT_AI_SETTINGS.comicStoryFreedom,
    comicEnabledStoryFreedoms:DEFAULT_AI_SETTINGS.comicEnabledStoryFreedoms,
    comicStyleOrder:DEFAULT_AI_SETTINGS.comicStyleOrder,
    comicEnabledStyles:DEFAULT_AI_SETTINGS.comicEnabledStyles,
    comicToneOrder:DEFAULT_AI_SETTINGS.comicToneOrder,
    defaultComicTone:DEFAULT_AI_SETTINGS.defaultComicTone,
    comicToneRewriteEnabled:DEFAULT_AI_SETTINGS.comicToneRewriteEnabled,
  });
  const reusedTranscriptResponse = await fetch(base + '/api/transcribe', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ versionId:storedVersion.id }),
  });
  assert.equal(reusedTranscriptResponse.status, 200);
  const reusedTranscript = await reusedTranscriptResponse.json();
  assert.equal(reusedTranscript.transcript, savedTranscript.transcript,
    'a transcript saved on the server is returned without calling a transcription provider');
  assert.equal(reusedTranscript.source, savedTranscript.source);
  const unavailableQuizResponse = await fetch(base + '/api/quiz', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ versionId:storedVersion.id, transcript:reusedTranscript.transcript }),
  });
  assert.equal(unavailableQuizResponse.status, 503);
  assert.equal((await unavailableQuizResponse.json()).error, 'not_configured',
    'quiz preparation reports missing text configuration after reusing the saved transcript');
  const invalidImageTest = await fetch(base + '/api/admin/test-image', {
    method:'POST', headers:adminHeaders({ 'content-type':'application/json' }),
    body:JSON.stringify({ model:'https://example.test/anything', prompt:'test prompt' }),
  });
  assert.equal(invalidImageTest.status, 422, 'image test only accepts listed model IDs');
  const unconfiguredImageTest = await fetch(base + '/api/admin/test-image', {
    method:'POST', headers:adminHeaders({ 'content-type':'application/json' }),
    body:JSON.stringify({ model:IMAGE_MODELS[0].id, prompt:'A test image prompt' }),
  });
  assert.equal(unconfiguredImageTest.status, 503);
  assert.equal((await unconfiguredImageTest.json()).error, 'image_not_configured',
    'mock server reports missing credentials without calling an image provider');
  const unconfiguredPuterTest = await fetch(base + '/api/admin/test-image', {
    method:'POST', headers:adminHeaders({ 'content-type':'application/json' }),
    body:JSON.stringify({ provider:'puter', model:'puter:black-forest-labs/flux-schnell', prompt:'A test image prompt' }),
  });
  assert.equal(unconfiguredPuterTest.status, 503);
  assert.equal((await unconfiguredPuterTest.json()).error, 'image_not_configured',
    'Puter is listed in Admin but does not call the SDK without the server auth token');
  const customSettings = {
    ...DEFAULT_AI_SETTINGS,
    textModel:TEXT_MODELS[1].id,
    textProvider:TEXT_MODELS[1].provider,
    imageModel:IMAGE_MODELS[1].id,
    imageProvider:IMAGE_MODELS[1].provider,
    imagePrompt:DEFAULT_AI_SETTINGS.imagePrompt,
    transcriptionModel:DEFAULT_AI_SETTINGS.transcriptionModel,
    transcriptionProvider:DEFAULT_AI_SETTINGS.transcriptionProvider,
    showActivitiesEarly:true,
    comicRetries:4,
    textTimeoutSeconds:180,
    quizPrompt:DEFAULT_AI_SETTINGS.quizPrompt,
    comicPrompt:DEFAULT_AI_SETTINGS.comicPrompt,
    comicStylePrompts:DEFAULT_AI_SETTINGS.comicStylePrompts,
    comicStyleOrder:[...DEFAULT_AI_SETTINGS.comicStyleOrder].reverse(),
    comicEnabledStyles:DEFAULT_AI_SETTINGS.comicEnabledStyles.filter(id => id !== 'balon'),
    comicToneOrder:[...DEFAULT_AI_SETTINGS.comicToneOrder].reverse(),
    defaultComicTone:'jucaus',
    comicEnabledStoryFreedoms:['faithful', 'unrelated'],
  };
  const saveSettingsResponse = await fetch(base + '/api/admin/ai-settings', {
    method:'POST', headers:adminHeaders({ 'content-type':'application/json' }), body:JSON.stringify(customSettings),
  });
  assert.equal(saveSettingsResponse.status, 200);
  assert.deepEqual((await saveSettingsResponse.json()).settings, customSettings);
  const savedSettingsResponse = await fetch(base + '/api/admin/ai-settings', { headers:adminHeaders() });
  assert.deepEqual((await savedSettingsResponse.json()).settings, customSettings);
  assert.deepEqual(await (await fetch(base + '/api/app-settings')).json(), {
    showActivitiesEarly:true, comicPages:customSettings.comicPages,
    comicPanelsPerPage:customSettings.comicPanelsPerPage, comicMaxPages:customSettings.comicMaxPages,
    comicStyleOrder:customSettings.comicStyleOrder,
    comicEnabledStyles:customSettings.comicEnabledStyles,
    comicToneOrder:customSettings.comicToneOrder,
    defaultComicTone:customSettings.defaultComicTone,
    comicStoryFreedom:customSettings.comicStoryFreedom,
    comicEnabledStoryFreedoms:customSettings.comicEnabledStoryFreedoms,
    comicToneRewriteEnabled:customSettings.comicToneRewriteEnabled,
  });
  const disabledFreedom = await fetch(base + '/api/comics', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ storyId, versionId, storyFreedom:'high' }),
  });
  assert.equal(disabledFreedom.status, 400);
  assert.equal((await disabledFreedom.json()).error, 'bad_story_freedom');
  const invalidFreedom = await fetch(base + '/api/comics', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ storyId, versionId, storyFreedom:'invalid' }),
  });
  assert.equal(invalidFreedom.status, 400);
  if (!liveText && !resumeFile) {
    const faithfulWithoutTranscript = await fetch(base + '/api/comics', {
      method:'POST', headers:{ 'content-type':'application/json' },
      body:JSON.stringify({ storyId, versionId, styleId:'minecraft', storyFreedom:'faithful' }),
    });
    assert.equal(faithfulWithoutTranscript.status, 422, 'faithful still needs the transcript');
    const unrelatedWithoutTranscript = await fetch(base + '/api/comics', {
      method:'POST', headers:{ 'content-type':'application/json' },
      body:JSON.stringify({ storyId, versionId, styleId:'minecraft', storyFreedom:'unrelated' }),
    });
    assert.equal(unrelatedWithoutTranscript.status, 202,
      'per-generation Ultra selection skips transcription even when the default is faithful');
    for (const pages of [0, 21, 2.5, '4']) {
      const rejectedPages = await fetch(base + '/api/comics', {
        method:'POST', headers:{ 'content-type':'application/json' },
        body:JSON.stringify({ storyId, versionId, styleId:'minecraft', storyFreedom:'unrelated', pages }),
      });
      assert.equal(rejectedPages.status, 400, `a request for ${pages} pages is rejected`);
      assert.equal((await rejectedPages.json()).error, 'bad_pages');
    }
    const limitPages = await fetch(base + '/api/comics', {
      method:'POST', headers:{ 'content-type':'application/json' },
      body:JSON.stringify({ storyId, versionId, styleId:'manga', storyFreedom:'unrelated', pages:20 }),
    });
    assert.equal(limitPages.status, 202, 'the maximum configured in Administration is accepted');
    assert.equal((await (await fetch(base + '/api/app-settings')).json()).comicStoryFreedom, 'faithful',
      'a per-comic selection does not modify the admin default');
  }
  const storedQuizResponse = await fetch(base + '/api/quiz?versionId=' + encodeURIComponent(storedVersion.id));
  assert.equal(storedQuizResponse.status, 200);
  assert.deepEqual((await storedQuizResponse.json()).quiz, savedQuiz, 'quiz file loads for reuse after restart');
  const storedComicResponse = await fetch(base + '/api/comics?story=' + encodeURIComponent(storedStoryId));
  assert.equal(storedComicResponse.status, 200);
  const storedComicBody = await storedComicResponse.json();
  assert.equal(storedComicBody.comic.status, 'complete', 'completed comic loads from disk');
  assert.deepEqual(Object.keys(storedComicBody.comics), ['acuarela', 'manga']);
  assert.equal(storedComicBody.comics.acuarela.toneId, undefined,
    'legacy comics without a saved tone remain readable');
  const storedImageUrl = storedComicBody.comics.acuarela.pages[0].panels[0].artwork;
  assert.match(storedImageUrl, /^\/api\/comic-images\/[a-f0-9]{64}\.jpg$/);
  const storedImageResponse = await fetch(base + storedImageUrl);
  assert.equal(storedImageResponse.status, 200, 'migrated image is served as a separate file');
  assert.equal(storedImageResponse.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(Buffer.from(await storedImageResponse.arrayBuffer()), Buffer.from('/9j/AAAA', 'base64'));
  const storedSelectedStyleResponse = await fetch(base
    + '/api/comics?story=' + encodeURIComponent(storedStoryId) + '&style=manga');
  const storedSelectedStyleBody = await storedSelectedStyleResponse.json();
  assert.equal(storedSelectedStyleBody.comic.styleId, 'manga');
  assert.equal('comics' in storedSelectedStyleBody, false,
    'a request for one style does not serialize the other saved styles');
  assert.ok(JSON.stringify(storedSelectedStyleBody).length < 10_000,
    'a selected-style response contains image URLs, not embedded artwork bytes');
  const idleCancelResponse = await fetch(base + '/api/comics', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({
      storyId:storedStoryId, versionId:storedVersion.id, styleId:'manga', action:'cancel',
    }),
  });
  assert.equal(idleCancelResponse.status, 409, 'cancel only applies to an active generation');
  const invalidToneResponse = await fetch(base + '/api/comics', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({
      storyId:storedStoryId, versionId:storedVersion.id, toneId:'nonsense-tone',
    }),
  });
  assert.equal(invalidToneResponse.status, 400, 'unknown story tones are rejected');
  assert.equal((await invalidToneResponse.json()).error, 'bad_tone');
  const persistedComics = JSON.parse(await readFile(path.join(dir, 'comics.json'), 'utf8'));
  assert.equal(persistedComics[storedStoryId].acuarela.pages[0].panels[0].artwork,
    storedComicBody.comics.acuarela.pages[0].panels[0].artwork.replace('/api/comic-images/', 'asset:'));
  assert.equal(JSON.stringify(persistedComics).includes('data:image/'), false,
    'migration moves existing image bytes out of comics.json without losing comics');
  assert.equal((await (await fetch(base + '/api/comics?story=' + encodeURIComponent(storedStoryId))).json()).comic.styleId,
    'acuarela', 'older saved comics receive the current default style');
  const missingStyleResponse = await fetch(base + '/api/comics?story=' + encodeURIComponent(storedStoryId) + '&style=retro');
  assert.equal((await missingStyleResponse.json()).comic, null, 'an ungenerated style is distinct from the existing comic');
  const storedDiagnostic = (await (await fetch(base + '/api/comics?story=' + encodeURIComponent(storedStoryId))).json()).comic.diagnostic;
  assert.equal(storedDiagnostic.error, 'invalid_response');
  assert.equal(storedDiagnostic.phase, 'shorter-comic');
  assert.equal(storedDiagnostic.attempt, 5);
  assert.equal(storedDiagnostic.model, TEXT_MODELS[1].id);
  const reuseComicResponse = await fetch(base + '/api/comics', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ storyId:storedStoryId, versionId:storedVersion.id }),
  });
  assert.equal(reuseComicResponse.status, 200);
  assert.equal((await reuseComicResponse.json()).comic.status, 'complete', 'completed comic is reused without generation');
  const deleteImagesResponse = await fetch(base + '/api/comics', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ storyId:storedStoryId, versionId:storedVersion.id, action:'delete-images' }),
  });
  assert.equal(deleteImagesResponse.status, 200);
  const imageDeletedComic = (await deleteImagesResponse.json()).comic;
  assert.equal(imageDeletedComic.pages[0].panels[0].artwork, undefined, 'image deletion removes artwork only');
  assert.equal(imageDeletedComic.pages[0].panels[0].caption, 'Un ghiocel înflorește.', 'story text remains saved');
  assert.equal((await fetch(base + storedImageUrl)).status, 404,
    'deleting generated images also removes unreferenced image files');
  const regenerateResponse = await fetch(base + '/api/comics', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({
      storyId:storedStoryId, versionId:storedVersion.id, action:'regenerate',
      styleId:'retro',
      transcript:'Transcriere suficient de lungă pentru a cere un scenariu nou.',
    }),
  });
  assert.equal(regenerateResponse.status, 202, 'regeneration starts a new model job');
  let regeneratedComic;
  for (let i = 0; i < 30; i++) {
    regeneratedComic = (await (await fetch(base + '/api/comics?story=' + encodeURIComponent(storedStoryId) + '&style=retro')).json()).comic;
    if (regeneratedComic.status !== 'generating') break;
    await wait(100);
  }
  assert.equal(regeneratedComic.status, 'failed');
  assert.equal(regeneratedComic.error, 'not_configured', 'mock environment blocks actual provider calls');
  assert.equal(regeneratedComic.styleId, 'retro');
  const defaultComicAfterStyleJob = (await (await fetch(base + '/api/comics?story=' + encodeURIComponent(storedStoryId) + '&style=acuarela')).json()).comic;
  assert.equal(defaultComicAfterStyleJob.pages[0].panels[0].caption, 'Un ghiocel înflorește.',
    'generating another style does not overwrite the saved comic');
  const invalidSettingsResponse = await fetch(base + '/api/admin/ai-settings', {
    method:'POST', headers:adminHeaders({ 'content-type':'application/json' }),
    body:JSON.stringify({ ...customSettings, comicRetries:99 }),
  });
  assert.equal(invalidSettingsResponse.status, 422);
  const hideContinue = await fetch(base + '/api/shared', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ ops:[{ type:'continue', id:versionId, value:true, at:Date.now() }] }),
  });
  assert.equal(hideContinue.status, 200);
  assert.equal((await hideContinue.json()).continueHidden[versionId].hidden, true);
  const replayContinue = await fetch(base + '/api/shared', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ ops:[{ type:'history', id:versionId, at:Date.now() + 1 }] }),
  });
  assert.equal(replayContinue.status, 200);
  assert.equal((await replayContinue.json()).continueHidden[versionId].hidden, false,
    'playing a dismissed recording puts it back into Continue listening');
  const hideAgain = await fetch(base + '/api/shared', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ ops:[{ type:'continue', id:versionId, value:true, at:Date.now() + 2 }] }),
  });
  assert.equal(hideAgain.status, 200);
  const sharedAfterHide = (await hideAgain.json()).continueHidden[versionId];
  assert.equal(sharedAfterHide.hidden, true, 'dismissal persists on the shared server');
  const likedAt = Date.now() + 3;
  const shareComicLike = async (value, at) => fetch(base + '/api/shared', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ ops:[{
      type:'comicStyleLike', storyId:storedStoryId, styleId:'manga', value, at,
    }] }),
  });
  const savedComicLike = await shareComicLike(true, likedAt);
  assert.equal(savedComicLike.status, 200, 'comic style likes are accepted by the shared library');
  assert.equal((await savedComicLike.json()).comicStyleLikes[storedStoryId].manga.value, true);
  const reloadedComicLike = await (await fetch(base + '/api/shared')).json();
  assert.equal(reloadedComicLike.comicStyleLikes[storedStoryId].manga.value, true,
    'a second device can read the comic style favorite');
  const removedComicLike = await shareComicLike(false, likedAt + 1);
  assert.equal(removedComicLike.status, 200);
  const reloadedRemovedComicLike = await (await fetch(base + '/api/shared')).json();
  assert.equal(reloadedRemovedComicLike.comicStyleLikes[storedStoryId].manga.value, false,
    'unliking a style propagates to other devices too');
  const transcription = await fetch(base + '/api/transcribe', {
    method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({ versionId }),
  });
  assert.equal(transcription.status, 503);
  assert.equal((await transcription.json()).error, 'transcription_not_configured');
  const savedTranscriptionResponse = await fetch(base + '/api/transcribe', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ versionId:storedVersion.id }),
  });
  assert.equal(savedTranscriptionResponse.status, 200, 'a transcript saved on the server is reusable');
  assert.deepEqual(await savedTranscriptionResponse.json(), savedTranscript);
  const quizResponse = await fetch(base + '/api/quiz', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ versionId, transcript:'Transcriere de test suficient de lungă pentru întrebări.' }),
  });
  assert.equal(quizResponse.status, 503);
  assert.equal((await quizResponse.json()).error, 'not_configured');
  const savedTranscripts = JSON.parse(await readFile(path.join(dir, 'transcripts.json'), 'utf8'));
  assert.equal(savedTranscripts[versionId].transcript, 'Transcriere de test suficient de lungă pentru întrebări.',
    'a transcript submitted for another activity is persisted for reuse');
  if (liveYoutube) {
    const youtubeVersion = catalogVersions.find(item => item.id === 'fetita-cu-lalele-in-par-tic');
    assert.ok(youtubeVersion, 'The Romanian YouTube-caption test recording is missing');
    const captionsResponse = await fetch(base + '/api/transcribe', {
      method:'POST', headers:{ 'content-type':'application/json' },
      body:JSON.stringify({ versionId:youtubeVersion.id }),
    });
    assert.equal(captionsResponse.status, 200);
    const captions = await captionsResponse.json();
    assert.equal(captions.source, 'youtube-captions');
    assert.equal(captions.language, 'ro');
    assert.equal(captions.autoGenerated, true);
    assert.ok(captions.transcript.includes('Am fugit iar în baie'));
  }
  const otherStory = catalogVersions.find(item => item.storyId !== storyId && item.storyId !== storedStoryId);
  assert.ok(otherStory, 'Need a third recording for missing-transcript test');
  const missingTranscript = await fetch(base + '/api/comics', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ storyId:otherStory.storyId, versionId:otherStory.id }),
  });
  assert.equal(missingTranscript.status, 422);
  assert.equal((await missingTranscript.json()).error, 'transcription_required');
  const styleStarts = [];
  for (const styleId of ['balon', 'dinamic', 'manga', 'colaj', 'creion', 'plat']) {
    const response = await fetch(base + '/api/comics', {
      method:'POST', headers:{ 'content-type':'application/json' },
      body:JSON.stringify({
        storyId, versionId, styleId,
        transcript:'Transcriere de test suficient de lungă pentru a construi un comic. '.repeat(2),
      }),
    });
    styleStarts.push(response.status);
  }
  assert.deepEqual(styleStarts, Array(6).fill(202),
    'one client can start comics in six styles without an application-level hourly cap');
  const start = () => fetch(base + '/api/comics', { method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({
    storyId, versionId, transcript:'Transcriere de test suficient de lungă pentru a construi un comic. '.repeat(2),
  }) });
  const responses = await Promise.all([start(), start()]);
  assert.ok(responses.every(response => response.status === 202));
  let result;
  for (let i = 0; i < 120; i++) {
    result = (await (await fetch(base + '/api/comics?story=' + encodeURIComponent(storyId))).json()).comic;
    if (result.status !== 'generating') break;
    await wait(1000);
  }
  assert.equal(result.status, 'failed', JSON.stringify({ status:result.status, error:result.error, stderr }));
  assert.equal(result.error, 'image_not_configured');
  const images = result.pages.flatMap(page => page.panels.map(item => item.artwork).filter(Boolean));
  if (!liveText && !resumeFile) {
    assert.equal(images.length, 1);
    assert.match(images[0], /^\/api\/comic-images\/[a-f0-9]{64}\.jpg$/);
    const savedImage = await fetch(base + images[0]);
    assert.deepEqual(Buffer.from(await savedImage.arrayBuffer()), Buffer.from('/9j/AAAC', 'base64'));
  }
  const saved = JSON.parse(await readFile(path.join(dir, 'comics.json'), 'utf8'));
  assert.equal(saved[storyId].acuarela.status, 'failed');
  assert.ok(saved[storyId].acuarela.finishedAt >= saved[storyId].acuarela.startedAt);
  assert.ok(saved[storyId].acuarela.durationMs > 0);
  if (!liveText && !resumeFile)
    assert.match(saved[storyId].acuarela.pages[0].panels[0].artwork, /^asset:[a-f0-9]{64}\.jpg$/);
  const comicLibrary = await (await fetch(base + '/api/comics')).json();
  assert.ok(comicLibrary.comics.some(item => item.storyId === storedStoryId));
  assert.ok(comicLibrary.comics.every(item => item.sourceVersionId),
    'the saved-comic list includes a recording ID so its story can be replayed');
  if (mockProviders) {
    const settings = await fetch(base + '/api/admin/ai-settings', {
      method:'POST', headers:adminHeaders({ 'content-type':'application/json' }),
      body:JSON.stringify({
        ...customSettings, textProvider:'deepseek', textModel:'deepseek-flash',
        imageProvider:'pollinations', imageModel:`pollinations:${mockImageModel}`,
        comicContinuityEnabled:false,
      }),
    });
    assert.equal(settings.status, 200);
    const generated = await fetch(base + '/api/comics', {
      method:'POST', headers:{ 'content-type':'application/json' },
      body:JSON.stringify({ storyId, versionId, styleId:'pixel', pages:1, storyFreedom:'unrelated' }),
    });
    assert.equal(generated.status, 202);
    let completed;
    for (let i = 0; i < 50; i++) {
      const records = JSON.parse(await readFile(path.join(dir, 'comics.json'), 'utf8'));
      completed = records[storyId].pixel;
      if (completed && completed.status !== 'generating') break;
      await wait(100);
    }
    assert.equal(completed?.status, 'complete', JSON.stringify(completed?.diagnostic));
    assert.ok(completed.textFinishedAt >= completed.startedAt);
    assert.ok(completed.finishedAt >= completed.textFinishedAt);
    assert.equal(completed.durationMs, completed.finishedAt - completed.startedAt);
    assert.ok(completed.durationMs > 0);
    assert.equal(completed.textModelName, 'DeepSeek Flash');
    assert.equal(completed.imageModelName, 'Mock Flux');
    assert.equal(completed.textBilling, 'paid');
    assert.equal(completed.imageBilling, 'paid');
    assert.deepEqual(completed.textUsage, { input:220, cachedInput:80, cacheWrite:0, output:52, reasoningOutput:8 });
    assert.deepEqual(completed.textPrice, { input:0.15, output:0.6, cacheRead:0.003, cacheWrite:0, currency:'USD' });
    assert.deepEqual(completed.imageUnitPrice, { amount:0.002, currency:'pollen', per:'image' });
    const requestReimages = (styleId, extra = {}) => fetch(base + '/api/comics', {
      method:'POST', headers:{ 'content-type':'application/json' },
      body:JSON.stringify({ storyId, versionId, styleId, action:'reimages', ...extra }),
    });
    const missing = await requestReimages('retro');
    assert.equal(missing.status, 409);
    assert.deepEqual(await missing.json(), { error:'no_text_to_reuse' });

    const transcriptFile = path.join(dir, 'transcripts.json');
    const transcriptsBefore = await readFile(transcriptFile, 'utf8');
    const textCallsBefore = await readFile(mockTextCalls, 'utf8');
    const oldPanels = completed.pages.flatMap(page => page.panels);
    const oldImages = oldPanels.map(panel => panel.artwork.replace('asset:', '/api/comic-images/'));
    const reimages = await requestReimages('pixel', { transcript:'Text care nu trebuie salvat drept transcriere.' });
    assert.equal(reimages.status, 202);
    const started = (await reimages.json()).comic;
    assert.equal(started.status, 'generating');
    assert.equal(started.phase, 'illustrating');
    assert.deepEqual(started.logs, []);
    const busy = await requestReimages('pixel');
    assert.equal(busy.status, 409);
    assert.deepEqual(await busy.json(), { error:'comic_generating' });
    assert.equal((await fetch(base + oldImages[0])).status, 200, 'old artwork survives while replacements are generated');

    let replaced;
    for (let i = 0; i < 50; i++) {
      replaced = (await (await fetch(base + '/api/comics?story=' + encodeURIComponent(storyId) + '&style=pixel')).json()).comic;
      if (replaced.status !== 'generating') break;
      await wait(100);
    }
    assert.equal(replaced.status, 'complete', JSON.stringify(replaced.diagnostic));
    const withoutArtwork = pages => pages.map(page => ({
      ...page, panels:page.panels.map(({ artwork, ...text }) => text),
    }));
    assert.equal(JSON.stringify(withoutArtwork(replaced.pages)), JSON.stringify(withoutArtwork(completed.pages)));
    for (const field of ['textUsage', 'textPrice', 'textProvider', 'textModel', 'textModelName',
      'textBilling', 'textFinishedAt', 'toneId', 'continuity'])
      assert.deepEqual(replaced[field], completed[field], field);
    assert.equal(await readFile(transcriptFile, 'utf8'), transcriptsBefore);
    assert.equal(await readFile(mockTextCalls, 'utf8'), textCallsBefore);
    const newImages = replaced.pages.flatMap(page => page.panels.map(panel => panel.artwork));
    assert.equal(newImages.length, oldImages.length);
    for (const url of newImages) {
      assert.ok(url && !oldImages.includes(url), 'each panel gets fresh artwork');
      assert.equal((await fetch(base + url)).status, 200);
    }
    for (const url of oldImages) assert.equal((await fetch(base + url)).status, 404, 'replaced files are cleaned up');

    const requestResume = (styleId, extra = {}) => fetch(base + '/api/comics', {
      method:'POST', headers:{ 'content-type':'application/json' },
      body:JSON.stringify({ storyId, versionId, styleId, action:'resume-images', ...extra }),
    });
    const noTextResume = await requestResume('retro');
    assert.equal(noTextResume.status, 409);
    assert.deepEqual(await noTextResume.json(), { error:'no_text_to_reuse' });
    const variants = (await (await fetch(base + '/api/comics?story=' + encodeURIComponent(storyId))).json()).comics;
    const partial = Object.values(variants).find(item => {
      const panels = (item.pages || []).flatMap(page => page.panels || []);
      return item.status === 'failed' && panels.some(panel => panel.artwork) && panels.some(panel => !panel.artwork);
    });
    assert.ok(partial, 'the seeded comic is still half drawn');
    const partialPanels = partial.pages.flatMap(page => page.panels);
    const keptArtwork = partialPanels.find(panel => panel.artwork)?.artwork;
    assert.ok(keptArtwork, 'the seeded comic keeps one drawn panel');
    assert.ok(partialPanels.some(panel => !panel.artwork), 'the seeded comic is missing the other panels');
    const transcriptsBeforeResume = await readFile(transcriptFile, 'utf8');
    const resume = await requestResume(partial.styleId, { transcript:'Text care nu trebuie salvat drept transcriere.' });
    assert.equal(resume.status, 202);
    assert.equal((await resume.json()).comic.status, 'generating');
    assert.equal((await fetch(base + keptArtwork)).status, 200, 'resume keeps the artwork that already exists');
    let resumed;
    for (let i = 0; i < 100; i++) {
      resumed = (await (await fetch(base + '/api/comics?story=' + encodeURIComponent(storyId)
        + '&style=' + encodeURIComponent(partial.styleId))).json()).comic;
      if (resumed.status !== 'generating') break;
      await wait(100);
    }
    assert.equal(resumed.status, 'complete', JSON.stringify(resumed.diagnostic));
    const resumedPanels = resumed.pages.flatMap(page => page.panels);
    assert.ok(resumedPanels.every(panel => panel.artwork), 'every missing panel is drawn');
    assert.ok(resumedPanels.some(panel => panel.artwork === keptArtwork), 'the existing artwork is reused, not redrawn');
    assert.equal(JSON.stringify(withoutArtwork(resumed.pages)), JSON.stringify(withoutArtwork(partial.pages)),
      'resume keeps the text and the panels');
    assert.deepEqual(resumed.textUsage, partial.textUsage);
    assert.equal(resumed.attempt, partial.attempt);
    assert.equal(await readFile(transcriptFile, 'utf8'), transcriptsBeforeResume, 'resume never saves a transcript');
  }
  const logout = await fetch(base + '/api/admin/logout', { method:'POST', headers:adminHeaders() });
  assert.equal(logout.status, 200);
  assert.equal((await fetch(base + '/api/admin/ai-settings', { headers:adminHeaders() })).status, 401,
    'logout invalidates the administration token');
  for (let attempt = 0; attempt < 5; attempt++) {
    const failedLogin = await fetch(base + '/api/admin/login', {
      method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({ password:'wrong' }),
    });
    assert.equal(failedLogin.status, 401);
  }
  const limitedLogin = await fetch(base + '/api/admin/login', {
    method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({ password:'test-password' }),
  });
  assert.equal(limitedLogin.status, 429, 'repeated failures temporarily block further attempts');
  console.log('Comic server: duplicate requests, saved panels, and missing-configuration error passed.');
  if (liveText || resumeFile) console.log(JSON.stringify({ file:path.join(dir, 'comics.json'), images:images.map(image => ({ title:image.title, source:image.source })) }));
} finally {
  server.kill();
}
