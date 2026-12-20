import assert from 'node:assert/strict';
import { generateComic, validateComic } from './story-comic.mjs';

const story = { title:'Planeta cu spini' };
const transcript = 'Copiii ajung pe planetă, traversează pădurea și descoperă un oraș.';
const continuity = [
  { id:'world', kind:'world', description:'A colorful paper-collage science-fiction world.' },
];
const panels = Array.from({ length:16 }, (_, index) => ({
  scene:`Momentul ${index + 1} al poveștii.`,
  visual:`The children discover story moment ${index + 1}.`,
  alt:`Story moment ${index + 1}.`,
  caption:`Copiii descoperă momentul ${index + 1}.`,
  dialogue:[],
  search:'children planet story',
  continuityRefs:['world'],
}));
const responses = [
  { finish_reason:'length', content:'{"continuity":[{"id":"world"}],"panels":[' },
  { finish_reason:'stop', content:JSON.stringify({ continuity, panels:panels.slice(0, 15) }) },
];
const generationBodies = [];
let proofreadingCalls = 0;
const result = await generateComic({
  story, transcript, provider:'minimax-coding-plan', minimaxApiKey:'test-key',
  model:'MiniMax-M3', retries:3, retryPrompt:'Instrucțiune personalizată de reîncercare.',
  request:async (_url, options) => {
    const body = JSON.parse(options.body);
    if (body.messages[0].content.includes('Ești corector de limbă română')) {
      proofreadingCalls++;
      return { ok:true, status:200, json:async () => ({ choices:[{
        finish_reason:'stop',
        message:{ content:JSON.stringify({ panels:panels.map(({ caption, dialogue }) => ({ caption, dialogue })) }) },
      }] }) };
    }
    generationBodies.push(body);
    const retry = body.messages.at(-1)?.content || '';
    const recovered = generationBodies.length > 2
      && /\b15\b/.test(retry) && /\b16\b/.test(retry)
      && !body.messages.some(message => message.role === 'assistant'
        && message.content === responses[0].content);
    const response = responses[generationBodies.length - 1]
      || (recovered
        ? { finish_reason:'stop', content:JSON.stringify({ continuity, panels }) }
        : responses[1]);
    return { ok:true, status:200, json:async () => ({ choices:[{
      finish_reason:response.finish_reason, message:{ content:response.content },
    }] }) };
  },
});
assert.ok(result.comic, `truncated and 15-panel responses should recover: ${JSON.stringify(result.diagnostic)}`);
assert.ok(validateComic(result.comic, { requireContinuity:true }));
assert.equal(result.comic.pages.flatMap(page => page.panels).length, 16);
assert.ok(generationBodies[0].max_completion_tokens >= 10000,
  'MiniMax needs enough completion tokens for 16 panels and visual continuity');
assert.match(generationBodies[0].messages[0].content, /dialogue.*cel mult 2 replici/i,
  'the initial request states the dialogue limit enforced by validation');
assert.match(generationBodies[0].messages[0].content, /id.*litere mici/i,
  'the initial request states the continuity-ID restriction enforced by validation');
assert.equal(generationBodies.length, 3, 'a truncated answer is retried with more tokens, then the missing panel is corrected');
assert.equal(generationBodies[0].max_completion_tokens, 12000);
assert.equal(generationBodies[1].max_completion_tokens, 24000, 'the auto retry doubles the token budget');
assert.equal(generationBodies[2].max_completion_tokens, 24000);
assert.deepEqual(generationBodies[1].messages, generationBodies[0].messages,
  'the token-budget retry reuses the same prompt');
assert.ok(generationBodies.slice(1).every(body =>
  !body.messages.some(message => message.role === 'assistant')),
  'retries start with clean context instead of replaying truncated or invalid output');
assert.ok(generationBodies.slice(1).every(body =>
  JSON.parse(body.messages.at(-1).content).transcript === transcript),
  'retries retain the same source transcript');
assert.ok(generationBodies.slice(2).every(body =>
  JSON.parse(body.messages.at(-1).content).feedback.includes('Instrucțiune personalizată de reîncercare.')),
  'retries retain the user-configured retry prompt');
assert.match(generationBodies[2].messages.at(-1).content, /15 panouri; trebuie exact 16/);
assert.equal(proofreadingCalls, 1);

const invalidJSONBodies = [];
const malformedResult = await generateComic({
  story, transcript, provider:'minimax-coding-plan', minimaxApiKey:'test-key',
  model:'MiniMax-M3', retries:1,
  request:async (_url, options) => {
    const body = JSON.parse(options.body);
    if (body.messages[0].content.includes('Ești corector de limbă română'))
      return { ok:true, status:200, json:async () => ({ choices:[{
        finish_reason:'stop',
        message:{ content:JSON.stringify({ panels:panels.map(({ caption, dialogue }) => ({ caption, dialogue })) }) },
      }] }) };
    invalidJSONBodies.push(body);
    const retry = body.messages.at(-1)?.content || '';
    const content = invalidJSONBodies.length > 1 && /nu a fost un JSON valid/.test(retry)
      && !body.messages.some(message => message.role === 'assistant')
      ? JSON.stringify({ continuity, panels }) : '{"panels": [invalid JSON]}';
    return { ok:true, status:200, json:async () => ({ choices:[{
      finish_reason:'stop', message:{ content },
    }] }) };
  },
});
assert.ok(malformedResult.comic, 'invalid JSON with finish_reason stop is retried with specific feedback');
assert.equal(invalidJSONBodies.length, 2);

const finalRetryBodies = [];
const finalRetryResult = await generateComic({
  story, transcript, provider:'minimax-coding-plan', minimaxApiKey:'test-key',
  model:'MiniMax-M3', retries:0,
  request:async (_url, options) => {
    const body = JSON.parse(options.body);
    if (body.messages[0].content.includes('Ești corector de limbă română'))
      return { ok:true, status:200, json:async () => ({ choices:[{
        finish_reason:'stop',
        message:{ content:JSON.stringify({ panels:panels.map(({ caption, dialogue }) => ({ caption, dialogue })) }) },
      }] }) };
    finalRetryBodies.push(body);
    const feedback = body.messages.at(-1)?.content || '';
    const content = finalRetryBodies.length > 1 && /15 panouri; trebuie exact 16/.test(feedback)
      ? JSON.stringify({ continuity, panels }) : JSON.stringify({ continuity, panels:panels.slice(0, 15) });
    return { ok:true, status:200, json:async () => ({ choices:[{
      finish_reason:'stop', message:{ content },
    }] }) };
  },
});
assert.ok(finalRetryResult.comic, 'the final attempt receives count feedback even when configured retries are zero');
assert.equal(finalRetryBodies.length, 2);

let lengthGenerationCalls = 0;
const parseableLengthResult = await generateComic({
  story, transcript, provider:'minimax-coding-plan', minimaxApiKey:'test-key',
  model:'MiniMax-M3', retries:1,
  request:async (_url, options) => {
    const body = JSON.parse(options.body);
    const proofread = body.messages[0].content.includes('Ești corector de limbă română');
    const finish_reason = proofread || ++lengthGenerationCalls > 1 ? 'stop' : 'length';
    const content = proofread
      ? JSON.stringify({ panels:panels.map(({ caption, dialogue }) => ({ caption, dialogue })) })
      : JSON.stringify({ continuity, panels });
    return { ok:true, status:200, json:async () => ({ choices:[{
      finish_reason, message:{ content },
    }] }) };
  },
});
assert.ok(parseableLengthResult.comic);
assert.equal(lengthGenerationCalls, 2,
  'a parseable comic marked length must be retried rather than accepted as complete');
console.log('Comic text recovery: truncated, malformed and fifteen-panel retries passed.');
