import assert from 'node:assert/strict';
import { quizErrorMessage } from '../src/quiz-errors.js';

assert.match(quizErrorMessage('not_configured'), /providerul și modelul/i);
assert.match(quizErrorMessage('provider_unavailable', 'ro', 429), /limitat cererea.*429/i);
assert.match(quizErrorMessage('provider_unavailable', 'ro', 401), /refuzat accesul.*401/i);
assert.match(quizErrorMessage('provider_unavailable', 'ro', 503), /providerul.*503/i);
assert.match(quizErrorMessage('invalid_response'), /formatul cerut/i);
assert.match(quizErrorMessage('provider_unavailable', 'en', 429), /rate limited.*429/i);
assert.match(quizErrorMessage('transcription_rate_limit', 'ro'), /providerul de transcriere.*HTTP 429/i);
assert.match(quizErrorMessage('transcription_rate_limit', 'en'), /transcription provider.*HTTP 429/i);
assert.match(quizErrorMessage('rate_limit', 'ro'), /Nu am putut pregăti întrebările/i,
  'an obsolete app-level limit response is not described as the listener asking too often');
console.log('quiz errors: configuration, provider status and invalid-response messages passed');
