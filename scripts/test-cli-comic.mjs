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
    return { error:'mock_cli_unavailable' };
  },
});
assert.ok(calls > 0);
assert.ok(result.error);
console.log('CLI comic: simulated adapter reached without API credentials.');
