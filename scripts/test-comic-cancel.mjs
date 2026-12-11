import assert from 'node:assert/strict';
import { generateComic, generateComicImage } from './story-comic.mjs';
import { requestTextCompletion } from './ai-text-provider.mjs';

function blockedRequest(_url, options) {
  return new Promise((resolve, reject) => {
    if (options.signal.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    options.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once:true });
  });
}

const textController = new AbortController();
let textSignal;
const textRequest = requestTextCompletion({
  provider:'nvidia', model:'nvidia/test-model', apiKey:'test-only',
  body:{ messages:[] },
  request:(url, options) => { textSignal = options.signal; return blockedRequest(url, options); },
  signal:textController.signal,
});
await new Promise(resolve => setImmediate(resolve));
textController.abort();
await assert.rejects(textRequest, error => error.name === 'AbortError');
assert.equal(textSignal.aborted, true, 'cancelling the text job aborts the provider request');

const comicController = new AbortController();
const comicPromise = generateComic({
  story:{ title:'Test' }, transcript:'Transcriere de test suficient de lungă pentru a începe generarea.',
  provider:'nvidia', model:'nvidia/test-model', apiKey:'test-only', signal:comicController.signal,
  request:blockedRequest,
});
await new Promise(resolve => setImmediate(resolve));
comicController.abort();
assert.equal((await comicPromise).error, 'cancelled',
  'an aborted text generation exits without attempting retries');

const imageController = new AbortController();
let imageSignal;
const imagePromise = generateComicImage({
  story:{ title:'Test' }, panel:{ visual:'A red ball on a table', scene:'A red ball on a table' },
  provider:'pollinations', model:'pollinations:test-model', pollinationsApiKey:'test-only',
  signal:imageController.signal,
  request:(url, options) => { imageSignal = options.signal; return blockedRequest(url, options); },
});
await new Promise(resolve => setImmediate(resolve));
imageController.abort();
assert.deepEqual(await imagePromise, { error:'cancelled' });
assert.equal(imageSignal.aborted, true, 'cancelling an image job aborts the provider request');

console.log('Comic cancellation: text and image provider requests abort without real AI calls.');
