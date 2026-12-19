import { randomBytes, randomInt } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const SAVE_NODE = '7';
const DEFAULT_CHECKPOINT = 'DreamShaperXL_Turbo_dpmppSdeKarras_half_pruned_6.safetensors';
export const DEFAULT_COMFYUI_SAMPLER = 'euler';
export const DEFAULT_COMFYUI_SCHEDULER = 'kl_optimal';
export const DEFAULT_COMFYUI_STEPS = 8;
export const DEFAULT_COMFYUI_CFG = 2;

function samplingNumber(value) {
  return typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
}

export function sanitizeComfyUISteps(value) {
  const steps = Math.round(samplingNumber(value));
  return Number.isFinite(steps) && steps >= 1 ? steps : DEFAULT_COMFYUI_STEPS;
}

export function sanitizeComfyUICfg(value) {
  const cfg = samplingNumber(value);
  if (!Number.isFinite(cfg) || cfg <= 0) return DEFAULT_COMFYUI_CFG;
  const rounded = Number(cfg.toFixed(2));
  return rounded > 0 ? rounded : DEFAULT_COMFYUI_CFG;
}

export function sanitizeComfyUIOption(value, fallback) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed && trimmed.length <= 64 ? trimmed : fallback;
}

export const FLUX_SCHNELL_MODEL = 'flux1-schnell-gguf';
const FLUX_LOADERS = {
  '1':{ class_type:'UnetLoaderGGUF', inputs:{ unet_name:'flux1-schnell-Q4_K_S.gguf' } },
  '8':{ class_type:'DualCLIPLoaderGGUF', inputs:{
    clip_name1:'clip_l.safetensors', clip_name2:'t5-v1_1-xxl-encoder-Q4_K_M.gguf', type:'flux',
  } },
  '9':{ class_type:'VAELoader', inputs:{ vae_name:'ae.safetensors' } },
};
const FLUX_LATENT = 'EmptySD3LatentImage';

export async function hasComfyUIFluxSchnell(getNodeInfo) {
  const checks = await Promise.all([
    ...Object.values(FLUX_LOADERS).map(async ({ class_type, inputs }) => {
      const options = (await getNodeInfo(class_type))?.input?.required;
      return Object.entries(inputs).every(([key, value]) => {
        const choices = options?.[key]?.[0];
        return Array.isArray(choices) && choices.includes(value);
      });
    }),
    ...[FLUX_LATENT, 'CLIPTextEncode', 'KSampler', 'LatentUpscale', 'VAEDecode', 'SaveImage']
      .map(async node => Boolean(await getNodeInfo(node))),
  ]);
  return checks.every(Boolean);
}

export async function generateComfyUIImage({
  prompt, negativePrompt = '', model, resolution = '1024x1024',
  sampler, scheduler, steps, cfg, refine = true,
  comfyUrl = process.env.COMFYUI_URL || 'http://127.0.0.1:8188', signal, timeoutMs = 300000,
}) {
  if (signal?.aborted) return { error:'cancelled' };
  const timeout = AbortSignal.timeout(timeoutMs);
  const jobSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const [width, height] = resolution.split('x').map(Number);
  const flux = model === FLUX_SCHNELL_MODEL;
  const refineFlux = flux && refine;
  const clip = flux ? ['8', 0] : ['1', 1];
  const sampling = {
    model:['1', 0], positive:['2', 0], negative:['3', 0],
    seed:randomInt(2 ** 32), steps:sanitizeComfyUISteps(steps), cfg:flux ? 1.0 : sanitizeComfyUICfg(cfg),
    sampler_name:sanitizeComfyUIOption(sampler, DEFAULT_COMFYUI_SAMPLER),
    scheduler:sanitizeComfyUIOption(scheduler, DEFAULT_COMFYUI_SCHEDULER),
  };
  const refineSize = size => Math.ceil(size * 1.5 / 16) * 16;
  const workflow = {
    ...(flux ? FLUX_LOADERS : {
      '1':{ class_type:'CheckpointLoaderSimple', inputs:{ ckpt_name:model === 'default' ? DEFAULT_CHECKPOINT : model } },
    }),
    '2':{ class_type:'CLIPTextEncode', inputs:{ clip, text:prompt } },
    '3':{ class_type:'CLIPTextEncode', inputs:{ clip, text:flux ? '' : negativePrompt } },
    '4':{ class_type:flux ? FLUX_LATENT : 'EmptyLatentImage', inputs:{ width, height, batch_size:1 } },
    '5':{ class_type:'KSampler', inputs:{
      ...sampling, latent_image:['4', 0], denoise:1.0,
    } },
    ...(refineFlux ? {
      '10':{ class_type:'LatentUpscale', inputs:{
        samples:['5', 0], upscale_method:'bilinear', width:refineSize(width), height:refineSize(height), crop:'disabled',
      } },
      '11':{ class_type:'KSampler', inputs:{ ...sampling, latent_image:['10', 0], denoise:0.45 } },
    } : {}),
    '6':{ class_type:'VAEDecode', inputs:{ samples:[refineFlux ? '11' : '5', 0], vae:flux ? ['9', 0] : ['1', 2] } },
    [SAVE_NODE]:{ class_type:'SaveImage', inputs:{ images:['6', 0], filename_prefix:`povesteca-${randomBytes(4).toString('hex')}` } },
  };
  const request = async (path, options) => {
    const response = await fetch(`${comfyUrl.replace(/\/+$/, '')}${path}`, { ...options, signal:jobSignal });
    if (!response.ok) {
      await response.body?.cancel();
      throw Object.assign(new Error(path.split('?')[0]), { httpStatus:response.status });
    }
    return response;
  };
  try {
    const queued = await (await request('/prompt', {
      method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({ prompt:workflow }),
    })).json();
    const id = queued?.prompt_id;
    if (typeof id !== 'string' || !id) return { error:'comfyui_error', diagnostic:{ reason:'missing_prompt_id' } };
    while (true) {
      const history = await (await request(`/history/${encodeURIComponent(id)}`)).json();
      const entry = history?.[id];
      const status = entry?.status;
      const failure = status?.messages?.find(([event]) => event === 'execution_error' || event === 'execution_interrupted');
      if (status?.status_str === 'error' || failure) {
        return { error:'comfyui_error', diagnostic:{
          reason:failure?.[0] || 'workflow_failed',
          nodeType:failure?.[1]?.node_type,
          exceptionType:failure?.[1]?.exception_type,
        } };
      }
      if (status?.completed === true) {
        const image = entry.outputs?.[SAVE_NODE]?.images?.[0];
        if (!image?.filename) return { error:'comfyui_error', diagnostic:{ reason:'missing_image' } };
        const query = new URLSearchParams({
          filename:image.filename, subfolder:image.subfolder ?? '', type:image.type ?? 'output',
        });
        const response = await request(`/view?${query}`);
        return { artwork:Buffer.from(await response.arrayBuffer()) };
      }
      await delay(1000, undefined, { signal:jobSignal });
    }
  } catch (error) {
    if (signal?.aborted) return { error:'cancelled' };
    if (timeout.aborted) return { error:'comfyui_timeout' };
    if (error instanceof TypeError && error.cause) return { error:'comfyui_unavailable' };
    return { error:'comfyui_error', diagnostic:{
      reason:error.httpStatus ? 'http_error' : 'invalid_response',
      ...(error.httpStatus ? { httpStatus:error.httpStatus } : {}),
    } };
  }
}
