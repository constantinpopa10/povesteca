// The provider list includes unverified choices so they are not mistaken for supported APIs.
export const VIDEO_SOUNDTRACK_PROVIDERS = Object.freeze([
  { id:'pollinations', name:'Pollinations AI', available:true },
  { id:'comfyui', name:'ComfyUI (local)', available:true },
  { id:'edenai', name:'EdenAI', available:false },
  { id:'cloudflare', name:'Cloudflare Workers AI', available:false },
  { id:'openai', name:'OpenAI', available:false },
  { id:'codex-cli', name:'Codex CLI', available:false },
]);

export const VIDEO_SOUNDTRACK_KINDS = Object.freeze(['music', 'effects']);
export const DEFAULT_VIDEO_SOUNDTRACK = Object.freeze({
  music:{ enabled:false, provider:'pollinations', model:'' },
  effects:{ enabled:false, provider:'pollinations', model:'' },
});

export function validVideoSoundtrack(value) {
  return value && VIDEO_SOUNDTRACK_KINDS.every(kind => {
    const item = value[kind];
    return item && typeof item.enabled === 'boolean'
      && VIDEO_SOUNDTRACK_PROVIDERS.some(provider => provider.id === item.provider)
      && typeof item.model === 'string'
      && (item.model === '' || /^[a-z0-9][a-z0-9._:/-]{1,200}$/i.test(item.model))
      && (!item.enabled || item.model !== '');
  });
}
