import assert from 'node:assert/strict';
import { generateComic } from './story-comic.mjs';

const continuity = [{ id:'world', kind:'world', description:'A colorful fantasy meadow.' }];
const extraLines = ['Mulțumesc pentru drum!', 'Am găsit o poartă nouă!', 'La revedere, dragi prieteni!'];
const panels = Array.from({ length:16 }, (_, index) => ({
  scene:`Scene ${index + 1}`, visual:`Moment ${index + 1}`, caption:`Momentul ${index + 1}.`,
  dialogue:index === 10 ? extraLines : [], continuityRefs:['world'],
}));
let generations = 0;
const result = await generateComic({
  story:{ title:'Test' }, transcript:'O poveste suficient de lungă pentru a testa generarea unei benzi desenate.',
  provider:'minimax-coding-plan', minimaxApiKey:'test-key', model:'MiniMax-M3', retries:0,
  request:async (_url, options) => {
    const body = JSON.parse(options.body);
    const proofread = body.messages[0].content.includes('Ești corector de limbă română');
    const content = proofread
      ? JSON.stringify({ panels:JSON.parse(body.messages[1].content).panels })
      : (++generations, JSON.stringify({ continuity, panels }));
    return { ok:true, status:200, json:async () => ({ choices:[{
      finish_reason:'stop', message:{ content },
    }] }) };
  },
});
assert.ok(result.comic, 'a valid sixteen-panel response with three short lines should be recovered');
const dialogue = result.comic.pages.flatMap(page => page.panels)[10].dialogue;
assert.ok(dialogue.length <= 2);
for (const line of extraLines) assert.ok(dialogue.join(' ').includes(line), `preserve line: ${line}`);
assert.equal(generations, 1, 'do not discard the entire story or regenerate it');

const longLines = ['A'.repeat(100), 'B'.repeat(100), 'C'.repeat(100)];
const tooLong = structuredClone(panels);
tooLong[10].dialogue = longLines;
let attempts = 0;
const rejected = await generateComic({
  story:{ title:'Test' }, transcript:'O poveste suficient de lungă pentru a testa generarea unei benzi desenate.',
  provider:'minimax-coding-plan', minimaxApiKey:'test-key', model:'MiniMax-M3', retries:0,
  request:async () => {
    attempts++;
    return { ok:true, status:200, json:async () => ({ choices:[{
      finish_reason:'stop', message:{ content:JSON.stringify({ continuity, panels:tooLong }) },
    }] }) };
  },
});
assert.equal(rejected.error, 'invalid_response', 'do not truncate lines that cannot fit');
assert.equal(attempts, 2);

const missingLine = await generateComic({
  story:{ title:'Test' }, transcript:'O poveste suficient de lungă pentru a testa generarea unei benzi desenate.',
  provider:'minimax-coding-plan', minimaxApiKey:'test-key', model:'MiniMax-M3', retries:0,
  request:async (_url, options) => {
    const body = JSON.parse(options.body);
    const proofread = body.messages[0].content.includes('Ești corector de limbă română');
    const correction = panels.map(({ caption, dialogue }) => ({ caption, dialogue:dialogue.slice(0, 1) }));
    return { ok:true, status:200, json:async () => ({ choices:[{
      finish_reason:'stop', message:{ content:JSON.stringify(proofread ? { panels:correction } : { continuity, panels }) },
    }] }) };
  },
});
assert.equal(missingLine.comic?.proofreadingSkipped, true, 'invalid proofreading is disclosed');
for (const line of extraLines)
  assert.ok(missingLine.comic.pages.flatMap(page => page.panels)[10].dialogue.join(' ').includes(line),
    'proofreading may not silently delete dialogue');

const badContinuity = [...continuity, { id:'cloud', kind:'place', description:'A white cloud.' }];
let feedback = '';
const repaired = await generateComic({
  story:{ title:'Test' }, transcript:'O poveste suficient de lungă pentru a testa generarea unei benzi desenate.',
  provider:'minimax-coding-plan', minimaxApiKey:'test-key', model:'MiniMax-M3', retries:1,
  request:async (_url, options) => {
    const body = JSON.parse(options.body);
    const proofread = body.messages[0].content.includes('Ești corector de limbă română');
    let response;
    if (proofread) response = { panels:JSON.parse(body.messages[1].content).panels };
    else if (!feedback && body.messages[1].content.includes('"feedback"')) {
      feedback = JSON.parse(body.messages[1].content).feedback;
      response = { continuity, panels };
    } else response = { continuity:badContinuity, panels };
    return { ok:true, status:200, json:async () => ({ choices:[{
      finish_reason:'stop', message:{ content:JSON.stringify(response) },
    }] }) };
  },
});
assert.ok(repaired.comic);
assert.match(feedback, /reperul 2/i);
assert.match(feedback, /kind.*world.*character.*location.*object/i);
console.log('Comic dialogue recovery: preserves all short lines without regenerating.');
