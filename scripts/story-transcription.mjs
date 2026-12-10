export const TRANSCRIPTION_MODEL = '@cf/openai/whisper-large-v3-turbo';
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const clean = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;

function audioSources(version) {
  const sources = [];
  for (const link of version?.links || []) {
    if (link.type === 'audio' && typeof link.url === 'string') {
      try {
        const url = new URL(link.url);
        if (url.protocol === 'https:') sources.push({ url:url.toString(), referer:true, start:link.start, end:link.end });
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
      await response.body.cancel();
      return { error:'transcription_audio_too_large' };
    }
    chunks.push(Buffer.from(chunk));
  }
  return total ? { audio:Buffer.concat(chunks, total) } : { error:'transcription_source_unavailable' };
}

function clipTranscript(result, source) {
  if (!Number.isFinite(source.start) && !Number.isFinite(source.end)) return result.text;
  const start = Number.isFinite(source.start) ? source.start : 0;
  const end = Number.isFinite(source.end) ? source.end : Infinity;
  if (Array.isArray(result.segments)) {
    return result.segments.filter(segment => Number.isFinite(segment.start) && segment.start < end
        && (!Number.isFinite(segment.end) || segment.end > start))
      .map(segment => segment.text).filter(text => typeof text === 'string').join(' ').trim();
  }
  if (typeof result.vtt === 'string') {
    const time = value => {
      const parts = value.replace(',', '.').split(':').map(Number);
      return parts.reduce((total, part) => total * 60 + part, 0);
    };
    return result.vtt.split(/\r?\n\r?\n/).flatMap(block => {
      const lines = block.split(/\r?\n/);
      const timing = lines.find(line => line.includes('-->'));
      if (!timing) return [];
      const [from, to] = timing.split('-->').map(value => value.trim());
      if (time(from) >= end || time(to) <= start) return [];
      return [lines.slice(lines.indexOf(timing) + 1).join(' ').trim()];
    }).filter(Boolean).join(' ').trim();
  }
  return '';
}

export async function transcribeRecording({ version, accountId, apiToken, request = fetch }) {
  const sources = audioSources(version);
  if (!sources.length) return { error:'transcription_source_unavailable' };
  if (!apiToken || !/^[a-f0-9]{32}$/i.test(accountId || '')) return { error:'transcription_not_configured' };
  try {
    let audio, usedSource, sourceError;
    for (const source of sources) {
      try {
        const audioResponse = await request(source.url, {
          headers:{
            accept:'audio/*, video/mp4, application/octet-stream;q=0.9',
            ...(source.referer ? { referer:'https://povesteca.top/' } : {}),
          },
          signal:AbortSignal.timeout(120000),
        });
        if (!audioResponse.ok) continue;
        if (audioResponse.url && new URL(audioResponse.url).protocol !== 'https:') continue;
        const result = await readAudio(audioResponse);
        audio = result.audio;
        sourceError = result.error;
        if (audio) { usedSource = source; break; }
      } catch {}
    }
    if (!audio) return { error:sourceError || 'transcription_source_unavailable' };

    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${TRANSCRIPTION_MODEL}`;
    const response = await request(endpoint, {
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
    const transcript = data?.result && usedSource ? clipTranscript(data.result, usedSource) : data?.result?.text;
    if (!data.success || !clean(transcript, 100000)) return { error:'transcription_invalid_response' };
    return { transcript:transcript.trim() };
  } catch (error) {
    console.error('Story transcription failed:', error.name);
    return { error:'transcription_provider_unavailable' };
  }
}
