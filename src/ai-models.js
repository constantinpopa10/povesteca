// Fallback options shown if a provider's model catalog is temporarily unavailable.
// The admin endpoint refreshes these lists from the providers' own catalogs.
export const TEXT_PROVIDERS = Object.freeze([
  { id:'nvidia', name:'NVIDIA' },
  { id:'cloudflare', name:'Cloudflare Workers AI' },
  { id:'moonshot', name:'Moonshot AI (Kimi)' },
  { id:'kimi-code-plan-global', name:'Kimi Code Plan' },
  { id:'minimax-coding-plan', name:'MiniMax Token Plan' },
  { id:'zai', name:'Z.AI API' },
  { id:'zai-coding-plan', name:'GLM Coding Plan' },
]);

export const IMAGE_PROVIDERS = Object.freeze([
  { id:'cloudflare', name:'Cloudflare Workers AI' },
  { id:'edenai', name:'EdenAI' },
  { id:'pollinations', name:'Pollinations AI' },
  { id:'minimax', name:'MiniMax' },
  { id:'zai', name:'Z.AI' },
]);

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
].map(id => ({ id, provider:'nvidia', name:id })));
export const CLOUDFLARE_TEXT_MODELS = Object.freeze([
  '@cf/meta/llama-3.1-8b-instruct',
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/qwen/qwen2.5-coder-32b-instruct',
].map(id => ({ id, provider:'cloudflare', name:id })));

export const IMAGE_MODELS = Object.freeze([
  { id:'@cf/black-forest-labs/flux-1-schnell', provider:'cloudflare', name:'FLUX.1 Schnell' },
  { id:'@cf/black-forest-labs/flux-2-dev', provider:'cloudflare', name:'FLUX.2 Dev' },
  { id:'@cf/black-forest-labs/flux-2-klein-4b', provider:'cloudflare', name:'FLUX.2 Klein 4B' },
  { id:'@cf/black-forest-labs/flux-2-klein-9b', provider:'cloudflare', name:'FLUX.2 Klein 9B' },
  { id:'@cf/leonardo/lucid-origin', provider:'cloudflare', name:'Leonardo Lucid Origin' },
  { id:'@cf/leonardo/phoenix-1.0', provider:'cloudflare', name:'Leonardo Phoenix 1.0' },
  { id:'edenai:image/generation/stabilityai/sd3.5-large', provider:'edenai', name:'Stability AI SD 3.5 Large' },
  { id:'pollinations:black-forest-labs/flux.1-schnell', provider:'pollinations', name:'FLUX.1 Schnell' },
  { id:'minimax:MiniMax-H3-Image', provider:'minimax', name:'H3 Image' },
  { id:'minimax:MiniMax-H3-Image-Highspeed', provider:'minimax', name:'H3 Image Highspeed' },
  { id:'minimax:image-01', provider:'minimax', name:'Image-01 (legacy)' },
  { id:'zai:glm-image', provider:'zai', name:'GLM-Image' },
  { id:'zai:cogView-4-250304', provider:'zai', name:'CogView-4' },
]);

export const KIMI_TEXT_MODELS = Object.freeze([
  { id:'kimi-k2.5', provider:'moonshot', name:'Kimi K2.5' },
  { id:'kimi-k2-turbo-preview', provider:'moonshot', name:'Kimi K2 Turbo' },
]);
export const KIMI_CODE_TEXT_MODELS = Object.freeze([
  { id:'kimi-for-coding', provider:'kimi-code-plan-global', name:'Kimi Code · latest' },
  { id:'kimi-for-coding-highspeed', provider:'kimi-code-plan-global', name:'Kimi Code Highspeed' },
  { id:'k3', provider:'kimi-code-plan-global', name:'K3' },
  { id:'k3-256k', provider:'kimi-code-plan-global', name:'K3 · 256K' },
  { id:'k3.1-pro', provider:'kimi-code-plan-global', name:'K3.1 Pro' },
  { id:'k3.1-pro-highspeed', provider:'kimi-code-plan-global', name:'K3.1 Pro Highspeed' },
]);
export const MINIMAX_TEXT_MODELS = Object.freeze([
  'MiniMax-M3', 'MiniMax-M3.1-Flash', 'MiniMax-M4',
].map(id => ({ id, provider:'minimax-coding-plan', name:id })));
export const ZAI_TEXT_MODELS = Object.freeze([
  'glm-4.7', 'glm-5-turbo', 'glm-5.2', 'glm-5.2-highspeed',
  'glm-5.3', 'glm-5.3-highspeed', 'glm-5.3-flash', 'glm-5.4',
].map(id => ({ id, provider:'zai', name:id })));
export const ZAI_CODING_TEXT_MODELS = Object.freeze([
  'glm-4.7', 'glm-5-turbo', 'glm-5.2', 'glm-5.2-highspeed',
  'glm-5.3', 'glm-5.3-highspeed', 'glm-5.3-flash', 'glm-5.4',
].map(id => ({ id, provider:'zai-coding-plan', name:id })));
