import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_VIDEO_MODEL, STATIC_VIDEO_MODELS, findVideoModel } from '../src/video-models.js';
import { getVideoStyle } from '../src/video-styles.js';
import { videoErrorMessage } from '../src/video-errors.js';
import { DICT } from '../src/i18n.js';
import {
  VIDEO_PROMPT_MAX_CHARACTERS, buildVideoPrompt, generateStoryVideoClip, generateVideoScript,
  inspectVideoScript,
} from './story-video.mjs';
import {
  isMp4, isStoryVideoFilename, removeUnreferencedStoryVideos, storeStoryVideo, storyVideoFilename,
  storyVideoSize, storyVideoUrl,
} from './story-video-store.mjs';

// No provider is called: every request goes through a simulated one.
const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(12, 7)]);
const model = (provider, id) => findVideoModel(STATIC_VIDEO_MODELS, provider, id);

// --- the prompt sent to the video model ---
const style = getVideoStyle('acuarela');
const prompt = buildVideoPrompt({ style, visual:'A child opens a wooden door.', continuity:'A girl with a red scarf.' });
assert.ok(prompt.startsWith(style.videoPrompt), 'the chosen style leads the prompt');
assert.ok(prompt.includes('A child opens a wooden door.'));
assert.ok(prompt.includes('A girl with a red scarf.'));
assert.ok(prompt.includes('No text, captions, subtitles, speech bubbles or watermark.'));
assert.ok(prompt.length <= VIDEO_PROMPT_MAX_CHARACTERS);
assert.equal(buildVideoPrompt({ style, visual:'A child opens a wooden door.' }).includes('Fixed visual details'), false);
const long = buildVideoPrompt({ style, visual:'x'.repeat(5000), continuity:'y'.repeat(600) });
assert.ok(long.length <= VIDEO_PROMPT_MAX_CHARACTERS && long.length > VIDEO_PROMPT_MAX_CHARACTERS - 20,
  'a long scene is shortened, not dropped');

// --- the script the text model returns ---
const scene = n => ({ text:'Scena ' + n, visual:'Scene ' + n });
assert.deepEqual(inspectVideoScript({ continuity:' c ', scenes:[scene(1)] }, 1),
  { scenes:[{ text:'Scena 1', visual:'Scene 1' }], continuity:'c' });
assert.equal(inspectVideoScript({ scenes:[scene(1), scene(2)] }, 1), null, 'too many scenes');
assert.equal(inspectVideoScript({ scenes:[scene(1)] }, 2), null, 'too few scenes');
assert.equal(inspectVideoScript({ scenes:[{ text:'', visual:'x' }] }, 1), null);
assert.equal(inspectVideoScript({ scenes:[{ text:'x', visual:' ' }] }, 1), null);
assert.equal(inspectVideoScript({ scenes:[{ text:'x'.repeat(241), visual:'y' }] }, 1), null);
assert.equal(inspectVideoScript({ scenes:[{ text:'x', visual:'y'.repeat(801) }] }, 1), null);
assert.deepEqual(inspectVideoScript({ unavailable:true, scenes:[] }, 1), { unavailable:true });
assert.equal(inspectVideoScript(null, 1), null);
assert.equal(inspectVideoScript([], 1), null);
assert.equal(inspectVideoScript('x', 1), null);
assert.equal(inspectVideoScript({ scenes:'x' }, 1), null);
assert.equal(inspectVideoScript({ continuity:'c'.repeat(900), scenes:[scene(1)] }, 1).continuity.length, 600);

const transcript = 'Copilul găsește o comoară lângă un stejar bătrân și se întoarce acasă vesel, iar mama îl așteaptă la ușă.';
const scriptText = count => JSON.stringify({
  continuity:'A child with a red scarf.',
  scenes:Array.from({ length:count }, (_, index) => scene(index + 1)),
});
const completion = content => Response.json({ choices:[{ finish_reason:'stop', message:{ content } }] });
const base = {
  story:{ title:'Poveste de test' }, transcript, clipCount:1, clipSeconds:5,
  provider:'nvidia', model:'nvidia/test-model', apiKey:'test-key',
};

const calls = [];
const script = await generateVideoScript({
  ...base,
  request:async (url, options) => { calls.push({ url, body:JSON.parse(options.body) }); return completion(scriptText(1)); },
});
assert.equal(script.scenes.length, 1);
assert.equal(script.continuity, 'A child with a red scarf.');
assert.equal(script.attempts, 1);
assert.equal(calls.length, 1);
assert.equal(calls[0].url, 'https://integrate.api.nvidia.com/v1/chat/completions');
assert.match(calls[0].body.messages[0].content, /exact 1 scenă/);
assert.equal(calls[0].body.response_format.type, 'json_object');
assert.equal(calls[0].body.messages[1].content, JSON.stringify({ title:'Poveste de test', transcript }));

const retried = [];
const retry = await generateVideoScript({
  ...base,
  request:async (url, options) => {
    retried.push(JSON.parse(options.body));
    return completion(retried.length === 1 ? scriptText(2) : scriptText(1));
  },
});
assert.equal(retry.scenes.length, 1);
assert.equal(retry.attempts, 2);
assert.equal(retried[1].messages.length, 4, 'the rejected answer and the feedback are sent back');
assert.equal(retried[1].messages[2].role, 'assistant');
assert.match(retried[1].messages[3].content, /exact 1 scenă/);

const progress = [];
await generateVideoScript({
  ...base, onProgress:async info => { progress.push(info); },
  request:async () => completion(scriptText(1)),
});
assert.deepEqual(progress, [{ phase:'script', attempt:1, totalAttempts:5 }]);

const fenced = await generateVideoScript({
  ...base, request:async () => completion('<think>plan</think>' + String.fromCharCode(96, 96, 96) + 'json\n' + scriptText(1) + '\n' + String.fromCharCode(96, 96, 96)),
});
assert.equal(fenced.scenes.length, 1, 'think blocks and code fences are removed');

const notJson = await generateVideoScript({ ...base, retries:0, request:async () => completion('not json') });
assert.equal(notJson.error, 'invalid_response');
assert.equal(notJson.diagnostic.reason, 'invalid_json');
assert.equal(notJson.diagnostic.attempts.length, 2);

const wrongCount = await generateVideoScript({ ...base, retries:0, request:async () => completion(scriptText(3)) });
assert.equal(wrongCount.error, 'invalid_response');
assert.equal(wrongCount.diagnostic.reason, 'invalid_scenes');

const unavailable = await generateVideoScript({ ...base, request:async () => completion(JSON.stringify({ unavailable:true })) });
assert.equal(unavailable.error, 'insufficient_context');
assert.equal(unavailable.diagnostic.reason, 'unavailable');

const rateLimited = await generateVideoScript({
  ...base, request:async () => new Response('{}', { status:429, headers:{ 'retry-after':'30' } }),
});
assert.equal(rateLimited.error, 'provider_unavailable');
assert.equal(rateLimited.diagnostic.httpStatus, 429);
assert.equal(rateLimited.diagnostic.retryAfterSeconds, 30);

const failed = await generateVideoScript({ ...base, request:async () => { throw new TypeError('fetch failed'); } });
assert.equal(failed.error, 'provider_unavailable');
assert.equal(failed.diagnostic.exception, 'TypeError');

assert.deepEqual(await generateVideoScript({ ...base, apiKey:'' }), { error:'not_configured' });
assert.deepEqual(await generateVideoScript({ ...base, transcript:'scurt' }), { error:'insufficient_context' });
assert.deepEqual(await generateVideoScript({ ...base, clipCount:0 }), { error:'invalid_request' });
assert.deepEqual(await generateVideoScript({ ...base, clipCount:21 }), { error:'invalid_request' });
assert.deepEqual(await generateVideoScript({ ...base, signal:AbortSignal.abort() }), { error:'cancelled' });

// --- one clip, per provider ---
const videoResponse = () => new Response(mp4, { status:200, headers:{ 'content-type':'video/mp4' } });
const kling = model('pollinations', DEFAULT_VIDEO_MODEL);
assert.deepEqual(await generateStoryVideoClip({ model:kling, prompt:'', seconds:5, pollinationsApiKey:'k' }),
  { error:'invalid_request' });
assert.deepEqual(await generateStoryVideoClip({ model:null, prompt:'x', seconds:5 }), { error:'invalid_request' });
assert.deepEqual(await generateStoryVideoClip({ model:{ id:'x', provider:'puter', sound:'requested' }, prompt:'x', seconds:5 }),
  { error:'video_not_configured' });
// A model whose sound is not declared is never called.
assert.deepEqual(await generateStoryVideoClip({ model:{ ...kling, sound:undefined }, prompt:'x', seconds:5 }),
  { error:'video_model_unavailable' });
assert.deepEqual(await generateStoryVideoClip({ model:kling, prompt:'x', seconds:5 }), { error:'video_not_configured' });
assert.deepEqual(await generateStoryVideoClip({
  model:kling, prompt:'x', seconds:5, pollinationsApiKey:'k', signal:AbortSignal.abort(),
}), { error:'cancelled' });

const seen = [];
const pollinations = await generateStoryVideoClip({
  model:kling, prompt:'A child opens a door', seconds:5, pollinationsApiKey:'test-key',
  request:async (url, options) => { seen.push({ url, options }); return videoResponse(); },
});
assert.equal(pollinations.error, undefined);
assert.ok(pollinations.body, 'the clip arrives as a stream');
const pollinationsUrl = new URL(seen[0].url);
assert.equal(pollinationsUrl.origin + pollinationsUrl.pathname, 'https://gen.pollinations.ai/video/A%20child%20opens%20a%20door');
assert.equal(pollinationsUrl.searchParams.get('model'), DEFAULT_VIDEO_MODEL);
assert.equal(pollinationsUrl.searchParams.get('duration'), '5');
assert.equal(pollinationsUrl.searchParams.get('resolution'), '720p');
assert.equal(pollinationsUrl.searchParams.get('aspectRatio'), '16:9');
assert.equal(pollinationsUrl.searchParams.get('audio'), 'true');
assert.equal(seen[0].options.headers.authorization, 'Bearer test-key');

const pollinationsStatus = status => generateStoryVideoClip({
  model:kling, prompt:'x', seconds:5, pollinationsApiKey:'k',
  request:async () => new Response('', { status }),
});
assert.deepEqual(await pollinationsStatus(429), { error:'video_rate_limit', httpStatus:429 });
assert.deepEqual(await pollinationsStatus(400), { error:'video_rejected', httpStatus:400 });
assert.deepEqual(await pollinationsStatus(422), { error:'video_rejected', httpStatus:422 });
assert.deepEqual(await pollinationsStatus(500), { error:'video_provider_unavailable', httpStatus:500 });
assert.deepEqual(await generateStoryVideoClip({
  model:kling, prompt:'x', seconds:5, pollinationsApiKey:'k',
  request:async () => new Response('', { status:429, headers:{ 'retry-after':'12' } }),
}), { error:'video_rate_limit', httpStatus:429, retryAfterSeconds:12 });
assert.deepEqual(await generateStoryVideoClip({
  model:kling, prompt:'x', seconds:5, pollinationsApiKey:'k',
  request:async () => new Response('<html>', { status:200, headers:{ 'content-type':'text/html' } }),
}), { error:'invalid_video' });

const minimax = model('minimax', 'minimax:MiniMax-H3');
const minimaxRequests = [];
const minimaxClip = await generateStoryVideoClip({
  model:minimax, prompt:'A child opens a door', seconds:6, minimaxApiKey:'test-key', pollIntervalMs:1,
  request:async (url, options = {}) => {
    minimaxRequests.push({ url, method:options.method, body:options.body ? JSON.parse(options.body) : null });
    if (url === 'https://api.minimax.io/v2/video_generation') return Response.json({ task_id:'task-1' });
    if (url === 'https://api.minimax.io/v2/query/video_generation/task-1')
      return Response.json(minimaxRequests.filter(entry => entry.url.includes('/query/')).length < 2
        ? { task:{ status:'running' } }
        : { task:{ status:'succeeded', content:{ url:'https://cdn.example.test/clip.mp4' } } });
    return videoResponse();
  },
});
assert.equal(minimaxClip.error, undefined);
assert.ok(minimaxClip.body);
assert.equal(minimaxRequests[0].method, 'POST');
assert.deepEqual(minimaxRequests[0].body, {
  model:'MiniMax-H3', content:[{ type:'text', text:'A child opens a door' }],
  resolution:'768P', duration:6, ratio:'16:9', generate_audio:true,
});
assert.equal(minimaxRequests.at(-1).url, 'https://cdn.example.test/clip.mp4');
assert.deepEqual(await generateStoryVideoClip({
  model:minimax, prompt:'x', seconds:6, minimaxApiKey:'k', pollIntervalMs:1,
  request:async () => Response.json({ base_resp:{ status_code:1004 } }),
}), { error:'video_provider_unavailable', providerStatus:1004 });
assert.deepEqual(await generateStoryVideoClip({
  model:minimax, prompt:'x', seconds:6, minimaxApiKey:'k', pollIntervalMs:1,
  request:async url => url.endsWith('/video_generation')
    ? Response.json({ task_id:'task-2' })
    : Response.json({ task:{ status:'failed', error:{ message:'rejected' } } }),
}), { error:'video_provider_unavailable', providerStatus:'failed', message:'{"message":"rejected"}' });
assert.deepEqual(await generateStoryVideoClip({
  model:minimax, prompt:'x', seconds:6, minimaxApiKey:'k', pollIntervalMs:1,
  request:async url => url.endsWith('/video_generation')
    ? Response.json({ task_id:'task-3' })
    : Response.json({ task:{ status:'succeeded', content:{} } }),
}), { error:'invalid_video' });
assert.deepEqual(await generateStoryVideoClip({ model:minimax, prompt:'x', seconds:6 }), { error:'video_not_configured' });

const eden = model('edenai', 'edenai:xai/grok-imagine-video-1.5');
const edenRequests = [];
const edenClip = await generateStoryVideoClip({
  model:eden, prompt:'A child opens a door', seconds:5, edenApiKey:'test-key', pollIntervalMs:1,
  request:async (url, options = {}) => {
    edenRequests.push({ url, method:options.method, body:options.body ? JSON.parse(options.body) : null });
    if (url === 'https://api.edenai.run/v3/videos') return Response.json({ id:'vid-1', status:'queued' });
    if (url === 'https://api.edenai.run/v3/videos/vid-1')
      return Response.json(edenRequests.filter(entry => entry.url.endsWith('/videos/vid-1')).length < 2
        ? { status:'in_progress' } : { status:'completed' });
    return videoResponse();
  },
});
assert.equal(edenClip.error, undefined);
assert.ok(edenClip.body);
assert.deepEqual(edenRequests[0].body, {
  model:'xai/grok-imagine-video-1.5', prompt:'A child opens a door', seconds:5, size:'1280x720',
});
assert.equal(edenRequests.at(-1).url, 'https://api.edenai.run/v3/videos/vid-1/content');
assert.deepEqual(await generateStoryVideoClip({
  model:eden, prompt:'x', seconds:5, edenApiKey:'k', pollIntervalMs:1,
  request:async url => url === 'https://api.edenai.run/v3/videos'
    ? Response.json({ id:'vid-2' })
    : Response.json({ status:'failed', error:{ message:'bad' } }),
}), { error:'video_provider_unavailable', providerStatus:'failed', message:'{"message":"bad"}' });

const cloudflare = model('cloudflare', 'vidu/q3-pro');
const cloudflareRequests = [];
const cloudflareClip = await generateStoryVideoClip({
  model:cloudflare, prompt:'A child opens a door', seconds:6,
  cloudflareAccountId:'a'.repeat(32), cloudflareApiToken:'test-token',
  request:async (url, options = {}) => {
    if (!url.endsWith('/ai/run')) return videoResponse();
    cloudflareRequests.push({ url, body:JSON.parse(options.body) });
    return Response.json({ task:{ id:'t1', status:'succeeded', content:{ url:'https://cdn.example.test/cf.mp4' } } });
  },
});
assert.equal(cloudflareClip.error, undefined);
assert.ok(cloudflareClip.body);
assert.equal(cloudflareRequests[0].url,
  'https://api.cloudflare.com/client/v4/accounts/' + 'a'.repeat(32) + '/ai/run');
assert.deepEqual(cloudflareRequests[0].body, {
  model:'vidu/q3-pro',
  input:{ prompt:'A child opens a door', duration:6, resolution:'720p', aspect_ratio:'16:9', audio:true },
});
let veoInput = null;
const veoClip = await generateStoryVideoClip({
  model:model('cloudflare', 'google/veo-3.1-fast'), prompt:'A child', seconds:6,
  cloudflareAccountId:'b'.repeat(32), cloudflareApiToken:'t',
  request:async (url, options = {}) => {
    if (!url.endsWith('/ai/run')) return videoResponse();
    veoInput = JSON.parse(options.body).input;
    return Response.json({ state:'Completed', result:{ video:'https://cdn.example.test/veo.mp4' } });
  },
});
assert.equal(veoClip.error, undefined);
assert.deepEqual(veoInput, { prompt:'A child', aspect_ratio:'16:9', duration:'6s', generate_audio:true, resolution:'720p' });
assert.deepEqual(await generateStoryVideoClip({
  model:cloudflare, prompt:'x', seconds:6, cloudflareAccountId:'a'.repeat(32), cloudflareApiToken:'t',
  request:async () => Response.json({ task:{ id:'t', status:'queued' } }),
}), { error:'video_provider_unavailable', providerStatus:'queued' });
assert.deepEqual(await generateStoryVideoClip({
  model:cloudflare, prompt:'x', seconds:6, cloudflareAccountId:'nope', cloudflareApiToken:'t',
}), { error:'video_not_configured' });
assert.deepEqual(await generateStoryVideoClip({
  model:cloudflare, prompt:'x', seconds:6, cloudflareAccountId:'a'.repeat(32), cloudflareApiToken:'t',
  request:async url => url.endsWith('/ai/run')
    ? Response.json({ task:{ status:'succeeded', content:{ url:'http://cdn.example.test/x.mp4' } } })
    : videoResponse(),
}), { error:'invalid_video' }, 'a file that is not served over HTTPS is refused');
assert.deepEqual(await generateStoryVideoClip({
  model:cloudflare, prompt:'x', seconds:6, cloudflareAccountId:'a'.repeat(32), cloudflareApiToken:'t',
  request:async url => url.endsWith('/ai/run')
    ? Response.json({ task:{ status:'succeeded', content:{ url:'https://cdn.example.test/x.mp4' } } })
    : { ok:true, url:'http://cdn.example.test/x.mp4', headers:new Headers({ 'content-type':'video/mp4' }), body:null },
}), { error:'invalid_video' }, 'a redirect that leaves HTTPS is refused');
assert.deepEqual(await generateStoryVideoClip({
  model:cloudflare, prompt:'x', seconds:6, cloudflareAccountId:'a'.repeat(32), cloudflareApiToken:'t',
  request:async () => { throw new TypeError('fetch failed'); },
}), { error:'video_provider_unavailable', exception:'TypeError', message:'fetch failed' });
const timeout = new Error('timed out');
timeout.name = 'TimeoutError';
assert.deepEqual(await generateStoryVideoClip({
  model:cloudflare, prompt:'x', seconds:6, cloudflareAccountId:'a'.repeat(32), cloudflareApiToken:'t',
  request:async () => { throw timeout; },
}), { error:'video_timeout' });
assert.deepEqual(await generateStoryVideoClip({
  model:{ ...cloudflare, id:'minimax/h3', shape:'minimax' }, prompt:'x', seconds:6,
  cloudflareAccountId:'a'.repeat(32), cloudflareApiToken:'t',
}), { error:'video_model_unavailable' }, 'a model whose request would carry no sound switch is refused');

// Every offered model: the request asks for sound where the provider's API has a switch for it,
// and carries no sound field at all where the provider's model always answers with a sound track.
const soundFields = ({ url, body }) => {
  const fields = [...new URL(url).searchParams.keys()];
  if (body && typeof body === 'object') fields.push(...Object.keys(body));
  if (body?.input && typeof body.input === 'object') fields.push(...Object.keys(body.input));
  return fields.filter(key => /audio|sound/i.test(key));
};
const asksForSound = ({ url, body }) => {
  if (new URL(url).searchParams.get('audio') === 'true') return true;
  const input = body?.input && typeof body.input === 'object' ? body.input : body;
  return Boolean(input) && (input.audio === true || input.generate_audio === true);
};
for (const item of STATIC_VIDEO_MODELS.filter(model => model.provider !== 'comfyui')) {
  const sent = [];
  const answer = async (url, options = {}) => {
    sent.push({ url, body:options.body ? JSON.parse(options.body) : null });
    if (url.startsWith('https://gen.pollinations.ai/video/')) return videoResponse();
    if (url === 'https://api.minimax.io/v2/video_generation') return Response.json({ task_id:'task-sound' });
    if (url.startsWith('https://api.minimax.io/v2/query/'))
      return Response.json({ task:{ status:'succeeded', content:{ url:'https://cdn.example.test/clip.mp4' } } });
    if (url === 'https://api.edenai.run/v3/videos') return Response.json({ id:'vid-sound' });
    if (url === 'https://api.edenai.run/v3/videos/vid-sound') return Response.json({ status:'completed' });
    if (url.endsWith('/ai/run'))
      return Response.json({ task:{ id:'t', status:'succeeded', content:{ url:'https://cdn.example.test/cf.mp4' } } });
    return videoResponse();
  };
  const clip = await generateStoryVideoClip({
    model:item, prompt:'A child opens a door', seconds:item.minSeconds,
    pollinationsApiKey:'k', minimaxApiKey:'k', edenApiKey:'k',
    cloudflareAccountId:'a'.repeat(32), cloudflareApiToken:'t', pollIntervalMs:1,
    request:answer,
  });
  assert.equal(clip.error, undefined, item.id + ' answers with a clip');
  if (item.sound === 'requested')
    assert.ok(sent.some(asksForSound), item.id + ' asks the provider for sound');
  else
    assert.deepEqual(sent.flatMap(soundFields), [], item.id + ' sends no sound field');
}

// --- the stored file ---
assert.equal(isMp4(mp4), true);
assert.equal(isMp4(Buffer.from('ftyp')), false);
assert.equal(isMp4(Buffer.from('not an mp4 file')), false);

const dir = await mkdtemp(path.join(os.tmpdir(), 'povesteca-video-store-'));
try {
  const hash = createHash('sha256').update(mp4).digest('hex');
  const stored = await storeStoryVideo({ bytes:mp4 }, dir);
  assert.deepEqual(stored, { file:'asset:' + hash + '.mp4', bytes:mp4.length });
  assert.equal(storyVideoFilename(stored.file), hash + '.mp4');
  assert.equal(storyVideoUrl(stored.file), '/api/story-videos/' + hash + '.mp4');
  assert.equal(storyVideoFilename('../x.mp4'), null);
  assert.equal(storyVideoUrl('asset:../../etc/passwd'), null);
  assert.equal(isStoryVideoFilename(hash + '.mp4'), true);
  assert.equal(isStoryVideoFilename(hash + '.mp4.tmp'), false);
  assert.equal(isStoryVideoFilename('../x.mp4'), false);
  assert.equal(await storyVideoSize(hash + '.mp4', dir), mp4.length);
  assert.equal(await storyVideoSize('0'.repeat(64) + '.mp4', dir), null);
  assert.equal(await storyVideoSize('../x', dir), null);
  assert.deepEqual(await storeStoryVideo({ body:new Response(mp4).body }, dir), stored,
    'a streamed file gets the same name as its bytes');

  const before = (await readdir(dir)).sort();
  assert.deepEqual(await storeStoryVideo({ bytes:Buffer.from('not a video at all') }, dir), { error:'invalid_video' });
  assert.deepEqual(await storeStoryVideo(null, dir), { error:'invalid_video' });
  assert.deepEqual(await storeStoryVideo({ bytes:Buffer.concat([mp4, Buffer.alloc(64)]) }, dir, { maxBytes:mp4.length + 32 }),
    { error:'video_too_large' });
  assert.deepEqual(await storeStoryVideo({ bytes:mp4 }, dir, { signal:AbortSignal.abort() }), { error:'cancelled' });
  assert.deepEqual((await readdir(dir)).sort(), before, 'a rejected file leaves nothing behind');

  const second = await storeStoryVideo({ bytes:Buffer.concat([mp4, Buffer.from('other')]) }, dir);
  await removeUnreferencedStoryVideos([stored.file, second.file],
    { 'story-1':{ acuarela:{ clips:[{ file:stored.file }] } } }, dir);
  assert.deepEqual(await readdir(dir), [hash + '.mp4'], 'only the unreferenced file is removed');
  await removeUnreferencedStoryVideos([], { 'story-1':{} }, dir);
  assert.deepEqual(await readdir(dir), [hash + '.mp4']);
} finally {
  await rm(dir, { recursive:true, force:true });
}

// --- the message shown for a failure ---
// a saved video that never failed carries diagnostic: null, which is not an error and must not throw
assert.equal(videoErrorMessage(null, 'ro', null), '');
assert.equal(videoErrorMessage('cancelled', 'en', null), '');
assert.equal(videoErrorMessage(undefined, 'ro'), '');
assert.equal(videoErrorMessage('not_configured', 'ro', null), DICT.ro.comicErrorNoTextConfig);
assert.equal(videoErrorMessage('video_provider_unavailable', 'ro', { provider:'pollinations', model:'m', httpStatus:503 }),
  DICT.ro.comicErrorTemporary('Pollinations AI', 'm', 503));
assert.equal(videoErrorMessage('video_provider_unavailable', 'en', { provider:'minimax', httpStatus:429 }),
  DICT.en.videoErrorRateLimit('MiniMax', '', ''));
assert.equal(videoErrorMessage('video_provider_unavailable', 'en', { provider:'edenai', exception:'TypeError' }),
  DICT.en.comicErrorConnection('EdenAI', ''));

console.log('Story video: prompt, script, provider requests and stored files passed.');
