import assert from 'node:assert/strict';
import { comicErrorMessage, comicStoryTooShortMessage, comicStructureTimeoutMessage } from '../src/comic-errors.js';
import { DICT } from '../src/i18n.js';

assert.equal(comicErrorMessage(null, 'ro', null), '', 'saved comics can have a null diagnostic');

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
assert.equal(comicErrorMessage('rate_limit', 'ro'), '',
  'comic error translation no longer exposes the removed application-level rate limit');
assert.match(comicErrorMessage('not_configured', 'ro'), /Administrare.*cheia API/i);
const cliFailure = comicErrorMessage('cli_failed', 'ro', {
  provider:'codex-cli', model:'gpt-6.1-terra',
  attempts:[{ cli:{ summary:'model gpt-6.1-terra is not available' } }],
});
assert.match(cliFailure, /Codex CLI.*gpt-6\.1-terra.*nu a putut genera textul.*model gpt-6\.1-terra is not available/i);
assert.match(cliFailure, /Vezi logurile reale/);
assert.match(comicErrorMessage('cli_failed', 'en', { provider:'codex-cli', cli:{ summary:'model unavailable' } }),
  /Codex CLI.*could not generate the text.*model unavailable/i);

assert.match(comicStoryTooShortMessage({ structure:{ pages:3, panelsPerPage:8, panels:24 } }, DICT.ro),
  /Povestea este prea scurtă pentru cele 3 pagini alese\. Alege mai puține pagini/);
assert.match(comicStoryTooShortMessage({ structure:{ pages:3, panelsPerPage:8, panels:24 } }, DICT.en),
  /The story is too short for the 3 pages you chose\. Pick fewer pages/);
assert.match(comicStoryTooShortMessage({}, DICT.ro), /Povestea este prea scurtă pentru un comic/);
assert.equal(comicStoryTooShortMessage({ structure:{ pages:3 } }, {}), '');

assert.match(comicStructureTimeoutMessage({ structure:{ pages:3, panelsPerPage:8, panels:24 } }, DICT.ro),
  /Generarea a durat prea mult pentru cele 3 pagini alese\. Alege mai puține pagini/);
assert.match(comicStructureTimeoutMessage({ structure:{ pages:3 } }, DICT.en),
  /took too long for the 3 pages you chose/);
assert.equal(comicStructureTimeoutMessage({}, DICT.ro), '',
  'a sixteen-panel comic keeps its original message');
assert.equal(comicStructureTimeoutMessage({ structure:{ pages:3 } }, {}), '');

console.log('Comic error messages: provider status and next steps are specific.');
