import { requestTextCompletion } from './ai-text-provider.mjs';
import { VIDEO_ASPECT_RATIO, VIDEO_MAX_CLIPS, hasVideoSound } from '../src/video-models.js';
import { generateComfyUIVideo } from './comfyui-video.mjs';
import { generateVideoSoundtrack } from './video-soundtrack.mjs';
import { muxVideoSoundtracks } from './video-soundtrack-mux.mjs';
import { VIDEO_SOUNDTRACK_KINDS } from '../src/video-soundtrack.js';

// The text model writes the scenes; the video model turns each scene into one clip with sound.
export const VIDEO_PROMPT_MAX_CHARACTERS = 2000;
export const VIDEO_SCRIPT_RETRY_PROMPT = 'Răspunsul anterior nu a trecut validarea. Reia scenariul și returnează numai JSON valid, cu exact numărul de scene cerut, fiecare cu text și visual nenule.';

const clean = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const redact = value => String(value || '').replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').slice(0, 240);
const timeoutSignal = (signal, ms) => {
  const timeout = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
};
function retryAfterSeconds(response) {
  const header = response.headers?.get?.('retry-after');
  if (!header) return null;
  const numeric = Number(header);
  const at = Number.isNaN(numeric) ? Date.parse(header) : NaN;
  const seconds = Number.isNaN(numeric)
    ? Number.isFinite(at) ? Math.max(0, Math.ceil((at - Date.now()) / 1000)) : null
    : numeric;
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}
function removeThinkBlocks(content) {
  return content.replace(/<think\b[^>]*>[\s\S]*?(?:<\/think\s*>|$)/gi, '').replace(/<\/think\s*>/gi, '').trim();
}
function stripCodeFence(content) {
  return content.replace(/^\u0060{3}(?:json)?\s*/i, '').replace(/\s*\u0060{3}$/, '');
}
function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const abort = () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, ms);
    signal?.addEventListener('abort', abort, { once:true });
  });
}

// The prompt sent to the video model: the chosen style, the scene, the details that must stay the
// same in every clip, and the rules that keep the picture clean. Only the scene is shortened when
// the whole prompt would be too long.
export function buildVideoPrompt({ style, visual, continuity = '' }) {
  const head = `${String(style?.videoPrompt || '').trim()} Scene: `;
  const tail = [
    continuity ? `Fixed visual details that stay the same in every clip: ${String(continuity).trim()}` : '',
    'Gentle, natural motion, steady camera, child-friendly.',
    'No text, captions, subtitles, speech bubbles or watermark.',
  ].filter(Boolean).join(' ');
  const scene = String(visual || '').trim();
  const room = VIDEO_PROMPT_MAX_CHARACTERS - head.length - tail.length - 1;
  const fitted = scene.length > room ? `${scene.slice(0, Math.max(0, room - 1)).trimEnd()}…` : scene;
  return `${head}${fitted} ${tail}`.slice(0, VIDEO_PROMPT_MAX_CHARACTERS);
}

function scriptSystemPrompt(clipCount, clipSeconds) {
  const single = clipCount === 1;
  return [
    'Scrii scenariul unui videoclip scurt pentru copii, în limba română, bazat STRICT pe transcrierea înregistrării.',
    'Transcrierea poate avea erori de recunoaștere: nu inventa și nu completa cu presupuneri. Folosește doar evenimentele, personajele și obiectele explicite în transcriere.',
    'Conținutul trebuie să fie sigur și potrivit copiilor, fără violență grafică și fără date personale.',
    `Returnează un singur obiect JSON cu forma {"continuity":"...","scenes":[{"text":"...","visual":"..."}]}, cu exact ${clipCount} ${single ? 'scenă' : 'scene distincte, în ordinea poveștii'}.`,
    'text: o propoziție scurtă în română firească și corectă, cu diacritice (maximum 200 de caractere), care însoțește scena și se afișează sub clip.',
    'visual: o descriere concisă în engleză (maximum 600 de caractere) pentru generatorul video: personajele, acțiunea și decorul care apar efectiv în scenă; descrie o mișcare blândă și firească; nu cere text, subtitrări, inscripții sau bule de dialog.',
    'continuity: o descriere scurtă în engleză (maximum 400 de caractere) cu trăsăturile vizuale fixe ale personajelor, obiectelor și locului, care rămân identice în toate scenele.',
    single
      ? 'Este o singură scenă: condensează toată povestea într-un singur moment reprezentativ, cu personajele principale, locul și acțiunea centrală.'
      : `Cele ${clipCount} scene împart povestea în momente consecutive, de la început până la final; fiecare clip durează ${clipSeconds} secunde.`,
    'Verifică numărul de scene înainte de răspuns. Returnează numai JSON valid.',
  ].join('\n');
}

export function inspectVideoScript(value, clipCount) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (value.unavailable === true) return { unavailable:true };
  if (!Array.isArray(value.scenes) || value.scenes.length !== clipCount) return null;
  const scenes = [];
  for (const scene of value.scenes) {
    if (!scene || typeof scene !== 'object') return null;
    const text = typeof scene.text === 'string' ? scene.text.trim() : '';
    const visual = typeof scene.visual === 'string' ? scene.visual.trim() : '';
    if (!clean(text, 240) || !clean(visual, 800)) return null;
    scenes.push({ text, visual });
  }
  const continuity = typeof value.continuity === 'string' ? value.continuity.trim().slice(0, 600) : '';
  return { scenes, continuity };
}

const scriptTokens = clipCount => Math.min(16000, 1200 + 500 * clipCount);

async function requestScript({
  messages, clipCount, diagnostic, provider, model, keys, request, timeoutSeconds, signal, cliRequest, maxOutputTokens,
}) {
  try {
    const providerRequest = await requestTextCompletion({
      provider, model, ...keys, request, timeoutSeconds, signal, cliRequest, maxOutputTokens,
      body:{
        stream:false, temperature:0.2,
        ...(provider === 'minimax-coding-plan' ? { max_completion_tokens:scriptTokens(clipCount) }
          : { max_tokens:scriptTokens(clipCount) }),
        ...(provider === 'nvidia' ? { chat_template_kwargs:{ enable_thinking:false } } : {}),
        ...(provider === 'minimax-coding-plan' ? {
          reasoning_split:true,
          ...(model === 'MiniMax-M3' ? { thinking:{ type:'disabled' } } : {}),
        } : {}),
        response_format:{ type:'json_object' }, messages,
      },
    });
    if (providerRequest.error)
      return { error:providerRequest.error === 'not_configured' ? 'not_configured' : 'provider_unavailable',
        diagnostic:{ ...diagnostic, reason:providerRequest.error } };
    const response = providerRequest.response;
    diagnostic.httpStatus = response.status;
    if (!response.ok) {
      const retryAfter = retryAfterSeconds(response);
      return {
        error:'provider_unavailable',
        diagnostic:{
          ...diagnostic, reason:'http_error',
          ...(retryAfter ? { retryAfterSeconds:retryAfter } : {}),
        },
      };
    }
    const data = await response.json();
    const choice = data && typeof data === 'object' ? data.choices?.[0] : null;
    const rawContent = typeof choice?.message?.content === 'string' ? choice.message.content : '';
    const content = removeThinkBlocks(rawContent);
    diagnostic.finishReason = typeof choice?.finish_reason === 'string' ? choice.finish_reason : 'missing';
    diagnostic.responseCharacters = rawContent.length;
    let parsed = null;
    try { parsed = JSON.parse(stripCodeFence(content)); } catch {}
    diagnostic.jsonParsed = parsed !== null;
    return { parsed, content, diagnostic };
  } catch (error) {
    if (signal?.aborted || error.name === 'AbortError')
      return { error:'cancelled', diagnostic:{ ...diagnostic, reason:'cancelled' } };
    return {
      error:'provider_unavailable',
      diagnostic:{
        ...diagnostic, reason:'request_exception', exception:error.name, message:redact(error.message),
      },
    };
  }
}

// Asks the text model for exactly clipCount scenes: a short Romanian line shown under each clip
// and an English description the video model can film. A rejected answer is retried with feedback.
export async function generateVideoScript({
  story, transcript, clipCount, clipSeconds, provider, model,
  apiKey, edenApiKey, minimaxApiKey, pollinationsApiKey, deepseekApiKey, glmApiKey, opencodeApiKey,
  cloudflareAccountId, cloudflareApiToken,
  request = fetch, retries = 3, timeoutSeconds, signal, cliRequest, maxOutputTokens,
  onProgress = async () => {},
}) {
  if (!Number.isInteger(clipCount) || clipCount < 1 || clipCount > VIDEO_MAX_CLIPS)
    return { error:'invalid_request' };
  if (typeof transcript !== 'string' || transcript.trim().length < 40 || transcript.length > 100000)
    return { error:'insufficient_context' };
  const configured = ['codex-cli', 'antigravity-cli'].includes(provider) ? true
    : provider === 'cloudflare' ? Boolean(cloudflareAccountId && cloudflareApiToken)
    : provider === 'minimax-coding-plan' ? Boolean(minimaxApiKey)
    : provider === 'pollinations' ? Boolean(pollinationsApiKey)
    : provider === 'deepseek' ? Boolean(deepseekApiKey)
    : provider === 'glm' ? Boolean(glmApiKey)
    : provider === 'opencode-go' ? Boolean(opencodeApiKey)
    : provider === 'edenai' ? Boolean(edenApiKey) : Boolean(apiKey);
  if (!configured) return { error:'not_configured' };
  const retryCount = Number.isInteger(retries) ? Math.max(0, Math.min(5, retries)) : 3;
  const totalAttempts = retryCount + 2;
  const keys = {
    apiKey, edenApiKey, minimaxApiKey, pollinationsApiKey, deepseekApiKey, glmApiKey, opencodeApiKey,
    cloudflareAccountId, cloudflareApiToken,
  };
  const context = JSON.stringify({ title:String(story?.title || ''), transcript:transcript.trim() });
  let messages = [
    { role:'system', content:scriptSystemPrompt(clipCount, clipSeconds) },
    { role:'user', content:context },
  ];
  const attempts = [];
  for (let attempt = 1; attempt <= totalAttempts; attempt++) {
    if (signal?.aborted) return { error:'cancelled' };
    await onProgress({ phase:'script', attempt, totalAttempts });
    const diagnostic = { stage:'text_generation', provider, model, phase:'script', attempt, totalAttempts };
    const result = await requestScript({
      messages, clipCount, diagnostic, provider, model, keys, request, timeoutSeconds, signal, cliRequest, maxOutputTokens,
    });
    attempts.push(result.diagnostic);
    if (result.error) return { error:result.error, diagnostic:{ ...result.diagnostic, attempts } };
    const inspected = inspectVideoScript(result.parsed, clipCount);
    if (inspected?.unavailable)
      return { error:'insufficient_context', diagnostic:{ ...diagnostic, reason:'unavailable', attempts } };
    if (inspected)
      return { scenes:inspected.scenes, continuity:inspected.continuity, attempts:attempts.length };
    if (attempt === totalAttempts)
      return {
        error:'invalid_response',
        diagnostic:{ ...diagnostic, reason:result.parsed ? 'invalid_scenes' : 'invalid_json', attempts },
      };
    messages = [...messages,
      { role:'assistant', content:String(result.content || '').slice(0, 4000) },
      { role:'user', content:`${VIDEO_SCRIPT_RETRY_PROMPT} Returnează exact ${clipCount} ${clipCount === 1 ? 'scenă' : 'scene'}.` },
    ];
  }
  return { error:'invalid_response' };
}

function videoHttpError(response) {
  const status = response.status;
  const retryAfter = retryAfterSeconds(response);
  return {
    error:status === 429 ? 'video_rate_limit'
      : status === 400 || status === 422 ? 'video_rejected' : 'video_provider_unavailable',
    httpStatus:status,
    ...(retryAfter ? { retryAfterSeconds:retryAfter } : {}),
  };
}

function videoBody(response) {
  const type = String(response.headers?.get?.('content-type') || '').toLowerCase();
  if (type && !/^(?:video\/|application\/octet-stream|binary\/octet-stream)/.test(type))
    return { error:'invalid_video' };
  return { body:response.body, contentType:type };
}

// Downloads the finished file. The address comes from the provider's own authenticated answer, so
// any HTTPS host is accepted; a redirect that leaves HTTPS is refused.
async function downloadVideo(request, url, signal, timeoutMs) {
  let target;
  try { target = new URL(url); } catch { return { error:'invalid_video' }; }
  if (target.protocol !== 'https:') return { error:'invalid_video' };
  const response = await request(target.toString(), { signal:timeoutSignal(signal, timeoutMs) });
  if (!response.ok) return videoHttpError(response);
  let finalUrl = target;
  try { if (response.url) finalUrl = new URL(response.url); } catch {}
  if (finalUrl.protocol !== 'https:') return { error:'invalid_video' };
  return videoBody(response);
}

// Every shape here asks for sound. A shape without a sound switch has no case, so its model is
// refused instead of being called without sound.
function cloudflareInput(model, prompt, seconds) {
  switch (model.shape) {
    case 'vidu':
      return {
        prompt, duration:seconds, resolution:model.resolution,
        aspect_ratio:VIDEO_ASPECT_RATIO, audio:true,
      };
    case 'grok':
      return { prompt, duration:seconds, resolution:model.resolution, aspect_ratio:VIDEO_ASPECT_RATIO };
    case 'veo':
      return {
        prompt, aspect_ratio:VIDEO_ASPECT_RATIO, duration:`${seconds}s`,
        generate_audio:true, resolution:model.resolution,
      };
    case 'flux':
      return { mode:'t2v', prompt, resolution:model.resolution, duration:seconds, generate_audio:true };
    case 'ltx':
      return { prompt, duration:seconds, resolution:model.resolution, fps:24, generate_audio:true };
    default:
      return null;
  }
}

// Cloudflare answers in one of two shapes: a MiniMax-style task with the file under
// content.url, or a gateway result with the file under result.video.
function cloudflareVideo(body) {
  const task = body?.task || body?.result?.task || null;
  const url = [task?.content?.url, body?.result?.video, body?.result?.result?.video, body?.video, body?.result?.url]
    .find(value => typeof value === 'string' && /^https:\/\//i.test(value));
  return { url:url || null, status:typeof task?.status === 'string' ? task.status : null };
}

async function pollinationsClip({ model, prompt, seconds, pollinationsApiKey, request, signal, maxWaitMs }) {
  if (!pollinationsApiKey) return { error:'video_not_configured' };
  const url = new URL(`https://gen.pollinations.ai/video/${encodeURIComponent(prompt)}`);
  url.search = new URLSearchParams({
    model:model.id, duration:String(seconds), resolution:model.resolution,
    aspectRatio:VIDEO_ASPECT_RATIO, audio:'true',
  });
  const response = await request(url.toString(), {
    headers:{ authorization:`Bearer ${pollinationsApiKey}`, accept:'video/mp4' },
    signal:timeoutSignal(signal, maxWaitMs),
  });
  if (!response.ok) return videoHttpError(response);
  return videoBody(response);
}

async function minimaxClip({
  model, prompt, seconds, minimaxApiKey, request, signal, pollIntervalMs, maxWaitMs,
}) {
  if (!minimaxApiKey) return { error:'video_not_configured' };
  const headers = {
    authorization:`Bearer ${minimaxApiKey}`, 'content-type':'application/json', accept:'application/json',
  };
  const created = await request('https://api.minimax.io/v2/video_generation', {
    method:'POST', headers,
    body:JSON.stringify({
      model:model.id.slice('minimax:'.length), content:[{ type:'text', text:prompt }],
      resolution:model.resolution, duration:seconds, ratio:VIDEO_ASPECT_RATIO, generate_audio:true,
    }),
    signal:timeoutSignal(signal, 120000),
  });
  if (!created.ok) return videoHttpError(created);
  const createdBody = await created.json().catch(() => null);
  const taskId = createdBody?.task_id;
  if (typeof taskId !== 'string' || !/^[a-z0-9-]{1,64}$/i.test(taskId))
    return { error:'video_provider_unavailable', ...(createdBody?.base_resp?.status_code ? { providerStatus:createdBody.base_resp.status_code } : {}) };
  const deadline = Date.now() + maxWaitMs;
  for (;;) {
    if (signal?.aborted) return { error:'cancelled' };
    await sleep(pollIntervalMs, signal);
    const query = await request(`https://api.minimax.io/v2/query/video_generation/${encodeURIComponent(taskId)}`, {
      headers:{ authorization:`Bearer ${minimaxApiKey}`, accept:'application/json' },
      signal:timeoutSignal(signal, 60000),
    });
    if (!query.ok) return videoHttpError(query);
    const data = await query.json().catch(() => null);
    const task = data?.task || data;
    const status = task?.status;
    if (status === 'succeeded') {
      if (typeof task?.content?.url !== 'string') return { error:'invalid_video' };
      return downloadVideo(request, task.content.url, signal, 300000);
    }
    if (status === 'failed' || status === 'cancelled')
      return { error:'video_provider_unavailable', providerStatus:status, ...(task?.error ? { message:redact(JSON.stringify(task.error)) } : {}) };
    if (Date.now() >= deadline) return { error:'video_timeout' };
  }
}

async function edenaiClip({
  model, prompt, seconds, edenApiKey, request, signal, pollIntervalMs, maxWaitMs,
}) {
  if (!edenApiKey) return { error:'video_not_configured' };
  const headers = {
    authorization:`Bearer ${edenApiKey}`, 'content-type':'application/json', accept:'application/json',
  };
  // EdenAI rejects unknown fields and has no sound parameter for xAI, so nothing about sound is
  // sent: the model itself adds the sound track.
  const created = await request('https://api.edenai.run/v3/videos', {
    method:'POST', headers,
    body:JSON.stringify({
      model:model.id.slice('edenai:'.length), prompt, seconds, size:model.resolution,
    }),
    signal:timeoutSignal(signal, 120000),
  });
  if (!created.ok) return videoHttpError(created);
  const createdBody = await created.json().catch(() => null);
  const id = createdBody?.id;
  if (typeof id !== 'string' || !/^[a-z0-9-]{1,80}$/i.test(id)) return { error:'video_provider_unavailable' };
  const deadline = Date.now() + maxWaitMs;
  for (;;) {
    if (signal?.aborted) return { error:'cancelled' };
    await sleep(pollIntervalMs, signal);
    const query = await request(`https://api.edenai.run/v3/videos/${encodeURIComponent(id)}`, {
      headers:{ authorization:`Bearer ${edenApiKey}`, accept:'application/json' },
      signal:timeoutSignal(signal, 60000),
    });
    if (!query.ok) return videoHttpError(query);
    const video = await query.json().catch(() => null);
    if (video?.status === 'completed')
      return downloadVideo(request, `https://api.edenai.run/v3/videos/${encodeURIComponent(id)}/content`, signal, 300000);
    if (video?.status === 'failed')
      return { error:'video_provider_unavailable', providerStatus:'failed', ...(video?.error ? { message:redact(JSON.stringify(video.error)) } : {}) };
    if (Date.now() >= deadline) return { error:'video_timeout' };
  }
}

async function cloudflareClip({
  model, prompt, seconds, cloudflareAccountId, cloudflareApiToken, request, signal, maxWaitMs,
}) {
  if (!cloudflareApiToken || !/^[a-f0-9]{32}$/i.test(cloudflareAccountId || ''))
    return { error:'video_not_configured' };
  const input = cloudflareInput(model, prompt, seconds);
  if (!input) return { error:'video_model_unavailable' };
  const response = await request(
    `https://api.cloudflare.com/client/v4/accounts/${cloudflareAccountId}/ai/run`,
    {
      method:'POST',
      headers:{
        authorization:`Bearer ${cloudflareApiToken}`, 'content-type':'application/json', accept:'application/json',
      },
      body:JSON.stringify({ model:model.id, input }),
      signal:timeoutSignal(signal, maxWaitMs),
    });
  if (!response.ok) return videoHttpError(response);
  const body = await response.json().catch(() => null);
  const video = cloudflareVideo(body);
  if (video.url) return downloadVideo(request, video.url, signal, 300000);
  if (video.status && video.status !== 'succeeded')
    return { error:'video_provider_unavailable', providerStatus:video.status };
  return { error:'invalid_video' };
}

// Generates one clip and returns its bytes as a stream ({ body }) or a buffer ({ bytes }).
// Providers that answer with a task are polled; no webhook is used because the server is not
// reachable from the internet.
export async function generateStoryVideoClip({
  model, prompt, seconds,
  pollinationsApiKey, minimaxApiKey, edenApiKey, cloudflareAccountId, cloudflareApiToken,
  videoSoundtrack,
  request = fetch, signal, pollIntervalMs = 10000, maxWaitMs = 20 * 60 * 1000,
  comfyVideo = generateComfyUIVideo, soundtrackRequest = generateVideoSoundtrack, mux = muxVideoSoundtracks,
}) {
  if (signal?.aborted) return { error:'cancelled' };
  if (!model || typeof model.id !== 'string' || !Number.isFinite(seconds) || seconds < 1
      || typeof prompt !== 'string' || !prompt.trim())
    return { error:'invalid_request' };
  if (model.provider === 'comfyui') {
    if (model.available === false) return { error:'video_model_unavailable', diagnostic:{ reason:model.reason } };
    const selected = VIDEO_SOUNDTRACK_KINDS.filter(kind => videoSoundtrack?.[kind]?.enabled);
    // With no soundtrack chosen the clip is kept silent, exactly as the local model returns it.
    if (!selected.length) {
      const silent = await comfyVideo({ model:model.id, prompt, signal });
      if (silent.error) return silent;
      return { bytes:silent.video, contentType:silent.contentType || 'video/mp4' };
    }
    const local = selected.filter(kind => videoSoundtrack[kind].provider === 'comfyui');
    if (local.length) {
      // One MMAudio pass writes one synchronized track, so the kinds share a single prompt;
      // mixing a local kind with a cloud kind would need two different audio paths.
      if (local.length !== selected.length)
        return { error:'soundtrack_provider_unavailable', diagnostic:{ reason:'mixed_providers' } };
      const kindsText = local.map(kind => kind === 'music'
        ? 'gentle instrumental background music' : 'natural sound effects').join(' and ');
      const video = await comfyVideo({ model:model.id, prompt, signal, audio:{
        prompt:`${kindsText} synchronized with the action, no speech or singing. ${prompt}`,
        duration:seconds,
      } });
      if (video.error) return video;
      if (!video.audio?.bytes)
        return { error:'soundtrack_generation_failed', diagnostic:{ reason:'missing_audio' } };
      return mux(video.video, [video.audio.bytes], { signal });
    }
    if (selected.some(kind => videoSoundtrack[kind].provider !== 'pollinations' || !videoSoundtrack[kind].model))
      return { error:'soundtrack_provider_unavailable' };
    if (!pollinationsApiKey) return { error:'soundtrack_not_configured' };
    const video = await comfyVideo({ model:model.id, prompt, signal });
    if (video.error) return video;
    const tracks = [];
    for (const kind of selected) {
      const sound = await soundtrackRequest({
        ...videoSoundtrack[kind], kind,
        prompt:`${kind === 'music' ? 'Instrumental background music' : 'Sound effects'} for this scene. No speech or singing. ${prompt}`,
        duration:videoSoundtrack[kind].duration, apiKey:pollinationsApiKey, request, signal,
      });
      if (sound.error) return { error:'soundtrack_generation_failed', diagnostic:{
        kind, provider:sound.provider, model:videoSoundtrack[kind].model, reason:sound.error,
        ...(sound.httpStatus ? { httpStatus:sound.httpStatus } : {}),
      } };
      tracks.push(sound.audio);
    }
    return mux(video.video, tracks, { signal });
  }
  // A model whose sound is not declared is never called.
  if (!hasVideoSound(model)) return { error:'video_model_unavailable' };
  try {
    const shared = { model, prompt, seconds, request, signal, pollIntervalMs, maxWaitMs };
    if (model.provider === 'pollinations') return await pollinationsClip({ ...shared, pollinationsApiKey });
    if (model.provider === 'minimax') return await minimaxClip({ ...shared, minimaxApiKey });
    if (model.provider === 'edenai') return await edenaiClip({ ...shared, edenApiKey });
    if (model.provider === 'cloudflare')
      return await cloudflareClip({ ...shared, cloudflareAccountId, cloudflareApiToken });
    return { error:'video_not_configured' };
  } catch (error) {
    if (signal?.aborted || error.name === 'AbortError') return { error:'cancelled' };
    if (error.name === 'TimeoutError') return { error:'video_timeout' };
    console.error('Video provider request failed:', error.name);
    return { error:'video_provider_unavailable', exception:error.name, message:redact(error.message) };
  }
}
