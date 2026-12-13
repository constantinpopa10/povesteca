import assert from 'node:assert/strict';
import { generateComic } from './story-comic.mjs';

const story = { title:'Test' };
const transcript = 'Copiii ajung pe planetă, traversează pădurea și descoperă un oraș.';
const continuity = [{ id:'world', kind:'world', description:'A bright and peaceful world.' }];
const panels = Array.from({ length:16 }, (_, index) => ({
  scene:`Scene ${index + 1}`, visual:`Moment ${index + 1}`, caption:`Momentul ${index + 1}.`,
  dialogue:[`Replica ${index + 1}.`], continuityRefs:['world'],
}));
function reply(content) {
  return { ok:true, status:200, json:async () => ({ choices:[{ finish_reason:'stop', message:{ content } }] }) };
}
let generationCalls = 0, proofreadCalls = 0;
const recovered = await generateComic({
  story, transcript, provider:'minimax-coding-plan', minimaxApiKey:'test-key', model:'MiniMax-M3', retries:2,
  request:async (_url, options) => {
    const body = JSON.parse(options.body);
    if (body.messages[0].content.includes('Ești corector de limbă română')) {
      proofreadCalls++;
      return reply(proofreadCalls === 1 ? '{"panels":[invalid JSON]}'
        : JSON.stringify({ panels:panels.map(({ caption, dialogue }) => ({ caption, dialogue })) }));
    }
    generationCalls++;
    const invalid = [{ id:'xarz on-galaxy', kind:'world', description:'Galaxy.' }];
    return reply(JSON.stringify({ continuity:generationCalls === 1 ? invalid : continuity, panels }));
  },
});
assert.ok(recovered.comic, 'a malformed proofreading response must not discard a valid scenario');
assert.equal(generationCalls, 2, 'retrying proofreading must not regenerate the scenario');
assert.equal(proofreadCalls, 2, 'retry malformed proofreading once');
assert.equal(recovered.comic.pages.flatMap(page => page.panels).length, 16);
assert.notEqual(recovered.comic.proofreadingSkipped, true);

let exhaustedCalls = 0;
const fallback = await generateComic({
  story, transcript, provider:'minimax-coding-plan', minimaxApiKey:'test-key', model:'MiniMax-M3', retries:2,
  request:async (_url, options) => {
    const body = JSON.parse(options.body);
    if (body.messages[0].content.includes('Ești corector de limbă română')) {
      exhaustedCalls++;
      return reply('{"panels":[invalid JSON]}');
    }
    return reply(JSON.stringify({ continuity, panels }));
  },
});
assert.ok(fallback.comic, 'persistent proofreading failures keep the validated comic');
assert.equal(fallback.comic.proofreadingSkipped, true, 'the UI must disclose skipped proofreading');
assert.equal(exhaustedCalls, 2, 'proofreading retries are bounded');
assert.deepEqual(fallback.comic.pages.flatMap(page => page.panels).map(({ caption, dialogue }) => ({ caption, dialogue })),
  panels.map(({ caption, dialogue }) => ({ caption, dialogue })), 'the original text is not silently altered');
assert.deepEqual(fallback.comic.continuity, continuity);

let lengthCalls = 0;
const truncated = await generateComic({
  story, transcript, provider:'minimax-coding-plan', minimaxApiKey:'test-key', model:'MiniMax-M3', retries:0,
  request:async (_url, options) => {
    const body = JSON.parse(options.body);
    if (body.messages[0].content.includes('Ești corector de limbă română')) {
      lengthCalls++;
      const content = JSON.stringify({ panels:panels.map(({ caption, dialogue }) => ({ caption, dialogue })) });
      return { ok:true, status:200, json:async () => ({ choices:[{ finish_reason:'length', message:{ content } }] }) };
    }
    return reply(JSON.stringify({ continuity, panels }));
  },
});
assert.equal(lengthCalls, 2);
assert.equal(truncated.comic?.proofreadingSkipped, true, 'parseable but truncated corrections are rejected');
assert.equal(truncated.comic.pages[0].panels[0].caption, panels[0].caption);

const controller = new AbortController();
const cancelled = await generateComic({
  story, transcript, provider:'minimax-coding-plan', minimaxApiKey:'test-key', model:'MiniMax-M3', retries:0,
  signal:controller.signal,
  request:async (_url, options) => {
    const body = JSON.parse(options.body);
    if (body.messages[0].content.includes('Ești corector de limbă română')) {
      controller.abort();
      return reply('{"panels":[invalid JSON]}');
    }
    return reply(JSON.stringify({ continuity, panels }));
  },
});
assert.equal(cancelled.error, 'cancelled', 'cancellation cannot turn into fallback success');
assert.equal(cancelled.comic, undefined);
console.log('Comic proofreading recovery: malformed response retried without losing the story.');
