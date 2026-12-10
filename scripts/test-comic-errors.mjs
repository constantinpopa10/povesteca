import assert from 'node:assert/strict';
import { comicErrorMessage } from '../src/comic-errors.js';

const limited = comicErrorMessage('provider_unavailable', 'ro', {
  provider:'minimax-coding-plan', model:'MiniMax-M3', httpStatus:429,
});
assert.match(limited, /429/);
assert.match(limited, /cotă|plan/i);
assert.match(limited, /MiniMax/);
assert.match(comicErrorMessage('provider_unavailable', 'ro', {
  provider:'minimax-coding-plan', httpStatus:429, retryAfterSeconds:90,
}), /90 s/);
assert.match(comicErrorMessage('provider_unavailable', 'ro', {
  provider:'minimax-coding-plan',
  attempts:[{ httpStatus:429, retryAfterSeconds:90 }],
}), /429.*cot[ăa].*90 s/i,
  'the HTTP status nested in comic-generation diagnostics is surfaced to the reader');
assert.match(comicErrorMessage('provider_unavailable', 'en', { httpStatus:401 }), /API key|access/i);
assert.match(comicErrorMessage('provider_unavailable', 'ro', { httpStatus:402 }), /credit|facturare/i);
assert.match(comicErrorMessage('provider_unavailable', 'ro', { httpStatus:403 }), /acces|disponibil/i);
assert.match(comicErrorMessage('provider_unavailable', 'ro', { httpStatus:503 }), /temporar|indisponibil/i);
assert.match(comicErrorMessage('provider_unavailable', 'ro', { exception:'TimeoutError' }), /timp|timeout/i);
assert.match(comicErrorMessage('provider_unavailable', 'ro', { exception:'TypeError' }), /internet|contacta/i);
assert.match(comicErrorMessage('image_rate_limit', 'ro', { provider:'pollinations', httpStatus:429 }), /HTTP 429.*imagini/i);
assert.match(comicErrorMessage('provider_unavailable', 'ro', { httpStatus:418 }), /HTTP 418.*logurile/i);
assert.match(comicErrorMessage('rate_limit', 'ro'), /limita aplicației.*nu limita planului/i);
assert.match(comicErrorMessage('rate_limit', 'en'), /app’s limit.*not the model plan/i);
assert.match(comicErrorMessage('not_configured', 'ro'), /Administrare.*cheia API/i);

console.log('Comic error messages: provider status and next steps are specific.');
