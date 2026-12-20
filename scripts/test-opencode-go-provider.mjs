import assert from 'node:assert/strict';
import { requestTextCompletion } from './ai-text-provider.mjs';
import { fetchOpenCodeGoTextModels } from './ai-model-catalog.mjs';

const messages = [
  { role:'system', content:'You write comics.' },
  { role:'user', content:'Povestea ursului' },
];
const calls = [];
const request = async (url, options) => {
  calls.push({ url, options });
  return { ok:true, json:async () => ({ choices:[] }) };
};

const result = await requestTextCompletion({
  provider:'opencode-go', model:'test-chat-model', opencodeApiKey:'test-opencode-key',
  body:{ messages, stream:false, max_tokens:900 }, request,
});
assert.equal(result.response.ok, true);
assert.equal(calls.length, 1);
assert.equal(calls[0].url, 'https://opencode.ai/inference/go/v1/chat/completions');
assert.equal(calls[0].options.headers.authorization, 'Bearer test-opencode-key',
  'the bearer token comes from the opencodeApiKey parameter');
assert.equal(calls[0].options.headers['user-agent'], 'Povesteca/1.0');
assert.match(calls[0].options.headers['x-opencode-session'], /^povesteca-[0-9a-f]{8}$/);
const payload = JSON.parse(calls[0].options.body);
assert.equal(payload.model, 'test-chat-model');
assert.deepEqual(payload.messages, messages);
assert.equal(JSON.stringify(payload).includes('test-opencode-key'), false, 'the key never reaches the body');

// A conversation keeps its session id while retries append messages.
await requestTextCompletion({
  provider:'opencode-go', model:'test-chat-model', opencodeApiKey:'test-opencode-key',
  body:{ messages:[...messages,
    { role:'assistant', content:'Încerc din nou.' },
    { role:'user', content:'Răspunsul nu a trecut validarea.' }] },
  request,
});
assert.equal(calls[1].options.headers['x-opencode-session'], calls[0].options.headers['x-opencode-session']);

// Another conversation gets another session id.
await requestTextCompletion({
  provider:'opencode-go', model:'test-chat-model', opencodeApiKey:'test-opencode-key',
  body:{ messages:[messages[0], { role:'user', content:'Altă poveste' }] }, request,
});
assert.notEqual(calls[2].options.headers['x-opencode-session'], calls[0].options.headers['x-opencode-session']);

// A streamed answer is assembled into the usual response shape, so long requests keep
// the connection fed instead of waiting idle for minutes.
const sse = [
  'data: {"choices":[{"delta":{"reasoning_content":"Mă gândesc."}}]}',
  'data: {"choices":[{"delta":{"content":"{\\"ok\\":"}}]}',
  'data: {"choices":[{"delta":{"content":"true}"},"finish_reason":"stop"}]}',
  'data: {"choices":[],"usage":{"prompt_tokens":5,"completion_tokens":3}}',
  'data: [DONE]',
].join('\n\n') + '\n\n';
let streamedPayload;
const streamed = await requestTextCompletion({
  provider:'opencode-go', model:'test-chat-model', opencodeApiKey:'test-opencode-key',
  body:{ messages },
  request:async (_url, options) => {
    streamedPayload = JSON.parse(options.body);
    return new Response(sse, { headers:{ 'content-type':'text/event-stream' } });
  },
});
const streamedBody = await streamed.response.json();
assert.equal(streamedPayload.stream, true);
assert.deepEqual(streamedPayload.stream_options, { include_usage:true });
assert.equal(streamedBody.choices[0].message.content, '{"ok":true}');
assert.equal(streamedBody.choices[0].message.reasoning_content, 'Mă gândesc.');
assert.equal(streamedBody.choices[0].finish_reason, 'stop');
assert.deepEqual(streamedBody.usage, { prompt_tokens:5, completion_tokens:3 });

// Without the key the provider is not configured and no request is made.
assert.deepEqual(await requestTextCompletion({
  provider:'opencode-go', model:'test-chat-model', body:{ messages },
}), { error:'not_configured' });
assert.equal(calls.length, 3);

// OpenAI-style catalog: { data:[...] }, with non-text entries filtered out.
let catalogUrl, catalogHeaders;
const catalog = await fetchOpenCodeGoTextModels({
  opencodeApiKey:'test-opencode-key',
  request:async (url, options) => {
    catalogUrl = url; catalogHeaders = options.headers;
    return { ok:true, json:async () => ({ object:'list', data:[
      { id:'chat-model' },
      { id:'embedding-model', type:'embedding' },
      { id:'image-model', output_modalities:['image'] },
      { id:'audio-input-model', input_modalities:['audio'] },
      { id:'vision-chat-model', input_modalities:['text', 'image'], output_modalities:['text'] },
      { id:'chat-model' },
      { id:'bad id!' },
    ] }) };
  },
});
assert.equal(catalogUrl, 'https://opencode.ai/inference/go/v1/models');
assert.equal(catalogHeaders.authorization, 'Bearer test-opencode-key');
assert.deepEqual(catalog.map(model => model.id), ['chat-model', 'vision-chat-model']);
assert.ok(catalog.every(model => model.provider === 'opencode-go'));

// A plain array is accepted too.
const plain = await fetchOpenCodeGoTextModels({
  opencodeApiKey:'test-opencode-key',
  request:async () => ({ ok:true, json:async () => [{ id:'plain-chat' }] }),
});
assert.deepEqual(plain.map(model => model.id), ['plain-chat']);

// No key (or a failing endpoint) yields an empty list, never a stale fallback.
let called = false;
assert.deepEqual(await fetchOpenCodeGoTextModels({
  request:async () => { called = true; },
}), []);
assert.equal(called, false);
assert.deepEqual(await fetchOpenCodeGoTextModels({
  opencodeApiKey:'test-opencode-key',
  request:async () => { throw new Error('offline'); },
}), []);

console.log('OpenCode Go provider: endpoint, headers and model catalog passed (mocked; no provider calls).');
