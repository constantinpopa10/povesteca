import assert from 'node:assert/strict';
import { rewritePoetry } from './comic-poetry.mjs';

const original = { scene:'The child is alone in the classroom.', caption:'Copilul stă la fereastră.', dialogue:['Vino la joacă!'] };
const good = { caption:'Stă singur la fereastră,\nPrivind curtea noastră.', dialogue:['Vino și tu cu noi,\nSă ne jucăm amândoi!'] };
const resultOf = parsed => ({ parsed, diagnostic:{ jsonParsed:true, finishReason:'stop' } });
let writes = 0;
const result = await rewritePoetry({
  panels:[original],
  send:async (phase, messages) => {
    assert.equal(phase, 'tone-rewrite', 'there is no separate review call');
    const input = JSON.parse(messages[1].content);
    writes++;
    return resultOf({ text:input.field === 'caption' ? good.caption : good.dialogue[0] });
  },
});
assert.deepEqual(result.panels[0], { ...original, ...good });
assert.equal(writes, 2, 'each field is written once when the verse is structurally valid');
assert.equal(result.diagnostic.attempts.filter(attempt => attempt.reason === 'accepted').length, 2);

let captionWrites = 0;
const eventual = await rewritePoetry({
  panels:[original], maxAttempts:3,
  send:async (_phase, messages) => {
    const input = JSON.parse(messages[1].content);
    if (input.field === 'caption') {
      captionWrites++;
      if (captionWrites > 1) {
        assert.ok(input.previousDraft, 'each retry receives the preceding rejected draft');
        assert.ok(input.issues.some(issue => issue.reason === 'invalid_verse_structure'),
          'each retry receives the concrete structure problem');
      }
    }
    return resultOf({ text:input.field === 'caption'
      ? (captionWrites === 3 ? good.caption : 'Fraza de proză fără rimă.')
      : good.dialogue[0] });
  },
});
assert.ok(eventual.panels, 'a valid third revision is accepted');
assert.equal(eventual.panels[0].caption, good.caption);
assert.equal(captionWrites, 3);

let hopelessWrites = 0;
const fallback = await rewritePoetry({
  panels:[original], maxAttempts:2,
  send:async (_phase, messages) => {
    const input = JSON.parse(messages[1].content);
    if (input.field === 'caption') hopelessWrites++;
    return resultOf({ text:'Fraza de proză fără rimă, oricât ar încerca.' });
  },
});
assert.ok(fallback.panels, 'a failed field never fails the comic');
assert.equal(fallback.panels[0].caption, original.caption,
  'a field without a valid verse keeps its original text');
assert.equal(hopelessWrites, 2, 'the writer retries up to the configured attempt count');
assert.ok(fallback.diagnostic.attempts.some(attempt =>
  attempt.reason === 'kept_original' && attempt.field === 'caption'));

const overlong = await rewritePoetry({
  panels:[original], maxAttempts:1,
  send:async (_phase, messages) => resultOf({
    text:JSON.parse(messages[1].content).field === 'caption'
      ? `${'v'.repeat(241)}\nvers doi` : good.dialogue[0] }),
});
assert.equal(overlong.panels[0].caption, original.caption, 'length limits keep the original text');

const cancelled = await rewritePoetry({
  panels:[original], signal:AbortSignal.abort(), send:async () => { throw Error('Must not call provider'); },
});
assert.equal(cancelled.error, 'cancelled');
console.log('Comic poetry: writer-only verse, fallback to original text and cancellation passed.');
