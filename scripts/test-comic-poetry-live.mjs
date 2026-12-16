// Opt-in provider test. Text fixtures only: does not read or write saved comics,
// request illustrations, or change server settings.
import assert from 'node:assert/strict';
import { requestTextCompletion } from './ai-text-provider.mjs';
import { rewritePoetry, POETRY_REVIEW_PROMPT } from './comic-poetry.mjs';

if (process.env.POVESTECA_LIVE_POETRY_TEST !== '1' || !process.env.POLLINATIONS_AI)
  throw Error('Opt in with POVESTECA_LIVE_POETRY_TEST=1 and supply POLLINATIONS_AI through the environment.');

async function send(phase, messages) {
  const result = await requestTextCompletion({
    provider:'pollinations', model:'openai/gpt-6.1-sol', pollinationsApiKey:process.env.POLLINATIONS_AI,
    timeoutSeconds:150,
    body:{ stream:false, max_completion_tokens:12000, reasoning_effort:'medium',
      response_format:{ type:'json_object' }, messages },
  });
  if (result.error || !result.response?.ok)
    return { error:result.error || 'provider_unavailable', diagnostic:{ httpStatus:result.response?.status } };
  const data = await result.response.json();
  const choice = data.choices?.[0];
  let parsed;
  try { parsed = JSON.parse(choice?.message?.content || ''); } catch {}
  console.log(JSON.stringify({ phase, finishReason:choice?.finish_reason, result:parsed || null }));
  return { parsed, diagnostic:{ finishReason:choice?.finish_reason,
    ...(choice?.finish_reason === 'length' ? { reason:'response_truncated' } : {}) } };
}

const controls = [
  { panel:1, field:'caption', text:'Păsările zboară spre soare,\nCopilul privește un copac.' },
  { panel:2, field:'caption', text:'Copilul cu drag desenează,\nIar ceilalți în curte se joacă.' },
  { panel:3, field:'caption', text:'Pe drum pornește ușor,\nCu pasul lui călător.' },
];
const controlReview = await send('tone-review', [
  { role:'system', content:POETRY_REVIEW_PROMPT },
  { role:'user', content:JSON.stringify({ texts:controls }) },
]);
assert.deepEqual(controlReview.parsed?.reviews?.map(item => item.accepted), [false, false, true],
  'the reviewer must distinguish known bad rhyme from a good rhyme');
const result = await rewritePoetry({
  panels:[
    { scene:'A boy is asked whether he has stamps.', caption:'Un băiat îl întreabă pe altul dacă are timbre.',
      dialogue:['Tu ai timbre?', 'Nu, nu am timbre.'] },
    { scene:'A child is alone in the classroom, watching other children play in the yard.',
      caption:'Copilul stă singur în clasă, la fereastră, și îi privește pe ceilalți copii jucându-se în curte.', dialogue:[] },
  ],
  send,
});
console.log(JSON.stringify(result, null, 2));
assert.ok(result.panels && result.panels.length === 2, 'both sample panels must pass the actual review');
console.log('Live poetry test passed. Inspect the printed verse for literary quality.');
