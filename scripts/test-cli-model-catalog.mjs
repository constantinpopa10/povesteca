import assert from 'node:assert/strict';
import { fetchCliTextModels } from './cli-model-catalog.mjs';

const calls = [];
const run = async (command, args, options) => {
  calls.push({ command, args, options });
  if (command === 'codex') return JSON.stringify({ models:[
    { slug:'gpt-6.3-astra', display_name:'GPT-6.3 Astra', visibility:'list' },
    { slug:'gpt-6-sol', display_name:'GPT-6 Sol', visibility:'list' },
    { slug:'gpt-6-luna', display_name:'GPT-6 Luna', visibility:'list' },
    { slug:'internal-model', visibility:'hide' },
  ] });
  return 'gemini-neon-high\tGemini Neon High\nclaude-sonnet-high\tClaude Sonnet High\n';
};
const result = await fetchCliTextModels({
  platform:'linux', run, env:{ HOME:'/home/test', PATH:'/bin', OPENAI_API_KEY:'secret', GEMINI_API_KEY:'secret' },
});
assert.deepEqual(result.filter(model => model.provider === 'codex-cli').map(model => model.id),
  ['codex-default', 'gpt-6.3-astra', 'gpt-6-sol', 'gpt-6-luna', 'internal-model']);
assert.match(result.find(model => model.id === 'internal-model').name, /hidden in CLI/);
assert.deepEqual(result.filter(model => model.provider === 'antigravity-cli').map(model => model.id),
  ['antigravity-default', 'gemini-neon-high', 'claude-sonnet-high']);
assert.ok(calls.every(call => !('OPENAI_API_KEY' in call.options.env) && !('GEMINI_API_KEY' in call.options.env)));
const fallback = await fetchCliTextModels({ platform:'linux', run:async () => { throw new Error('offline'); }, env:{} });
assert.ok(fallback.some(model => model.provider === 'codex-cli' && model.id === 'codex-default'));
assert.ok(fallback.some(model => model.provider === 'antigravity-cli' && model.id === 'antigravity-default'));
console.log('CLI model catalog: all listed models, safe environment and offline fallback passed.');
