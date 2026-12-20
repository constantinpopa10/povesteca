import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fetchAIModelCatalog, fetchComfyUIImageModels } from './ai-model-catalog.mjs';
import { comfyUIImageProgressPercent, generateComfyUIImage, safeComfyTimeoutMs } from './comfyui-image.mjs';
import { generateComicImage } from './story-comic.mjs';
import { DEFAULT_AI_SETTINGS, loadAISettings, saveAISettings } from './ai-settings.mjs';

const checkpoint = 'folder/Local XL.safetensors';
const fluxModel = { id:'comfyui:flux1-schnell-gguf', provider:'comfyui', name:'FLUX.1 Schnell (GGUF)' };
const checkpointModels = [
  { id:`comfyui:${checkpoint}`, provider:'comfyui', name:'folder/Local XL' },
  { id:'comfyui:Another.ckpt', provider:'comfyui', name:'Another.ckpt' },
];
const unet = 'flux1-schnell-Q4_K_S.gguf';
const clip = 'clip_l.safetensors';
const t5 = 't5-v1_1-xxl-encoder-Q4_K_M.gguf';
const vae = 'ae.safetensors';
const fluxInputs = {
  UnetLoaderGGUF:{ unet_name:[[unet]] },
  DualCLIPLoaderGGUF:{ clip_name1:[[clip, t5]], clip_name2:[[clip, t5]], type:[['flux']] },
  VAELoader:{ vae_name:[[vae]] },
  EmptySD3LatentImage:{}, CLIPTextEncode:{}, LatentUpscale:{}, VAEDecode:{}, SaveImage:{},
  KSampler:{ sampler_name:[['heun', 'euler']], scheduler:[['custom_scheduler', 'kl_optimal']] },
};
const fallbackSamplers = ['euler', 'lcm', 'dpmpp_sde', 'dpmpp_2m', 'uni_pc', 'ddim'];
const fallbackSchedulers = ['simple', 'sgm_uniform', 'karras', 'exponential', 'beta', 'normal',
  'ddim_uniform', 'linear_quadratic', 'kl_optimal'];
const customSampling = { comfyuiSampler:'heun', comfyuiScheduler:'custom_scheduler' };
assert.equal(comfyUIImageProgressPercent('5', 1, 4, false), 25);
assert.equal(comfyUIImageProgressPercent('5', 1, 4, true), 12);
assert.equal(comfyUIImageProgressPercent('11', 2, 4, true), 75);
assert.equal(comfyUIImageProgressPercent('11', 0, 0, true), null);
assert.equal(comfyUIImageProgressPercent('6', 0, 0, true), 98);
assert.equal(comfyUIImageProgressPercent('5', 1, 0, false), null);
assert.equal(safeComfyTimeoutMs(3_000_000_000), 0x7fffffff,
  'very large configured timeouts stay below the Node timer overflow boundary');
assert.equal(safeComfyTimeoutMs(-1), 300_000);
const artwork = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
let workflow, viewQuery, mode = 'success', polls = 0, progressSocket;
let checkpointAvailable = true, fluxAvailable = false, comfyAvailable = true;
const server = createServer(async (req, res) => {
  if (!comfyAvailable) return res.writeHead(503).end();
  const url = new URL(req.url, 'http://localhost');
  const json = body => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(body));
  };
  if (req.method === 'POST' && url.pathname === '/prompt') {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    workflow = JSON.parse(Buffer.concat(chunks).toString()).prompt;
    if (progressSocket && !progressSocket.destroyed) {
      const frame = JSON.stringify({ type:'progress', data:{ prompt_id:'job', node:'5', value:1, max:4 } });
      setTimeout(() => {
        if (!progressSocket?.destroyed)
          progressSocket.write(Buffer.concat([Buffer.from([0x81, frame.length]), Buffer.from(frame)]));
      }, 20);
    }
    return json({ prompt_id:'job' });
  }
  if (url.pathname === '/history/job') {
    polls++;
    if (mode === 'pending' || (mode === 'success' && polls === 1)) return json({});
    if (mode === 'error') {
      return json({ job:{ status:{ completed:false, status_str:'error',
        messages:[['execution_error', { node_type:'KSampler', exception_type:'RuntimeError' }]],
      } } });
    }
    return json({ job:{ status:{ completed:true }, outputs:{
      '7':{ images:[{ filename:'a & b.png', subfolder:'sub folder', type:'output' }] },
    } } });
  }
  if (url.pathname === '/view') {
    viewQuery = Object.fromEntries(url.searchParams);
    return res.end(artwork);
  }
  if (url.pathname === '/object_info/CheckpointLoaderSimple') {
    if (!checkpointAvailable) return res.writeHead(500).end();
    return json({ CheckpointLoaderSimple:{ input:{ required:{ ckpt_name:[[checkpoint, 'Another.ckpt']] } } } });
  }
  if (fluxAvailable && url.pathname.startsWith('/object_info/')) {
    const node = url.pathname.split('/').pop();
    return json(Object.hasOwn(fluxInputs, node) ? { [node]:{ input:{ required:fluxInputs[node] } } } : {});
  }
  res.writeHead(404).end();
});
server.listen(0, '127.0.0.1');
server.on('upgrade', (req, socket) => {
  const accept = createHash('sha1').update(`${req.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
    .digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  progressSocket = socket;
  socket.on('error', () => {});
});
await once(server, 'listening');
const comfyUrl = `http://127.0.0.1:${server.address().port}`;
const args = { prompt:'A fox', negativePrompt:'lettering', model:checkpoint, resolution:'512x384', comfyUrl };
const previousUrl = process.env.COMFYUI_URL;

async function testComfyProgress() {
  const progress = [];
  polls = 0;
  assert.deepEqual(await generateComfyUIImage({ ...args, onProgress:item => progress.push(item) }), { artwork });
  assert.ok(progress.some(item => item.percent === 25), 'ComfyUI websocket sampling events reach image progress');
}

async function testAdminPreview() {
  const tempRoot = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Temp', 'opencode') : os.tmpdir();
  const dir = await mkdtemp(path.join(tempRoot, 'povesteca-comfyui-test-'));
  const settingsFile = path.join(dir, 'ai-settings.json');
  await saveAISettings(settingsFile, { ...DEFAULT_AI_SETTINGS, comfyuiSampler:'  ', comfyuiScheduler:'x'.repeat(65) });
  const { comfyuiSampler, comfyuiScheduler } = await loadAISettings(settingsFile);
  assert.deepEqual({ comfyuiSampler, comfyuiScheduler }, { comfyuiSampler:'euler', comfyuiScheduler:'kl_optimal' });
  assert.equal((await loadAISettings(settingsFile)).comfyuiRefinePass, true);
  for (const [value, expected] of [[false, false], [true, true], ['false', true], [0, true], [null, true], [undefined, true]]) {
    await saveAISettings(settingsFile, { ...DEFAULT_AI_SETTINGS, comfyuiRefinePass:value });
    assert.equal((await loadAISettings(settingsFile)).comfyuiRefinePass, expected);
  }
  for (const [value, expected] of [['abc', 300], [0, 300], [-100, 300], ['', 300], [NaN, 300],
    [10, 10], [5000, 5000], [7200, 7200], [30, 30], [3600, 3600], ['899.6', 900]]) {
    await saveAISettings(settingsFile, { ...DEFAULT_AI_SETTINGS, comfyuiTimeoutSeconds:value });
    assert.equal((await loadAISettings(settingsFile)).comfyuiTimeoutSeconds, expected);
  }
  const port = 27000 + Math.floor(Math.random() * 10000);
  const base = `http://127.0.0.1:${port}`;
  const mockFetch = `
    const request = globalThis.fetch;
    globalThis.fetch = (url, options) => String(url).startsWith(process.env.COMFYUI_URL + '/')
      ? request(url, options) : Promise.resolve(new Response(null, { status:503 }));
  `;
  const app = spawn(process.execPath, [
    '--import', `data:text/javascript,${encodeURIComponent(mockFetch)}`, 'scripts/povesteca-server.mjs',
  ], {
    env:{ ...process.env, COMFYUI_URL:comfyUrl, POVESTECA_PORT:String(port), POVESTECA_DATA_DIR:dir,
      POVESTECA_ADMIN_PASSWORD:'test-password', POVESTECA_ROOT:path.resolve('dist'),
      POVESTECA_CATALOG:path.resolve('catalog/versions.json'),
      POVESTECA_STORIES:path.resolve('catalog/stories.json') },
    stdio:['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  app.stderr.on('data', chunk => { stderr += chunk; });
  const exited = once(app, 'exit');
  try {
    const ready = await Promise.race([
      once(app.stdout, 'data').then(([chunk]) => chunk.toString().includes(`0.0.0.0:${port}`)),
      exited.then(() => false),
      delay(8000, false, { ref:false }),
    ]);
    assert.ok(ready, stderr);
    const login = await fetch(`${base}/api/admin/login`, {
      method:'POST', headers:{ 'content-type':'application/json' },
      body:JSON.stringify({ password:'test-password' }),
    });
    const { token } = await login.json();
    assert.ok(token);
    const headers = { 'content-type':'application/json', authorization:`Bearer ${token}` };
    const settingsUrl = `${base}/api/admin/ai-settings`;
    const { settings } = await (await fetch(settingsUrl, { headers })).json();
    const presetRanks = { flux:3, xlturbo:2, lcm:1, zimage:2, animagine:3, sd35:2, lightning:3, fluxdev:2 };
    const savedRanks = await fetch(settingsUrl, { method:'POST', headers,
      body:JSON.stringify({ ...settings, comfyuiPresetRanks:presetRanks }) });
    assert.equal(savedRanks.status, 200);
    assert.deepEqual((await savedRanks.json()).settings.comfyuiPresetRanks, presetRanks);
    assert.deepEqual((await (await fetch(settingsUrl, { headers })).json()).settings.comfyuiPresetRanks, presetRanks);
    assert.deepEqual((await loadAISettings(settingsFile)).comfyuiPresetRanks, presetRanks);
    const catalogUrl = `${base}/api/admin/ai-models`;
    const localModels = async (online = false) => {
      const response = await fetch(catalogUrl, { headers });
      assert.equal(response.status, 200);
      const { models, comfyuiSamplers, comfyuiSchedulers } = await response.json();
      assert.deepEqual(comfyuiSamplers, online ? ['heun', ...fallbackSamplers] : fallbackSamplers);
      assert.deepEqual(comfyuiSchedulers, online
        ? ['custom_scheduler', 'kl_optimal', ...fallbackSchedulers.slice(0, -1)] : fallbackSchedulers);
      return models.image.filter(model => model.provider === 'comfyui');
    };
    comfyAvailable = false;
    assert.deepEqual((await localModels()).map(model => model.id), ['comfyui:default']);
    comfyAvailable = true;
    checkpointAvailable = true;
    fluxAvailable = true;
    assert.deepEqual(await localModels(true), [...checkpointModels, fluxModel],
      'Admin catalog should recover after ComfyUI comes back without restarting Povesteca');
    const saved = await fetch(settingsUrl, { method:'POST', headers, body:JSON.stringify({
      ...settings, imageProvider:'comfyui', imageModel:fluxModel.id, comicImageResolution:args.resolution,
      comfyuiSampler:` ${customSampling.comfyuiSampler} `, comfyuiScheduler:` ${customSampling.comfyuiScheduler} `,
      comfyuiTimeoutSeconds:'900',
    }) });
    assert.equal(saved.status, 200);
    const savedSettings = (await saved.json()).settings;
    assert.equal(savedSettings.imageModel, fluxModel.id);
    assert.equal(savedSettings.comfyuiTimeoutSeconds, 900);
    const persisted = await loadAISettings(settingsFile);
    assert.equal(persisted.comfyuiTimeoutSeconds, 900);
    for (const [key, value] of Object.entries(customSampling)) assert.equal(persisted[key], value);
    const previewModel = (model = fluxModel.id) => fetch(`${base}/api/admin/test-image`, {
      method:'POST', headers, body:JSON.stringify({ provider:'comfyui', model, prompt:args.prompt,
    }) });
    comfyAvailable = false;
    assert.deepEqual((await localModels()).map(model => model.id), ['comfyui:default']);
    const offlinePreview = await previewModel();
    assert.equal(offlinePreview.status, 422);
    assert.deepEqual(await offlinePreview.json(), { error:'invalid_image_model' });
    comfyAvailable = true;
    const preview = await previewModel();
    assert.equal(preview.status, 200);
    assert.deepEqual(await preview.json(), { artwork:`data:image/png;base64,${artwork.toString('base64')}` });
    assert.deepEqual(workflow['4'].inputs, { width:512, height:384, batch_size:1 });
    for (const node of ['5', '11']) {
      assert.equal(workflow[node].inputs.sampler_name, customSampling.comfyuiSampler);
      assert.equal(workflow[node].inputs.scheduler, customSampling.comfyuiScheduler);
    }
    assert.equal(workflow['11'].inputs.denoise, 0.45);
    const fastSettings = await fetch(settingsUrl, { method:'POST', headers,
      body:JSON.stringify({ ...savedSettings, comfyuiRefinePass:false }) });
    assert.equal(fastSettings.status, 200);
    assert.equal((await fastSettings.json()).settings.comfyuiRefinePass, false);
    assert.equal((await loadAISettings(settingsFile)).comfyuiRefinePass, false);
    const fastPreview = await previewModel();
    assert.equal(fastPreview.status, 200);
    await fastPreview.json();
    assert.ok(!Object.hasOwn(workflow, '10') && !Object.hasOwn(workflow, '11'));
    assert.ok(!Object.values(workflow).some(node => node.class_type === 'LatentUpscale'));
    assert.equal(Object.values(workflow).filter(node => node.class_type === 'KSampler').length, 1);
    assert.deepEqual(workflow['6'].inputs, { samples:['5', 0], vae:['9', 0] });
    const checkpointPreview = await previewModel(`comfyui:${checkpoint}`);
    assert.equal(checkpointPreview.status, 200);
    await checkpointPreview.json();
    assertCheckpointSampling(customSampling.comfyuiSampler, customSampling.comfyuiScheduler);
  } finally {
    app.kill();
    await exited;
  }
}

function assertCheckpointSampling(sampler, schedule) {
  const { steps, cfg, denoise, sampler_name, scheduler } = workflow['5'].inputs;
  assert.deepEqual({ steps, cfg, denoise, sampler_name, scheduler },
    { steps:8, cfg:2, denoise:1.0, sampler_name:sampler, scheduler:schedule });
  assert.equal(Object.values(workflow).filter(node => node.class_type === 'KSampler').length, 1);
  assert.ok(!Object.values(workflow).some(node => node.class_type === 'LatentUpscale'));
  assert.deepEqual(workflow['6'].inputs.samples, ['5', 0]);
  assert.deepEqual(workflow['6'].inputs.vae, ['1', 2], 'checkpoint decoder must use checkpoint VAE');
}

try {
  assert.deepEqual(await generateComfyUIImage(args), { artwork });
  await testComfyProgress();
  assert.equal(polls, 2);
  assert.deepEqual(viewQuery, { filename:'a & b.png', subfolder:'sub folder', type:'output' });
  assert.equal(workflow['1'].class_type, 'CheckpointLoaderSimple');
  assert.equal(workflow['1'].inputs.ckpt_name, checkpoint);
  assert.equal(workflow['2'].inputs.text, args.prompt);
  assert.equal(workflow['3'].inputs.text, args.negativePrompt);
  assert.deepEqual(workflow['4'].inputs, { width:512, height:384, batch_size:1 });
  assertCheckpointSampling('euler', 'kl_optimal');
  assert.match(workflow['7'].inputs.filename_prefix, /^povesteca-[a-f0-9]{8}$/);

  assert.deepEqual(await fetchComfyUIImageModels({ comfyUrl }), checkpointModels);
  assert.deepEqual(await generateComfyUIImage({ ...args, model:'default' }), { artwork });
  assert.equal(workflow['1'].inputs.ckpt_name, 'DreamShaperXL_Turbo_dpmppSdeKarras_half_pruned_6.safetensors');

  fluxAvailable = true;
  assert.deepEqual(await fetchComfyUIImageModels({ comfyUrl }), [...checkpointModels, fluxModel]);
  for (const [node, input, file] of [
    ['UnetLoaderGGUF', 'unet_name', unet],
    ['DualCLIPLoaderGGUF', 'clip_name1', clip],
    ['DualCLIPLoaderGGUF', 'clip_name2', t5],
    ['VAELoader', 'vae_name', vae],
  ]) {
    const choices = fluxInputs[node][input];
    fluxInputs[node][input] = [choices[0].filter(choice => choice !== file)];
    assert.deepEqual(await fetchComfyUIImageModels({ comfyUrl }), checkpointModels);
    fluxInputs[node][input] = choices;
  }
  delete fluxInputs.EmptySD3LatentImage;
  assert.deepEqual(await fetchComfyUIImageModels({ comfyUrl }), checkpointModels);
  fluxInputs.EmptySD3LatentImage = {};

  process.env.COMFYUI_URL = comfyUrl;
  checkpointAvailable = false;
  assert.deepEqual(await fetchComfyUIImageModels({ comfyUrl }), [fluxModel]);
  const { image } = await fetchAIModelCatalog({
    request:(url, options) => url.startsWith(comfyUrl + '/') ? fetch(url, options) : new Response(null, { status:503 }),
  });
  assert.deepEqual(image.filter(model => model.provider === 'comfyui').map(model => model.id),
    ['comfyui:default', fluxModel.id]);

  const originalTimeout = AbortSignal.timeout;
  const renderBudgets = [];
  AbortSignal.timeout = ms => {
    renderBudgets.push(ms);
    return originalTimeout(ms);
  };
  try {
    assert.deepEqual(await generateComicImage({
      story:{ title:'The fox' }, panel:{ scene:args.prompt }, prompt:args.prompt,
      provider:'comfyui', model:fluxModel.id, resolution:args.resolution, timeoutSeconds:900,
    }), { artwork });
    assert.ok(renderBudgets.includes(900000), 'the ComfyUI workflow uses the extended render budget');
    assert.ok(!renderBudgets.includes(300000), 'the default does not replace the explicit budget');
  } finally {
    AbortSignal.timeout = originalTimeout;
  }
  assert.deepEqual(workflow['1'], { class_type:'UnetLoaderGGUF', inputs:{ unet_name:unet } });
  assert.deepEqual(workflow['8'], {
    class_type:'DualCLIPLoaderGGUF', inputs:{ clip_name1:clip, clip_name2:t5, type:'flux' },
  });
  assert.deepEqual(workflow['9'], { class_type:'VAELoader', inputs:{ vae_name:vae } });
  assert.deepEqual(workflow['2'].inputs, { clip:['8', 0], text:args.prompt });
  assert.deepEqual(workflow['3'].inputs, { clip:['8', 0], text:'' });
  assert.deepEqual(workflow['4'], { class_type:'EmptySD3LatentImage', inputs:{ width:512, height:384, batch_size:1 } });
  const { seed, ...sampler } = workflow['5'].inputs;
  assert.ok(Number.isInteger(seed));
  assert.deepEqual(sampler, {
    model:['1', 0], positive:['2', 0], negative:['3', 0], latent_image:['4', 0],
    steps:8, cfg:1, denoise:1.0, sampler_name:'euler', scheduler:'kl_optimal',
  });
  assert.deepEqual(workflow['10'], { class_type:'LatentUpscale', inputs:{
    samples:['5', 0], upscale_method:'bilinear', width:768, height:576, crop:'disabled',
  } });
  assert.deepEqual(workflow['11'], { class_type:'KSampler', inputs:{
    ...sampler, seed, latent_image:['10', 0], denoise:0.45,
  } });
  assert.deepEqual(workflow['6'].inputs, { samples:['11', 0], vae:['9', 0] });
  assert.ok(!Object.values(workflow).some(node => node.class_type === 'FluxGuidance'));

  assert.deepEqual(await generateComfyUIImage({ ...args, model:'z-image-turbo-gguf' }), { artwork });
  const [clipNode] = workflow['2'].inputs.clip;
  assert.equal(workflow[clipNode].class_type, 'CLIPLoader', 'Z-Image text encoder must not be overwritten by latent');
  assert.equal(workflow['4'].class_type, 'EmptySD3LatentImage');
  assert.deepEqual(workflow['6'].inputs.vae, ['9', 0]);

  assert.deepEqual(await generateComfyUIImage({ ...args, model:'flux1-dev-gguf' }), { artwork });
  assert.equal(workflow['4'].class_type, 'EmptySD3LatentImage');
  assert.deepEqual(workflow['6'].inputs.vae, ['9', 0]);
  assert.equal(workflow['16'].class_type, 'FluxGuidance');

  assert.deepEqual(await generateComicImage({
    story:{ title:'The fox' }, panel:{ scene:'A fox runs' }, provider:'comfyui', model:`comfyui:${checkpoint}`,
    resolution:'512x384', style:{ imagePrompt:'Watercolor' }, tone:{ imagePrompt:'Playful' },
    continuityPrompt:'Red scarf',
  }), { artwork });
  assert.equal(workflow['1'].inputs.ckpt_name, checkpoint);
  for (const text of ['A fox runs', 'Watercolor', 'Playful', 'Red scarf']) assert.ok(workflow['2'].inputs.text.includes(text));
  assert.equal(workflow['3'].inputs.text, '');
  await testAdminPreview();

  mode = 'error';
  assert.deepEqual(await generateComfyUIImage(args), { error:'comfyui_error', diagnostic:{
    reason:'execution_error', nodeType:'KSampler', exceptionType:'RuntimeError',
  } });
  mode = 'pending';
  assert.deepEqual(await generateComfyUIImage({ ...args, timeoutMs:100 }), { error:'comfyui_timeout' });
  const controller = new AbortController();
  const pending = generateComfyUIImage({ ...args, signal:controller.signal });
  controller.abort();
  assert.deepEqual(await pending, { error:'cancelled' });
} finally {
  if (previousUrl === undefined) delete process.env.COMFYUI_URL;
  else process.env.COMFYUI_URL = previousUrl;
  // Upgraded WebSocket connections are not closed by closeAllConnections().
  progressSocket?.destroy();
  await new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  });
}
assert.deepEqual(await generateComfyUIImage(args), { error:'comfyui_unavailable' });
assert.deepEqual(await fetchComfyUIImageModels({ comfyUrl }), []);
console.log('ComfyUI image tests passed: checkpoint and FLUX workflows, artwork, discovery and fallback, Admin catalog and preview recovery, comic dispatch, workflow error, timeout, cancellation, connection refused.');
