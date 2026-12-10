import assert from 'node:assert/strict';
import { requestTextCompletion } from './ai-text-provider.mjs';

const body = { messages:[{ role:'user', content:'Salut!' }], max_tokens:900, stream:false };
for (const [provider, model, key, expectedUrl] of [
  ['minimax-coding-plan', 'MiniMax-M4', 'mock-minimax', 'https://api.minimax.io/v1/chat/completions'],
]) {
  let payload;
  const result = await requestTextCompletion({
    provider, model,
    minimaxApiKey:provider === 'minimax-coding-plan' ? key : undefined,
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

let edenPayload;
const eden = await requestTextCompletion({
  provider:'edenai',
  model:'edenai:ovhcloud/Olala-v1.0-mini-7A1B',
  edenApiKey:'mock-eden-key',
  body,
  request:async (url, options) => {
    assert.equal(url, 'https://api.edenai.run/v3/chat/completions');
    assert.equal(options.headers.authorization, 'Bearer mock-eden-key');
    edenPayload = JSON.parse(options.body);
    return { ok:true };
  },
});
assert.equal(eden.response.ok, true);
assert.equal(edenPayload.model, 'ovhcloud/Olala-v1.0-mini-7A1B',
  'EdenAI receives the provider-pinned endpoint id without the app-only prefix');
assert.deepEqual(edenPayload.messages, body.messages);
assert.equal(JSON.stringify(edenPayload).includes('mock-eden-key'), false);
assert.deepEqual(await requestTextCompletion({
  provider:'edenai', model:'edenai:ovhcloud/Olala-v1.0-mini-7A1B', body,
}), { error:'not_configured' });
console.log('Text provider routing: endpoints, model payloads and auth passed (mocked; no provider calls).');
