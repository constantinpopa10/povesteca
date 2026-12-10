import assert from 'node:assert/strict';
import {
  fetchAIModelCatalog, fetchCloudflareImageModels, fetchNvidiaTextModels,
} from './ai-model-catalog.mjs';

const nvidiaModels = [
  { id:'moonshotai/kimi-k3.1-pro' },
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
const pollinationsModels = [
  { name:'black-forest-labs/flux.2-klein-4b', title:'FLUX.2 Klein 4B', category:'image', input_modalities:['text'], output_modalities:['image'], supported_endpoints:['/image/{prompt}'] },
  { name:'community/sharktide/flux-2-pro:azure', title:'FLUX.2 Pro Azure', category:'image', input_modalities:['text'], output_modalities:['image'], supported_endpoints:['/image/{prompt}'] },
  { name:'google/gemini-3.1-flash-image', title:'Gemini Flash Image', category:'image', input_modalities:['text'], output_modalities:['image'], supported_endpoints:['/image/{prompt}'] },
  { name:'google/veo-3', title:'Veo 3', category:'video', input_modalities:['text'], output_modalities:['video'], supported_endpoints:['/video/{prompt}'] },
  { name:'openai/gpt-5.4-nano', title:'GPT 5.4 Nano', category:'text', input_modalities:['text'], output_modalities:['text'], supported_endpoints:['/text/{prompt}'] },
];
let nvidiaCalls = 0, cloudflareImageCalls = 0, cloudflareTextCalls = 0, edenCalls = 0, pollinationsCalls = 0;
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
  if (url === 'https://gen.pollinations.ai/image/models') {
    pollinationsCalls++;
    return { ok:true, json:async () => pollinationsModels };
  }
  const parsed = new URL(url);
  assert.match(parsed.pathname, /\/accounts\/[a-z0-9]+\/ai\/models\/search$/);
  assert.equal(parsed.searchParams.has('include_deprecated'), false);
  assert.equal(options.headers.authorization, 'Bearer test-token');
  if (parsed.searchParams.get('task') === 'Text Generation') cloudflareTextCalls++;
  else {
    cloudflareImageCalls++;
    assert.equal(parsed.searchParams.get('task'), 'Text-to-Image');
  }
  return { ok:true, json:async () => ({ success:true, result:cloudflareModels, result_info:{ total_pages:1 } }) };
};

const catalog = await fetchAIModelCatalog({
  accountId:'account123', cloudflareToken:'test-token', request,
});
assert.ok(catalog.text.some(model => model.id === 'moonshotai/kimi-k3.1-pro'));
assert.ok(catalog.text.some(model => model.id === 'nvidia/ising-calibration-1.5-31b'));
assert.ok(catalog.text.some(model => model.id === '@cf/meta/llama-3.1-8b-instruct'
  && model.name === 'Cloudflare · @cf/meta/llama-3.1-8b-instruct'));
assert.ok(catalog.text.some(model => model.id === 'moonshotai/kimi-k3.1-pro'
  && model.name.startsWith('NVIDIA · ')));
assert.ok(!catalog.text.some(model => model.id.endsWith('-old')));
assert.ok(!catalog.text.some(model => /embed|gliner|decider/i.test(model.id)));
assert.ok(catalog.image.some(model => model.id === '@cf/black-forest-labs/flux-2-dev'));
assert.ok(catalog.image.some(model => model.id === '@cf/black-forest-labs/flux-2-klein-4b'));
assert.ok(!catalog.image.some(model => model.id === '@cf/lykon/dreamshaper-8-lcm'));
assert.ok(!catalog.image.some(model => /whisper/i.test(model.id)));
assert.ok(catalog.image.some(model => model.id === 'edenai:image/generation/stabilityai/sd3.5-large'));
assert.ok(!catalog.image.some(model => model.id.includes('gemini-pro')));
assert.ok(catalog.image.some(model => model.id === 'pollinations:black-forest-labs/flux.2-klein-4b'));
assert.ok(catalog.image.some(model => model.id === 'pollinations:community/sharktide/flux-2-pro:azure'));
assert.ok(!catalog.image.some(model => /veo|gpt-5/i.test(model.id)));
assert.ok(catalog.text.some(model => model.provider === 'kimi-code-plan-global' && model.id === 'k3'));
assert.ok(catalog.text.some(model => model.provider === 'zai-coding-plan' && model.id === 'glm-5.4'));
assert.equal(nvidiaCalls, 1);
assert.equal(cloudflareImageCalls, 1);
assert.equal(cloudflareTextCalls, 1);
assert.equal(edenCalls, 1);
assert.equal(pollinationsCalls, 1);

const fallbackNvidia = await fetchNvidiaTextModels({
  request:async () => { throw new Error('offline'); },
});
assert.ok(fallbackNvidia.some(model => model.id === 'moonshotai/kimi-k3.1-pro'));
const fallbackCloudflare = await fetchCloudflareImageModels({
  accountId:'account123', apiToken:'test-token', request:async () => { throw new Error('offline'); },
});
assert.ok(fallbackCloudflare.some(model => model.id === '@cf/black-forest-labs/flux-2-klein-9b'));

console.log('AI model catalogs: provider filtering and fallback passed (mocked; no provider calls).');
