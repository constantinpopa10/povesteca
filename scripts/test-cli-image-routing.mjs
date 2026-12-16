import assert from 'node:assert/strict';
import { generateComicImage } from './story-comic.mjs';
for (const provider of ['codex-cli', 'antigravity-cli']) {
  let call;
  const result = await generateComicImage({
    story:{ title:'Test' }, panel:{ scene:'A small tree' }, provider,
    model:provider === 'codex-cli' ? 'codex-image-default' : 'antigravity-image-default',
    apiToken:'must-not-leak', edenApiKey:'must-not-leak',
    cliRequest:async options => { call = options; return { artwork:'data:image/png;base64,dGVzdA==' }; },
  });
  assert.ok(result.artwork);
  assert.equal(call.provider, provider);
  assert.equal(call.kind, 'image');
  assert.match(call.prompt, /small tree/);
  assert.equal(JSON.stringify(call).includes('must-not-leak'), false);
}
console.log('CLI image routing: simulated adapters receive prompts without API credentials.');
