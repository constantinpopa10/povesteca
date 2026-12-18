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

console.log('Comic generation info: saved model credits and recorded timing passed.');
