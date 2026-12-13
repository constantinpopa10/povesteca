import assert from 'node:assert/strict';
import { generateComic } from './story-comic.mjs';

const story = { title:'Titlul original distinctiv' };
const transcript = 'Aceasta este o transcriere originală suficient de lungă pentru un test de poveste.';
const continuity = [{ id:'world', kind:'world', description:'A colorful storybook world.' }];
const panels = Array.from({ length:16 }, (_, index) => ({
  scene:`Scene ${index + 1}`, visual:`Visual ${index + 1}`, caption:`Scena ${index + 1}.`,
  dialogue:[], continuityRefs:['world'],
}));
const tone = { id:'amuzant', textPrompt:'TON AMUZANT: Nu inventa glume din transcriere.' };
const style = { id:'colaj', textPrompt:'Nu inventa detalii care nu apar în transcriere.' };
const expectedLevel = {
  light:/păstrează firul principal/i,
  medium:/schimbări semnificative/i,
  high:/poate schimba intriga/i,
  unrelated:/poveste complet nouă/i,
};
for (const level of Object.keys(expectedLevel)) {
  const bodies = [];
  let generation = 0;
  const result = await generateComic({
    story, transcript, storyFreedom:level, tone, style, apiKey:'test-key', retries:1,
    request:async (_url, options) => {
      const body = JSON.parse(options.body);
      bodies.push(body);
      const proofread = body.messages[0].content.toLocaleLowerCase('ro').includes('corector');
      const content = proofread
        ? { panels:panels.map(({ caption, dialogue }) => ({ caption, dialogue })) }
        : { continuity, panels:++generation === 1 ? panels.slice(0, 15) : panels };
      return { ok:true, status:200, json:async () => ({ choices:[{
        finish_reason:'stop', message:{ content:JSON.stringify(content) },
      }] }) };
    },
  });
  assert.ok(result.comic, `${level} returns a valid comic`);
  assert.equal(generation, 2, `${level} exercises retry instructions`);
  for (const body of bodies.slice(0, 2)) {
    const system = body.messages[0].content;
    assert.match(system, expectedLevel[level], `${level} uses its own degree of invention`);
    assert.match(system, /ton.*amuzant/i);
    assert.match(system, /fiecare panou/i, 'the selected tone applies to every panel');
    assert.doesNotMatch(system, /bazat STRICT|nu inventa glume|nu inventa detalii care nu apar/i,
      'faithful-only restrictions do not cancel the creative setting');
  }
  if (level === 'unrelated') {
    assert.ok(bodies.every(body => !JSON.stringify(body).includes(story.title)
      && !JSON.stringify(body).includes(transcript)),
    'unrelated mode never sends the original title or transcript to generation or proofreading');
  } else {
    assert.ok(JSON.stringify(bodies[0]).includes(transcript), `${level} has the original as inspiration`);
  }
}
assert.deepEqual(await generateComic({
  story, transcript:'', storyFreedom:'faithful', apiKey:'test-key',
}), { error:'insufficient_context' });
const unrelatedWithoutTranscript = await generateComic({
  story, transcript:'', storyFreedom:'unrelated', apiKey:'test-key',
  request:async (_url, options) => {
    const body = JSON.parse(options.body);
    const proofread = body.messages[0].content.toLocaleLowerCase('ro').includes('corector');
    const content = proofread
      ? { panels:panels.map(({ caption, dialogue }) => ({ caption, dialogue })) }
      : { continuity, panels };
    return { ok:true, status:200, json:async () => ({ choices:[{
      finish_reason:'stop', message:{ content:JSON.stringify(content) },
    }] }) };
  },
});
assert.ok(unrelatedWithoutTranscript.comic, 'an unrelated story needs no transcript');
console.log('Comic story freedom: all levels, tone, retries and unrelated privacy passed.');
