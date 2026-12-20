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

export function comfyUIImageProgressPercent(node, value, max, refine) {
  if (node === '6') return 98;
  if (!['5', '11'].includes(node) || !Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return null;
  const fraction = Math.max(0, Math.min(1, value / max));
  if (node === '11') return 50 + Math.floor(fraction * 50);
  return Math.floor(fraction * (refine ? 50 : 100));
}

export function safeComfyTimeoutMs(timeoutMs) {
  const parsed = Number(timeoutMs);
  return Number.isFinite(parsed) && parsed > 0
    ? Math.min(Math.round(parsed), 0x7fffffff) : 300_000;
}

export const FLUX_SCHNELL_MODEL = 'flux1-schnell-gguf';
export const Z_IMAGE_MODEL = 'z-image-turbo-gguf';
export const FLUXDEV_MODEL = 'flux1-dev-gguf';
const FLUXDEV_LOADERS = {
  '1':{ class_type:'UnetLoaderGGUF', inputs:{ unet_name:'flux1-dev-Q4_K_S.gguf' } },
  '8':{ class_type:'DualCLIPLoaderGGUF', inputs:{
    clip_name1:'clip_l.safetensors', clip_name2:'t5-v1_1-xxl-encoder-Q4_K_M.gguf', type:'flux',
  } },
  '9':{ class_type:'VAELoader', inputs:{ vae_name:'ae.safetensors' } },
  '16':{ class_type:'FluxGuidance', inputs:{ conditioning:['2', 0], guidance:3.5 } },
};
const Z_IMAGE_LOADERS = {
  '1':{ class_type:'UnetLoaderGGUF', inputs:{ unet_name:'z-image-turbo-Q6_K.gguf' } },
  '8':{ class_type:'CLIPLoader', inputs:{ clip_name:'qwen_3_4b_fp8_mixed.safetensors', type:'lumina2' } },
  '9':{ class_type:'VAELoader', inputs:{ vae_name:'ae_z_image.safetensors' } },
  '12':{ class_type:'ModelSamplingAuraFlow', inputs:{ model:['1', 0], shift:3 } },
  // ConditioningZeroOut turns the prompt encoding into the empty negative that CFG 1.0 sampling expects.
  '15':{ class_type:'ConditioningZeroOut', inputs:{ conditioning:['2', 0] } },
};
const FLUX_LATENT = 'EmptySD3LatentImage';
const FLUX_LOADERS = {
  '1':{ class_type:'UnetLoaderGGUF', inputs:{ unet_name:'flux1-schnell-Q4_K_S.gguf' } },
  '8':{ class_type:'DualCLIPLoaderGGUF', inputs:{
    clip_name1:'clip_l.safetensors', clip_name2:'t5-v1_1-xxl-encoder-Q4_K_M.gguf', type:'flux',
  } },
  '9':{ class_type:'VAELoader', inputs:{ vae_name:'ae.safetensors' } },
};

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

export async function hasComfyUIZImage(getNodeInfo) {
  const checks = await Promise.all([
    ...Object.values(Z_IMAGE_LOADERS).map(async ({ class_type, inputs }) => {
      const options = (await getNodeInfo(class_type))?.input?.required;
      return Object.entries(inputs).every(([key, value]) => {
        // Connections (model, conditioning) and plain numbers (shift) have no choice list.
        if (typeof value !== 'string') return true;
        const choices = options?.[key]?.[0];
        return Array.isArray(choices) && choices.includes(value);
      });
    }),
    ...[FLUX_LATENT, 'CLIPTextEncode', 'ConditioningZeroOut', 'ModelSamplingAuraFlow', 'KSampler',
      'LatentUpscale', 'VAEDecode', 'SaveImage']
      .map(async node => Boolean(await getNodeInfo(node))),
  ]);
  return checks.every(Boolean);
}

export async function hasComfyUIFluxDev(getNodeInfo) {
  const checks = await Promise.all([
    ...Object.values(FLUXDEV_LOADERS).filter(({ class_type }) => class_type !== 'FluxGuidance').map(async ({ class_type, inputs }) => {
      const options = (await getNodeInfo(class_type))?.input?.required;
      return Object.entries(inputs).every(([key, value]) => {
        if (typeof value !== 'string') return true;
        const choices = options?.[key]?.[0];
        return Array.isArray(choices) && choices.includes(value);
      });
    }),
    ...['FluxGuidance', FLUX_LATENT, 'CLIPTextEncode', 'KSampler', 'LatentUpscale', 'VAEDecode', 'SaveImage']
      .map(async node => Boolean(await getNodeInfo(node))),
  ]);
  return checks.every(Boolean);
}

export async function generateComfyUIImage({
  prompt, negativePrompt = '', model, resolution = '1024x1024',
  sampler, scheduler, steps, cfg, refine = true,
  comfyUrl = process.env.COMFYUI_URL || 'http://127.0.0.1:8188', signal, timeoutMs = 300000, onProgress,
}) {
  if (signal?.aborted) return { error:'cancelled' };
  const timeout = AbortSignal.timeout(safeComfyTimeoutMs(timeoutMs));
  const jobSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const [width, height] = resolution.split('x').map(Number);
  const flux = model === FLUX_SCHNELL_MODEL;
  const zimage = model === Z_IMAGE_MODEL;
  const fluxdev = model === FLUXDEV_MODEL;
  const refineFlux = (flux || zimage || fluxdev) && refine;
  const clip = flux || zimage || fluxdev ? ['8', 0] : ['1', 1];
  const negative = zimage ? ['15', 0] : ['3', 0];
  const positive = fluxdev ? ['16', 0] : ['2', 0];
  const modelInput = zimage ? ['12', 0] : ['1', 0];
  const vae = flux || zimage || fluxdev ? ['9', 0] : ['1', 2];
  const sampling = {
    model:modelInput, positive, negative,
    seed:randomInt(2 ** 32), steps:sanitizeComfyUISteps(steps), cfg:flux || zimage || fluxdev ? 1.0 : sanitizeComfyUICfg(cfg),
    sampler_name:sanitizeComfyUIOption(sampler, DEFAULT_COMFYUI_SAMPLER),
    scheduler:sanitizeComfyUIOption(scheduler, DEFAULT_COMFYUI_SCHEDULER),
  };
  const refineSize = size => Math.ceil(size * 1.5 / 16) * 16;
  const workflow = {
    ...(flux ? FLUX_LOADERS : zimage ? Z_IMAGE_LOADERS : fluxdev ? FLUXDEV_LOADERS : {
      '1':{ class_type:'CheckpointLoaderSimple', inputs:{ ckpt_name:model === 'default' ? DEFAULT_CHECKPOINT : model } },
    }),
    '2':{ class_type:'CLIPTextEncode', inputs:{ clip, text:prompt } },
    ...(zimage ? {} : { '3':{ class_type:'CLIPTextEncode', inputs:{ clip, text:flux ? '' : negativePrompt } } }),
    '4':{ class_type:flux || zimage || fluxdev ? FLUX_LATENT : 'EmptyLatentImage', inputs:{ width, height, batch_size:1 } },
    '5':{ class_type:'KSampler', inputs:{
      ...sampling, latent_image:['4', 0], denoise:1.0,
    } },
    ...(refineFlux ? {
      '10':{ class_type:'LatentUpscale', inputs:{
        samples:['5', 0], upscale_method:'bilinear', width:refineSize(width), height:refineSize(height), crop:'disabled',
      } },
      '11':{ class_type:'KSampler', inputs:{ ...sampling, latent_image:['10', 0], denoise:0.45 } },
    } : {}),
    '6':{ class_type:'VAEDecode', inputs:{ samples:[refineFlux ? '11' : '5', 0], vae } },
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
  const clientId = randomBytes(16).toString('hex');
  let promptId = null, progressSocket;
  try {
    if (typeof onProgress === 'function' && typeof WebSocket === 'function') {
      try {
        const wsUrl = new URL(comfyUrl);
        wsUrl.protocol = wsUrl.protocol === 'https:' ? 'wss:' : 'ws:';
        wsUrl.pathname = '/ws';
        wsUrl.search = new URLSearchParams({ clientId }).toString();
        progressSocket = new WebSocket(wsUrl.toString());
        progressSocket.addEventListener('error', () => {}, { once:true });
        progressSocket.addEventListener('message', event => {
          try {
            const message = JSON.parse(event.data);
            const data = message?.data || {};
            if (data.prompt_id !== promptId) return;
            const percent = message.type === 'progress'
              ? comfyUIImageProgressPercent(String(data.node || ''), Number(data.value), Number(data.max), refineFlux)
              : message.type === 'executing' && String(data.node) === '11' ? 50
                : message.type === 'executing' && String(data.node) === '6' ? 98 : null;
            if (percent !== null) onProgress({ percent });
          } catch { /* Progress is advisory; the history poll remains authoritative. */ }
        });
        const ready = await new Promise(resolve => {
          let settled = false;
          const finish = value => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(value);
          };
          const timer = setTimeout(() => finish(false), 1200);
          progressSocket.addEventListener('open', () => finish(true), { once:true });
          progressSocket.addEventListener('error', () => finish(false), { once:true });
          if (progressSocket.readyState === WebSocket.OPEN) finish(true);
        });
        if (!ready) {
          progressSocket.close();
          progressSocket = null;
        }
      } catch {
        try { progressSocket?.close(); } catch {}
        progressSocket = null;
      }
    }
    const queued = await (await request('/prompt', {
      method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({ prompt:workflow, client_id:clientId }),
    })).json();
    promptId = queued?.prompt_id;
    if (typeof promptId !== 'string' || !promptId) return { error:'comfyui_error', diagnostic:{ reason:'missing_prompt_id' } };
    while (true) {
      const history = await (await request(`/history/${encodeURIComponent(promptId)}`)).json();
      const entry = history?.[promptId];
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
  } finally {
    try { progressSocket?.close(); } catch {}
  }
}
