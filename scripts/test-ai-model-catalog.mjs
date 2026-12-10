import assert from 'node:assert/strict';
import { fetchAIModelCatalog, fetchCloudflareImageModels, fetchNvidiaTextModels } from './ai-model-catalog.mjs';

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
];
let nvidiaCalls = 0, cloudflareCalls = 0;
const request = async (url, options) => {
  if (url === 'https://integrate.api.nvidia.com/v1/models') {
    nvidiaCalls++;
    assert.equal(options.headers.accept, 'application/json');
    return { ok:true, json:async () => ({ data:nvidiaModels }) };
  }
  const parsed = new URL(url);
  cloudflareCalls++;
  assert.match(parsed.pathname, /\/accounts\/[a-z0-9]+\/ai\/models\/search$/);
  assert.equal(parsed.searchParams.get('task'), 'Text-to-Image');
  assert.equal(parsed.searchParams.has('include_deprecated'), false);
  assert.equal(options.headers.authorization, 'Bearer test-token');
  return { ok:true, json:async () => ({ success:true, result:cloudflareModels, result_info:{ total_pages:1 } }) };
};

const catalog = await fetchAIModelCatalog({
  accountId:'account123', cloudflareToken:'test-token', request,
});
assert.ok(catalog.text.some(model => model.id === 'moonshotai/kimi-k3.1-pro'));
assert.ok(catalog.text.some(model => model.id === 'nvidia/ising-calibration-1.5-31b'));
assert.ok(!catalog.text.some(model => /embed|gliner|decider/i.test(model.id)));
assert.ok(catalog.image.some(model => model.id === '@cf/black-forest-labs/flux-2-dev'));
assert.ok(catalog.image.some(model => model.id === '@cf/black-forest-labs/flux-2-klein-4b'));
assert.ok(!catalog.image.some(model => model.id === '@cf/lykon/dreamshaper-8-lcm'));
assert.ok(!catalog.image.some(model => /whisper/i.test(model.id)));
assert.equal(nvidiaCalls, 1);
assert.equal(cloudflareCalls, 1);

const fallbackNvidia = await fetchNvidiaTextModels({
  request:async () => { throw new Error('offline'); },
});
assert.ok(fallbackNvidia.some(model => model.id === 'moonshotai/kimi-k3.1-pro'));
const fallbackCloudflare = await fetchCloudflareImageModels({
  accountId:'account123', apiToken:'test-token', request:async () => { throw new Error('offline'); },
});
assert.ok(fallbackCloudflare.some(model => model.id === '@cf/black-forest-labs/flux-2-klein-9b'));

console.log('AI model catalogs: provider filtering and fallback passed (mocked; no provider calls).');
