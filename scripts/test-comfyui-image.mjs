import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fetchComfyUIImageModels } from './ai-model-catalog.mjs';
import { generateComfyUIImage } from './comfyui-image.mjs';
import { generateComicImage } from './story-comic.mjs';

const checkpoint = 'folder/Local XL.safetensors';
const artwork = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
let workflow, viewQuery, mode = 'success', polls = 0;
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const json = body => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(body));
  };
  if (req.method === 'POST' && url.pathname === '/prompt') {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    workflow = JSON.parse(Buffer.concat(chunks).toString()).prompt;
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
    return json({ CheckpointLoaderSimple:{ input:{ required:{ ckpt_name:[[checkpoint, 'Another.ckpt']] } } } });
  }
  res.writeHead(404).end();
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const comfyUrl = `http://127.0.0.1:${server.address().port}`;
const args = { prompt:'A fox', negativePrompt:'lettering', model:checkpoint, resolution:'512x384', comfyUrl };
const previousUrl = process.env.COMFYUI_URL;
try {
  assert.deepEqual(await generateComfyUIImage(args), { artwork });
  assert.equal(polls, 2);
  assert.deepEqual(viewQuery, { filename:'a & b.png', subfolder:'sub folder', type:'output' });
  assert.equal(workflow['1'].class_type, 'CheckpointLoaderSimple');
  assert.equal(workflow['1'].inputs.ckpt_name, checkpoint);
  assert.equal(workflow['2'].inputs.text, args.prompt);
  assert.equal(workflow['3'].inputs.text, args.negativePrompt);
  assert.deepEqual(workflow['4'].inputs, { width:512, height:384, batch_size:1 });
  const { steps, cfg, denoise, sampler_name, scheduler } = workflow['5'].inputs;
  assert.deepEqual({ steps, cfg, denoise, sampler_name, scheduler },
    { steps:4, cfg:1.5, denoise:1.0, sampler_name:'dpmpp_sde', scheduler:'karras' });
  assert.match(workflow['7'].inputs.filename_prefix, /^povesteca-[a-f0-9]{8}$/);

  assert.deepEqual(await fetchComfyUIImageModels({ comfyUrl }), [
    { id:`comfyui:${checkpoint}`, provider:'comfyui', name:'folder/Local XL' },
    { id:'comfyui:Another.ckpt', provider:'comfyui', name:'Another.ckpt' },
  ]);
  process.env.COMFYUI_URL = comfyUrl;
  assert.deepEqual(await generateComicImage({
    story:{ title:'The fox' }, panel:{ scene:'A fox runs' }, provider:'comfyui', model:`comfyui:${checkpoint}`,
    resolution:'512x384', style:{ imagePrompt:'Watercolor' }, tone:{ imagePrompt:'Playful' },
    continuityPrompt:'Red scarf',
  }), { artwork });
  assert.equal(workflow['1'].inputs.ckpt_name, checkpoint);
  for (const text of ['A fox runs', 'Watercolor', 'Playful', 'Red scarf']) assert.ok(workflow['2'].inputs.text.includes(text));
  assert.equal(workflow['3'].inputs.text, '');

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
  await new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  });
}
assert.deepEqual(await generateComfyUIImage(args), { error:'comfyui_unavailable' });
assert.deepEqual(await fetchComfyUIImageModels({ comfyUrl }), []);
console.log('ComfyUI image tests passed: workflow, artwork, catalog, comic dispatch, workflow error, timeout, cancellation, connection refused.');
