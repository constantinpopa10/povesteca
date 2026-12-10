// Fallback options shown if a provider's model catalog is temporarily unavailable.
// The admin endpoint refreshes these lists from the providers' own catalogs.
export const TEXT_MODELS = Object.freeze([
  'bigcode/starcoder2-15b',
  'google/gemma-3-12b-it',
  'google/gemma-3-4b-it',
  'minimaxai/minimax-m3.1-flash',
  'mistralai/mistral-large-4-1t-a52b',
  'moonshotai/kimi-k3.1-pro',
  'nvidia/cosmos-reason2-8b',
  'nvidia/ising-calibration-1.5-31b',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
  'nvidia/nemotron-3-ultra-550b-a55b',
  'nvidia/nemotron-3.5-bolt-e4b',
  'nvidia/nemotron-3.5-lightning-30b-a3b',
  'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'nvidia/riva-translate-4b-instruct-v2',
  'poolside/laguna-xs-2.1',
  'stepfun-ai/step-5-preview',
  'thinkingmachines/inkling-2-mini',
  'thinkingmachines/inkling-2-small',
  'z-ai/glm-5.3-flash',
].map(id => ({ id, name:`NVIDIA · ${id}` })));

export const IMAGE_MODELS = Object.freeze([
  { id:'@cf/black-forest-labs/flux-1-schnell', name:'Cloudflare · FLUX.1 Schnell' },
  { id:'@cf/black-forest-labs/flux-2-dev', name:'Cloudflare · FLUX.2 Dev' },
  { id:'@cf/black-forest-labs/flux-2-klein-4b', name:'Cloudflare · FLUX.2 Klein 4B' },
  { id:'@cf/black-forest-labs/flux-2-klein-9b', name:'Cloudflare · FLUX.2 Klein 9B' },
  { id:'@cf/leonardo/lucid-origin', name:'Cloudflare · Leonardo Lucid Origin' },
  { id:'@cf/leonardo/phoenix-1.0', name:'Cloudflare · Leonardo Phoenix 1.0' },
  { id:'edenai:image/generation/stabilityai/sd3.5-large', name:'EdenAI · Stability AI SD 3.5 Large' },
  { id:'pollinations:black-forest-labs/flux.1-schnell', name:'Pollinations AI · FLUX.1 Schnell' },
]);
