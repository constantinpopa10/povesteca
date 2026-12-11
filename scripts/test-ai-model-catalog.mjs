import assert from 'node:assert/strict';
import {
  fetchAIModelCatalog, fetchCloudflareImageModels, fetchEdenAITextModels,
  fetchEdenAIUniversalImageModels, fetchNvidiaTextModels,
} from './ai-model-catalog.mjs';

const nvidiaModels = [
  { id:'moonshotai/kimi-k3.1-pro' },
  { id:'z-ai/glm-5.3-flash' },
  { id:'nvidia/nemotron-3.5-bolt-e4b' },
  { id:'nvidia/ising-calibration-1.5-31b', supported_endpoints:['/v1/chat/completions'] },
  { id:'nvidia/nv-embedqa-mistral-7b-v2' },
  { id:'fastino/gliner2-pii' },
  { id:'perplexity-ai/pplx-decider-v1.3', supported_endpoints:['/v1/decisions'] },
];
const cloudflareModels = [
  { name:'@cf/black-forest-labs/flux-2-dev', task:{ name:'Text-to-Image' }, deprecated:false },
  { name:'@cf/black-forest-labs/flux-2-klein-4b', task:{ name:'Text-to-Image' }, deprecated:false },
  { name:'@cf/lykon/dreamshaper-8-lcm', task:{ name:'Text-to-Image' }, deprecated:true },
  { name:'@cf/openai/whisper-large-v3-turbo', task:{ name:'Automatic Speech Recognition' }, deprecated:false },
  { name:'@cf/meta/llama-3.1-8b-instruct', task:{ name:'Text Generation' }, deprecated:false },
  { name:'@cf/meta/llama-3.1-8b-instruct-old', task:{ name:'Text Generation' }, deprecated:true },
];
const edenModels = [
  { id:'sd3.5-large', mode:'image_generation', endpoints:[{ id:'stabilityai/sd3.5-large', owned_by:'stabilityai', model_name:'sd3.5-large' }] },
  { id:'gemini-pro', mode:'chat', endpoints:[{ id:'google/gemini-pro' }] },
];
const edenUniversalModels = [
  {
    model:'image/generation/ovhcloud/stable-diffusion-xl-base-v10',
    pricing:{ price:0, price_unit_type:'free', currency:'USD' },
  },
  {
    model:'image/generation/pruna/p-image',
    pricing:{ price:0.005, price_unit_type:'image', currency:'USD' },
  },
  { model:'image/object_detection/amazon' },
];
const edenTextModels = [
  {
    id:'ovhcloud/Olala-v1.0-mini-7A1B', owned_by:'ovhcloud', model_name:'Olala-v1.0-mini-7A1B',
    pricing:{ input_cost_per_token:0, output_cost_per_token:0 },
    capabilities:{ input_modalities:['text'], output_modalities:['text'] },
  },
  {
    id:'cohere/command-a-translate-08-2025', owned_by:'cohere',
    pricing:{ input_cost_per_token:0, output_cost_per_token:0 },
    capabilities:{ input_modalities:['text'], output_modalities:['text'] },
  },
  {
    id:'openai/gpt-paid', pricing:{ input_cost_per_token:0.000001, output_cost_per_token:0 },
    capabilities:{ input_modalities:['text'], output_modalities:['text'] },
  },
  {
    id:'openai/gpt-paid-output', pricing:{ input_cost_per_token:0, output_cost_per_token:0.000001 },
    capabilities:{ input_modalities:['text'], output_modalities:['text'] },
  },
  {
    id:'openai/image-only', pricing:{ input_cost_per_token:0, output_cost_per_token:0 },
    capabilities:{ input_modalities:['image'], output_modalities:['text'] },
  },
];
const pollinationsModels = [
  { name:'black-forest-labs/flux.2-klein-4b', title:'FLUX.2 Klein 4B', category:'image', input_modalities:['text'], output_modalities:['image'], supported_endpoints:['/image/{prompt}'] },
  { name:'community/sharktide/flux-2-pro:azure', title:'FLUX.2 Pro Azure', category:'image', input_modalities:['text'], output_modalities:['image'], supported_endpoints:['/image/{prompt}'] },
  { name:'google/gemini-3.1-flash-image', title:'Gemini Flash Image', category:'image', input_modalities:['text'], output_modalities:['image'], supported_endpoints:['/image/{prompt}'] },
  { name:'google/veo-3', title:'Veo 3', category:'video', input_modalities:['text'], output_modalities:['video'], supported_endpoints:['/video/{prompt}'] },
  { name:'openai/gpt-5.4-nano', title:'GPT 5.4 Nano', category:'text', input_modalities:['text'], output_modalities:['text'], supported_endpoints:['/text/{prompt}'] },
  { name:'openai/whisper-large-v3', title:'Whisper Large v3', category:'audio', supported_endpoints:['/v1/audio/transcriptions'] },
  { name:'elevenlabs/scribe-v2', title:'Scribe v2', category:'audio', supported_endpoints:['/v1/audio/transcriptions'] },
];
let nvidiaCalls = 0, cloudflareImageCalls = 0, cloudflareTextCalls = 0, edenTextCalls = 0;
let cloudflareTranscriptionCalls = 0, edenCalls = 0, edenTranscriptionCalls = 0;
let pollinationsCalls = 0, pollinationsTranscriptionCalls = 0;
const request = async (url, options) => {
  if (url === 'https://integrate.api.nvidia.com/v1/models') {
    nvidiaCalls++;
    assert.equal(options.headers.accept, 'application/json');
    return { ok:true, json:async () => ({ data:nvidiaModels }) };
  }
  if (url === 'https://api.edenai.run/v3/images/models?view=models') {
    edenCalls++;
    assert.equal(options.headers.authorization, undefined, 'model discovery never sends the generation key');
    return { ok:true, json:async () => ({ data:edenModels }) };
  }
  if (url === 'https://api.edenai.run/v3/models?view=endpoints&input_modalities=text&output_modalities=text&max_input_price=0&max_output_price=0') {
    edenTextCalls++;
    assert.equal(options.headers.authorization, undefined, 'EdenAI text-model discovery is public');
    return { ok:true, json:async () => ({ object:'list', data:edenTextModels }) };
  }
  if (url === 'https://api.edenai.run/v3/info/image/generation') {
    assert.equal(options.headers.accept, 'application/json');
    return { ok:true, json:async () => ({ models:edenUniversalModels }) };
  }
  if (url === 'https://api.edenai.run/v3/audio/transcriptions/models?view=models') {
    edenTranscriptionCalls++;
    assert.equal(options.headers.authorization, 'Bearer eden-test-key');
    return { ok:true, json:async () => ({ data:[
      { id:'whisper-large-v3-turbo', name:'Whisper Large v3 Turbo' },
      { id:'voxtral-mini-latest', name:'Voxtral Mini' },
    ] }) };
  }
  if (url === 'https://gen.pollinations.ai/image/models') {
    pollinationsCalls++;
    return { ok:true, json:async () => pollinationsModels };
  }
  if (url === 'https://gen.pollinations.ai/audio/models') {
    pollinationsTranscriptionCalls++;
    assert.equal(options.headers.authorization, 'Bearer pollinations-test-key');
    return { ok:true, json:async () => pollinationsModels };
  }
  const parsed = new URL(url);
  assert.match(parsed.pathname, /\/accounts\/[a-z0-9]+\/ai\/models\/search$/);
  assert.equal(parsed.searchParams.has('include_deprecated'), false);
  assert.equal(options.headers.authorization, 'Bearer test-token');
  if (parsed.searchParams.get('task') === 'Text Generation') cloudflareTextCalls++;
  else if (parsed.searchParams.get('task') === 'Automatic Speech Recognition') cloudflareTranscriptionCalls++;
  else {
    cloudflareImageCalls++;
    assert.equal(parsed.searchParams.get('task'), 'Text-to-Image');
  }
  return { ok:true, json:async () => ({ success:true, result:cloudflareModels, result_info:{ total_pages:1 } }) };
};

const catalog = await fetchAIModelCatalog({
  accountId:'account123', cloudflareToken:'test-token', edenApiKey:'eden-test-key',
  pollinationsApiKey:'pollinations-test-key', request,
});
assert.ok(!catalog.text.some(model => /kimi|glm/i.test(model.id)));
assert.ok(catalog.text.some(model => model.id === 'nvidia/ising-calibration-1.5-31b'));
assert.ok(catalog.text.some(model => model.id === '@cf/meta/llama-3.1-8b-instruct'
  && model.name === 'Cloudflare · @cf/meta/llama-3.1-8b-instruct'));
assert.ok(catalog.text.some(model => model.id === 'edenai:ovhcloud/Olala-v1.0-mini-7A1B'
  && model.name === 'OVHcloud · Olala-v1.0-mini-7A1B' && model.isFree === true));
assert.ok(catalog.text.some(model => model.id === 'edenai:cohere/command-a-translate-08-2025'
  && model.isFree === true));
assert.ok(!catalog.text.some(model => model.id.includes('gpt-paid') || model.id.includes('image-only')),
  'only EdenAI chat endpoints with both input and output priced at zero are selectable');
assert.ok(!catalog.text.some(model => model.id.endsWith('-old')));
assert.ok(!catalog.text.some(model => /embed|gliner|decider/i.test(model.id)));
assert.ok(catalog.image.some(model => model.id === '@cf/black-forest-labs/flux-2-dev'));
assert.ok(catalog.image.some(model => model.id === '@cf/black-forest-labs/flux-2-klein-4b'));
assert.ok(!catalog.image.some(model => model.id === '@cf/lykon/dreamshaper-8-lcm'));
assert.ok(!catalog.image.some(model => /whisper/i.test(model.id)));
assert.ok(catalog.image.some(model => model.id === 'edenai:image/generation/stabilityai/sd3.5-large'));
assert.ok(catalog.image.some(model => model.id === 'edenai-universal:image/generation/ovhcloud/stable-diffusion-xl-base-v10'
  && /OVHcloud.*Stable Diffusion XL Base V10/i.test(model.name) && model.isFree === true),
'Universal AI image models and their free pricing are listed in Admin');
assert.ok(catalog.image.some(model => model.id === 'edenai-universal:image/generation/pruna/p-image'));
assert.ok(!catalog.image.some(model => model.id.includes('image/object_detection')));
assert.ok(!catalog.image.some(model => model.id.includes('gemini-pro')));
assert.ok(catalog.image.some(model => model.id === 'pollinations:black-forest-labs/flux.2-klein-4b'));
assert.ok(catalog.image.some(model => model.id === 'pollinations:community/sharktide/flux-2-pro:azure'));
assert.ok(catalog.image.some(model => model.id === 'puter:black-forest-labs/flux-schnell'));
assert.ok(catalog.image.some(model => model.id === 'puter:openai/gpt-image-2.6-flare'));
assert.ok(!catalog.image.some(model => /veo|gpt-5/i.test(model.id)));
assert.ok(catalog.transcription.some(model => model.id === '@cf/openai/whisper-large-v3-turbo'));
assert.ok(catalog.transcription.some(model => model.id === 'edenai:whisper-large-v3-turbo'));
assert.ok(catalog.transcription.some(model => model.id === 'edenai:voxtral-mini-latest'));
assert.ok(catalog.transcription.some(model => model.id === 'pollinations:openai/whisper-large-v3'));
assert.ok(catalog.transcription.some(model => model.id === 'pollinations:elevenlabs/scribe-v2'));
assert.ok(catalog.transcription.some(model => model.id === 'minimax:asr-1.0'));
assert.equal(nvidiaCalls, 1);
assert.equal(cloudflareImageCalls, 1);
assert.equal(cloudflareTextCalls, 1);
assert.equal(edenTextCalls, 1);
assert.equal(cloudflareTranscriptionCalls, 1);
assert.equal(edenCalls, 1);
assert.equal(edenTranscriptionCalls, 1);
assert.equal(pollinationsCalls, 1);
assert.equal(pollinationsTranscriptionCalls, 1);
const fallbackEdenUniversal = await fetchEdenAIUniversalImageModels({
  request:async () => { throw new Error('offline'); },
});
assert.ok(fallbackEdenUniversal.some(model => model.id
  === 'edenai-universal:image/generation/ovhcloud/stable-diffusion-xl-base-v10' && model.isFree),
'the advertised free Universal AI model remains selectable when EdenAI model discovery is unavailable');
assert.deepEqual(await fetchEdenAITextModels({
  request:async () => { throw new Error('offline'); },
}), [], 'do not show models with unverified pricing if the EdenAI catalog is unavailable');

const fallbackNvidia = await fetchNvidiaTextModels({
  request:async () => { throw new Error('offline'); },
});
assert.ok(!fallbackNvidia.some(model => /kimi|glm/i.test(model.id)));
const fallbackCloudflare = await fetchCloudflareImageModels({
  accountId:'account123', apiToken:'test-token', request:async () => { throw new Error('offline'); },
});
assert.ok(fallbackCloudflare.some(model => model.id === '@cf/black-forest-labs/flux-2-klein-9b'));

console.log('AI model catalogs: provider filtering and fallback passed (mocked; no provider calls).');
