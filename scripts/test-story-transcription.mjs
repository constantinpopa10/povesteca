import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import { Readable, Writable } from 'node:stream';
import { transcribeRecording } from './story-transcription.mjs';

const version = {
  id:'test-recording', title:'Poveste de test', duration:390,
  links:[{ type:'audio', url:'https://audio.example/poveste.mp3' }],
};
const accountId = 'a'.repeat(32);
const apiToken = 'test-token';
let calls = [];
const request = async (url, options) => {
  calls.push({ url, options });
  if (url === 'https://audio.example/poveste.mp3')
    return new Response(new Uint8Array([1, 2, 3]), { headers:{ 'content-type':'audio/mpeg' } });
  return Response.json({ success:true, result:{ text:'Povestea transcrisă în limba română.' } });
};

assert.deepEqual(await transcribeRecording({ version, accountId, apiToken, request, model:'@cf/openai/whisper-large-v3-turbo' }), {
  transcript:'Povestea transcrisă în limba română.',
});
assert.equal(calls.length, 2);
assert.equal(calls[1].url, `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/openai/whisper-large-v3-turbo`);
const payload = JSON.parse(calls[1].options.body);
assert.equal(payload.language, 'ro');
assert.equal(payload.task, 'transcribe');
assert.equal(payload.audio, Buffer.from([1, 2, 3]).toString('base64'));

calls = [];
const edenResult = await transcribeRecording({
  version, provider:'edenai', model:'edenai:whisper-large-v3-turbo', edenApiKey:'eden-test-key',
  request:async (url, options) => {
    calls.push({ url, options });
    if (url === 'https://audio.example/poveste.mp3')
      return new Response(new Uint8Array([4, 5, 6]), { headers:{ 'content-type':'audio/mpeg' } });
    assert.equal(url, 'https://api.edenai.run/v3/audio/transcriptions');
    assert.equal(options.headers.authorization, 'Bearer eden-test-key');
    assert.ok(options.body instanceof FormData);
    assert.equal(options.body.get('model'), 'whisper-large-v3-turbo');
    assert.equal(options.body.get('language'), 'ro');
    assert.equal(options.body.get('response_format'), 'verbose_json');
    return Response.json({ text:'Transcriere EdenAI.' });
  },
});
assert.deepEqual(edenResult, { transcript:'Transcriere EdenAI.' });
assert.equal(calls.length, 2);

for (const [provider, model, key, endpoint, expectedModel] of [
  ['pollinations', 'pollinations:openai/whisper-large-v3', 'polli-test-key',
    'https://gen.pollinations.ai/v1/audio/transcriptions', 'openai/whisper-large-v3'],
  ['minimax', 'minimax:asr-1.0', 'minimax-test-key',
    'https://api.minimax.io/v1/speech_to_text', 'asr-1.0'],
]) {
  const result = await transcribeRecording({
    version, provider, model,
    ...(provider === 'pollinations' ? { pollinationsApiKey:key } : { minimaxApiKey:key }),
    request:async (url, options) => {
      if (url === 'https://audio.example/poveste.mp3')
        return new Response(new Uint8Array([7, 8, 9]), { headers:{ 'content-type':'audio/mpeg' } });
      assert.equal(url, endpoint);
      assert.equal(options.headers.authorization, `Bearer ${key}`);
      assert.ok(options.body instanceof FormData);
      assert.equal(options.body.get('model'), expectedModel);
      assert.equal(options.body.get('file').name, 'recording.mp3');
      return Response.json({ text:`Transcriere ${provider}.` });
    },
  });
  assert.deepEqual(result, { transcript:`Transcriere ${provider}.` });
}
calls = [];
assert.deepEqual(await transcribeRecording({
  version:{ ...version, links:[{ type:'youtube', id:'video-id' }] },
  accountId, apiToken, request,
}), { error:'transcription_source_unavailable' });
assert.equal(calls.length, 0, 'YouTube audio must not be fetched or extracted');

calls = [];
assert.deepEqual(await transcribeRecording({
  version:{ ...version, links:[{ type:'audio', url:'https://audio.example/poveste.mp3' }] },
  accountId, apiToken,
  request:async url => url === 'https://audio.example/poveste.mp3'
    ? new Response('not audio', { headers:{ 'content-type':'text/html' } })
    : Response.json({}),
}), { error:'transcription_source_unavailable' });

const clipped = await transcribeRecording({
  version:{ ...version, links:[{ type:'archive', id:'disc', file:'poveste.mp3', start:10, end:20 }] },
  accountId, apiToken, spawnProcess:fakeFfmpeg(10, args => {
    assert.deepEqual(args.slice(7, 11), ['-ss', '10', '-t', '10']);
  }),
  request:async url => url.includes('/ai/run/')
    ? Response.json({ success:true, result:{ text:'Povestea cerută.' } })
    : new Response(new Uint8Array([1]), { headers:{ 'content-type':'audio/mpeg' } }),
});
assert.deepEqual(clipped, { transcript:'Povestea cerută.' });

function fakeFfmpeg(seconds, verifyArgs = () => {}, exitCode = 0) {
  return (command, args) => {
    assert.equal(command, 'ffmpeg');
    assert.deepEqual(args.slice(0, 7), ['-v', 'error', '-nostdin', '-protocol_whitelist', 'pipe', '-i', 'pipe:0']);
    verifyArgs(args);
    const process = new EventEmitter();
    process.stdin = new Writable({ write(chunk, encoding, callback) { callback(); } });
    process.stdout = Readable.from((async function* () {
      for (let remaining = seconds * 32000; remaining > 0;) {
        const size = Math.min(960000, remaining);
        remaining -= size;
        yield Buffer.alloc(size);
      }
    })());
    let inputDone = false, outputDone = false, closed = false;
    const close = () => {
      if (inputDone && outputDone && !closed) { closed = true; process.emit('close', exitCode); }
    };
    process.stdin.on('finish', () => { inputDone = true; close(); });
    process.stdout.on('end', () => { outputDone = true; close(); });
    process.kill = () => {
      process.stdin.destroy();
      process.stdout.destroy();
      if (!closed) { closed = true; process.emit('close', 1); }
    };
    return process;
  };
}

let segmentCount = 0;
const longResult = await transcribeRecording({
  version:{ ...version, duration:1771 }, provider:'minimax', model:'minimax:asr-1.0',
  minimaxApiKey:'minimax-test-key', spawnProcess:fakeFfmpeg(1771),
  request:async (url, options) => {
    if (url === version.links[0].url)
      return new Response(new Uint8Array([1, 2, 3]), { headers:{ 'content-type':'audio/mpeg' } });
    segmentCount++;
    const file = options.body.get('file');
    assert.equal(file.name, 'recording.wav');
    assert.ok(file.size <= 960044);
    assert.equal(Buffer.from(await file.arrayBuffer()).toString('ascii', 0, 4), 'RIFF');
    return Response.json({ text:`segment${segmentCount}` });
  },
});
assert.equal(segmentCount, 60);
assert.equal(longResult.transcript, Array.from({ length:60 }, (_, i) => `segment${i + 1}`).join(' '));

let clippedCalls = 0;
const longClip = await transcribeRecording({
  version:{ ...version, duration:1771, links:[{ ...version.links[0], start:45, end:80 }] },
  accountId, apiToken,
  spawnProcess:fakeFfmpeg(35, args => {
    assert.deepEqual(args.slice(7, 11), ['-ss', '45', '-t', '35']);
  }),
  request:async url => url === version.links[0].url
    ? new Response(new Uint8Array([1]), { headers:{ 'content-type':'audio/mpeg' } })
    : Response.json({ success:true, result:{ text:`clip${++clippedCalls}` } }),
});
assert.deepEqual(longClip, { transcript:'clip1 clip2' });

let attempts = 0;
assert.deepEqual(await transcribeRecording({
  version:{ ...version, duration:1771 }, accountId, apiToken, spawnProcess:fakeFfmpeg(90),
  request:async url => url === version.links[0].url
    ? new Response(new Uint8Array([1]), { headers:{ 'content-type':'audio/mpeg' } })
    : (++attempts === 2 ? new Response(null, { status:429 })
      : Response.json({ success:true, result:{ text:'prima parte' } })),
}), { error:'transcription_rate_limit' });
assert.equal(attempts, 2);

const alternate = 'https://other.example/audio.mp3';
let fetchedSources = [], paidCalls = 0, processes = 0;
const fallback = await transcribeRecording({
  version:{ ...version, duration:1771, links:[...version.links, { type:'audio', url:alternate }] },
  accountId, apiToken,
  spawnProcess:(...args) => fakeFfmpeg(++processes === 1 ? 0 : 1)(...args),
  request:async url => {
    if (!url.includes('/ai/run/')) {
      fetchedSources.push(url);
      return new Response(new Uint8Array([1]), { headers:{ 'content-type':'audio/mpeg' } });
    }
    paidCalls++;
    return Response.json({ success:true, result:{ text:'sursa secundară' } });
  },
});
assert.deepEqual(fallback, { transcript:'sursa secundară' });
assert.deepEqual(fetchedSources, [version.links[0].url, alternate]);
assert.equal(paidCalls, 1);

fetchedSources = []; paidCalls = 0;
assert.deepEqual(await transcribeRecording({
  version:{ ...version, duration:1771, links:[...version.links, { type:'audio', url:alternate }] },
  accountId, apiToken, spawnProcess:fakeFfmpeg(31, () => {}, 1),
  request:async url => {
    if (!url.includes('/ai/run/')) {
      fetchedSources.push(url);
      return new Response(new Uint8Array([1]), { headers:{ 'content-type':'audio/mpeg' } });
    }
    paidCalls++;
    return Response.json({ success:true, result:{ text:'parțial' } });
  },
}), { error:'transcription_source_unavailable' });
assert.deepEqual(fetchedSources, [version.links[0].url], 'never retry another source after a paid request');
assert.equal(paidCalls, 1);

// Check the source timeout is released before provider backpressure, while
// the complete segmented job retains its separate three-hour bound.
const originalSetTimeout = globalThis.setTimeout, originalClearTimeout = globalThis.clearTimeout;
const scheduled = [];
try {
  globalThis.setTimeout = (fn, ms) => {
    const timer = { fn, ms, cleared:false, unref() {} };
    scheduled.push(timer);
    return timer;
  };
  globalThis.clearTimeout = timer => { if (timer) timer.cleared = true; };
  let sourceSignal;
  const timed = await transcribeRecording({
    version:{ ...version, duration:1771 }, accountId, apiToken, spawnProcess:fakeFfmpeg(1),
    request:async (url, options) => {
      if (!url.includes('/ai/run/')) {
        sourceSignal = options.signal;
        return new Response(new Uint8Array([1]), { headers:{ 'content-type':'audio/mpeg' } });
      }
      const sourceTimer = scheduled.find(timer => timer.ms === 120000);
      const jobTimer = scheduled.find(timer => timer.ms === 3 * 60 * 60 * 1000);
      assert.ok(sourceTimer?.cleared);
      assert.ok(jobTimer && !jobTimer.cleared);
      assert.equal(sourceSignal.aborted, false);
      return Response.json({ success:true, result:{ text:'test' } });
    },
  });
  assert.deepEqual(timed, { transcript:'test' });
  assert.ok(scheduled.every(timer => timer.cleared));
} finally {
  globalThis.setTimeout = originalSetTimeout;
  globalThis.clearTimeout = originalClearTimeout;
}

let largeCalls = 0;
assert.deepEqual(await transcribeRecording({
  version, accountId, apiToken, spawnProcess:fakeFfmpeg(1),
  request:async url => url === version.links[0].url
    ? new Response(new Uint8Array([1]), { headers:{ 'content-type':'audio/mpeg', 'content-length':String(26 * 1024 * 1024) } })
    : (largeCalls++, Response.json({ success:true, result:{ text:'fișier mare' } })),
}), { transcript:'fișier mare' });
assert.equal(largeCalls, 1);

let sourceRequests = 0;
assert.deepEqual(await transcribeRecording({
  version, accountId, apiToken, spawnProcess:fakeFfmpeg(1),
  request:async url => {
    if (url !== version.links[0].url) return Response.json({ success:true, result:{ text:'reîncercat' } });
    sourceRequests++;
    return new Response(sourceRequests === 1 ? new Uint8Array(25 * 1024 * 1024 + 1) : new Uint8Array([1]),
      { headers:{ 'content-type':'audio/mpeg' } });
  },
}), { transcript:'reîncercat' });
assert.equal(sourceRequests, 2);

let redirects = [];
assert.deepEqual(await transcribeRecording({
  version, accountId, apiToken,
  request:async url => {
    redirects.push(url);
    return new Response(null, { status:302, headers:{ location:'http://127.0.0.1/private' } });
  },
}), { error:'transcription_source_unavailable' });
assert.deepEqual(redirects, [version.links[0].url]);

assert.deepEqual(await transcribeRecording({
  version:{ ...version, duration:1771, links:[{ ...version.links[0], start:5, end:8000 }] },
  accountId, apiToken, spawnProcess:() => { throw new Error('must not start ffmpeg'); },
  request:async () => new Response(new Uint8Array([1]), { headers:{ 'content-type':'audio/mpeg' } }),
}), { error:'transcription_audio_too_long' });

assert.deepEqual(await transcribeRecording({
  version:{ ...version, duration:1771 }, accountId, apiToken,
  spawnProcess:(command, args, options) => spawn('missing-ffmpeg-for-test', args, options),
  request:async () => new Response(new Uint8Array([1]), { headers:{ 'content-type':'audio/mpeg' } }),
}), { error:'transcription_source_unavailable' });

// Optional real decoder integration; provider and source remain local mocks.
if (process.env.POVESTECA_TEST_FFMPEG) {
  const wav = Buffer.alloc(44 + 2 * 32000);
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  const realResult = await transcribeRecording({
    version:{ ...version, duration:2, links:[{ ...version.links[0], start:0.5, end:1.5 }] },
    provider:'minimax', model:'minimax:asr-1.0', minimaxApiKey:'test',
    spawnProcess:(command, args, options) => spawn(process.env.POVESTECA_TEST_FFMPEG, args, options),
    request:async (url, options) => {
      if (url === version.links[0].url) return new Response(wav, { headers:{ 'content-type':'audio/wav' } });
      assert.equal(options.body.get('file').size, 32044);
      return Response.json({ text:'decodat' });
    },
  });
  assert.deepEqual(realResult, { transcript:'decodat' });
}

console.log('story transcription: small files, segmented long files, clipping and failures passed');
