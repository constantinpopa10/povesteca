import assert from 'node:assert/strict';
import { requestTextCompletion } from './ai-text-provider.mjs';

const body = { messages:[{ role:'user', content:'Salut!' }], max_tokens:900, stream:false };
for (const [provider, model, key, expectedUrl] of [
  ['moonshot', 'kimi-k2.5', 'mock-moonshot', 'https://api.moonshot.ai/v1/chat/completions'],
  ['kimi-code-plan-global', 'k3', 'mock-kimi-code', 'https://api.kimi.ai/coding/v1/chat/completions'],
  ['minimax-coding-plan', 'MiniMax-M4', 'mock-minimax', 'https://api.minimax.io/v1/chat/completions'],
  ['zai', 'glm-5.4', 'mock-zai', 'https://api.z.ai/api/paas/v4/chat/completions'],
  ['zai-coding-plan', 'glm-5.4', 'mock-zai-coding', 'https://api.z.ai/api/coding/paas/v4/chat/completions'],
]) {
  let payload;
  const result = await requestTextCompletion({
    provider, model,
    kimiApiKey:provider === 'moonshot' ? key : undefined,
    kimiCodeApiKey:provider === 'kimi-code-plan-global' ? key : undefined,
    minimaxApiKey:provider === 'minimax-coding-plan' ? key : undefined,
    zaiApiKey:provider === 'zai' ? key : undefined,
    zaiCodingApiKey:provider === 'zai-coding-plan' ? key : undefined,
    body, request:async (url, options) => {
      assert.equal(url, expectedUrl);
      assert.equal(options.headers.authorization, `Bearer ${key}`);
      payload = JSON.parse(options.body);
      return { ok:true };
    },
  });
  assert.deepEqual(result, { response:{ ok:true } });
  assert.equal(payload.model, model);
  assert.deepEqual(payload.messages, body.messages);
  assert.equal(JSON.stringify(payload).includes(key), false);
  if (provider === 'minimax-coding-plan') assert.equal(payload.max_tokens, 900);
}

const cloudflare = await requestTextCompletion({
  model:'@cf/meta/llama-3.1-8b-instruct', cloudflareAccountId:'a'.repeat(32),
  cloudflareApiToken:'mock-cf', body,
  request:async (url, options) => {
    assert.match(url, /\/ai\/v1\/chat\/completions$/);
    assert.equal(options.headers.authorization, 'Bearer mock-cf');
    return { ok:true };
  },
});
assert.equal(cloudflare.response.ok, true);
console.log('Text provider routing: endpoints, model payloads and auth passed (mocked; no provider calls).');
