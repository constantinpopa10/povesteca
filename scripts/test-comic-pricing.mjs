import assert from 'node:assert/strict';
import { fetchModelPriceMap, findModelPrice } from './comic-pricing.mjs';
import { comicBillingClass } from './comic-billing.mjs';
import { getComicGenerationInfo } from '../src/comic-generation-info.js';
import { DICT } from '../src/i18n.js';

const terra = { input:1, output:5, cache_read:0.05, cache_write:1.25 };
const map = await fetchModelPriceMap({ request:async url => {
  assert.equal(url, 'https://models.dev/api.json');
  return Response.json({
    openai:{ models:{ 'gpt-6.1-terra':{ cost:terra } } },
    google:{ models:{ 'gemini-4-neon':{ cost:{ input:3, output:15, cache_read:0.15 } } } },
    minimax:{ models:{ 'MiniMax-M3':{ cost:{ input:0.3 } } } },
    deepseek:{ models:{ 'deepseek-flash':{ cost:{ input:0.15 } } } },
    nvidia:{ models:{ example:{ cost:{ input:7 } }, 'example-fast':{ cost:{ input:8 } } } },
  });
} });
const price = findModelPrice(map, 'codex-cli', 'gpt-6.1-terra');
assert.deepEqual(price, { input:1, output:5, cacheRead:0.05, cacheWrite:1.25, currency:'USD' });
assert.deepEqual(findModelPrice(map, 'antigravity-cli', 'gemini-4-neon-low'),
  { input:3, output:15, cacheRead:0.15, cacheWrite:0, currency:'USD' });
assert.equal(findModelPrice(map, 'minimax-coding-plan', 'MiniMax-M3').input, 0.3);
assert.equal(findModelPrice(map, 'deepseek', 'deepseek-flash').input, 0.15);
assert.equal(findModelPrice(map, 'nvidia', 'example-fast').input, 8);
assert.equal(findModelPrice(map, 'nvidia', 'example-ultrafast').input, 7);
assert.equal(findModelPrice(map, 'codex-cli', 'unknown'), null);
assert.equal(findModelPrice(map, 'minimax', 'MiniMax-M3'), null);
assert.equal(findModelPrice(map, 'pollinations', 'gpt-6.1-terra'), null);

const cost = usage => getComicGenerationInfo({
  textProvider:'codex-cli', textUsage:usage, textPrice:price,
}).text.apiCostUsd;
assert.equal(cost({ input:12290, cachedInput:10240, cacheWrite:0, output:5 }), 0.002587);
assert.equal(cost({ input:1, cachedInput:2, cacheWrite:2, output:0 }), 0.0000026);
assert.equal(cost({ input:100, output:1 }), 0.000105);

const { pollenCost } = getComicGenerationInfo({
  imageProvider:'pollinations', imageUnitPrice:{ amount:0.002, currency:'pollen', per:'image' }, panelCount:9,
}).image;
assert.equal(DICT.ro.comicInfoImagesCost(pollenCost.count, pollenCost.unit, pollenCost.total), '9 imagini × 0.002 Pollen = 0.018 Pollen');
assert.equal(DICT.en.comicInfoImagesCost(pollenCost.count, pollenCost.unit, pollenCost.total), '9 images × 0.002 Pollen = 0.018 Pollen');

for (const hasApiKey of [true, false]) {
  const options = { hasApiKey };
  assert.equal(comicBillingClass('pollinations', { paidOnly:true }, options), 'paid');
  assert.equal(comicBillingClass('pollinations', { paidOnly:false }, options), hasApiKey ? 'paid' : 'free');
  assert.equal(comicBillingClass('pollinations', undefined, options), hasApiKey ? 'paid' : null);
}
console.log('Comic pricing: provider mapping, $0.002587 cached-token example, Pollen total and billing passed.');
