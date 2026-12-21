import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_AI_SETTINGS, validateAISettings } from './ai-settings.mjs';
import { fetchComfyUIVideoModelChoices, fetchSoundtrackModels } from './ai-model-catalog.mjs';
import { planSoundtracks } from './video-soundtrack-plan.mjs';
import { muxVideoSoundtracks } from './video-soundtrack-mux.mjs';
import { generateStoryVideoClip } from './story-video.mjs';
import { generateComfyUIVideo } from './comfyui-video.mjs';
import { recoverInterruptedStoryVideos, removeUnreferencedStoryVideos } from './story-video-store.mjs';

const interrupted = { story:{ style:{ status:'generating', clips:[{ file:'new' }],
  previousVideo:{ status:'complete', clips:[{ file:'old' }] } } } };
assert.deepEqual(recoverInterruptedStoryVideos(interrupted, 123), { changed:true, stagedFiles:['new'] });
assert.deepEqual(interrupted.story.style, {
  status:'complete', clips:[{ file:'old' }], error:'interrupted', updatedAt:123,
});
const tempRoot = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'Temp', 'opencode');
await mkdir(tempRoot, { recursive:true });
const temp = await mkdtemp(path.join(tempRoot, 'video-reference-test-'));
try {
  const filename = 'a'.repeat(64) + '.mp4';
  const file = 'asset:' + filename;
  await writeFile(path.join(temp, filename), 'original');
  await removeUnreferencedStoryVideos([file], {
    story:{ style:{ clips:[], previousVideo:{ clips:[{ file }] } } },
  }, temp);
  assert.equal(await readFile(path.join(temp, filename), 'utf8'), 'original');
} finally {
  await rm(temp, { recursive:true, force:true });
}

const choices = await fetchComfyUIVideoModelChoices({ request:async () => { throw new Error('offline'); } });
assert.deepEqual(choices.map(model => model.id),
  ['wan-2.1-t2v-1.3b', 'wan-2.2-ti2v-5b', 'cogvideox-2b']);
assert.ok(choices.every(model => model.available === false));
assert.equal(choices[2].reason, 'cogvideox_wrapper_unavailable');
const catalog = await fetchSoundtrackModels({ request:async () => new Response(JSON.stringify([
  { name:'example/music', title:'Music', input_modalities:['text'], output_modalities:['audio'],
    supported_endpoints:['/audio/{text}'], allowed_durations:[10, 30],
    pricing:{ currency:'pollen', completionAudioSeconds:'0.0025', promptAudioSeconds:'0.0025' } },
  { name:'example/effects', input_modalities:['text'], output_modalities:['audio'],
    supported_endpoints:['/audio/{text}'], min_duration:1, max_duration:10,
    pricing:{ currency:'pollen', completionAudioSeconds:'0.002' } },
  { name:'example/unknown', input_modalities:['text'], output_modalities:['audio'],
    supported_endpoints:['/audio/{text}'], pricing:{ completionAudioTokens:'0.01' } },
  { name:'example/transcribe', input_modalities:['audio'], output_modalities:['text'] },
]), { headers:{ 'content-type':'application/json' } }) });
assert.equal(catalog.length, 3);
const empty = structuredClone(DEFAULT_AI_SETTINGS.videoSoundtrack);
const music = { enabled:true, provider:'pollinations', model:'example/music' };
const effects = { enabled:true, provider:'pollinations', model:'example/effects' };
const settings = { music, effects };
assert.ok(validateAISettings({ ...DEFAULT_AI_SETTINGS, videoProvider:'comfyui',
  videoModel:'wan-2.1-t2v-1.3b', videoSoundtrack:settings }));
assert.deepEqual(planSoundtracks(empty, catalog, 81 / 16, { apiKey:'x', muxAvailable:true }),
  { tracks:{}, estimatedUsd:0 }, 'no chosen track plans a silent video');
const silentCalls = [];
const silent = await generateStoryVideoClip({
  model:{ ...choices[0], available:true }, prompt:'A scene', seconds:81 / 16,
  videoSoundtrack:{}, pollinationsApiKey:'x',
  comfyVideo:async options => { silentCalls.push(['video', options.model]); return { video:Buffer.from('video') }; },
  soundtrackRequest:async () => { silentCalls.push(['sound']); return { audio:Buffer.from('audio') }; },
  mux:async () => { silentCalls.push(['mux']); return { bytes:Buffer.from('mp4') }; },
});
assert.equal(silent.bytes.toString(), 'video', 'the silent clip is stored as returned');
assert.deepEqual(silentCalls, [['video', 'wan-2.1-t2v-1.3b']], 'no audio is requested or muxed');
assert.equal(planSoundtracks(settings, catalog, 81 / 16, { apiKey:'', muxAvailable:true }).error,
  'soundtrack_not_configured');
assert.equal(planSoundtracks(settings, catalog, 81 / 16, { apiKey:'x', muxAvailable:false }).error,
  'soundtrack_mux_unavailable');
assert.equal(planSoundtracks({ music:{ ...music, provider:'edenai' }, effects },
  catalog, 81 / 16, { apiKey:'x', muxAvailable:true }).error, 'soundtrack_provider_unavailable');
const plan = planSoundtracks(settings, catalog, 81 / 16, { apiKey:'x', muxAvailable:true });
assert.equal(plan.estimatedUsd, 0.037);
assert.equal(plan.tracks.music.duration, 10);
assert.equal(plan.tracks.effects.duration, 6);
assert.equal(planSoundtracks({ music, effects:{ ...effects, enabled:false } },
  catalog, 81 / 16, { apiKey:'x', muxAvailable:true }).tracks.music.duration, 10);
assert.equal(planSoundtracks({ music:{ ...music, enabled:false }, effects },
  catalog, 81 / 16, { apiKey:'x', muxAvailable:true }).tracks.effects.duration, 6);
assert.equal(planSoundtracks({ music:{ ...music, model:'example/unknown' }, effects },
  catalog, 81 / 16, { apiKey:'x', muxAvailable:true }).estimatedUsd, null);
assert.equal((await generateStoryVideoClip({ model:choices[2], prompt:'A scene', seconds:49 / 8,
  videoSoundtrack:settings, pollinationsApiKey:'x' })).error, 'video_model_unavailable');
const calls = [];
const local = await generateStoryVideoClip({
  model:{ ...choices[0], available:true }, prompt:'A scene', seconds:81 / 16,
  videoSoundtrack:plan.tracks, pollinationsApiKey:'x',
  comfyVideo:async options => { calls.push(['video', options.model]); return { video:Buffer.from('video') }; },
  soundtrackRequest:async options => { calls.push([options.kind, options.model, options.duration]); return { audio:Buffer.from(options.kind) }; },
  mux:async (video, tracks) => { calls.push(['mux', video.toString(), tracks.map(track => track.toString())]); return { bytes:Buffer.from('mp4') }; },
});
assert.equal(local.bytes.toString(), 'mp4');
assert.deepEqual(calls, [
  ['video', 'wan-2.1-t2v-1.3b'], ['music', 'example/music', 10],
  ['effects', 'example/effects', 6], ['mux', 'video', ['music', 'effects']],
]);
const localSettings = { music:{ enabled:true, provider:'comfyui', model:'mmaudio-large-44k' },
  effects:{ enabled:false, provider:'pollinations', model:'' } };
const localPlan = planSoundtracks(localSettings, catalog, 81 / 16, { apiKey:'', muxAvailable:true });
assert.equal(localPlan.tracks.music.duration, 81 / 16, 'the local track lasts exactly as long as the clip');
assert.equal(localPlan.estimatedUsd, null, 'local sound has no published price');
const localCalls = [];
const localAudio = await generateStoryVideoClip({
  model:{ ...choices[0], available:true }, prompt:'A scene', seconds:81 / 16,
  videoSoundtrack:localPlan.tracks, pollinationsApiKey:'',
  comfyVideo:async options => {
    localCalls.push(['video', options.audio?.duration]);
    return { video:Buffer.from('video'), audio:{ bytes:Buffer.from('sound') } };
  },
  soundtrackRequest:async () => { localCalls.push(['cloud']); return { audio:Buffer.from('x') }; },
  mux:async (_video, tracks) => {
    localCalls.push(['mux', tracks.map(track => track.toString())]);
    return { bytes:Buffer.from('mp4') };
  },
});
assert.equal(localAudio.bytes.toString(), 'mp4');
assert.deepEqual(localCalls, [['video', 81 / 16], ['mux', ['sound']]],
  'the synchronized local track is muxed without a cloud request');

const failed = await generateStoryVideoClip({
  model:{ ...choices[0], available:true }, prompt:'A scene', seconds:81 / 16,
  videoSoundtrack:plan.tracks, pollinationsApiKey:'x',
  comfyVideo:async () => ({ video:Buffer.from('video') }),
  soundtrackRequest:async () => ({ error:'provider_unavailable' }),
  mux:async () => { throw new Error('must not save a silent video'); },
});
assert.equal(failed.error, 'soundtrack_generation_failed');

// Exercise the ComfyUI wire contract entirely through fake responses.
const originalFetch = globalThis.fetch;
let queuedId;
try {
  globalThis.fetch = async (url, options = {}) => {
    const path = new URL(url).pathname;
    if (path.startsWith('/object_info/')) {
      const node = decodeURIComponent(path.split('/').pop());
      const required = node === 'UNETLoader' ? { unet_name:[['wan2.1_t2v_1.3B_fp16.safetensors']] }
        : node === 'CLIPLoader' ? { clip_name:[['umt5_xxl_fp8_e4m3fn_scaled.safetensors']], type:[['wan']] }
          : node === 'VAELoader' ? { vae_name:[['wan_2.1_vae.safetensors']] } : {};
      return Response.json({ [node]:{ input:{ required } } });
    }
    if (path === '/prompt') {
      const data = JSON.parse(options.body);
      queuedId = data.prompt_id;
      assert.equal(data.prompt['7'].inputs.length, 81);
      assert.equal(data.prompt['11'].inputs.fps, 16);
      return Response.json({ prompt_id:queuedId });
    }
    if (path.startsWith('/history/')) return Response.json({ [queuedId]:{
      status:{ completed:true }, outputs:{ 10:{ images:[{ filename:'clip.mp4', type:'output' }] } },
    } });
    if (path === '/view') return new Response(Buffer.from('video'), { headers:{ 'content-type':'video/mp4' } });
    throw new Error('Unexpected mocked ComfyUI request');
  };
  const result = await generateComfyUIVideo({ model:'wan-2.1-t2v-1.3b', prompt:'A scene' });
  assert.equal(result.video.toString(), 'video');
} finally {
  globalThis.fetch = originalFetch;
}

// Fake the FFmpeg child, but exercise its loopback Range endpoint and track plumbing.
const video = Buffer.from('0123456789');
const trackBuffers = [Buffer.from('music'), Buffer.from('effects')];
let capturedArgs;
const fakeSpawn = (_command, args, options) => {
  capturedArgs = args;
  assert.equal(options.stdio.length, 5);
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stdio = [null, child.stdout, null, new PassThrough(), new PassThrough()];
  child.stdio[3].resume();
  child.stdio[4].resume();
  child.kill = () => child.emit('close', 1);
  const url = args[args.indexOf('-i') + 1];
  fetch(url, { headers:{ range:'bytes=3-5' } }).then(async response => {
    assert.equal(response.status, 206);
    assert.equal(await response.text(), '345');
    child.stdout.end(Buffer.from('muxed'));
    child.stdout.on('end', () => child.emit('close', 0));
  }).catch(error => child.emit('error', error));
  return child;
};
const muxed = await muxVideoSoundtracks(video, trackBuffers, { spawnProcess:fakeSpawn });
assert.equal(muxed.bytes.toString(), 'muxed');
assert.ok(capturedArgs.some(arg => arg.includes('amix=inputs=2')));
assert.ok(capturedArgs.includes('pipe:3') && capturedArgs.includes('pipe:4'));
console.log('Local video integration tests passed (mocked; no generation).');
