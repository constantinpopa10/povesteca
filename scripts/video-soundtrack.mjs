// Standalone soundtrack generation; this does not alter a video or generate narration.
// Pollinations API: https://github.com/pollinations/pollinations/blob/main/APIDOCS.md
// Models and their duration limits change: https://gen.pollinations.ai/audio/models
// The caller must select a current model appropriate for the requested kind.

export const SOUNDTRACK_PROVIDERS = Object.freeze([
  { id:'pollinations', status:'available', note:'Music and effects; choose a current audio model explicitly.' },
  { id:'edenai', status:'unverified', note:'A music or effects generation API was not verified.' },
  { id:'cloudflare', status:'unverified', note:'A music or effects generation API was not verified.' },
  { id:'openai', status:'unverified', note:'A music or effects generation API was not verified; API credentials are separate from Codex.' },
  { id:'codex-cli', status:'unverified', note:'A Codex subscription is not an audio-generation API credential.' },
]);

const INSTRUMENTAL_MODELS = new Set(['elevenlabs/music-v2', 'elevenlabs/music-v2.5']);
const MAX_AUDIO_BYTES = 50 * 1024 * 1024;

async function readAudio(response) {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_AUDIO_BYTES) return null;
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_AUDIO_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (!size) return null;
  return Buffer.concat(chunks, size);
}

// Returns { audio: Buffer, contentType, provider, model, kind, instrumentalGuaranteed }
// or { error, ... }. request is injectable for offline tests. No provider is selected by default.
// Prompting for no voices is not a guarantee. For a documented instrumental guarantee, set
// instrumental:true with one of the models supporting that flag; other models are not substituted.
export async function generateVideoSoundtrack({
  provider, model, kind, prompt, duration, instrumental = false, apiKey,
  request = fetch, signal, timeoutSeconds = 120,
} = {}) {
  if (!SOUNDTRACK_PROVIDERS.some(item => item.id === provider)) return { error:'unknown_provider' };
  if (provider !== 'pollinations') return { error:'provider_unverified', provider };
  if (!['music', 'effects'].includes(kind) || typeof model !== 'string' || !model.trim()
    || typeof prompt !== 'string' || !prompt.trim() || ['.', '..'].includes(prompt.trim())
    || typeof instrumental !== 'boolean'
    || (duration !== undefined && (typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0))
    || !Number.isFinite(timeoutSeconds) || timeoutSeconds <= 0 || timeoutSeconds > 3600
    || typeof request !== 'function')
    return { error:'invalid_request' };
  model = model.trim();
  if (instrumental && (kind !== 'music' || !INSTRUMENTAL_MODELS.has(model)))
    return { error:'instrumental_not_verified', provider, model };
  if (typeof apiKey !== 'string' || !apiKey.trim()) return { error:'not_configured', provider };
  if (signal?.aborted) return { error:'cancelled' };

  const url = new URL(`https://gen.pollinations.ai/audio/${encodeURIComponent(prompt.trim())}`);
  url.searchParams.set('model', model);
  if (duration !== undefined) url.searchParams.set('duration', String(duration));
  if (instrumental) url.searchParams.set('instrumental', 'true');
  try {
    const timeout = AbortSignal.timeout(Math.ceil(timeoutSeconds * 1000));
    const response = await request(url.toString(), {
      headers:{ Authorization:`Bearer ${apiKey.trim()}` },
      signal:signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) return { error:'provider_unavailable', provider, httpStatus:response.status };
    const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('audio/')) return { error:'invalid_audio_response', provider };
    const audio = await readAudio(response);
    if (!audio) return { error:'invalid_audio_response', provider };
    return { audio, contentType, provider, model, kind, instrumentalGuaranteed:instrumental };
  } catch (error) {
    if (signal?.aborted || error?.name === 'AbortError') return { error:'cancelled' };
    return { error:'provider_unavailable', provider, reason:error?.name === 'TimeoutError' ? 'timeout' : 'request_failed' };
  }
}
