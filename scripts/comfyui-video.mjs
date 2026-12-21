import { randomInt, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { VIDEO_MAX_CLIP_BYTES } from '../src/video-models.js';

// Native ComfyUI workflows; model filenames may be overridden with compatible weights.
export const WAN_21_T2V = 'wan-2.1-t2v-1.3b';
export const WAN_22_TI2V = 'wan-2.2-ti2v-5b';
export const COGVIDEOX_2B = 'cogvideox-2b';
export const DEFAULT_VIDEO_TIMEOUT_MS = 2 * 60 * 60 * 1000;

const MODELS = {
  [WAN_21_T2V]: {
    diffusion:'wan2.1_t2v_1.3B_fp16.safetensors',
    vae:'wan_2.1_vae.safetensors', fps:16, frames:81, shift:5,
  },
  [WAN_22_TI2V]: {
    diffusion:'wan2.2_ti2v_5B_fp16.safetensors',
    vae:'wan2.2_vae.safetensors', fps:24, frames:121, shift:8,
  },
};
// These known Wan UMT5 checkpoints can be selected automatically. Other compatible files can
// still be selected explicitly with weights.encoder; they are not guessed from a filename.
export const WAN_ENCODERS = Object.freeze([
  'umt5_xxl_fp8_e4m3fn_scaled.safetensors',
  'umt5_xxl_fp16.safetensors',
]);
const SAVE_NODE = '10';
const AUDIO_SAVE_NODE = '13';
// Local sound for a clip: MMAudio reads the decoded frames and writes one audio track.
export const MMAUDIO_MODELS = Object.freeze({
  model:'mmaudio_large_44k_v2_fp16.safetensors',
  vae:'mmaudio_vae_44k_fp16.safetensors',
  synchformer:'mmaudio_synchformer_fp16.safetensors',
  clip:'apple_DFN5B-CLIP-ViT-H-14-384_fp16.safetensors',
});
const jsonHeaders = { 'content-type':'application/json' };

function modelConfig(model, weights = {}) {
  const preset = MODELS[model];
  if (!preset) return null;
  return { ...preset, ...weights };
}

// getNodeInfo must return the node's object_info entry, not the enclosing map.
export async function inspectComfyUIVideo(model, getNodeInfo, weights) {
  if (model === COGVIDEOX_2B) {
    return { available:false, reason:'cogvideox_wrapper_unavailable' };
  }
  const config = modelConfig(model, weights);
  if (!config) return { available:false, reason:'unknown_model' };
  const required = ['UNETLoader', 'CLIPLoader', 'VAELoader', 'CLIPTextEncode',
    'ModelSamplingSD3', 'KSampler', 'VAEDecode', 'CreateVideo', 'SaveVideo',
    model === WAN_21_T2V ? 'EmptyHunyuanLatentVideo' : 'Wan22ImageToVideoLatent'];
  const entries = await Promise.all(required.map(async name => [name, await getNodeInfo(name)]));
  const info = Object.fromEntries(entries);
  const missingNodes = required.filter(name => !info[name]);
  const rawEncoders = info.CLIPLoader?.input?.required?.clip_name?.[0];
  const encoderOptions = Array.isArray(rawEncoders) ? rawEncoders.filter(value => typeof value === 'string') : [];
  const supportedEncoders = WAN_ENCODERS.filter(name => encoderOptions.includes(name));
  const requestedEncoder = weights?.encoder;
  const encoder = requestedEncoder !== undefined ? requestedEncoder : supportedEncoders[0];
  const checks = [
    ['UNETLoader', 'unet_name', config.diffusion],
    ['CLIPLoader', 'type', 'wan'],
    ['VAELoader', 'vae_name', config.vae],
  ];
  const missingOptions = checks.filter(([node, input, value]) => {
    if (!info[node]) return false;
    return !info[node]?.input?.required?.[input]?.[0]?.includes?.(value);
  }).map(([node, input, value]) => ({ node, input, value }));
  if (info.CLIPLoader && (typeof encoder !== 'string' || !encoderOptions.includes(encoder)))
    missingOptions.push({ node:'CLIPLoader', input:'clip_name',
      value:requestedEncoder ?? 'supported_wan_encoder' });
  return { available:!missingNodes.length && !missingOptions.length, missingNodes, missingOptions,
    encoder:typeof encoder === 'string' && encoderOptions.includes(encoder) ? encoder : null,
    encoderOptions, supportedEncoders };
}

export function buildComfyUIVideoWorkflow({
  model, prompt, negativePrompt = '', weights, width = 832, height = 480,
  frames, fps, steps = 20, cfg = 5, sampler = 'uni_pc', scheduler = 'simple',
  seed = randomInt(2 ** 32), filenamePrefix = `povesteca-video-${randomUUID()}`,
  audio,
}) {
  const config = modelConfig(model, weights);
  if (!config) throw new Error(model === COGVIDEOX_2B ? 'cogvideox_wrapper_unavailable' : 'unknown_model');
  frames ??= config.frames;
  fps ??= config.fps;
  if (typeof prompt !== 'string' || !prompt.trim() || typeof negativePrompt !== 'string'
    || typeof config.encoder !== 'string' || !config.encoder.trim()
    || !Number.isInteger(width) || width < 32 || width % 32
    || !Number.isInteger(height) || height < 32 || height % 32
    || !Number.isInteger(frames) || frames < 1 || (frames - 1) % 4
    || !Number.isFinite(fps) || fps < 1 || fps > 120
    || !Number.isInteger(steps) || steps < 1 || !Number.isFinite(cfg) || cfg < 0
    || !Number.isSafeInteger(seed) || seed < 0
    || typeof sampler !== 'string' || !sampler || typeof scheduler !== 'string' || !scheduler) {
    throw new Error('invalid_video_options');
  }
  if (audio !== undefined && (!audio || typeof audio.prompt !== 'string' || !audio.prompt.trim()
      || !Number.isFinite(audio.duration) || audio.duration <= 0 || audio.duration > 600
      || (audio.steps !== undefined && (!Number.isInteger(audio.steps) || audio.steps < 1))
      || (audio.cfg !== undefined && (!Number.isFinite(audio.cfg) || audio.cfg < 0)))) {
    throw new Error('invalid_audio_options');
  }
  const latent = { width, height, length:frames, batch_size:1 };
  if (model === WAN_22_TI2V) latent.vae = ['3', 0];
  return {
    '1':{ class_type:'UNETLoader', inputs:{ unet_name:config.diffusion, weight_dtype:'default' } },
    '2':{ class_type:'CLIPLoader', inputs:{ clip_name:config.encoder, type:'wan', device:'default' } },
    '3':{ class_type:'VAELoader', inputs:{ vae_name:config.vae } },
    '4':{ class_type:'CLIPTextEncode', inputs:{ clip:['2', 0], text:prompt } },
    '5':{ class_type:'CLIPTextEncode', inputs:{ clip:['2', 0], text:negativePrompt } },
    '6':{ class_type:'ModelSamplingSD3', inputs:{ model:['1', 0], shift:config.shift } },
    '7':{ class_type:model === WAN_21_T2V ? 'EmptyHunyuanLatentVideo' : 'Wan22ImageToVideoLatent', inputs:latent },
    '8':{ class_type:'KSampler', inputs:{ model:['6', 0], positive:['4', 0], negative:['5', 0],
      latent_image:['7', 0], seed, steps, cfg, sampler_name:sampler, scheduler, denoise:1 } },
    '9':{ class_type:'VAEDecode', inputs:{ samples:['8', 0], vae:['3', 0] } },
    '11':{ class_type:'CreateVideo', inputs:{ images:['9', 0], fps } },
    [SAVE_NODE]:{ class_type:'SaveVideo', inputs:{ video:['11', 0], filename_prefix:filenamePrefix, format:'mp4' } },
    ...(audio ? {
      '20':{ class_type:'MMAudioModelLoader',
        inputs:{ mmaudio_model:MMAUDIO_MODELS.model, base_precision:'fp16' } },
      '21':{ class_type:'MMAudioFeatureUtilsLoader',
        inputs:{ vae_model:MMAUDIO_MODELS.vae, synchformer_model:MMAUDIO_MODELS.synchformer,
          clip_model:MMAUDIO_MODELS.clip, mode:'44k', precision:'fp16' } },
      '22':{ class_type:'MMAudioSampler',
        inputs:{ mmaudio_model:['20', 0], feature_utils:['21', 0],
          duration:audio.duration, steps:audio.steps ?? 25, cfg:audio.cfg ?? 4.5,
          seed:audio.seed ?? seed, prompt:audio.prompt, negative_prompt:audio.negativePrompt ?? '',
          mask_away_clip:false, force_offload:true, images:['9', 0] } },
      [AUDIO_SAVE_NODE]:{ class_type:'SaveAudio',
        inputs:{ audio:['22', 0], filename_prefix:`${filenamePrefix}-audio` } },
    } : {}),
  };
}

// Uses only the atomic, job-scoped cancellation endpoint; never /interrupt or queue clear.
async function cancelJob(base, promptId) {
  try {
    const response = await fetch(`${base}/api/jobs/${encodeURIComponent(promptId)}/cancel`, {
      method:'POST', signal:AbortSignal.timeout(10_000),
    });
    if (!response.ok) return 'unconfirmed';
    const body = await response.json();
    return body.cancelled === true ? 'dispatched' : 'not_found_or_finished';
  } catch {
    return 'unconfirmed';
  }
}

export async function generateComfyUIVideo({
  comfyUrl = process.env.COMFYUI_URL || 'http://127.0.0.1:8188',
  timeoutMs = DEFAULT_VIDEO_TIMEOUT_MS, signal, ...options
}) {
  if (signal?.aborted) return { error:'cancelled' };
  if (options.model === COGVIDEOX_2B) {
    return { error:'comfyui_unavailable', diagnostic:{ reason:'cogvideox_wrapper_unavailable' } };
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 0x7fffffff) {
    return { error:'comfyui_error', diagnostic:{ reason:'invalid_timeout' } };
  }
  const base = comfyUrl.replace(/\/+$/, '');
  const timeout = AbortSignal.timeout(Math.ceil(timeoutMs));
  const jobSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const promptId = randomUUID();
  let submitted = false;
  let submissionStarted = false;
  const request = async (path, init = {}, requestSignal = jobSignal) => {
    const response = await fetch(`${base}${path}`, { ...init, signal:requestSignal });
    if (!response.ok) {
      await response.body?.cancel();
      throw Object.assign(new Error('http_error'), { httpStatus:response.status });
    }
    return response;
  };
  const downloadOutput = async file => {
    const query = new URLSearchParams({ filename:file.filename, subfolder:file.subfolder ?? '',
      type:file.type ?? 'output' });
    const response = await request(`/view?${query}`);
    const declared = Number(response.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > VIDEO_MAX_CLIP_BYTES) {
      await response.body?.cancel();
      return { error:'video_too_large' };
    }
    if (!response.body) return { error:'invalid_video' };
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > VIDEO_MAX_CLIP_BYTES) {
          await reader.cancel();
          return { error:'video_too_large' };
        }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    return { bytes:Buffer.concat(chunks, size), contentType:response.headers.get('content-type') };
  };
  try {
    const capability = await inspectComfyUIVideo(options.model, async node => {
      const body = await (await request(`/object_info/${encodeURIComponent(node)}`)).json();
      return body?.[node];
    }, options.weights);
    if (!capability.available) return { error:'comfyui_unavailable', diagnostic:capability };
    if (options.audio) {
      const info = await (await request('/object_info/MMAudioSampler')).json();
      if (!info?.MMAudioSampler) return { error:'comfyui_unavailable', diagnostic:{ reason:'mmaudio_unavailable' } };
    }
    let workflow;
    try { workflow = buildComfyUIVideoWorkflow({
      ...options, weights:{ ...options.weights, encoder:capability.encoder },
    }); } catch (error) { return { error:'comfyui_error', diagnostic:{ reason:error.message } }; }
    if (jobSignal.aborted) throw jobSignal.reason;

    // Let an in-flight submission finish even if the caller cancels; otherwise the
    // server could enqueue it after our cancellation request. The deadline bounds it.
    submissionStarted = true;
    const queued = await (await request('/prompt', {
      method:'POST', headers:jsonHeaders,
      body:JSON.stringify({ prompt:workflow, prompt_id:promptId, client_id:randomUUID() }),
    }, timeout)).json();
    submitted = true;
    if (queued?.prompt_id !== promptId) {
      return { error:'comfyui_error', diagnostic:{ reason:'unexpected_prompt_id', promptId } };
    }
    if (jobSignal.aborted) throw jobSignal.reason;
    while (true) {
      const history = await (await request(`/history/${encodeURIComponent(promptId)}`)).json();
      const entry = history?.[promptId];
      const failure = entry?.status?.messages?.find(([event]) => event === 'execution_error' || event === 'execution_interrupted');
      if (entry?.status?.status_str === 'error' || failure) {
        return { error:'comfyui_error', diagnostic:{ reason:failure?.[0] || 'workflow_failed',
          nodeType:failure?.[1]?.node_type, exceptionType:failure?.[1]?.exception_type } };
      }
      if (entry?.status?.completed === true) {
        const video = entry.outputs?.[SAVE_NODE]?.images?.[0];
        if (!video?.filename) return { error:'comfyui_error', diagnostic:{ reason:'missing_video' } };
        const savedVideo = await downloadOutput(video);
        if (savedVideo.error) return savedVideo;
        if (!options.audio) return { video:savedVideo.bytes, contentType:savedVideo.contentType, promptId };
        const sound = entry.outputs?.[AUDIO_SAVE_NODE]?.audio?.[0];
        if (!sound?.filename) return { error:'comfyui_error', diagnostic:{ reason:'missing_audio' } };
        const savedAudio = await downloadOutput(sound);
        if (savedAudio.error) return savedAudio;
        return { video:savedVideo.bytes, audio:{ bytes:savedAudio.bytes, contentType:savedAudio.contentType },
          contentType:savedVideo.contentType, promptId };
      }
      await delay(2000, undefined, { signal:jobSignal });
    }
  } catch (error) {
    if (signal?.aborted || timeout.aborted) {
      const cancellation = submissionStarted ? await cancelJob(base, promptId) : 'not_submitted';
      return { error:signal?.aborted ? 'cancelled' : 'comfyui_timeout',
        diagnostic:{ promptId, cancellation, ...(!submitted && submissionStarted ? { submission:'uncertain' } : {}) } };
    }
    return { error:error instanceof TypeError && error.cause ? 'comfyui_unavailable' : 'comfyui_error',
      diagnostic:{ reason:error.httpStatus ? 'http_error' : 'invalid_response',
        ...(error.httpStatus ? { httpStatus:error.httpStatus } : {}),
        ...(submissionStarted && !submitted ? { promptId, submission:'uncertain' } : {}) } };
  }
}
