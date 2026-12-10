import { DICT } from './i18n.js';

export function quizErrorMessage(code, lang = 'ro', providerStatus, youtube = false) {
  const t = DICT[lang] || DICT.ro;
  if (code === 'not_configured') return t.quizNotConfigured;
  if (code === 'provider_unavailable') {
    if (providerStatus === 429) return t.quizProviderRateLimit;
    if (providerStatus === 401 || providerStatus === 403) return t.quizProviderDenied(providerStatus);
    if (providerStatus === 400) return t.quizProviderRejected;
    if (providerStatus === 404) return t.quizProviderModelMissing;
    return t.quizProviderUnavailable(providerStatus || null);
  }
  if (code === 'invalid_response') return t.quizInvalidResponse;
  if (code === 'insufficient_context') return t.quizInsufficientContext;
  if (code === 'rate_limit') return t.quizRateLimit;
  if (code === 'transcription_source_unavailable')
    return youtube ? t.quizNoYoutubeCaptions : t.quizNoAudio;
  if (code === 'transcription_audio_too_large') return t.quizAudioTooLarge;
  if (code === 'transcription_audio_too_long') return t.quizAudioTooLong;
  if (code === 'transcription_not_configured') return t.quizTranscriptionNotConfigured;
  if (code === 'transcription_rate_limit') return t.quizTranscriptionRateLimit;
  if (code === 'transcription_provider_unavailable') return t.quizTranscriptionUnavailable;
  if (code === 'request_timeout') return t.quizTimeout;
  if (code === 'transcript_storage_unavailable') return t.quizTranscriptSaveError;
  if (code === 'transcription_required') return t.quizTranscriptMissing;
  return t.quizErrorGeneric;
}
