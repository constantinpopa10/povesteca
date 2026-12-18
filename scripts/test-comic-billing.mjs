import assert from 'node:assert/strict';
import { comicBillingClass } from './comic-billing.mjs';

for (const provider of ['codex-cli', 'antigravity-cli', 'minimax-coding-plan'])
  assert.equal(comicBillingClass(provider, { isFree:true }), 'subscription');
assert.equal(comicBillingClass('pollinations', { paidOnly:false }), 'free');
assert.equal(comicBillingClass('edenai-universal', { isFree:true }), 'free');
assert.equal(comicBillingClass('pollinations', { paidOnly:true }), 'paid');
assert.equal(comicBillingClass('deepseek'), 'paid');
assert.equal(comicBillingClass('unknown', { flatRate:true }), null);

console.log('Comic billing: subscription, free, paid, and unknown classes passed.');
