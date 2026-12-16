import assert from 'node:assert/strict';
import { fetchDeepSeekTextModels } from './ai-model-catalog.mjs';

const models = await fetchDeepSeekTextModels({
  deepseekApiKey:'test-key',
  request:async () => Response.json({ data:[
    { id:'deepseek-flash' }, { id:'deepseek-v4-pro' }, { id:'bad id!' },
  ] }),
});
assert.deepEqual(models.map(model => model.id), ['deepseek-flash', 'deepseek-v4-pro']);
assert.ok(models.every(model => model.provider === 'deepseek'));

const offline = await fetchDeepSeekTextModels({
  deepseekApiKey:'test-key',
  request:async () => { throw new Error('offline'); },
});
assert.deepEqual(offline.map(model => model.id), ['deepseek-flash', 'deepseek-v4-pro'],
  'offline fallback keeps the built-in deepseek models');

const unconfigured = await fetchDeepSeekTextModels({});
assert.deepEqual(unconfigured.map(model => model.id), ['deepseek-flash', 'deepseek-v4-pro']);

console.log('DeepSeek text catalog: account models listed, fallback present.');
