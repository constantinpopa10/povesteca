import assert from 'node:assert/strict';
import { clearTranscript, getTranscript, transcribeVersion, usesYouTubeCaptions } from '../src/transcription.js';

assert.equal(usesYouTubeCaptions({ links:[{ type:'youtube', id:'video-id' }] }), true);
assert.equal(usesYouTubeCaptions({ links:[{ type:'audio', url:'https://example.test/a.mp3' }] }), false);
assert.equal(usesYouTubeCaptions({ links:[{ type:'external', url:'https://example.test' }] }), false);

let calls = 0;
globalThis.fetch = async (url, options) => {
  calls++;
  assert.equal(url, '/api/transcribe');
  assert.equal(options.method, 'POST');
  assert.deepEqual(JSON.parse(options.body), { versionId:'recording-1' });
  return Response.json({ transcript:'Text transcris.' });
};

const [first, duplicate] = await Promise.all([
  transcribeVersion('recording-1'), transcribeVersion('recording-1'),
]);
assert.deepEqual(first, { transcript:'Text transcris.' });
assert.deepEqual(duplicate, first);
assert.equal(calls, 1, 'simultaneous requests share one transcription');
assert.equal(getTranscript('recording-1').text, 'Text transcris.');
assert.deepEqual(await transcribeVersion('recording-1'), first);
assert.equal(calls, 1, 'a cached transcript is reused without another request');
clearTranscript('recording-1');
assert.equal(getTranscript('recording-1'), null);

let attempts = 0;
globalThis.fetch = async () => {
  attempts++;
  return attempts === 1
    ? Response.json({ error:'transcription_audio_too_large' }, { status:413 })
    : Response.json({ transcript:'Text recuperat.' });
};
assert.deepEqual(await transcribeVersion('recording-retry'), { error:'transcription_audio_too_large' });
assert.deepEqual(await transcribeVersion('recording-retry'), { transcript:'Text recuperat.' });
assert.equal(attempts, 2, 'a failed request must not block a later retry');

console.log('client transcription: request deduplication and in-memory cleanup passed');
