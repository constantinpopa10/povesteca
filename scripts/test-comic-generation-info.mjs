import assert from 'node:assert/strict';
import { getComicGenerationInfo } from '../src/comic-generation-info.js';

assert.deepEqual(getComicGenerationInfo({}), {
  text:null, image:null, durationMs:null, missing:true,
});
const models = getComicGenerationInfo({
  textModel:'codex-cli:terra', textModelName:'GPT-6.1 Terra', textProvider:'codex-cli', textBilling:'subscription',
  imageModel:'pollinations:flux', imageProvider:'pollinations',
});
assert.deepEqual(models, {
  text:{ model:'GPT-6.1 Terra', provider:'Codex CLI', billing:'subscription' },
  image:{ model:'flux', provider:'Pollinations AI', billing:null },
  durationMs:null, missing:false,
});
assert.deepEqual(getComicGenerationInfo({ imageProvider:'unknown', imageBilling:'other' }).image, {
  model:null, provider:'unknown', billing:null,
});
assert.equal(getComicGenerationInfo({ durationMs:'5500', startedAt:100, finishedAt:200 }).durationMs, 5500);
assert.equal(getComicGenerationInfo({ startedAt:100, finishedAt:200 }).durationMs, 100);
assert.equal(getComicGenerationInfo({ startedAt:100, finishedAt:100 }).durationMs, 0);
assert.equal(getComicGenerationInfo({ startedAt:200, finishedAt:100 }).durationMs, null);
assert.equal(getComicGenerationInfo({ startedAt:100 }).durationMs, null);
assert.equal(getComicGenerationInfo({ startedAt:100, finishedAt:null }).durationMs, null);

const textUsage = { input:10, cachedInput:2, cacheWrite:1, output:2, reasoningOutput:0 };
const textPrice = { input:1, output:5, cacheRead:0.5, cacheWrite:1, currency:'USD' };
const imageUnitPrice = { amount:0.002, currency:'pollen', per:'image' };
const priced = getComicGenerationInfo({
  textProvider:'deepseek', textUsage, textPrice, imageProvider:'pollinations', imageUnitPrice,
  panelCount:3, pages:[{ panels:[{ artwork:'art.jpg' }, {}, { artwork:'art2.jpg' }] }],
});
assert.equal(priced.text.apiCostUsd, 0.00002);
assert.deepEqual(priced.text.usage, textUsage);
assert.deepEqual(priced.text.price, textPrice);
assert.deepEqual(priced.image.unitPrice, imageUnitPrice);
assert.equal(priced.image.imageCount, 2);
assert.deepEqual(priced.image.pollenCost, { count:2, unit:0.002, total:0.004 });
for (const other of [{ textPrice }, { textUsage }]) {
  assert.equal(getComicGenerationInfo({ textProvider:'deepseek', ...other }).text.apiCostUsd, undefined);
}
assert.equal(getComicGenerationInfo({
  imageProvider:'pollinations', imageUnitPrice, panelCount:3, pages:[{ panels:[{}] }],
}).image.pollenCost, undefined);

console.log('Comic generation info: saved model credits, recorded timing and optional costs passed.');
