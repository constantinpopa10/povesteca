import { DICT } from './i18n.js';

export const COMFYUI_ERRORS = Object.freeze({
  comfyui_unavailable:'ComfyUI nu răspunde. Verifică dacă este pornit pe calculatorul pe care rulează Povesteca și încearcă din nou.',
  comfyui_timeout:'ComfyUI nu a terminat imaginea la timp. Încearcă din nou sau alege o rezoluție mai mică în Administrare.',
  comfyui_error:'ComfyUI nu a putut crea imaginea. Verifică dacă modelul ales în Administrare este instalat în ComfyUI.',
});

const PROVIDERS = {
  'minimax-coding-plan':'MiniMax',
  nvidia:'NVIDIA',
  cloudflare:'Cloudflare Workers AI',
  pollinations:'Pollinations AI',
  edenai:'EdenAI',
  minimax:'MiniMax',
  deepseek:'DeepSeek',
  'codex-cli':'Codex CLI',
  'antigravity-cli':'Antigravity CLI',
};

function retryHint(seconds, t) {
  return Number.isInteger(seconds) && seconds > 0
    ? t.comicErrorRetryAfter(seconds) : '';
}

export function comicErrorMessage(code, lang = 'ro', diagnostic = {}, translations = DICT[lang] || DICT.ro) {
  diagnostic = diagnostic && typeof diagnostic === 'object' ? diagnostic : {};
  if (Object.hasOwn(COMFYUI_ERRORS, code)) return COMFYUI_ERRORS[code];
  if (code === 'not_configured') return translations.comicErrorNoTextConfig;
  if (code === 'image_not_configured') return translations.comicErrorNoImageConfig;
  if (code === 'cli_failed') {
    const attempts = Array.isArray(diagnostic.attempts) ? diagnostic.attempts : [];
    const cli = diagnostic.cli || [...attempts].reverse().find(attempt => attempt?.cli)?.cli || {};
    const label = PROVIDERS[diagnostic.provider] || diagnostic.provider || (lang === 'en' ? 'The CLI' : 'CLI');
    const model = diagnostic.model ? ` (${diagnostic.model})` : '';
    const rawSummary = typeof cli.summary === 'string' ? cli.summary : '';
    const summary = rawSummary.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 300);
    return lang === 'en'
      ? `${label}${model} could not generate the text${summary ? `: ${summary}` : '.'} Open “Show real logs” for details and the rest of the CLI output.`
      : `${label}${model} nu a putut genera textul${summary ? `: ${summary}` : '.'} Deschide „Vezi logurile reale” pentru detalii și restul ieșirii CLI.`;
  }
  const attempts = Array.isArray(diagnostic.attempts) ? diagnostic.attempts : [];
  const latestAttempt = [...attempts].reverse().find(attempt => attempt
    && (attempt.httpStatus || attempt.exception || attempt.retryAfterSeconds)) || {};
  const details = { ...latestAttempt, ...diagnostic };
  const provider = PROVIDERS[diagnostic.provider] || diagnostic.provider || '';
  const model = diagnostic.model || '';
  const rawStatus = details.httpStatus ?? details.providerStatus;
  const status = Number(rawStatus);
  const retry = retryHint(details.retryAfterSeconds, translations);
  const isImage = code === 'image_rate_limit' || code === 'image_provider_unavailable';
  if (!['provider_unavailable', 'image_rate_limit', 'image_provider_unavailable'].includes(code))
    return '';
  if (status === 429 || code === 'image_rate_limit')
    return isImage
      ? translations.comicErrorImageRateLimit(provider, model, retry)
      : translations.comicErrorRateLimit(provider, model, retry);
  if (status === 402) return translations.comicErrorBilling(provider, model);
  if (status === 401) return translations.comicErrorAuthentication(provider, model);
  if (status === 403) return translations.comicErrorAccess(provider, model);
  if (status === 408 || status === 504 || details.exception === 'TimeoutError')
    return translations.comicErrorTimeout(provider, model);
  if (status >= 500 && status <= 599)
    return translations.comicErrorTemporary(provider, model, status);
  if ([400, 404, 422].includes(status))
    return translations.comicErrorRejected(provider, model, status);
  if (details.exception === 'TypeError')
    return translations.comicErrorConnection(provider, model);
  return translations.comicErrorUnknown(provider, model, Number.isInteger(status) ? status : null);
}

// Another structure can ask for more panels than the story has moments; the reader can choose fewer pages.
export function comicStoryTooShortMessage(diagnostic, translations) {
  const pages = Number(diagnostic?.structure?.pages);
  const count = Number.isInteger(pages) && pages > 0 ? pages : 1;
  return typeof translations?.comicStoryTooShort === 'function' ? translations.comicStoryTooShort(count) : '';
}

// A bigger structure can take longer than the text provider allows; fewer pages need less time.
export function comicStructureTimeoutMessage(diagnostic, translations) {
  const pages = Number(diagnostic?.structure?.pages);
  if (!Number.isInteger(pages) || pages < 1) return '';
  return typeof translations?.comicTextTimeout === 'function' ? translations.comicTextTimeout(pages) : '';
}
