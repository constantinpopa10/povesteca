import assert from 'node:assert/strict';
import { requestTextCompletion } from './ai-text-provider.mjs';

const messages = [{ role:'user', content:'Salut' }];

// A provider that refuses streaming is asked once more without it.
const calls = [];
const fallback = await requestTextCompletion({
  provider:'nvidia', model:'test-model', apiKey:'test-key', body:{ messages },
  request:async (_url, options) => {
    calls.push(JSON.parse(options.body));
    return calls.length === 1 ? new Response('unsupported', { status:400 }) : Response.json({
      choices:[{ finish_reason:'stop', message:{ content:'Bună' } }],
    });
  },
});
assert.equal(calls.length, 2);
assert.equal(calls[0].stream, true);
assert.deepEqual(calls[0].stream_options, { include_usage:true });
assert.equal(calls[1].stream, undefined, 'the fallback sends no streaming fields');
assert.equal((await fallback.response.json()).choices[0].message.content, 'Bună');

// A provider that ignores stream:true answers with one plain JSON body.
const ignored = await requestTextCompletion({
  provider:'nvidia', model:'test-model', apiKey:'test-key', body:{ messages },
  request:async () => Response.json({ choices:[{ finish_reason:'stop', message:{ content:'Direct' } }] }),
});
assert.equal((await ignored.response.json()).choices[0].message.content, 'Direct');

// SSE deltas are assembled into the usual response, with reasoning and usage kept apart.
const sse = [
  'data: {"choices":[{"delta":{"reasoning_content":"Mă gândesc."}}]}',
  'data: {"choices":[{"delta":{"content":"Salut"}}]}',
  'data: {"choices":[{"delta":{"content":"!"},"finish_reason":"stop"}]}',
  'data: {"choices":[],"usage":{"prompt_tokens":2,"completion_tokens":3}}',
  'data: [DONE]',
].join('\n\n') + '\n\n';
const streamed = await requestTextCompletion({
  provider:'nvidia', model:'test-model', apiKey:'test-key', body:{ messages },
  request:async () => new Response(sse, { headers:{ 'content-type':'text/event-stream' } }),
});
const assembled = await streamed.response.json();
assert.equal(assembled.choices[0].message.content, 'Salut!');
assert.equal(assembled.choices[0].message.reasoning_content, 'Mă gândesc.');
assert.equal(assembled.choices[0].finish_reason, 'stop');
assert.deepEqual(assembled.usage, { prompt_tokens:2, completion_tokens:3 });

console.log('Text provider streaming: SSE assembly, ignored streams and fallback passed.');
