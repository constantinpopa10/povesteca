import assert from 'node:assert/strict';
import { generateQuiz, validateQuiz } from './story-quiz.mjs';

const quiz = {
  questions:Array.from({ length:10 }, (_, index) => ({
    question:`Întrebarea ${index + 1}?`,
    options:[`Varianta A${index}`, `Varianta B${index}`, `Varianta C${index}`],
    answer:index % 3,
  })),
  openQuestion:'Tu ce ai face?',
};
assert.deepEqual(validateQuiz(quiz), quiz);
assert.equal(validateQuiz({ ...quiz, questions:quiz.questions.slice(0, 9) }), null);
assert.equal(validateQuiz({ ...quiz, questions:quiz.questions.slice(0, 3) }), null,
  'the former three-question format is no longer accepted');
assert.equal(validateQuiz({ ...quiz, questions:quiz.questions.map(q => ({ ...q, answer:3 })) }), null);
const story = { title:'Capra', author:'Ion', summary:{ ro:'Rezumatul vechi nu este folosit.' } };
const transcript = 'Capra pleacă și îi avertizează pe iezi. Lupul se preface că este capra, iar iedul mic scapă.';
const version = { id:'test', title:'Capra', age:5 };
let calls = 0;
const request = async (url, opts) => {
  calls++;
  assert.equal(url, 'https://integrate.api.nvidia.com/v1/chat/completions');
  const body = JSON.parse(opts.body);
  assert.equal(body.model, 'nvidia/nemotron-3.5-bolt-e4b');
  assert.equal(body.response_format.type, 'json_object');
  assert.equal(body.max_tokens, 5000, 'NVIDIA quiz requests have room for ten questions and a complete JSON response');
  assert.ok(JSON.stringify(body.messages).includes(transcript));
  assert.ok(!JSON.stringify(body.messages).includes('Rezumatul vechi'));
  assert.ok(body.messages.length >= 2);
  assert.ok(!JSON.stringify(body).includes('secret-test-key'));
  return { ok:true, json:async () => ({ choices:[{ finish_reason:'stop', message:{ content:JSON.stringify(quiz) } }] }) };
};
assert.deepEqual(await generateQuiz({ story, version, transcript, apiKey:'secret-test-key', request }), { quiz });
assert.equal(calls, 1);
let edenQuizModel = '';
assert.deepEqual(await generateQuiz({
  story, version, transcript, provider:'edenai',
  model:'edenai:ovhcloud/Olala-v1.0-mini-7A1B', edenApiKey:'mock-eden-key',
  request:async (url, options) => {
    assert.equal(url, 'https://api.edenai.run/v3/chat/completions');
    assert.equal(options.headers.authorization, 'Bearer mock-eden-key');
    edenQuizModel = JSON.parse(options.body).model;
    return { ok:true, json:async () => ({ choices:[{ message:{ content:JSON.stringify(quiz) } }] }) };
  },
}), { quiz });
assert.equal(edenQuizModel, 'ovhcloud/Olala-v1.0-mini-7A1B');
let edenRetryCalls = 0;
let edenRetryMessages;
const edenTruncatedRepeatedQuiz = `{
  "questions": [
    {"question":"Ce a făcut Albăstrica în prima noapte?","options":["A dormit","A stat și a gândit","A jucat cu prietenii"],"answer":1},
    {"question":"Ce a folosit pentru mâini?","options":["Plastilină albastră","Plastilină albastră","Plastilină albastră"],"answer":0},
    {"question":"Ce a folosit pentru ochi?","options":["Plastilină albastră","Plastilină albastră","Plastilină albastră"],"answer":0}
`;
const edenRetryResult = await generateQuiz({
  story, version, transcript, provider:'edenai',
  model:'edenai:together_ai/Prism-ML/Ternary-Bonsai-27B', edenApiKey:'mock-eden-key',
  request:async (_url, options) => {
    const body = JSON.parse(options.body);
    if (edenRetryCalls++ === 0)
      return { ok:true, json:async () => ({ choices:[{
        finish_reason:'length', message:{ content:edenTruncatedRepeatedQuiz },
      }] }) };
    edenRetryMessages = body.messages;
    return { ok:true, json:async () => ({ choices:[{
      finish_reason:'stop', message:{ content:JSON.stringify(quiz) },
    }] }) };
  },
});
assert.deepEqual(edenRetryResult, { quiz });
assert.equal(edenRetryCalls, 2);
assert.equal(edenRetryMessages.some(message => message.role === 'assistant'), false,
  'retry must not feed the malformed/truncated EdenAI answer back as assistant context');
assert.ok(edenRetryMessages.at(-1).content.toLocaleLowerCase('ro').includes('reia de la zero'));
assert.ok(edenRetryMessages.at(-1).content.includes('fiecare are trei opțiuni distincte'));
assert.ok(edenRetryMessages.at(-1).content.includes('"questions"'));
assert.ok(edenRetryMessages.at(-1).content.includes('"openQuestion"'));
assert.deepEqual(await generateQuiz({
  story, version, transcript, provider:'edenai',
  model:'edenai:ovhcloud/Olala-v1.0-mini-7A1B',
  request:async () => { throw new Error('must not make a provider request without its key'); },
}), { error:'not_configured' });
let timeoutSignal;
const timedOut = await generateQuiz({
  story, version, transcript, apiKey:'x', timeoutSeconds:180,
  request:async (_url, options) => {
    timeoutSignal = options.signal;
    const error = new Error('timed out');
    error.name = 'TimeoutError';
    throw error;
  },
});
assert.equal(timedOut.error, 'request_timeout');
assert.equal(timedOut.diagnostic.timeoutSeconds, 180);
assert.ok(timeoutSignal instanceof AbortSignal);
let selectedModel = '';
assert.deepEqual(await generateQuiz({
  story, version, transcript, apiKey:'test',
  model:'nvidia/configured-text-model',
  request:async (_url, options) => {
    selectedModel = JSON.parse(options.body).model;
    return { ok:true, json:async () => ({ choices:[{ message:{ content:JSON.stringify(quiz) } }] }) };
  },
}), { quiz });
assert.equal(selectedModel, 'nvidia/configured-text-model');
const miniMaxWrappedOutput = await generateQuiz({
  story, version, transcript, provider:'minimax-coding-plan', minimaxApiKey:'test-minimax-key',
  model:'MiniMax-M3',
  request:async (url, options) => {
    assert.equal(url, 'https://api.minimax.io/v1/chat/completions');
    assert.equal(options.headers.authorization, 'Bearer test-minimax-key');
    const body = JSON.parse(options.body);
    assert.equal(body.max_completion_tokens, 6000);
    assert.equal(body.max_tokens, undefined);
    assert.equal(body.reasoning_split, true);
    assert.deepEqual(body.thinking, { type:'disabled' });
    return { ok:true, status:200, json:async () => ({ choices:[{
      finish_reason:'stop',
      message:{ content:`<think>private reasoning that is not quiz JSON</think>\n${JSON.stringify(quiz)}` },
    }] }) };
  },
});
assert.deepEqual(miniMaxWrappedOutput, { quiz });
let minimaxQuestionCalls = 0;
const minimaxM3ThoughtTruncation = await generateQuiz({
  story, version, transcript, provider:'minimax-coding-plan', minimaxApiKey:'test-minimax-key',
  model:'MiniMax-M3',
  request:async (_url, options) => {
    const body = JSON.parse(options.body);
    if (body.max_completion_tokens === 6000 && body.thinking?.type === 'disabled')
      return { ok:true, status:200, json:async () => ({ choices:[{
        finish_reason:'stop', message:{ content:JSON.stringify(quiz) },
      }] }) };
    minimaxQuestionCalls++;
    return { ok:true, status:200, json:async () => ({ choices:[{
      finish_reason:'length', message:{ content:'<think>reasoning exhausted the output budget</think>' },
    }] }) };
  },
});
assert.deepEqual(minimaxM3ThoughtTruncation, { quiz },
  'MiniMax-M3 quiz generation disables thinking and uses the MiniMax completion-token field');
assert.equal(minimaxQuestionCalls, 0,
  'a MiniMax-M3 quiz should not enter the thought-only truncated response path');
for (const model of ['MiniMax-M3.1-Flash', 'MiniMax-M4']) {
  let modelBody;
  assert.deepEqual(await generateQuiz({
    story, version, transcript, provider:'minimax-coding-plan', minimaxApiKey:'test-minimax-key', model,
    request:async (_url, options) => {
      modelBody = JSON.parse(options.body);
      return { ok:true, status:200, json:async () => ({ choices:[{
        finish_reason:'stop', message:{ content:JSON.stringify(quiz) },
      }] }) };
    },
  }), { quiz });
  assert.equal(modelBody.max_completion_tokens, 6000);
  assert.equal(modelBody.reasoning_split, true);
  assert.equal(modelBody.thinking, undefined,
    `${model} must not receive MiniMax-M3-only thinking controls`);
  assert.equal(modelBody.reasoning_effort, undefined,
    `${model} uses the supported MiniMax reasoning controls only`);
}
let unclosedThinkCalls = 0;
const unclosedThinkOutput = await generateQuiz({
  story, version, transcript, provider:'minimax-coding-plan', minimaxApiKey:'test-minimax-key',
  model:'MiniMax-M3',
  request:async () => ({
    ok:true, status:200,
    json:async () => ({ choices:[{ finish_reason:'stop', message:{ content:
      unclosedThinkCalls++ === 0 ? `<think>unfinished reasoning ${JSON.stringify(quiz)}` : JSON.stringify(quiz),
    } }] }),
  }),
});
assert.deepEqual(unclosedThinkOutput, { quiz });
assert.equal(unclosedThinkCalls, 2, 'an unclosed think block is discarded and retried without its contents');
let cloudflareTextModel;
assert.deepEqual(await generateQuiz({
  story, version, transcript, cloudflareAccountId:'c'.repeat(32), cloudflareApiToken:'test-cloudflare-token',
  model:'@cf/meta/llama-3.1-8b-instruct',
  request:async (url, options) => {
    assert.equal(url, `https://api.cloudflare.com/client/v4/accounts/${'c'.repeat(32)}/ai/v1/chat/completions`);
    assert.equal(options.headers.authorization, 'Bearer test-cloudflare-token');
    cloudflareTextModel = JSON.parse(options.body).model;
    return { ok:true, json:async () => ({ choices:[{ finish_reason:'stop', message:{ content:JSON.stringify(quiz) } }] }) };
  },
}), { quiz });
assert.equal(cloudflareTextModel, '@cf/meta/llama-3.1-8b-instruct');
assert.deepEqual(await generateQuiz({
  story, version, transcript, model:'@cf/meta/llama-3.1-8b-instruct',
}), { error:'not_configured' });
assert.deepEqual(await generateQuiz({ story, version, transcript, apiKey:'', request }), { error:'not_configured' });
assert.deepEqual(await generateQuiz({ story, version, transcript:'Scurt', apiKey:'x', request }), { error:'insufficient_context' });
assert.equal(calls, 1);
let retryCalls = 0;
const retry = async () => ({
  ok:true,
  json:async () => ({ choices:[{ message:{ content:retryCalls++ === 0 ? '{"questions":[]}' : JSON.stringify(quiz) } }] }),
});
assert.deepEqual(await generateQuiz({ story, version, transcript, apiKey:'x', request:retry }), { quiz });
assert.equal(retryCalls, 2);
const retryBodies = [];
let truncatedRetryCalls = 0;
assert.deepEqual(await generateQuiz({
  story, version, transcript, apiKey:'x',
  request:async (url, options) => {
    const body = JSON.parse(options.body);
    retryBodies.push(body);
    truncatedRetryCalls++;
    return {
      ok:true,
      json:async () => ({ choices:[{ finish_reason:truncatedRetryCalls === 1 ? 'length' : 'stop',
        message:{ content:truncatedRetryCalls === 1 ? '' : JSON.stringify(quiz) } }] }),
    };
  },
}), { quiz });
assert.equal(retryBodies[1].max_tokens, 5000);
assert.ok(!retryBodies[1].messages.some(message => message.role === 'assistant' && !message.content),
  'retry does not submit an empty assistant turn that NVIDIA may reject with HTTP 400');
let invalidCalls = 0;
const invalidResult = await generateQuiz({
  story, version, transcript, apiKey:'x',
  request:async () => ({ ok:true, json:async () => ({ choices:[{ message:{ content:invalidCalls++ === 0 ? 'not json' : '{"questions":[]}' } }] }) }),
});
assert.equal(invalidResult.error, 'invalid_response');
assert.equal(invalidResult.diagnostic.attempts[0].reason, 'invalid_json');
assert.equal(invalidResult.diagnostic.attempts[0].responseExcerpt, 'not json');
assert.equal(invalidCalls, 2);
const providerFailure = await generateQuiz({
  story, version, transcript, apiKey:'x',
  request:async () => ({ ok:false, status:429 }),
});
assert.equal(providerFailure.error, 'provider_unavailable');
assert.equal(providerFailure.providerStatus, 429);
assert.equal(providerFailure.diagnostic.attempts[0].httpStatus, 429);
const wrongShape = JSON.stringify({
  questions:[{ question:'De ce?', options:['A','B'], answer:0 }],
  openQuestion:'Tu ce crezi?',
});
const invalidShape = await generateQuiz({
  story, version, transcript, provider:'minimax-coding-plan', minimaxApiKey:'test-minimax-key',
  model:'MiniMax-M3',
  request:async () => ({ ok:true, status:200, json:async () => ({
    choices:[{ finish_reason:'stop', message:{ content:`<think>private reasoning</think>\n${wrongShape}` } }],
  }) }),
});
assert.equal(invalidShape.error, 'invalid_response');
assert.equal(invalidShape.diagnostic.attempts.length, 2);
assert.equal(invalidShape.diagnostic.attempts[0].validation.reason, 'wrong_question_count');
assert.equal(invalidShape.diagnostic.attempts[0].validation.questionDetails[0].optionCount, 2);
assert.equal(invalidShape.diagnostic.attempts[0].validation.questionDetails[0].reason, 'wrong_option_count');
assert.equal(invalidShape.diagnostic.attempts[0].thinkBlocksRemoved, 1);
assert.equal(invalidShape.diagnostic.attempts[0].responseExcerpt, wrongShape);
assert.ok(!JSON.stringify(invalidShape.diagnostic).includes(transcript),
  'quiz diagnostics never contain the source transcript');
const truncated = await generateQuiz({
  story, version, transcript, apiKey:'x',
  request:async () => ({ ok:true, status:200, json:async () => ({
    choices:[{ finish_reason:'length', message:{ content:'{"questions":[' } }],
  }) }),
});
assert.equal(truncated.error, 'invalid_response');
assert.equal(truncated.diagnostic.attempts[0].reason, 'response_truncated');
assert.equal(truncated.diagnostic.attempts[0].finishReason, 'length');
console.log('story quiz: validation, provider payload and failure cases passed');
