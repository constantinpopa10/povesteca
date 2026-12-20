import assert from 'node:assert/strict';
import { generateComic } from './story-comic.mjs';

let calls = 0;
const result = await generateComic({
  story:{ title:'Test' }, transcript:'A sufficiently long transcript containing test story details.',
  provider:'codex-cli', model:null, retries:0,
  cliRequest:async options => {
    calls++;
    assert.equal(options.provider, 'codex-cli');
    assert.equal(options.model, undefined);
    return { error:'cli_failed', diagnostic:{
      kind:'model_unavailable', exitCode:1, summary:'model gpt-6.1-terra is not available',
    } };
  },
});
assert.ok(calls > 0);
assert.equal(result.error, 'cli_failed');
assert.equal(result.diagnostic.cli.summary, 'model gpt-6.1-terra is not available');
assert.equal(result.diagnostic.attempts[0].cli.kind, 'model_unavailable');
console.log('CLI comic: simulated adapter reached without API credentials.');
