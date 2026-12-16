import assert from 'node:assert/strict';
import { requestTextCompletion } from './ai-text-provider.mjs';

let received;
const fake = async options => {
  received = options;
  return { response:Response.json({ choices:[{ message:{ content:'ok' } }] }) };
};
const result = await requestTextCompletion({
  provider:'codex-cli', model:null, apiKey:'must-not-leak', edenApiKey:'must-not-leak',
  body:{ messages:[{ role:'system', content:'instructions' }, { role:'user', content:'input' }] },
  cliRequest:fake, timeoutSeconds:25,
});
assert.equal((await result.response.json()).choices[0].message.content, 'ok');
assert.equal(received.provider, 'codex-cli');
assert.equal(received.timeoutMs, 25000);
assert.match(received.prompt, /instructions/);
assert.match(received.prompt, /input/);
assert.equal(JSON.stringify(received).includes('must-not-leak'), false);
assert.equal((await requestTextCompletion({ provider:'codex-cli', body:{}, cliRequest:fake })).error, 'invalid_request');
console.log('CLI text routing: messages and limits forwarded without public-provider credentials.');
