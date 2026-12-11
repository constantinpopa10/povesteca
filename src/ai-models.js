// Fallback options shown if a provider's model catalog is temporarily unavailable.
// The admin endpoint refreshes these lists from the providers' own catalogs.
export const TEXT_PROVIDERS = Object.freeze([
  { id:'nvidia', name:'NVIDIA' },
  { id:'cloudflare', name:'Cloudflare Workers AI' },
  { id:'edenai', name:'EdenAI' },
  { id:'minimax-coding-plan', name:'MiniMax Token Plan' },
]);

export const IMAGE_PROVIDERS = Object.freeze([
  { id:'cloudflare', name:'Cloudflare Workers AI' },
  { id:'edenai', name:'EdenAI' },
  { id:'pollinations', name:'Pollinations AI' },
  { id:'minimax', name:'MiniMax' },
  { id:'puter', name:'Puter.js' },
]);

export const TRANSCRIPTION_PROVIDERS = Object.freeze([
  { id:'cloudflare', name:'Cloudflare Workers AI' },
  { id:'edenai', name:'EdenAI' },
  { id:'pollinations', name:'Pollinations AI' },
  { id:'minimax', name:'MiniMax' },
]);

export const TRANSCRIPTION_MODELS = Object.freeze([
  { id:'@cf/openai/whisper-large-v3-turbo', provider:'cloudflare', name:'Whisper Large v3 Turbo' },
  { id:'edenai:whisper-large-v3-turbo', provider:'edenai', name:'Whisper Large v3 Turbo' },
  { id:'edenai:whisper-large-v3', provider:'edenai', name:'Whisper Large v3' },
  { id:'edenai:nova-3', provider:'edenai', name:'Deepgram Nova 3' },
  { id:'edenai:nova-2', provider:'edenai', name:'Deepgram Nova 2' },
  { id:'edenai:voxtral-mini-latest', provider:'edenai', name:'Mistral Voxtral Mini' },
  { id:'pollinations:openai/whisper-large-v3', provider:'pollinations', name:'Whisper Large v3' },
  { id:'pollinations:openai/whisper-large-v3-turbo', provider:'pollinations', name:'Whisper Large v3 Turbo' },
  { id:'pollinations:microsoft/mai-transcribe-2', provider:'pollinations', name:'Microsoft MAI Transcribe 2' },
  { id:'minimax:asr-1.0', provider:'minimax', name:'MiniMax ASR 1.0' },
]);

export const TEXT_MODELS = Object.freeze([
  'bigcode/starcoder2-15b',
  'google/gemma-3-12b-it',
  'google/gemma-3-4b-it',
  'minimaxai/minimax-m3.1-flash',
  'mistralai/mistral-large-4-1t-a52b',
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
  { id:'edenai-universal:image/generation/ovhcloud/stable-diffusion-xl-base-v10',
    provider:'edenai', name:'OVHcloud · Stable Diffusion XL Base V10', isFree:true },
  { id:'pollinations:black-forest-labs/flux.1-schnell', provider:'pollinations', name:'FLUX.1 Schnell' },
  { id:'puter:black-forest-labs/flux-schnell', provider:'puter', name:'FLUX Schnell · Puter.js' },
  { id:'puter:openai/gpt-image-2.6-flare', provider:'puter', name:'GPT Image 2.6 Flare · Puter.js' },
  { id:'puter:google/gemini-3.1-flash-image', provider:'puter', name:'Gemini 3.1 Flash Image · Puter.js' },
  { id:'minimax:MiniMax-H3-Image', provider:'minimax', name:'H3 Image' },
  { id:'minimax:MiniMax-H3-Image-Highspeed', provider:'minimax', name:'H3 Image Highspeed' },
  { id:'minimax:image-01', provider:'minimax', name:'Image-01 (legacy)' },
]);

export const MINIMAX_TEXT_MODELS = Object.freeze([
  'MiniMax-M3', 'MiniMax-M3.1-Flash', 'MiniMax-M4',
].map(id => ({ id, provider:'minimax-coding-plan', name:id })));
