import assert from 'node:assert/strict';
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

assert.deepEqual(await transcribeRecording({ version, accountId, apiToken, request }), {
  transcript:'Povestea transcrisă în limba română.',
});
assert.equal(calls.length, 2);
const payload = JSON.parse(calls[1].options.body);
assert.equal(payload.language, 'ro');
assert.equal(payload.task, 'transcribe');
assert.equal(payload.audio, Buffer.from([1, 2, 3]).toString('base64'));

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

assert.deepEqual(await transcribeRecording({
  version, accountId, apiToken,
  request:async () => new Response(null, {
    headers:{ 'content-type':'audio/mpeg', 'content-length':String(26 * 1024 * 1024) },
  }),
}), { error:'transcription_audio_too_large' });

const clipped = await transcribeRecording({
  version:{ ...version, links:[{ type:'archive', id:'disc', file:'poveste.mp3', start:10, end:20 }] },
  accountId, apiToken,
  request:async url => url.includes('/ai/run/')
    ? Response.json({ success:true, result:{ text:'tot discul', segments:[
      { start:1, end:5, text:'Povestea anterioară.' },
      { start:11, end:14, text:'Povestea cerută.' },
      { start:21, end:24, text:'Povestea următoare.' },
    ] } })
    : new Response(new Uint8Array([1]), { headers:{ 'content-type':'audio/mpeg' } }),
});
assert.deepEqual(clipped, { transcript:'Povestea cerută.' });

console.log('story transcription: Romanian Whisper request, source limits and failures passed');
