import assert from 'node:assert/strict';
import { generateComic } from './story-comic.mjs';

const captured = [];
const result = await generateComic({
  story:{ title:'Test' }, transcript:'A sufficiently long transcript containing test story details.',
  provider:'deepseek', model:'deepseek-flash', deepseekApiKey:'test-key', retries:0,
  request:async (_url, options) => {
    const body = JSON.parse(options.body);
    captured.push(body);
    return Response.json({ choices:[{
      finish_reason:'length',
      message:{ content:'', reasoning_content:'x'.repeat(5000) },
    }] });
  },
});
assert.ok(captured.length > 0, 'the deepseek provider must be reached');
for (const body of captured) {
  assert.equal(body.max_tokens, 64000, 'deepseek gets more headroom for reasoning plus the JSON answer');
  assert.equal(body.model, 'deepseek-flash');
  assert.equal(body.thinking?.type, undefined, 'do not disable thinking');
}
const attempts = result.diagnostic?.attempts || [];
assert.ok(attempts.some(attempt => attempt.reasoningCharacters === 5000
  && attempt.responseCharacters === 0 && attempt.reason === 'response_truncated'),
  'logs show when the whole budget went to reasoning with empty content');
console.log('DeepSeek generation: 64k budget and reasoning-budget diagnostics passed.');
