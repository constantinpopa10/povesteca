import { randomBytes, randomInt } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const SAVE_NODE = '7';
const DEFAULT_CHECKPOINT = 'DreamShaperXL_Turbo_dpmppSdeKarras_half_pruned_6.safetensors';

export async function generateComfyUIImage({
  prompt, negativePrompt = '', model, resolution = '1024x1024',
  comfyUrl = process.env.COMFYUI_URL || 'http://127.0.0.1:8188', signal, timeoutMs = 180000,
}) {
  if (signal?.aborted) return { error:'cancelled' };
  const timeout = AbortSignal.timeout(timeoutMs);
  const jobSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const [width, height] = resolution.split('x').map(Number);
  const workflow = {
    '1':{ class_type:'CheckpointLoaderSimple', inputs:{ ckpt_name:model === 'default' ? DEFAULT_CHECKPOINT : model } },
    '2':{ class_type:'CLIPTextEncode', inputs:{ clip:['1', 1], text:prompt } },
    '3':{ class_type:'CLIPTextEncode', inputs:{ clip:['1', 1], text:negativePrompt } },
    '4':{ class_type:'EmptyLatentImage', inputs:{ width, height, batch_size:1 } },
    '5':{ class_type:'KSampler', inputs:{
      model:['1', 0], positive:['2', 0], negative:['3', 0], latent_image:['4', 0],
      seed:randomInt(2 ** 32), steps:4, cfg:1.5, denoise:1.0, sampler_name:'dpmpp_sde', scheduler:'karras',
    } },
    '6':{ class_type:'VAEDecode', inputs:{ samples:['5', 0], vae:['1', 2] } },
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
