import { TRANSCRIPTION_MODELS } from '../src/ai-models.js';
import { spawn } from 'node:child_process';
import { isIP } from 'node:net';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export const TRANSCRIPTION_MODEL = TRANSCRIPTION_MODELS[0].id;
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const MAX_SOURCE_BYTES = 250 * 1024 * 1024;
const MAX_SECONDS = 2 * 60 * 60;
const CHUNK_BYTES = 30 * 16000 * 2;
const MAX_SEGMENTED_JOB_MS = 3 * 60 * 60 * 1000;
let activeSegmentedJobs = 0;
const CLOUDFLARE_TRANSCRIPTION_URL = accountId =>
  `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/`;
const EDENAI_TRANSCRIPTION_URL = 'https://api.edenai.run/v3/audio/transcriptions';
const POLLINATIONS_TRANSCRIPTION_URL = 'https://gen.pollinations.ai/v1/audio/transcriptions';
const MINIMAX_TRANSCRIPTION_URL = 'https://api.minimax.io/v1/speech_to_text';
const clean = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;

function safeAudioUrl(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
    return url.protocol === 'https:' && !url.username && !url.password && !isIP(host)
      && host !== 'localhost' && !host.endsWith('.localhost') && !host.endsWith('.local');
  } catch { return false; }
}

async function fetchAudio(source, request) {
  let url = source.url;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  timer.unref();
  let handedOff = false;
  try {
    for (let redirects = 0; redirects <= 5; redirects++) {
      if (!safeAudioUrl(url)) return null;
      const response = await request(url, {
        headers:{ accept:'audio/*, video/mp4, application/octet-stream;q=0.9',
          ...(source.referer ? { referer:'https://povesteca.top/' } : {}) },
        redirect:'manual', signal:controller.signal,
      });
      if (![301, 302, 303, 307, 308].includes(response.status)) {
        handedOff = true;
        return { response, release:() => clearTimeout(timer) };
      }
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (!location) return null;
      url = new URL(location, url).toString();
    }
    return null;
  } finally {
    if (!handedOff) clearTimeout(timer);
  }
}

function audioSources(version) {
  const sources = [];
  for (const link of version?.links || []) {
    if (link.type === 'audio' && typeof link.url === 'string') {
      try {
        const url = new URL(link.url);
        if (safeAudioUrl(url)) sources.push({ url:url.toString(), referer:true, start:link.start, end:link.end });
      } catch {}
    }
    if (link.type === 'archive' && typeof link.id === 'string' && typeof link.file === 'string'
        && !link.file.split(/[\\/]/).includes('..')) {
      const file = link.file.split('/').map(encodeURIComponent).join('/');
      sources.push({ url:`https://archive.org/download/${encodeURIComponent(link.id)}/${file}`, start:link.start, end:link.end });
    }
  }
  return sources.slice(0, 3);
}

async function readAudio(response) {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_AUDIO_BYTES) {
    await response.body?.cancel();
    return { error:'transcription_audio_too_large' };
  }
  const type = (response.headers.get('content-type') || '').toLowerCase();
  if (!(type.startsWith('audio/') || type.startsWith('video/mp4') || type.startsWith('application/octet-stream'))) {
    await response.body?.cancel();
    return { error:'transcription_source_unavailable' };
  }
  const chunks = [];
  let total = 0;
  if (!response.body) return { error:'transcription_source_unavailable' };
  for await (const chunk of response.body) {
    total += chunk.byteLength;
    if (total > MAX_AUDIO_BYTES) {
      return { error:'transcription_audio_too_large' };
    }
    chunks.push(Buffer.from(chunk));
  }
  return total ? { audio:Buffer.concat(chunks, total) } : { error:'transcription_source_unavailable' };
}

async function requestTranscription({
  provider, model, audio, accountId, apiToken, edenApiKey, pollinationsApiKey, minimaxApiKey, request, wav = false,
}) {
  if (provider === 'edenai' || provider === 'pollinations' || provider === 'minimax') {
    const apiKey = provider === 'edenai' ? edenApiKey
      : provider === 'pollinations' ? pollinationsApiKey : minimaxApiKey;
    if (!apiKey) return { error:'transcription_not_configured' };
    const form = new FormData();
    const modelId = model.replace(/^(?:edenai|pollinations|minimax):/, '');
    form.append('model', modelId);
    if (provider !== 'minimax') form.append('language', 'ro');
    if (provider !== 'minimax' || modelId === 'asr-1.0') form.append('response_format', 'verbose_json');
    form.append('file', new Blob([audio], { type:wav ? 'audio/wav' : 'audio/mpeg' }), wav ? 'recording.wav' : 'recording.mp3');
    const endpoint = provider === 'edenai' ? EDENAI_TRANSCRIPTION_URL
      : provider === 'pollinations' ? POLLINATIONS_TRANSCRIPTION_URL : MINIMAX_TRANSCRIPTION_URL;
    const response = await request(endpoint, {
      method:'POST',
      headers:{ authorization:`Bearer ${apiKey}`, accept:'application/json' },
      body:form,
      signal:AbortSignal.timeout(120000),
    });
    if (!response.ok) {
      console.error(`EdenAI transcription request: HTTP ${response.status}`);
      return { error:response.status === 429 ? 'transcription_rate_limit' : 'transcription_provider_unavailable' };
    }
    const data = await response.json();
    return data;
  }
  if (!accountId || !/^[a-f0-9]{32}$/i.test(accountId || '') || !apiToken)
    return { error:'transcription_not_configured' };
  const modelPath = model.split('/').map(part => encodeURIComponent(part).replace(/^%40/i, '@')).join('/');
  const response = await request(`${CLOUDFLARE_TRANSCRIPTION_URL(accountId)}${modelPath}`, {
    method:'POST',
    headers:{ authorization:`Bearer ${apiToken}`, 'content-type':'application/json', accept:'application/json' },
    body:JSON.stringify({ audio:audio.toString('base64'), language:'ro', task:'transcribe', vad_filter:true }),
    signal:AbortSignal.timeout(120000),
  });
  if (!response.ok) {
    console.error(`Cloudflare Workers AI transcription request: HTTP ${response.status}`);
    return { error:response.status === 429 ? 'transcription_rate_limit' : 'transcription_provider_unavailable' };
  }
  const data = await response.json();
  return data?.success ? data.result : { error:'transcription_invalid_response' };
}

function wavFile(pcm) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(16000, 24);
  header.writeUInt32LE(32000, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

// ffmpeg never receives a URL: input and output are pipes, and nested protocols
// (e.g. a playlist referencing local files or a network address) are disabled.
async function transcribeSegments(response, source, options, spawnProcess) {
  let providerCalls = 0;
  if (activeSegmentedJobs >= 2) {
    await response.body?.cancel();
    return { result:{ error:'transcription_provider_unavailable' }, providerCalls };
  }
  activeSegmentedJobs++;
  try {
    const result = await runSegments(response, source, options, spawnProcess, () => { providerCalls++; });
    return { result, providerCalls };
  } catch {
    if (response.body && !response.body.locked) await response.body.cancel().catch(() => {});
    return { result:{ error:providerCalls ? 'transcription_provider_unavailable' : 'transcription_source_unavailable' },
      providerCalls };
  } finally {
    activeSegmentedJobs--;
  }
}

async function runSegments(response, source, options, spawnProcess, onProviderCall) {
  const start = Number.isFinite(source.start) ? source.start : 0;
  const end = Number.isFinite(source.end) ? source.end : null;
  if (start < 0 || (end !== null && end <= start)) {
    await response.body.cancel();
    return { error:'transcription_source_unavailable' };
  }
  if (end !== null && end - start > MAX_SECONDS) {
    await response.body.cancel();
    return { error:'transcription_audio_too_long' };
  }
  const args = ['-v', 'error', '-nostdin', '-protocol_whitelist', 'pipe', '-i', 'pipe:0',
    '-ss', String(start), ...(end === null ? [] : ['-t', String(end - start)]),
    '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', 'pipe:1'];
  const child = spawnProcess('ffmpeg', args, { stdio:['pipe', 'pipe', 'ignore'] });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, MAX_SEGMENTED_JOB_MS);
  timer.unref();
  const exit = new Promise(resolve => {
    child.once('error', () => resolve(false));
    child.once('close', code => resolve(code === 0));
  });
  let bytes = 0;
  const limit = new Transform({
    transform(chunk, encoding, callback) {
      bytes += chunk.length;
      callback(bytes > MAX_SOURCE_BYTES ? new Error('source limit') : null, chunk);
    },
  });
  const input = pipeline(Readable.fromWeb(response.body), limit, child.stdin)
    .then(() => null, error => error);
  const texts = [];
  let pending = Buffer.alloc(0), total = 0, failure, sent = false;
  const send = async pcm => {
    if (timedOut) { failure = 'transcription_source_unavailable'; return; }
    sent = true;
    onProviderCall();
    const result = await requestTranscription({ ...options, audio:wavFile(pcm), wav:true });
    if (timedOut) { failure = 'transcription_source_unavailable'; return; }
    if (result?.error) { failure = result.error; return; }
    if (typeof result?.text !== 'string') { failure = 'transcription_invalid_response'; return; }
    const text = result.text.trim();
    if (text) texts.push(text);
    if (texts.join(' ').length > 100000) failure = 'transcription_invalid_response';
  };
  try {
    for await (const chunk of child.stdout) {
      total += chunk.length;
      if (total > MAX_SECONDS * 32000) { failure = 'transcription_audio_too_long'; break; }
      pending = Buffer.concat([pending, chunk]);
      while (pending.length >= CHUNK_BYTES && !failure) {
        await send(pending.subarray(0, CHUNK_BYTES));
        pending = pending.subarray(CHUNK_BYTES);
      }
      if (failure) break;
    }
    if (!failure) {
      const [inputError, exitOk] = await Promise.all([input, exit]);
      // ffmpeg may stop reading early when -t reaches a requested clip end.
      if ((inputError && !(end !== null && inputError.code === 'EPIPE')) || !exitOk || timedOut)
        failure = 'transcription_source_unavailable';
      else if (pending.length) await send(pending);
    }
  } catch {
    failure ||= sent ? 'transcription_provider_unavailable' : 'transcription_source_unavailable';
  } finally {
    if (failure) child.kill();
    await Promise.all([input, exit]);
    clearTimeout(timer);
  }
  if (failure) return { error:failure };
  if (!total) return { error:'transcription_source_unavailable' };
  const transcript = texts.join(' ');
  return clean(transcript, 100000) ? { transcript } : { error:'transcription_invalid_response' };
}

export async function transcribeRecording({
  version, provider = 'cloudflare', model = TRANSCRIPTION_MODEL, accountId, apiToken,
  edenApiKey, pollinationsApiKey, minimaxApiKey, request = fetch, spawnProcess = spawn,
}) {
  const sources = audioSources(version);
  if (!sources.length) return { error:'transcription_source_unavailable' };
  const configured = provider === 'edenai' ? Boolean(edenApiKey)
    : provider === 'pollinations' ? Boolean(pollinationsApiKey)
      : provider === 'minimax' ? Boolean(minimaxApiKey)
        : provider === 'cloudflare' ? Boolean(apiToken && /^[a-f0-9]{32}$/i.test(accountId || '')) : false;
  if (!configured) return { error:'transcription_not_configured' };
  try {
    let audio, sourceError;
    for (const source of sources) {
      let fetched, retryFetch;
      try {
        fetched = await fetchAudio(source, request);
        const audioResponse = fetched?.response;
        if (!audioResponse?.ok) { await audioResponse?.body?.cancel(); continue; }
        if (audioResponse.url && !safeAudioUrl(audioResponse.url)) { await audioResponse.body?.cancel(); continue; }
        const type = (audioResponse.headers.get('content-type') || '').toLowerCase();
        if (!(type.startsWith('audio/') || type.startsWith('video/mp4') || type.startsWith('application/octet-stream'))) {
          await audioResponse.body?.cancel();
          continue;
        }
        const declared = Number(audioResponse.headers.get('content-length'));
        const segment = Number.isFinite(source.start) || Number.isFinite(source.end)
          || declared > MAX_AUDIO_BYTES || (Number.isFinite(version.duration) && version.duration > 500);
        if (segment) {
          if (!audioResponse.body) continue;
          // Source backpressure while a provider processes audio is not a download timeout.
          fetched.release();
          const outcome = await transcribeSegments(audioResponse, source, {
            provider, model, accountId, apiToken, edenApiKey, pollinationsApiKey, minimaxApiKey, request,
          }, spawnProcess);
          if (!outcome.providerCalls && ['transcription_source_unavailable', 'transcription_audio_too_long']
            .includes(outcome.result.error)) {
            sourceError = outcome.result.error;
            continue;
          }
          return outcome.result;
        }
        const result = await readAudio(audioResponse);
        if (result.error === 'transcription_audio_too_large') {
          // A missing or incorrect Content-Length: retry as a bounded stream.
          fetched.release();
          retryFetch = await fetchAudio(source, request);
          const retry = retryFetch?.response;
          if (!retry) continue;
          const retryType = (retry.headers.get('content-type') || '').toLowerCase();
          if (!retry.ok || (retry.url && !safeAudioUrl(retry.url))
              || !(retryType.startsWith('audio/') || retryType.startsWith('video/mp4')
                || retryType.startsWith('application/octet-stream')) || !retry.body) {
            await retry.body?.cancel();
            continue;
          }
          retryFetch.release();
          const outcome = await transcribeSegments(retry, source, {
            provider, model, accountId, apiToken, edenApiKey, pollinationsApiKey, minimaxApiKey, request,
          }, spawnProcess);
          if (!outcome.providerCalls && ['transcription_source_unavailable', 'transcription_audio_too_long']
            .includes(outcome.result.error)) {
            sourceError = outcome.result.error;
            continue;
          }
          return outcome.result;
        }
        audio = result.audio;
        sourceError = result.error;
        if (audio) break;
      } catch {
        sourceError = 'transcription_source_unavailable';
      } finally {
        fetched?.release();
        retryFetch?.release();
      }
    }
    if (!audio) return { error:sourceError || 'transcription_source_unavailable' };

    const result = await requestTranscription({
      provider, model, audio, accountId, apiToken, edenApiKey, pollinationsApiKey, minimaxApiKey, request,
    });
    if (result?.error) return result;
    const transcript = result?.text;
    if (!clean(transcript, 100000)) return { error:'transcription_invalid_response' };
    return { transcript:transcript.trim() };
  } catch (error) {
    console.error('Story transcription failed:', error.name);
    return { error:'transcription_provider_unavailable' };
  }
}
