import { DICT } from './i18n.js';

const PROVIDERS = {
  'minimax-coding-plan':'MiniMax',
  nvidia:'NVIDIA',
  cloudflare:'Cloudflare Workers AI',
  pollinations:'Pollinations AI',
  edenai:'EdenAI',
  minimax:'MiniMax',
  deepseek:'DeepSeek',
};

function retryHint(seconds, t) {
  return Number.isInteger(seconds) && seconds > 0
    ? t.comicErrorRetryAfter(seconds) : '';
}

// The text model writes the scenes and the video model generates the clips, so a failure can
// come from either; the diagnostic says which provider answered and with what status.
export function videoErrorMessage(code, lang = 'ro', diagnostic = {}, translations = DICT[lang] || DICT.ro) {
  if (code === 'not_configured') return translations.comicErrorNoTextConfig;
  // a saved video without a failure carries no diagnostic at all (null), which is not an error
  const info = diagnostic || {};
  const provider = PROVIDERS[info.provider] || info.provider || '';
  const model = info.model || '';
  const status = Number(info.httpStatus ?? info.providerStatus);
  const retry = retryHint(info.retryAfterSeconds, translations);
  if (code === 'video_rate_limit' || status === 429)
    return translations.videoErrorRateLimit(provider, model, retry);
  if (!['provider_unavailable', 'video_provider_unavailable', 'video_rejected', 'video_timeout'].includes(code))
    return '';
  if (code === 'video_timeout' || status === 408 || status === 504 || info.exception === 'TimeoutError')
    return translations.comicErrorTimeout(provider, model);
  if (status === 402) return translations.comicErrorBilling(provider, model);
  if (status === 401) return translations.comicErrorAuthentication(provider, model);
  if (status === 403) return translations.comicErrorAccess(provider, model);
  if (status >= 500 && status <= 599)
    return translations.comicErrorTemporary(provider, model, status);
  if ([400, 404, 422].includes(status))
    return translations.comicErrorRejected(provider, model, status);
  if (info.exception === 'TypeError')
    return translations.comicErrorConnection(provider, model);
  return translations.videoErrorUnknown(provider, model, Number.isInteger(status) ? status : null);
}
