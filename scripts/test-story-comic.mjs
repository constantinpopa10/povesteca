import assert from 'node:assert/strict';
import { validateComic, generateComic, generateComicImage, searchComicImage, COMIC_MODEL } from './story-comic.mjs';

const comic = { pages:Array.from({ length:4 }, (_, page) => ({
  panels:Array.from({ length:3 }, (_, panel) => ({
    scene:`Scena ${page}-${panel}`, alt:`Descriere ${page}-${panel}`,
    caption:'Se petrece ceva.', dialogue:['Ce surpriză!'], search:'flower illustration',
  })),
})) };
assert.deepEqual(validateComic(comic), comic);
assert.equal(validateComic({ pages:comic.pages.slice(0, 3) }), null);
assert.equal(validateComic({ pages:comic.pages.map(p => ({ panels:p.panels.slice(0, 2) })) }), null);
let imageCalls = 0;
const imageRequest = async (url, opts) => {
  imageCalls++;
  assert.equal(new URL(url).hostname, 'api.openverse.org');
  assert.equal(new URL(url).searchParams.get('q'), 'flower illustration');
  assert.equal(opts.headers.authorization, undefined);
  return { ok:true, json:async () => ({ results:[
    { id:'unsafe', mature:true, license:'by', url:'https://example.org/a.jpg' },
    { id:'1', mature:false, license:'by', url:'https://example.org/a.jpg', title:'Floare',
      creator:'Autor', foreign_landing_url:'https://example.org/source', license_url:'https://creativecommons.org/licenses/by/4.0/', license_version:'4.0' },
  ] }) };
};
const image = await searchComicImage({ panel:comic.pages[0].panels[0], request:imageRequest });
assert.equal(image.image.id, '1');
assert.equal(image.image.creator, 'Autor');
assert.equal(imageCalls, 1);
assert.deepEqual(await searchComicImage({
  panel:comic.pages[0].panels[0], used:['1'], request:imageRequest,
}), { error:'image_not_found' });
let cloudflareCalls = 0;
const accountId = 'a'.repeat(32);
const cloudflareRequest = async (url, opts) => {
  cloudflareCalls++;
  assert.equal(url, `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`);
  assert.equal(opts.headers.authorization, 'Bearer test-token');
  assert.equal(JSON.parse(opts.body).steps, 4);
  return { ok:true, json:async () => ({ success:true, result:{ image:'/9j/AAAA' } }) };
};
assert.deepEqual(await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0], accountId, apiToken:'test-token', request:cloudflareRequest,
}), { artwork:'data:image/jpeg;base64,/9j/AAAA' });
let selectedImageModel = '';
assert.deepEqual(await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0], accountId, apiToken:'test-token',
  model:'@cf/test-provider/test-image-model',
  request:async (url, opts) => {
    selectedImageModel = new URL(url).pathname.split('/ai/run/')[1];
    assert.equal(opts.headers.authorization, 'Bearer test-token');
    return { ok:true, json:async () => ({ success:true, result:{ image:'/9j/AAAA' } }) };
  },
}), { artwork:'data:image/jpeg;base64,/9j/AAAA' });
assert.equal(selectedImageModel, '@cf/test-provider/test-image-model');
assert.deepEqual(await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0], accountId:'bad', apiToken:'test-token', request:cloudflareRequest,
}), { error:'image_not_configured' });
assert.equal(cloudflareCalls, 1);

let calls = 0;
const request = async (url, opts) => {
  calls++;
  assert.equal(url, 'https://integrate.api.nvidia.com/v1/chat/completions');
  const body = JSON.parse(opts.body);
  assert.equal(body.model, COMIC_MODEL);
  const context = JSON.parse(body.messages[1].content);
  assert.equal(context.transcript, transcript.trim());
  assert.equal(context.summary, undefined);
  return { ok:true, json:async () => ({ choices:[{ finish_reason:'stop', message:{ content:JSON.stringify(comic) } }] }) };
};
const transcript = 'Aceasta este transcrierea poveștii testată pentru scenariul de comic. '.repeat(3);
const story = { title:'Test', summary:{ ro:'Rezumatul vechi nu este folosit.' } };
assert.deepEqual(await generateComic({ story, transcript, apiKey:'test', request }), { comic });
assert.equal(calls, 1);
assert.deepEqual(await generateComic({ story, transcript:'Prea scurt.', apiKey:'test', request }), { error:'insufficient_context' });
assert.equal(calls, 1);

const shorterComic = {
  pages:[2, 1, 2, 1].map((count, page) => ({
    panels:Array.from({ length:count }, (_, panel) => ({
      scene:`Scena mai scurtă ${page}-${panel}`, caption:'Un moment din poveste.',
      dialogue:[], search:'tulip flower',
    })),
  })),
};
let retryCalls = 0;
const progress = [];
const retried = await generateComic({
  story, transcript, apiKey:'test', model:'nvidia/test-model', retries:2,
  onProgress:item => progress.push(item),
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    assert.equal(body.model, 'nvidia/test-model');
    retryCalls++;
    const content = retryCalls <= 3 ? '{"unavailable":true}' : JSON.stringify(shorterComic);
    return { ok:true, json:async () => ({ choices:[{ finish_reason:'stop', message:{ content } }] }) };
  },
});
assert.equal(retryCalls, 4, 'initial attempt, configured retries, then one shorter-comic attempt');
assert.equal(retried.comic.pages.flatMap(page => page.panels).length, 6);
assert.deepEqual(progress.map(item => [item.phase, item.attempt]), [
  ['twelve-panels', 1], ['twelve-panels', 2], ['twelve-panels', 3], ['shorter-comic', 4],
]);
assert.equal(validateComic(shorterComic), null, 'shorter panels are accepted only in the fallback path');

console.log('Comic tests passed (mocked text response; no provider request).');
