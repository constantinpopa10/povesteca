import assert from 'node:assert/strict';
import { buildComfyUIVideoWorkflow, generateComfyUIVideo, inspectComfyUIVideo, WAN_21_T2V, WAN_22_TI2V } from './comfyui-video.mjs';

const fp16 = 'umt5_xxl_fp16.safetensors';
const fp8 = 'umt5_xxl_fp8_e4m3fn_scaled.safetensors';
const other = 'custom-encoder.safetensors';
const nodeInfo = (model, encoders) => async node => ({
  input:{ required:node === 'UNETLoader'
    ? { unet_name:[[model === WAN_21_T2V ? 'wan2.1_t2v_1.3B_fp16.safetensors' : 'wan2.2_ti2v_5B_fp16.safetensors']] }
    : node === 'VAELoader'
      ? { vae_name:[[model === WAN_21_T2V ? 'wan_2.1_vae.safetensors' : 'wan2.2_vae.safetensors']] }
      : node === 'CLIPLoader' ? { clip_name:[encoders], type:[['wan']] } : {} },
});
for (const model of [WAN_21_T2V, WAN_22_TI2V]) {
  const only16 = await inspectComfyUIVideo(model, nodeInfo(model, [other, fp16]));
  assert.equal(only16.available, true);
  assert.equal(only16.encoder, fp16);
  assert.deepEqual(only16.encoderOptions, [other, fp16]);
  const both = await inspectComfyUIVideo(model, nodeInfo(model, [fp16, fp8, other]));
  assert.deepEqual(both.supportedEncoders, [fp8, fp16]);
  assert.equal(both.encoder, fp8);
  const explicit = await inspectComfyUIVideo(model, nodeInfo(model, [fp8, fp16, other]), { encoder:fp16 });
  assert.equal(explicit.encoder, fp16);
  const custom = await inspectComfyUIVideo(model, nodeInfo(model, [other]), { encoder:other });
  assert.equal(custom.available, true);
  assert.equal(custom.encoder, other);
  const absent = await inspectComfyUIVideo(model, nodeInfo(model, [other]));
  assert.equal(absent.available, false);
  assert.deepEqual(absent.encoderOptions, [other]);
  assert.equal(absent.encoder, null);
  const unavailableOverride = await inspectComfyUIVideo(model, nodeInfo(model, [fp8]), { encoder:fp16 });
  assert.equal(unavailableOverride.available, false);
  assert.equal(unavailableOverride.missingOptions.find(item => item.input === 'clip_name').value, fp16);
}

// The optional local sound reads the decoded frames and saves its own track.
const withAudio = buildComfyUIVideoWorkflow({ model:WAN_21_T2V, prompt:'A scene',
  weights:{ encoder:fp16 }, audio:{ prompt:'Waves', duration:5 } });
assert.equal(withAudio['22'].class_type, 'MMAudioSampler');
assert.deepEqual(withAudio['22'].inputs.images, ['9', 0], 'the sound is made from the clip frames');
assert.equal(withAudio['22'].inputs.duration, 5);
assert.equal(withAudio['13'].class_type, 'SaveAudio');
assert.equal(withAudio['20'].inputs.mmaudio_model, 'mmaudio_large_44k_v2_fp16.safetensors');
assert.equal(withAudio['21'].inputs.mode, '44k');
assert.equal(buildComfyUIVideoWorkflow({ model:WAN_21_T2V, prompt:'A scene', weights:{ encoder:fp16 } })['22'],
  undefined, 'no sound nodes without a soundtrack');

// Fully simulated ComfyUI; verify the selected option is the one actually sent in the workflow.
const savedFetch = globalThis.fetch;
let queuedId;
let submittedEncoder;
let available = [fp16];
try {
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input);
    if (url.pathname.startsWith('/object_info/')) {
      const name = decodeURIComponent(url.pathname.split('/').pop());
      return Response.json({ [name]:await nodeInfo(WAN_21_T2V, available)(name) });
    }
    if (url.pathname === '/prompt') {
      const body = JSON.parse(options.body);
      queuedId = body.prompt_id;
      submittedEncoder = body.prompt['2'].inputs.clip_name;
      return Response.json({ prompt_id:queuedId });
    }
    if (url.pathname.startsWith('/history/')) return Response.json({ [queuedId]:{
      status:{ completed:true }, outputs:{ 10:{ images:[{ filename:'fake.mp4' }] } },
    } });
    if (url.pathname === '/view') return new Response(Buffer.from('mock-video'));
    throw new Error('Unexpected mocked request');
  };
  assert.ok((await generateComfyUIVideo({ model:WAN_21_T2V, prompt:'A scene' })).video);
  assert.equal(submittedEncoder, fp16);
  available = [fp8, fp16];
  assert.ok((await generateComfyUIVideo({ model:WAN_21_T2V, prompt:'A scene', weights:{ encoder:fp16 } })).video);
  assert.equal(submittedEncoder, fp16);
  available = [other];
  submittedEncoder = null;
  assert.equal((await generateComfyUIVideo({ model:WAN_21_T2V, prompt:'A scene' })).error, 'comfyui_unavailable');
  assert.equal(submittedEncoder, null, 'no workflow is submitted for an unknown encoder');
} finally {
  globalThis.fetch = savedFetch;
}
console.log('Wan encoder detection and workflow selection passed (offline mocks).');
