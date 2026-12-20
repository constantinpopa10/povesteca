import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { access } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { PassThrough, Writable } from 'node:stream';
import { deflateSync } from 'node:zlib';
import path from 'node:path';
import { requestCliCompletion } from './cli-ai-provider.mjs';
import { pngCrc32 } from './cli-image-artifact.mjs';

function fakeSpawn(steps, calls) {
  return (command, args, options) => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    let input = '';
    child.stdin = new Writable({ write(chunk, enc, done) { input += chunk; done(); } });
    child.kill = () => { child.killed = true; queueMicrotask(() => child.emit('close', null, 'SIGKILL')); return true; };
    const call = { command, args, options, child, input:() => input };
    calls.push(call);
    child.stdin.on('finish', () => steps[calls.length - 1](child, call));
    return child;
  };
}
const finish = (stdout = '', stderr = '', code = 0) => c => {
  c.stdout.write(stdout); c.stderr.write(stderr); c.emit('close', code);
};
const codexStatus = finish('', 'Logged in using ChatGPT\n');
const agyStatus = finish('Signed in as test@example.invalid (Google OAuth).\n');
const base = { provider:'codex-cli', prompt:'hello', timeoutMs:1000, platform:'linux' };
const env = { HOME:'/home/test', PATH:'/bin', OPENAI_API_KEY:'secret', CODEX_API_KEY:'secret',
  GOOGLE_APPLICATION_CREDENTIALS:'/secret', GOOGLE_API_KEY:'secret', OTHER_TOKEN:'secret', NODE_OPTIONS:'bad' };
const jsonl = (...events) => events.map(event => JSON.stringify(event)).join('\n') + '\n';
const message = (text, phase) => ({ type:'item.completed', item:{ type:'agent_message', text, phase } });
const turn = usage => ({ type:'turn.completed', usage });
const calls = [];
const result = await requestCliCompletion({ ...base, env, spawn:fakeSpawn([codexStatus, finish(jsonl(
  message('  Answer\n', 'final_answer'),
  turn({ input_tokens:10, cached_input_tokens:3, cache_write_input_tokens:2, output_tokens:4, reasoning_output_tokens:1 }),
  message('Later commentary', 'commentary'),
  turn({ input_tokens:5, cached_input_tokens:2, cache_write_input_tokens:1, output_tokens:3, reasoning_output_tokens:2 }),
), 'progress')], calls) });
assert.equal(result.text, 'Answer');
assert.deepEqual(result.usage, { input:15, cachedInput:5, cacheWrite:3, output:7, reasoningOutput:3 });
assert.equal((await result.response.json()).choices[0].message.content, 'Answer');
assert.deepEqual(calls[0].args, ['login', 'status']);
assert.equal(calls[1].command, 'codex');
assert.ok(calls[1].args.includes('--json'));
for (const call of calls) {
  assert.equal(call.options.shell, false);
  assert.notEqual(call.options.cwd, process.cwd());
  for (const k of ['OPENAI_API_KEY', 'CODEX_API_KEY', 'GOOGLE_APPLICATION_CREDENTIALS', 'GOOGLE_API_KEY', 'OTHER_TOKEN', 'NODE_OPTIONS', 'CODEX_HOME']) {
    assert.equal(call.options.env[k], undefined);
  }
}
assert.equal(calls[0].input(), '');
assert.equal(calls[1].input(), 'hello');
assert.ok(calls[1].args.includes('--sandbox'));
assert.ok(calls[1].args.includes('read-only'));
assert.ok(calls[1].args.includes('--ignore-user-config'));
assert.equal(calls[1].args.at(-1), '-');
await assert.rejects(access(calls[0].options.cwd));

const androidCalls = [];
const androidResult = await requestCliCompletion({ ...base, platform:'android', env,
  spawn:fakeSpawn([codexStatus, finish(jsonl(message('earlier'), message('answer')))], androidCalls) });
assert.equal(androidResult.text, 'answer');
assert.equal(Object.hasOwn(androidResult, 'usage'), false);
assert.equal(androidCalls[0].command, 'proot-distro');
assert.deepEqual(androidCalls[0].args.slice(0, 3), ['login', '-w', androidCalls[0].options.cwd]);
assert.ok(androidCalls[0].args.includes('HOME=/home/test'));
assert.ok(androidCalls[0].args.includes('/home/test/povesteca-cli-tools/codex-0.177.4/package/vendor/aarch64-unknown-linux-musl/bin/codex'));
assert.deepEqual(androidCalls[0].args.slice(-2), ['login', 'status']);
assert.ok(androidCalls[1].args.includes('--dangerously-bypass-approvals-and-sandbox'));
assert.ok(!androidCalls[1].args.includes('--sandbox'));

const agyCalls = [];
const agy = await requestCliCompletion({ ...base, provider:'antigravity-cli', env,
  spawn:fakeSpawn([agyStatus, finish(jsonl({ event:'result', result:{ status:'SUCCESS', response:'Hi!',
    usage:{ input_tokens:7790, output_tokens:21, thinking_tokens:19, cache_read_tokens:0, total_tokens:7811 } } }))], agyCalls) });
assert.equal(agy.text, 'Hi!');
assert.deepEqual(agy.usage, { input:7790, cachedInput:0, cacheWrite:0, output:40, reasoningOutput:19 });
assert.deepEqual(agyCalls[0].args, ['login', '--status']);
assert.ok(agyCalls[1].args.includes('--sandbox'));
assert.equal(JSON.parse(agyCalls[1].input()).message.content, 'hello');
const agyUnsafeCalls = [];
assert.equal((await requestCliCompletion({ ...base, provider:'antigravity-cli', env,
  spawn:fakeSpawn([finish('Signed in with unknown method')], agyUnsafeCalls) })).error, 'subscription_auth_unverifiable');
assert.equal(agyUnsafeCalls.length, 1);
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const contents = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(pngCrc32(contents));
  return Buffer.concat([len, contents, crc]);
};
const header = Buffer.alloc(13);
header.writeUInt32BE(1, 0); header.writeUInt32BE(1, 4); header[8] = 8; header[9] = 6;
const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
  chunk('IDAT', deflateSync(Buffer.from([0, 0, 0, 0, 255]))), chunk('IEND', Buffer.alloc(0))]);
for (const provider of ['codex-cli', 'antigravity-cli']) {
  const seen = [];
  const output = await requestCliCompletion({ ...base, provider, kind:'image', env,
    spawn:fakeSpawn([provider === 'codex-cli' ? codexStatus : agyStatus, (child, call) => {
      writeFileSync(path.join(call.options.cwd, 'result.png'), png);
      finish(provider === 'codex-cli' ? jsonl(message('Saved')) : '{"event":"result","result":{"status":"SUCCESS","response":"Saved"}}\n')(child);
    }], seen) });
  assert.match(output.artwork, /^data:image\/png;base64,/);
  assert.ok(seen[1].input().includes('result.png'));
}

for (const options of [
  { provider:'unknown' }, { provider:'codex-cli', apiKey:'secret' },
]) {
  const seen = [];
  assert.ok((await requestCliCompletion({ ...base, ...options, spawn:fakeSpawn([], seen) })).error);
  assert.equal(seen.length, 0);
}
for (const [provider, status] of [
  ['codex-cli', finish('', 'Logged in using an API key')],
  ['codex-cli', finish('', 'unknown authentication')],
  ['codex-cli', finish('', 'Not logged in', 1)],
]) {
  const seen = [];
  const r = await requestCliCompletion({ ...base, provider, spawn:fakeSpawn([status], seen) });
  assert.ok(r.error);
  assert.equal(seen.length, 1);
}
const failed = await requestCliCompletion({ ...base, spawn:fakeSpawn([codexStatus, finish('',
  'Warning: checking model\nError: model gpt-6.1-terra is not available for this account\n'
  + 'Authorization: Bearer sk-supersecret123\nContact person@example.invalid', 1)], []) });
assert.equal(failed.error, 'cli_failed');
assert.equal(failed.diagnostic.kind, 'model_unavailable');
assert.equal(failed.diagnostic.exitCode, 1);
assert.match(failed.diagnostic.summary, /model gpt-6\.1-terra is not available/);
assert.match(failed.diagnostic.stderr, /Warning: checking model/);
assert.equal(JSON.stringify(failed.diagnostic).includes('sk-supersecret123'), false);
assert.equal(JSON.stringify(failed.diagnostic).includes('person@example.invalid'), false);
const eventFailure = await requestCliCompletion({ ...base, spawn:fakeSpawn([codexStatus,
  finish(jsonl({ type:'turn.failed', error:{ message:'Usage limit reached; resets in 10 minutes' } }), '', 0)], []) });
assert.equal(eventFailure.error, 'cli_failed');
assert.equal(eventFailure.diagnostic.kind, 'rate_limit');
assert.match(eventFailure.diagnostic.summary, /Usage limit reached/);
assert.equal((await requestCliCompletion({ ...base, spawn:fakeSpawn([codexStatus, finish('', 'secret', 1)], []) })).error, 'cli_failed');
assert.equal((await requestCliCompletion({ ...base, spawn:fakeSpawn([codexStatus, finish(' ')], []) })).error, 'empty_output');
assert.equal((await requestCliCompletion({ ...base, maxOutputBytes:5, spawn:fakeSpawn([c => c.stdout.write('123456')], []) })).error, 'output_limit');
assert.equal((await requestCliCompletion({ ...base, maxOutputBytes:30, spawn:fakeSpawn([codexStatus, c => c.stderr.write('x'.repeat(31))], []) })).error, 'output_limit');
assert.equal((await requestCliCompletion({ ...base, timeoutMs:10, spawn:fakeSpawn([() => {}], []) })).error, 'timeout');
const midAbort = new AbortController();
assert.equal((await requestCliCompletion({ ...base, signal:midAbort.signal, spawn:fakeSpawn([codexStatus, () => {
  midAbort.abort();
}], []) })).error, 'aborted');
const controller = new AbortController();
controller.abort();
assert.equal((await requestCliCompletion({ ...base, signal:controller.signal, spawn:fakeSpawn([], []) })).error, 'aborted');
console.log('CLI provider: simulated process tests passed; no CLI executed.');
