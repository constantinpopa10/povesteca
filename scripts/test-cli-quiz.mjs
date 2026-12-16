import assert from 'node:assert/strict';
import { generateQuiz } from './story-quiz.mjs';

const quiz = {
  questions:Array.from({ length:10 }, (_, index) => ({
    question:`Question ${index}?`, options:['one', 'two', 'three'], answer:0,
  })),
  openQuestion:'What would you do?',
};
let call;
const result = await generateQuiz({
  story:{ title:'Test', author:'Test' }, version:{ title:'Test' },
  transcript:'A sufficiently long transcript containing test story details.',
  provider:'codex-cli', model:null,
  cliRequest:async options => {
    call = options;
    return { response:Response.json({ choices:[{ message:{ content:JSON.stringify(quiz) }, finish_reason:'stop' }] }) };
  },
});
assert.equal(result.quiz.questions.length, 10);
assert.equal(call.provider, 'codex-cli');
assert.equal(call.model, undefined);
console.log('CLI quiz: simulated generation succeeds without public provider credentials.');
