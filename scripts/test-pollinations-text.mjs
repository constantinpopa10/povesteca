import assert from 'node:assert/strict';
import { fetchPollinationsTextModels } from './ai-model-catalog.mjs';

const catalog = {
  data:[
    { id:'openai/gpt-6.1-sol', category:'text', title:'GPT-6.1 Sol',
      output_modalities:['text'], supported_endpoints:['/v1/chat/completions'], health:{ status:'healthy' } },
    { id:'z-ai/glm-5.3-flash', category:'text', title:'GLM-5.3 Flash',
      output_modalities:['text', 'image'], supported_endpoints:['/v1/chat/completions'], health:{ status:'healthy' } },
    { id:'broken/model', category:'text', title:'Broken',
      output_modalities:['text'], supported_endpoints:['/v1/chat/completions'], health:{ status:'down' } },
    { id:'openai/gpt-audio-1.5', category:'audio', title:'Audio',
      output_modalities:['text'], supported_endpoints:['/v1/chat/completions'] },
    { id:'openai/image-only', category:'text', title:'Image only',
      output_modalities:['image'], supported_endpoints:['/v1/chat/completions'] },
    { id:'no completion endpoint', category:'text', title:'No endpoint',
      output_modalities:['text'], supported_endpoints:['/text'] },
  ],
};
const models = await fetchPollinationsTextModels({
  request:async () => Response.json(catalog),
});
assert.deepEqual(models.map(model => model.id), ['z-ai/glm-5.3-flash', 'openai/gpt-6.1-sol'],
  'only healthy text models with a chat completions endpoint are offered');
assert.deepEqual(models.map(model => model.provider), ['pollinations', 'pollinations']);

const fallback = await fetchPollinationsTextModels({
  request:async () => { throw new Error('offline'); },
});
assert.ok(fallback.some(model => model.id === 'openai/gpt-6.1-sol'),
  'offline fallback keeps the built-in pollinations text models');

console.log('Pollinations text catalog: healthy chat models listed, offline fallback present.');
