import assert from 'node:assert/strict';
import {
  validateComic, generateComic, generateComicImage, searchComicImage,
  comicContinuityPrompt, COMIC_MODEL, DEFAULT_IMAGE_PROMPT,
  DEFAULT_COMIC_CONTINUITY_PROMPT, DEFAULT_COMIC_FORMAT_PROMPT, DEFAULT_COMIC_RETRY_PROMPT,
} from './story-comic.mjs';
import { COMIC_STYLES, DEFAULT_COMIC_STYLE } from '../src/comic-styles.js';
import { COMIC_TONES, DEFAULT_COMIC_TONE } from '../src/comic-tones.js';

assert.equal(COMIC_STYLES.length, 33, 'the style selector has thirty-three distinct choices');
assert.deepEqual(COMIC_STYLES.slice(10).map(style => style.id), [
  'gouasa', 'plastilina', 'miniaturi', 'pixel', 'cerate',
  'vitraliu', 'pasla', 'popup', 'animatie', 'art-nouveau', 'minecraft', 'super-mario',
  'studio-ghibli', 'dragon-ball-z', 'transformers', 'sonic', 'lorax', 'lego', 'spongebob',
  'cartoon-saloon', 'puppet-show', 'bobita-si-buburuza', 'real-world',
], 'new styles appear after the existing styles');
assert.ok(COMIC_STYLES.every(style => style.ro && style.en && style.descriptionRo && style.descriptionEn
  && style.textPrompt && style.imagePrompt), 'each style has localized copy and both generation prompts');
assert.equal(DEFAULT_COMIC_STYLE, 'acuarela', 'watercolor remains the current default style');
const realWorld = COMIC_STYLES.find(style => style.id === 'real-world');
assert.match(realWorld.imagePrompt, /Photorealistic live-action photograph/i);
assert.match(realWorld.imagePrompt, /No cartoons, animation/i);
assert.match(realWorld.imagePrompt, /species/i);
assert.equal(COMIC_TONES.length, 10, 'the story tone picker offers ten options');
assert.ok(COMIC_TONES.every(tone => tone.textPrompt && tone.imagePrompt),
  'each tone guides both comic text and illustrations');
assert.equal(DEFAULT_COMIC_TONE, 'bland');
assert.match(DEFAULT_IMAGE_PROMPT, /recurring character, object, and setting/);
assert.match(DEFAULT_IMAGE_PROMPT, /Keep each recurring object's shape, size, color, material/);
assert.match(DEFAULT_COMIC_CONTINUITY_PROMPT, /personaj, obiect și loc recurent/);
assert.match(DEFAULT_COMIC_FORMAT_PROMPT, /personajele, obiectele și locurile recurente/);
assert.match(DEFAULT_COMIC_RETRY_PROMPT, /personajele .* obiectele .* locurile/);

const continuity = [
  { id:'story-world', kind:'world', description:'Warm illustrated European village, soft green and ochre palette.' },
  { id:'ana', kind:'character', description:'A young girl with two dark braids and a red coat.' },
  { id:'red-basket', kind:'object', description:'A small woven basket with a red handle.' },
  { id:'kitchen', kind:'location', description:'A cozy kitchen with a white stove beside a square window.' },
];
const comic = { continuity, pages:Array.from({ length:4 }, (_, page) => ({
  panels:Array.from({ length:4 }, (_, panel) => ({
    scene:`Scena ${page}-${panel}`, alt:`Descriere ${page}-${panel}`,
    visual:'A child sees a small flower.', caption:'Se petrece ceva.',
    dialogue:['Ce surpriză!'], search:'flower illustration',
    continuityRefs:['ana', 'red-basket'],
  })),
})) };
function mockedTextResponse(body, generated = comic) {
  const isToneRewrite = body.messages[0].content.includes('Ești autor român de benzi desenate');
  const isProofreading = body.messages[0].content.includes('Ești corector de limbă română');
  const isPoetryReview = body.messages[0].content.includes('Ești evaluator independent de poezie');
  let requestPanels = [];
  try { requestPanels = JSON.parse(body.messages[1]?.content || '{}').panels || []; } catch {}
  const generatedPanels = generated.pages.flatMap(page => page.panels);
  const panels = requestPanels.length ? requestPanels : generatedPanels;
  const content = isPoetryReview
    ? JSON.stringify({ reviews:JSON.parse(body.messages[1].content).texts.map(({ panel, field, text }) => ({
      panel, field, accepted:!text.includes('un copac'),
      reason:text.includes('un copac') ? 'Soare și copac nu rimează.' : 'Versurile au rimă și sunt firești.',
    })) })
    : isToneRewrite
    ? JSON.stringify({ panels:panels.map(({ caption, dialogue = [] }) => ({
      caption, dialogue,
      toneEvidence:{
        caption:caption.slice(0, Math.min(20, caption.length)),
        dialogue:dialogue.map(line => line.slice(0, Math.min(20, line.length))),
      },
    })) })
    : isProofreading
      ? JSON.stringify({ panels:panels.map(({ caption, dialogue = [], toneEvidence }) => ({
        caption, dialogue,
        ...(toneEvidence ? {
          toneEvidence:{
            caption:caption.slice(0, Math.min(20, caption.length)),
            dialogue:dialogue.map(line => line.slice(0, Math.min(20, line.length))),
          },
        } : {}),
      })) })
      : JSON.stringify(generated);
  return { ok:true, json:async () => ({ choices:[{ finish_reason:'stop', message:{ content } }] }) };
}
assert.deepEqual(validateComic(comic), comic);
assert.ok(validateComic(comic, { requireContinuity:true }));
assert.equal(validateComic({ ...comic, continuity:undefined }, { requireContinuity:true }), null,
  'new generated comics require a shared visual continuity sheet');
assert.equal(validateComic({
  ...comic,
  pages:comic.pages.map((page, pageIndex) => ({
    panels:page.panels.map((panel, panelIndex) => pageIndex === 0 && panelIndex === 0
      ? { ...panel, continuityRefs:['missing-reference'] } : panel),
  })),
}, { requireContinuity:true }), null, 'panel references must resolve to known continuity anchors');
assert.deepEqual(comicContinuityPrompt(continuity, { continuityRefs:['ana'] }), [
  '- world (story-world): Warm illustrated European village, soft green and ochre palette.',
  '- character (ana): A young girl with two dark braids and a red coat.',
].join('\n'), 'each image receives the shared world and only the visible referenced elements');
assert.equal(validateComic({ pages:comic.pages.slice(0, 3) }), null);
assert.equal(validateComic({ pages:comic.pages.map(p => ({ panels:p.panels.slice(0, 2) })) }), null);
assert.equal(validateComic({
  pages:comic.pages.map((page, index) => ({ panels:index === 3 ? page.panels.slice(0, 3) : page.panels })),
}), null, 'a comic with fewer than 16 panels is rejected');
const repeatedCaption = validateComic({ pages:comic.pages.map((page, pageIndex) => ({
  panels:page.panels.map((panel, panelIndex) => pageIndex === 0 && panelIndex === 0 ? {
    ...panel, caption:'Era noapte. Iepurașul era fricos.', dialogue:['Iepurașul era fricos.'],
  } : panel),
})) });
assert.deepEqual(repeatedCaption.pages[0].panels[0].dialogue, [],
  'dialogue repeated inside the caption is omitted instead of shown twice');
const modelTenPages = {
  pages:Array.from({ length:10 }, (_, page) => ({
    panels:Array.from({ length:2 }, (_, panel) => ({
      scene:`Momentul ${page}-${panel}`, caption:'Scenă din poveste.', dialogue:[],
    })),
  })),
};
const normalizedTenPages = validateComic(modelTenPages);
assert.equal(normalizedTenPages.pages.length, 4, 'the UI always receives four normalized pages');
assert.deepEqual(normalizedTenPages.pages.map(page => page.panels.length), [4, 4, 4, 4]);
assert.equal(normalizedTenPages.pages.flatMap(page => page.panels).length, 16);
assert.equal(normalizedTenPages.pages[0].panels[0].scene, 'Momentul 0-0');
assert.equal(normalizedTenPages.pages[3].panels[3].scene, 'Momentul 9-1',
  'normalization keeps representative panels from the entire story in order');
const twoPagesOfThree = validateComic(modelTenPages, { pages:2, panelsPerPage:3 });
assert.equal(twoPagesOfThree.pages.length, 2, 'the requested page count is used');
assert.deepEqual(twoPagesOfThree.pages.map(page => page.panels.length), [3, 3],
  'every page receives the configured number of panels');
assert.equal(validateComic(modelTenPages, { pages:6, panelsPerPage:4 }), null,
  'a comic needs every requested panel');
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
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]).toString('base64');
const cloudflareRequest = async (url, opts) => {
  cloudflareCalls++;
  assert.equal(url, `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`);
  assert.equal(opts.headers.authorization, 'Bearer test-token');
  assert.equal(JSON.parse(opts.body).prompt.includes('Scena 0-0'), true);
  return { ok:true, json:async () => ({ success:true, result:{ image:jpeg } }) };
};
assert.deepEqual(await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0], accountId, apiToken:'test-token', request:cloudflareRequest,
}), { artwork:`data:image/jpeg;base64,${jpeg}` });
let selectedImageModel = '';
assert.deepEqual(await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0], accountId, apiToken:'test-token',
  model:'@cf/test-provider/test-image-model',
  request:async (url, opts) => {
    selectedImageModel = new URL(url).pathname.split('/ai/run/')[1];
    assert.equal(opts.headers.authorization, 'Bearer test-token');
    return { ok:true, json:async () => ({ success:true, result:{ image:jpeg } }) };
  },
}), { artwork:`data:image/jpeg;base64,${jpeg}` });
assert.equal(selectedImageModel, '@cf/test-provider/test-image-model');
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]).toString('base64');
let multipartModel = '';
assert.deepEqual(await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0], accountId, apiToken:'test-token',
  model:'@cf/black-forest-labs/flux-2-klein-4b',
  request:async (url, opts) => {
    multipartModel = new URL(url).pathname.split('/ai/run/')[1];
    assert.ok(opts.body instanceof FormData);
    assert.equal(opts.body.get('width'), '1024');
    assert.equal(opts.body.get('height'), '1024');
    assert.match(opts.body.get('prompt'), /Scena 0-0/);
    assert.equal(opts.headers['content-type'], undefined, 'fetch sets the multipart boundary');
    return { ok:true, json:async () => ({ success:true, result:{ image:png } }) };
  },
}), { artwork:`data:image/png;base64,${png}` });
assert.equal(multipartModel, '@cf/black-forest-labs/flux-2-klein-4b');
assert.deepEqual(await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0], accountId:'bad', apiToken:'test-token', request:cloudflareRequest,
}), { error:'image_not_configured' });
assert.equal(cloudflareCalls, 1);
const edenImageModel = 'edenai:image/generation/stabilityai/sd3.5-large';
const edenUniversalModel = 'edenai-universal:image/generation/ovhcloud/stable-diffusion-xl-base-v10';
let universalPayload;
assert.deepEqual(await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0],
  model:edenUniversalModel, edenApiKey:'test-eden-key',
  request:async (url, opts) => {
    assert.equal(url, 'https://api.edenai.run/v3/universal-ai');
    assert.equal(opts.headers.authorization, 'Bearer test-eden-key',
      'Universal AI uses the same EdenAI key as the existing image endpoint');
    universalPayload = JSON.parse(opts.body);
    return { ok:true, json:async () => ({ status:'success', output:{ items:[{ image:jpeg }] } }) };
  },
}), { artwork:`data:image/jpeg;base64,${jpeg}` });
assert.deepEqual(universalPayload, {
  model:'image/generation/ovhcloud/stable-diffusion-xl-base-v10',
  input:{ text:universalPayload.input.text, resolution:'1024x1024', num_images:1 },
});
assert.match(universalPayload.input.text, /Scena 0-0/);
let edenPayload;
assert.deepEqual(await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0], model:edenImageModel, edenApiKey:'test-eden-key',
  request:async (url, opts) => {
    assert.equal(url, 'https://api.edenai.run/v3/images/generations');
    assert.equal(opts.headers.authorization, 'Bearer test-eden-key');
    edenPayload = JSON.parse(opts.body);
    return { ok:true, json:async () => ({ data:[{ b64_json:jpeg }] }) };
  },
}), { artwork:`data:image/jpeg;base64,${jpeg}` });
assert.deepEqual(edenPayload, {
  model:'stabilityai/sd3.5-large',
  prompt:edenPayload.prompt, size:'1024x1024', n:1,
});
assert.match(edenPayload.prompt, /Scena 0-0/);
const edenPngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
let edenUrlFetched = false;
assert.deepEqual(await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0], model:edenImageModel, edenApiKey:'test-eden-key',
  request:async (url, opts) => {
    if (url === 'https://api.edenai.run/v3/images/generations')
      return { ok:true, json:async () => ({ data:[{ url:'https://media.edenai.run/generated/test.png' }] }) };
    edenUrlFetched = true;
    assert.equal(url, 'https://media.edenai.run/generated/test.png');
    assert.equal(opts.redirect, 'error');
    return { ok:true, arrayBuffer:async () => edenPngBytes };
  },
}), { artwork:`data:image/png;base64,${edenPngBytes.toString('base64')}` });
assert.equal(edenUrlFetched, true);
let pollinationsUrl;
const pollinationsBytes = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
assert.deepEqual(await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0],
  model:'pollinations:black-forest-labs/flux.1-schnell', pollinationsApiKey:'test-pollinations-key',
  request:async (url, opts) => {
    pollinationsUrl = new URL(url);
    assert.equal(opts.headers.authorization, 'Bearer test-pollinations-key');
    assert.equal(opts.headers.accept, 'image/*');
    const prompt = decodeURIComponent(new URL(url).pathname.split('/image/')[1]);
    assert.match(prompt, /A child sees a small flower/);
    assert.match(prompt, /Scene details: Scena 0-0/);
    assert.match(prompt, /Supporting visual anchor: flower illustration/);
    assert.doesNotMatch(prompt, /Story: Test/,
      'the story title is not allowed to override the scene in the default image prompt');
    assert.equal(pollinationsUrl.searchParams.get('width'), '1024');
    assert.equal(pollinationsUrl.searchParams.get('height'), '1024');
    return { ok:true, arrayBuffer:async () => pollinationsBytes };
  },
}), { artwork:`data:image/jpeg;base64,${pollinationsBytes.toString('base64')}` });
assert.equal(pollinationsUrl.hostname, 'gen.pollinations.ai');
assert.equal(pollinationsUrl.searchParams.get('model'), 'black-forest-labs/flux.1-schnell');
assert.equal(pollinationsUrl.searchParams.get('private'), 'true');
let resizedPromptUrl;
await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0],
  model:'pollinations:black-forest-labs/flux.1-schnell', pollinationsApiKey:'test-pollinations-key',
  resolution:'512x384',
  continuityPrompt:'- world (story-world): Same illustrated storybook world.',
  request:async url => {
    resizedPromptUrl = new URL(url);
    const prompt = decodeURIComponent(resizedPromptUrl.pathname.split('/image/')[1]);
    assert.match(prompt, /Same illustrated storybook world/);
    return { ok:true, arrayBuffer:async () => pollinationsBytes };
  },
});
assert.equal(resizedPromptUrl.searchParams.get('width'), '512');
assert.equal(resizedPromptUrl.searchParams.get('height'), '384');
let puterCall;
assert.deepEqual(await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0],
  model:'puter:black-forest-labs/flux-schnell', puterAuthToken:'mock-puter-token',
  puterClient:{ ai:{ txt2img:async (prompt, options) => {
    puterCall = { prompt, options };
    return { src:`data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0x00]).toString('base64')}` };
  } } },
}), { artwork:`data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0x00]).toString('base64')}` });
assert.equal(puterCall.options.model, 'black-forest-labs/flux-schnell');
assert.equal(puterCall.options.width, 1024);
assert.match(puterCall.prompt, /A child sees a small flower/);
assert.deepEqual(await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0],
  model:'puter:black-forest-labs/flux-schnell',
}), { error:'image_not_configured' });
assert.deepEqual(await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0], model:edenImageModel,
}), { error:'image_not_configured' });
assert.deepEqual(await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0], model:'pollinations:black-forest-labs/flux.1-schnell',
}), { error:'image_not_configured' });
let minimaxImageBody;
assert.deepEqual(await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0], model:'minimax:image-01',
  minimaxApiKey:'mock-minimax-key',
  request:async (url, opts) => {
    assert.equal(url, 'https://api.minimax.io/v1/image_generation');
    assert.equal(opts.headers.authorization, 'Bearer mock-minimax-key');
    minimaxImageBody = JSON.parse(opts.body);
    return { ok:true, json:async () => ({ base_resp:{ status_code:0 }, data:{ image_base64:[jpeg] } }) };
  },
}), { artwork:`data:image/jpeg;base64,${jpeg}` });
assert.equal(minimaxImageBody.model, 'image-01');
assert.equal(minimaxImageBody.response_format, 'base64');
const minimaxPngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
let minimaxH3Payload;
assert.deepEqual(await generateComicImage({
  story:{ title:'Test' }, panel:comic.pages[0].panels[0], model:'minimax:MiniMax-H3-Image',
  minimaxApiKey:'mock-minimax-key',
  request:async (url, opts) => {
    if (url === 'https://api.minimax.io/v1/images/generations') {
      minimaxH3Payload = JSON.parse(opts.body);
      assert.equal(opts.headers.authorization, 'Bearer mock-minimax-key');
      return { ok:true, json:async () => ({ data:[{ url:'https://cdn.minimax.io/mock.png' }] }) };
    }
    assert.equal(url, 'https://cdn.minimax.io/mock.png');
    assert.equal(opts.redirect, 'error');
    return { ok:true, arrayBuffer:async () => minimaxPngBytes };
  },
}), { artwork:`data:image/png;base64,${minimaxPngBytes.toString('base64')}` });
assert.equal(minimaxH3Payload.model, 'MiniMax-H3-Image');
assert.equal(minimaxH3Payload.response_format, 'url');
let customImagePrompt;
await generateComicImage({
  story:{ title:'Titlu' }, panel:{ scene:'O scenă' },
  promptTemplate:'{{story_title}} — {{scene}}', accountId:'a'.repeat(32), apiToken:'mock',
  continuityPrompt:'- world (story-world): Shared visual setting.',
  request:async (url, opts) => {
    customImagePrompt = JSON.parse(opts.body).prompt;
    return { ok:false, status:503 };
  },
});
assert.equal(customImagePrompt, 'Titlu — O scenă Stable visual details shared across this story: - world (story-world): Shared visual setting.');
let calls = 0;
const request = async (url, opts) => {
  calls++;
  assert.equal(url, 'https://integrate.api.nvidia.com/v1/chat/completions');
  const body = JSON.parse(opts.body);
  assert.equal(body.model, COMIC_MODEL);
  const context = JSON.parse(body.messages[1].content);
  assert.equal(context.transcript, transcript.trim());
  assert.equal(context.summary, undefined);
  return mockedTextResponse(body);
};
const transcript = 'Aceasta este transcrierea poveștii testată pentru scenariul de comic. '.repeat(3);
const story = { title:'Test', summary:{ ro:'Rezumatul vechi nu este folosit.' } };
const rateLimited = await generateComic({
  story, transcript, provider:'minimax-coding-plan', minimaxApiKey:'test-minimax-key',
  model:'MiniMax-M3',
  request:async () => ({
    ok:false, status:429,
    headers:new Headers({ 'retry-after':'90' }),
  }),
});
assert.equal(rateLimited.error, 'provider_unavailable');
assert.equal(rateLimited.diagnostic.attempts[0].httpStatus, 429);
assert.equal(rateLimited.diagnostic.attempts[0].retryAfterSeconds, 90,
  'provider retry instructions are retained for the user-facing message');
const imageRateLimited = await generateComicImage({
  story, panel:{ scene:'Scena de probă', search:'storybook' },
  provider:'pollinations', pollinationsApiKey:'test-image-key', model:'pollinations:flux',
  request:async () => ({
    ok:false, status:429,
    headers:new Headers({ 'retry-after':'45' }),
  }),
});
assert.deepEqual(imageRateLimited, {
  error:'image_rate_limit', httpStatus:429, retryAfterSeconds:45,
});
await generateComic({
  story, transcript, apiKey:'test', style:{ id:'balon', textPrompt:'GÂNDURI TEST PENTRU STIL' },
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    assert.match(body.messages[0].content, /GÂNDURI TEST PENTRU STIL/,
      'selected style is passed directly to the text model');
    return mockedTextResponse(body);
  },
});
let styledImagePrompt;
await generateComicImage({
  story, panel:{ scene:'Ana aleargă la fereastră', visual:'Ana runs to a window', search:'winter window' },
  style:{ imagePrompt:'Distinctive comic ink style' },
  provider:'cloudflare', accountId:'c'.repeat(32), apiToken:'mock',
  request:async (_url, opts) => {
    styledImagePrompt = JSON.parse(opts.body).prompt;
    return { ok:false, status:503 };
  },
});
assert.match(styledImagePrompt, /Distinctive comic ink style/,
  'selected style is passed directly to the image model');
let tonedImagePrompt = '';
await generateComicImage({
  story, panel:{ scene:'Ana privește floarea', visual:'Ana looks at a flower' },
  tone:{ imagePrompt:'TEST gentle lavender light' },
  provider:'cloudflare', accountId:'c'.repeat(32), apiToken:'mock',
  request:async (_url, opts) => {
    tonedImagePrompt = JSON.parse(opts.body).prompt;
    return { ok:false, status:503 };
  },
});
assert.match(tonedImagePrompt, /TEST gentle lavender light/,
  'the selected story tone is included in image-generation prompts');
let legacyImagePrompt = '';
await generateComicImage({
  story, panel:{ scene:'Ana privește floarea', visual:'Ana looks at a flower' },
  continuityPrompt:'- character (ana): red coat', continuityEnabled:false,
  provider:'cloudflare', accountId:'c'.repeat(32), apiToken:'mock',
  request:async (_url, opts) => {
    legacyImagePrompt = JSON.parse(opts.body).prompt;
    return { ok:false, status:503 };
  },
});
assert.doesNotMatch(legacyImagePrompt, /character \(ana\)|continuity notes|fixed character model sheets/,
  'disabled continuity removes character references from image prompts');
assert.deepEqual(await generateComic({ story, transcript, apiKey:'test', request }), { comic });
assert.equal(calls, 2, 'generation and proofreading are separate AI requests');
const sixPanelComic = { continuity, pages:Array.from({ length:2 }, (_, page) => ({
  panels:Array.from({ length:3 }, (_, panel) => ({
    scene:`Scena ${page}-${panel}`, alt:`Descriere ${page}-${panel}`,
    visual:'A child sees a small flower.', caption:'Se petrece ceva.',
    dialogue:['Ce surpriză!'], search:'flower illustration',
    continuityRefs:['ana', 'red-basket'],
  })),
})) };
assert.deepEqual(validateComic(sixPanelComic, { pages:2, panelsPerPage:3 }), sixPanelComic);
let customSystemPrompt = '', customTokens = 0;
const customStructure = await generateComic({
  story, transcript, apiKey:'test', pages:2, panelsPerPage:3,
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    customTokens = body.max_tokens;
    if (!body.messages[0].content.includes('Ești corector de limbă română'))
      customSystemPrompt = body.messages[0].content;
    return mockedTextResponse(body, sixPanelComic);
  },
});
assert.deepEqual(customStructure, { comic:sixPanelComic });
assert.deepEqual(customStructure.comic.pages.map(page => page.panels.length), [3, 3]);
assert.match(customSystemPrompt, /exact 6 panouri distincte/);
assert.match(customSystemPrompt, /STRUCTURĂ OBLIGATORIE A COMICULUI/);
assert.match(customSystemPrompt, /2 pagini, cu câte 3 panouri pe pagină/);
assert.equal(customTokens, 3500, 'a shorter comic keeps the original answer budget');
const twentyPanelComic = { continuity, pages:Array.from({ length:5 }, (_, page) => ({
  panels:Array.from({ length:4 }, (_, panel) => ({
    scene:`Scena ${page}-${panel}`, alt:`Descriere ${page}-${panel}`,
    visual:'A child sees a small flower.', caption:'Se petrece ceva.',
    dialogue:['Ce surpriză!'], search:'flower illustration',
    continuityRefs:['ana', 'red-basket'],
  })),
})) };
let longerTokens = 0;
const longerComic = await generateComic({
  story, transcript, apiKey:'test', pages:5, panelsPerPage:4,
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    longerTokens = body.max_tokens;
    return mockedTextResponse(body, twentyPanelComic);
  },
});
assert.deepEqual(longerComic.comic.pages.map(page => page.panels.length), [4, 4, 4, 4, 4]);
assert.equal(longerTokens, 4375, 'a longer comic gets a proportionally larger answer budget');
let defaultSystemPrompt = '';
await generateComic({
  story, transcript, apiKey:'test',
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (!body.messages[0].content.includes('Ești corector de limbă română'))
      defaultSystemPrompt = body.messages[0].content;
    return mockedTextResponse(body);
  },
});
assert.match(defaultSystemPrompt, /exact 16 panouri distincte/);
assert.doesNotMatch(defaultSystemPrompt, /STRUCTURĂ OBLIGATORIE A COMICULUI/,
  'the default four-by-four comic keeps its original prompt');
const legacyComic = structuredClone(comic);
delete legacyComic.continuity;
for (const panel of legacyComic.pages.flatMap(page => page.panels)) delete panel.continuityRefs;
let disabledContinuitySystem = '';
const withoutContinuity = await generateComic({
  story, transcript, apiKey:'test', continuityEnabled:false,
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (!body.messages[0].content.includes('Ești corector de limbă română'))
      disabledContinuitySystem = body.messages[0].content;
    return mockedTextResponse(body, legacyComic);
  },
});
assert.ok(withoutContinuity.comic, 'comics can be generated without continuity data when disabled');
assert.doesNotMatch(disabledContinuitySystem, /fișă vizuală canonică|continuityRefs/,
  'disabled continuity restores the old text-generation format');
let toneSystemPrompt = '', toneProofreadingPrompt = '', toneRewritePrompt = '', toneRewriteRequests = 0;
const tonedComic = await generateComic({
  story, transcript, apiKey:'test', tone:COMIC_TONES.find(tone => tone.id === 'amuzant'),
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (body.messages[0].content.includes('Ești autor român de benzi desenate')) {
      toneRewriteRequests++;
      toneRewritePrompt = body.messages[0].content;
    } else if (body.messages[0].content.includes('Ești corector de limbă română'))
      toneProofreadingPrompt = body.messages[0].content;
    else if (body.messages[0].content.includes('TON AMUZANT'))
      toneSystemPrompt = body.messages[0].content;
    return mockedTextResponse(body);
  },
});
assert.deepEqual(tonedComic.comic.pages, comic.pages);
assert.match(toneSystemPrompt, /TON AMUZANT/);
assert.match(toneSystemPrompt, /FIECĂRUI panou/);
assert.match(toneSystemPrompt, /CERINȚĂ OBLIGATORIE, NU SUGESTIE/,
  'the selected tone must be an enforceable writing requirement, not a mild suggestion');
assert.match(toneSystemPrompt, /Formulările neutre sau doar descriptive nu sunt acceptate/);
assert.match(toneSystemPrompt, /Nu păstra verbatim replici neutre din transcriere/,
  'neutral quoted dialogue must be rephrased to express the selected tone');
assert.ok(toneSystemPrompt.indexOf('Regulă obligatorie de limbă') < toneSystemPrompt.indexOf('CERINȚĂ OBLIGATORIE'),
  'the explicit selected-tone requirement must not be subordinated to generic language instructions');
assert.ok(toneSystemPrompt.lastIndexOf('CERINȚĂ OBLIGATORIE') > toneSystemPrompt.indexOf('Returnează un singur obiect JSON'),
  'the selected tone must also follow and override generic format instructions');
assert.match(toneSystemPrompt, /română firească și corectă gramatical/);
assert.match(toneSystemPrompt, /„i se spunea”, nu „îi se spunea”/);
assert.match(toneProofreadingPrompt, /TON AMUZANT/,
  'the proofreader must receive the selected tone instead of only being told to preserve it');
assert.match(toneProofreadingPrompt, /FIECĂRUI panou/);
assert.match(toneProofreadingPrompt, /Dacă textul nu exprimă clar tonul ales, reformulează-l/i,
  'the proofreader must strengthen panels whose tone became weak');
assert.match(toneProofreadingPrompt, /rescriere obligatorie de stil/,
  'proofreading must actively rewrite neutral text to express the selected tone');
assert.match(toneProofreadingPrompt, /nu păstra verbatim o replică neutră/,
  'proofreading must not leave source dialogue neutral just because it is grammatical');
assert.match(toneProofreadingPrompt, /Păstrează sensul comunicat și faptele/);
assert.match(toneProofreadingPrompt, /colecția mea e atât de mică, încât încape într-un punct/i,
  'humor proofreading includes a natural Romanian example of a tone-bearing dialogue rewrite');
assert.match(toneProofreadingPrompt, /fără să elimini poanta ori comparația/,
  'final proofreading must preserve the joke while correcting Romanian');
assert.match(toneRewritePrompt, /Ești autor român de benzi desenate/);
assert.match(toneRewritePrompt, /FIECARE text, citit singur, trebuie să conțină o formulare clar amuzantă/);
assert.match(toneRewritePrompt, /română idiomatică, simplă și corectă/);
assert.match(toneRewritePrompt, /toneEvidence/);
assert.equal(toneRewriteRequests, 4, 'tone rewriting works in four-panel batches to review each line carefully');
let invalidToneEvidenceCalls = 0;
const rejectedToneRewrite = await generateComic({
  story, transcript, apiKey:'test', tone:COMIC_TONES.find(tone => tone.id === 'amuzant'),
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (!body.messages[0].content.includes('Ești autor român de benzi desenate'))
      return mockedTextResponse(body);
    invalidToneEvidenceCalls++;
    const panels = JSON.parse(body.messages[1].content).panels.map(({ caption, dialogue = [] }) => ({
      caption, dialogue,
      toneEvidence:{ caption:'această expresie nu există', dialogue:dialogue.map(() => 'această expresie nu există') },
    }));
    return {
      ok:true,
      json:async () => ({ choices:[{ finish_reason:'stop', message:{ content:JSON.stringify({ panels }) } }] }),
    };
  },
});
assert.equal(invalidToneEvidenceCalls, 8, 'invalid tone evidence gets one retry in each batch');
assert.equal(rejectedToneRewrite.comic.toneRewriteDiagnostic.partial, true,
  'a rewrite without humorous evidence is not silently treated as a successful tone pass');
assert.equal(rejectedToneRewrite.comic.pages[0].panels[0].caption, comic.pages[0].panels[0].caption,
  'an unrepaired panel retains its original text');
const poeticTone = COMIC_TONES.find(tone => tone.id === 'poetic');
assert.match(poeticTone.textPrompt, /versuri scurte/);
assert.match(poeticTone.textPrompt, /rimă/);
const poeticPrompts = [];
const rhymingCaption = 'Pe drum pornește ușor,\nCu pasul lui călător.';
const rhymingDialogue = 'Ce floare minunată,\nCu rouă presărată!';
const poeticResult = await generateComic({
  story, transcript, apiKey:'test', tone:{ ...poeticTone, textPrompt:'Instrucțiune personalizată.' },
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    poeticPrompts.push(body.messages[0].content);
    if (body.messages[0].content.includes('Ești autor român de benzi desenate')) {
      const panels = JSON.parse(body.messages[1].content).panels.map(panel => ({
        caption:rhymingCaption,
        dialogue:panel.dialogue.map(() => rhymingDialogue),
        toneEvidence:{
          caption:rhymingCaption,
          dialogue:panel.dialogue.map(() => rhymingDialogue),
        },
      }));
      return { ok:true, json:async () => ({ choices:[{ finish_reason:'stop', message:{ content:JSON.stringify({ panels }) } }] }) };
    }
    return mockedTextResponse(body);
  },
});
assert.ok(poeticResult.comic);
assert.ok(!poeticPrompts.some(prompt => prompt.includes('Ești evaluator independent de poezie')),
  'the poetry verifier is removed entirely');
assert.ok(poeticPrompts.some(prompt => /ultimele cuvinte ale versurilor trebuie să rimeze/i.test(prompt)),
  'poetry instructions remain mandatory even with a customized tone prompt');
assert.ok(poeticPrompts.some(prompt => /nu baza rima pe alte panouri/i.test(prompt)));
assert.equal(poeticResult.comic.pages[0].panels[0].caption, rhymingCaption);
assert.equal(poeticResult.comic.pages[0].panels[0].dialogue[0], rhymingDialogue);
let poeticRewriteCalls = 0;
const poeticProse = await generateComic({
  story, transcript, apiKey:'test', tone:poeticTone,
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (body.messages[0].content.includes('Ești autor român de benzi desenate')) poeticRewriteCalls++;
    return mockedTextResponse(body);
  },
});
assert.ok(!poeticProse.comic.toneRewriteSkipped,
  'without the verifier, tone rewrite output is accepted on structural validity alone');
assert.equal(poeticRewriteCalls, 4, 'one structurally-valid rewrite per four-panel batch');
for (const retries of [0, 5]) {
  let writes = 0;
  const limited = await generateComic({
    story, transcript, apiKey:'test', tone:poeticTone, retries,
    request:async (_url, opts) => {
      const body = JSON.parse(opts.body);
      if (body.messages[0].content.includes('Ești autor român de benzi desenate')) writes++;
      return mockedTextResponse(body);
    },
  });
  assert.equal(writes, 4, `retries stay unused with ${retries} configured when the rewrite is structurally valid`);
  assert.ok(!limited.comic.toneRewriteSkipped);
}
const nonRhyming = await generateComic({
  story, transcript, apiKey:'test', tone:poeticTone,
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (!body.messages[0].content.includes('Ești autor român de benzi desenate'))
      return mockedTextResponse(body);
    const panels = JSON.parse(body.messages[1].content).panels.map(panel => ({
      caption:'Păsările zboară spre soare,\nCopilul privește un copac.',
      dialogue:panel.dialogue.map(() => rhymingDialogue),
      toneEvidence:{
        caption:'Păsările zboară spre soare,\nCopilul privește un copac.',
        dialogue:panel.dialogue.map(() => rhymingDialogue),
      },
    }));
    return { ok:true, json:async () => ({ choices:[{ finish_reason:'stop', message:{ content:JSON.stringify({ panels }) } }] }) };
  },
});
assert.ok(!nonRhyming.comic.toneRewriteSkipped,
  'rhyme quality is no longer gated; the configured model output is kept');
assert.equal(nonRhyming.comic.pages[0].panels[0].caption, 'Păsările zboară spre soare,\nCopilul privește un copac.');
let creativeTonePrompt = '';
const creativeTonedComic = await generateComic({
  story, transcript, storyFreedom:'light', apiKey:'test',
  tone:COMIC_TONES.find(tone => tone.id === 'amuzant'),
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (!body.messages[0].content.includes('Ești corector de limbă română')
      && !body.messages[0].content.includes('Ești autor român de benzi desenate'))
      creativeTonePrompt = body.messages[0].content;
    return mockedTextResponse(body);
  },
});
assert.deepEqual(creativeTonedComic.comic.pages, comic.pages);
assert.match(creativeTonePrompt, /TON AMUZANT/);
assert.match(creativeTonePrompt, /CERINȚĂ OBLIGATORIE, NU SUGESTIE/,
  'creative stories must obey the same strong selected-tone requirement');
const typoComic = structuredClone(comic);
typoComic.pages[0].panels[0].caption = 'La cuptorul cu microonde.';
let correctionPrompt = '';
const proofreadResult = await generateComic({
  story, transcript, apiKey:'test',
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (!body.messages[0].content.includes('Ești corector de limbă română'))
      return mockedTextResponse(body, typoComic);
    correctionPrompt = body.messages[0].content;
    const panels = typoComic.pages.flatMap(page => page.panels)
      .map(({ caption, dialogue }) => ({ caption, dialogue }));
    panels[0].caption = 'La cuptorul cu microunde.';
    return { ok:true, json:async () => ({ choices:[{
      finish_reason:'stop', message:{ content:JSON.stringify({ panels }) },
    }] }) };
  },
});
assert.match(correctionPrompt, /Ești corector de limbă română/);
assert.match(correctionPrompt, /nu „la cuptorul cu microonde”/);
assert.equal(proofreadResult.comic.pages[0].panels[0].caption, 'La cuptorul cu microunde.');
assert.equal(proofreadResult.comic.pages[0].panels[0].scene, comic.pages[0].panels[0].scene,
  'proofreading cannot alter generated scene facts');
let miniMaxAttempts = 0;
const miniMaxComic = await generateComic({
  story, transcript, provider:'minimax-coding-plan', minimaxApiKey:'test-minimax-key',
  model:'MiniMax-M3',
  request:async (url, opts) => {
    assert.equal(url, 'https://api.minimax.io/v1/chat/completions');
    assert.equal(opts.headers.authorization, 'Bearer test-minimax-key');
    const body = JSON.parse(opts.body);
    assert.equal(body.max_completion_tokens, 12000);
    assert.equal(body.max_tokens, undefined);
    assert.deepEqual(body.thinking, { type:'disabled' });
    assert.equal(body.reasoning_split, true);
    miniMaxAttempts++;
    const response = mockedTextResponse(body);
    if (body.messages[0].content.includes('Ești corector de limbă română')) return response;
    return { ...response, json:async () => ({ choices:[{
      finish_reason:'stop', message:{ content:`<think>private reasoning</think>\n${JSON.stringify(comic)}` },
    }] }) };
  },
});
assert.deepEqual(miniMaxComic, { comic });
assert.equal(miniMaxAttempts, 2, 'MiniMax-M3 reasoning is disabled for both requests');
let thinkTruncationCalls = 0;
const retriedThinkTruncation = await generateComic({
  story, transcript, provider:'minimax-coding-plan', minimaxApiKey:'test-minimax-key',
  model:'MiniMax-M3.1-Flash', retries:0,
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    assert.equal(body.reasoning_split, true);
    assert.equal(body.thinking, undefined, 'always-thinking MiniMax models are not sent an unsupported disable flag');
    if (thinkTruncationCalls++ === 0)
      return { ok:true, status:200, json:async () => ({ choices:[{
        finish_reason:'length', message:{ content:'<think>unfinished private reasoning</think>{"pages":[' },
      }] }) };
    assert.ok(!JSON.stringify(body.messages).includes('<think>'),
      'retry conversation does not include MiniMax thinking text');
    return mockedTextResponse(body);
  },
});
assert.deepEqual(retriedThinkTruncation, { comic });
assert.equal(thinkTruncationCalls, 3, 'truncated JSON is retried, then proofread without including think text');
let cloudflareTextBody;
assert.deepEqual(await generateComic({
  story, transcript, cloudflareAccountId:'c'.repeat(32), cloudflareApiToken:'test-cloudflare-token',
  model:'@cf/meta/llama-3.1-8b-instruct',
  request:async (url, opts) => {
    assert.equal(url, `https://api.cloudflare.com/client/v4/accounts/${'c'.repeat(32)}/ai/v1/chat/completions`);
    assert.equal(opts.headers.authorization, 'Bearer test-cloudflare-token');
    cloudflareTextBody = JSON.parse(opts.body);
    assert.equal(cloudflareTextBody.model, '@cf/meta/llama-3.1-8b-instruct');
    assert.equal('chat_template_kwargs' in cloudflareTextBody, false);
    return mockedTextResponse(cloudflareTextBody);
  },
}), { comic });
let edenTextModel = '';
assert.deepEqual(await generateComic({
  story, transcript, provider:'edenai',
  model:'edenai:ovhcloud/Olala-v1.0-mini-7A1B', edenApiKey:'mock-eden-key',
  request:async (url, opts) => {
    assert.equal(url, 'https://api.edenai.run/v3/chat/completions');
    assert.equal(opts.headers.authorization, 'Bearer mock-eden-key');
    edenTextModel = JSON.parse(opts.body).model;
    return mockedTextResponse(JSON.parse(opts.body));
  },
}), { comic });
assert.equal(edenTextModel, 'ovhcloud/Olala-v1.0-mini-7A1B');
assert.deepEqual(await generateComic({
  story, transcript, model:'@cf/meta/llama-3.1-8b-instruct',
}), { error:'not_configured' });
assert.deepEqual(await generateComic({ story, transcript:'Prea scurt.', apiKey:'test', request }), { error:'insufficient_context' });
assert.equal(calls, 2);

const fallbackComic = {
  continuity,
  pages:Array.from({ length:4 }, (_, page) => ({
    panels:Array.from({ length:4 }, (_, panel) => ({
      scene:`Scena mai scurtă ${page}-${panel}`, caption:'Un moment din poveste.',
      dialogue:[], search:'tulip flower', continuityRefs:['ana'],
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
    const content = retryCalls <= 3 ? '{"unavailable":true}'
      : body.messages[0].content.includes('Ești corector de limbă română')
        ? JSON.stringify({ panels:fallbackComic.pages.flatMap(page => page.panels)
          .map(({ caption, dialogue = [] }) => ({ caption, dialogue })) })
        : JSON.stringify(fallbackComic);
    return { ok:true, json:async () => ({ choices:[{ finish_reason:'stop', message:{ content } }] }) };
  },
});
assert.equal(retryCalls, 5, 'generation attempts finish before a separate proofreading request');
assert.equal(retried.comic.pages.flatMap(page => page.panels).length, 16);
assert.deepEqual(progress.filter(item => !item.outcome).map(item => [item.phase, item.attempt]), [
  ['sixteen-panels', 1], ['sixteen-panels', 2], ['sixteen-panels', 3], ['final-attempt', 4],
  ['proofreading', 5],
]);
assert.deepEqual(progress.filter(item => item.outcome).map(item => [item.attempt, item.outcome.schemaValid]),
  [[1, false], [2, false], [3, false]], 'each rejected script attempt reports why it was retried');
assert.ok(progress.filter(item => item.outcome).every(item => typeof item.outcome.reason === 'string'
  && item.outcome.reason), 'the rejection reason is recorded');
assert.deepEqual(retried.comic.pages.map(page => page.panels.length), [4, 4, 4, 4]);
assert.ok(validateComic(fallbackComic));
let networkCalls = 0;
assert.deepEqual(await generateComic({
  story, transcript, apiKey:'test', retries:0,
  request:async (_url, opts) => {
    if (networkCalls++ === 0) throw new TypeError('fetch failed');
    return mockedTextResponse(JSON.parse(opts.body));
  },
}), { comic }, 'a dropped connection is retried instead of ending the comic');
assert.equal(networkCalls, 3, 'the retried request then finishes generation and proofreading');
let unavailableAttempts = 0;
const unavailableComic = await generateComic({
  story, transcript, apiKey:'test', retries:0,
  request:async () => {
    unavailableAttempts++;
    return { ok:true, json:async () => ({
      choices:[{ finish_reason:'stop', message:{ content:'{"unavailable":true}' } }],
    }) };
  },
});
assert.equal(unavailableComic.error, 'insufficient_context',
  'the final attempt reports insufficient context rather than returning a comic with fewer than 16 panels');
assert.equal(unavailableAttempts, 2);
let badResponseCalls = 0;
const badResponse = await generateComic({
  story, transcript, apiKey:'test', retries:0,
  request:async () => {
    badResponseCalls++;
    return { ok:true, json:async () => ({ choices:[{ finish_reason:'stop', message:{ content:'not JSON' } }] }) };
  },
});
assert.equal(badResponse.error, 'invalid_response');
assert.equal(badResponse.diagnostic.attempts.length, 2);
assert.equal(badResponse.diagnostic.attempts[1].phase, 'final-attempt');
assert.equal(badResponse.diagnostic.attempts[1].jsonParsed, false);
assert.equal(badResponse.diagnostic.attempts[1].responseCharacters, 8);
assert.equal(badResponse.diagnostic.attempts[1].responseExcerpt, 'not JSON');
assert.equal(badResponseCalls, 2);
const wrongPanels = {
  continuity,
  pages:comic.pages.map(page => ({ panels:page.panels.map(panel => ({ ...panel })) })),
};
wrongPanels.pages[0].panels[2].caption = '';
const invalidSchema = await generateComic({
  story, transcript, provider:'minimax-coding-plan', minimaxApiKey:'test-minimax-key',
  model:'MiniMax-M3', retries:0,
  request:async () => ({ ok:true, status:200, json:async () => ({ choices:[{
    finish_reason:'stop',
    message:{ content:`<think>private reasoning</think>${JSON.stringify(wrongPanels)}` },
  }] }) }),
});
assert.equal(invalidSchema.error, 'invalid_response');
assert.equal(invalidSchema.diagnostic.attempts[0].thinkBlocksRemoved, 1);
assert.equal(invalidSchema.diagnostic.attempts[0].validation.reason, 'invalid_caption');
assert.deepEqual(invalidSchema.diagnostic.attempts[0].validation.panelIssues, [
  { page:1, panel:3, reason:'invalid_caption' },
]);
assert.ok(invalidSchema.diagnostic.attempts[0].responseExcerpt.startsWith('{"continuity":'));
assert.equal(invalidSchema.diagnostic.attempts[0].responseTruncated, true);

// Another structure asks the model for its own numbers everywhere and tells it to split existing
// moments instead of refusing when the story has fewer moments than panels.
const twentyFourPanelComic = { continuity, pages:Array.from({ length:3 }, (_, page) => ({
  panels:Array.from({ length:8 }, (_, panel) => ({
    scene:`Scena ${page}-${panel}`, alt:`Descriere ${page}-${panel}`,
    visual:'A child sees a small flower.', caption:'Se petrece ceva.',
    dialogue:['Ce surpriză!'], search:'flower illustration',
    continuityRefs:['ana', 'red-basket'],
  })),
})) };
const structurePrompts = [];
const twentyFourPanels = await generateComic({
  story, transcript, apiKey:'test', pages:3, panelsPerPage:8,
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (!body.messages[0].content.includes('Ești corector de limbă română'))
      structurePrompts.push({ system:body.messages[0].content, user:body.messages[1]?.content ?? '' });
    return mockedTextResponse(body, twentyFourPanelComic);
  },
});
assert.deepEqual(twentyFourPanels.comic.pages.map(page => page.panels.length), [8, 8, 8]);
const twentyFourPrompt = structurePrompts[0].system;
assert.match(twentyFourPrompt, /exact 24 momente vizuale distincte/);
assert.match(twentyFourPrompt, /3 pagini, cu câte 8 panouri pe pagină/);
assert.match(twentyFourPrompt, /pentru toate cele 24 panouri/);
assert.doesNotMatch(twentyFourPrompt, /\b16\b/, 'a prompt for another structure no longer mentions sixteen panels');
assert.doesNotMatch(twentyFourPrompt, /4 pagini/);
assert.doesNotMatch(twentyFourPrompt, /returnează \{"unavailable":true\}/,
  'the model is no longer told to refuse when the story has fewer moments');
assert.match(twentyFourPrompt, /împarte momentele existente în mai multe panouri/);
assert.match(twentyFourPrompt, /fără a inventa fapte noi/);

// A model that still returns fewer panels gets feedback for the requested count, the final attempt no
// longer invites a refusal, and the reader learns that the story is too short for the chosen pages.
const shortPrompts = [];
const tooShort = await generateComic({
  story, transcript, apiKey:'test', pages:3, panelsPerPage:8, retries:1,
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    shortPrompts.push({ system:body.messages[0].content, user:body.messages[1]?.content ?? '' });
    return { ok:true, json:async () => ({ choices:[{
      finish_reason:'stop', message:{ content:JSON.stringify(sixPanelComic) },
    }] }) };
  },
});
assert.equal(tooShort.error, 'story_too_short');
assert.equal(tooShort.diagnostic.reason, 'story_too_short_for_structure');
assert.deepEqual(tooShort.diagnostic.structure, { pages:3, panelsPerPage:8, panels:24 });
assert.equal(shortPrompts.length, 3, 'two attempts and the final attempt');
assert.match(shortPrompts[1].user, /Răspunsul avea 6 panouri; trebuie exact 24\./);
assert.match(shortPrompts[1].user, /împarte momentele existente în mai multe panouri/);
assert.doesNotMatch(shortPrompts[1].user, /returnează \{"unavailable":true\}/);
assert.doesNotMatch(shortPrompts[2].system, /Dacă nu poți susține toate cele 16 momente/);
assert.match(shortPrompts[2].system, /împarte momentele existente în mai multe panouri/);
const declinedStructure = await generateComic({
  story, transcript, apiKey:'test', pages:3, panelsPerPage:8, retries:0,
  request:async () => ({ ok:true, json:async () => ({ choices:[{
    finish_reason:'stop', message:{ content:'{"unavailable":true}' },
  }] }) }),
});
assert.equal(declinedStructure.error, 'story_too_short');


const cliReply = content => ({ response:Response.json({ choices:[{ finish_reason:'stop', message:{ content } }] }) });
const cliPanels = generated => JSON.stringify({ panels:generated.pages.flatMap(page => page.panels)
  .map(({ caption, dialogue }) => ({ caption, dialogue })) });
const cliComicRequest = (generated, seen) => async options => {
  seen.push(options.timeoutMs);
  return cliReply(options.prompt.includes('Ești corector de limbă română')
    ? cliPanels(generated) : JSON.stringify(generated));
};
const longerBudgets = [];
assert.ok((await generateComic({
  story, transcript, provider:'codex-cli', model:null, pages:3, panelsPerPage:8, timeoutSeconds:90,
  cliRequest:cliComicRequest(twentyFourPanelComic, longerBudgets),
})).comic);
assert.deepEqual(longerBudgets, [135000, 135000],
  'a twenty-four panel comic gets time in proportion to the panels it returns');
const sixteenBudgets = [];
assert.ok((await generateComic({
  story, transcript, provider:'codex-cli', model:null, timeoutSeconds:90,
  cliRequest:cliComicRequest(comic, sixteenBudgets),
})).comic);
assert.deepEqual(sixteenBudgets, [90000, 90000], 'a sixteen-panel comic keeps the configured budget');

let truncatedCalls = 0;
const tokenBudgets = [];
const retriedTruncation = await generateComic({
  story, transcript, apiKey:'test', pages:3, panelsPerPage:8, maxOutputTokens:100000,
  request:async (_url, options) => {
    const body = JSON.parse(options.body);
    tokenBudgets.push(body.max_tokens);
    truncatedCalls++;
    if (truncatedCalls === 1)
      return { ok:true, json:async () => ({ choices:[{
        finish_reason:'length', message:{ content:'{"continuity":' },
      }] }) };
    return mockedTextResponse(body, twentyFourPanelComic);
  },
});
assert.ok(retriedTruncation.comic, 'a truncated answer is retried with a larger token budget');
assert.deepEqual(tokenBudgets.slice(0, 2), [100000, 200000],
  'the configured token limit is respected and the retry doubles it');

let timeoutCalls = 0;
const retriedBudgets = [];
const timeoutPhases = [];
const retriedTimeout = await generateComic({
  story, transcript, provider:'codex-cli', model:null, pages:3, panelsPerPage:8, timeoutSeconds:90, retries:3,
  onProgress:item => { if (!item.outcome) timeoutPhases.push(item.phase); },
  cliRequest:async options => {
    timeoutCalls++;
    retriedBudgets.push(options.timeoutMs);
    if (timeoutCalls === 1) return { error:'timeout' };
    return cliComicRequest(twentyFourPanelComic, [])(options);
  },
});
assert.ok(retriedTimeout.comic, 'a request that runs out of time is asked again with more time');
assert.deepEqual(retriedBudgets.slice(0, 2), [135000, 203000]);
assert.deepEqual(timeoutPhases, ['24-panels', '24-panels', 'proofreading']);

const exhaustedBudgets = [];
const exhaustedTimeouts = await generateComic({
  story, transcript, provider:'codex-cli', model:null, pages:3, panelsPerPage:8, timeoutSeconds:90, retries:5,
  cliRequest:async options => { exhaustedBudgets.push(options.timeoutMs); return { error:'timeout' }; },
});
assert.equal(exhaustedTimeouts.error, 'timeout');
assert.deepEqual(exhaustedBudgets, [135000, 203000, 304000],
  'a timeout is retried twice with more time, then the generation stops');
assert.deepEqual(exhaustedTimeouts.diagnostic.structure, { pages:3, panelsPerPage:8, panels:24 });
assert.equal(exhaustedTimeouts.diagnostic.attempts.length, 3);

const sixteenTimeoutBudgets = [];
const sixteenTimeout = await generateComic({
  story, transcript, provider:'codex-cli', model:null, timeoutSeconds:90, retries:5,
  cliRequest:async options => { sixteenTimeoutBudgets.push(options.timeoutMs); return { error:'timeout' }; },
});
assert.equal(sixteenTimeout.error, 'timeout');
assert.deepEqual(sixteenTimeoutBudgets, [90000], 'a sixteen-panel comic keeps its original single request');
assert.equal(sixteenTimeout.diagnostic.structure, undefined);

let proofTimeouts = 0;
const proofBudgets = [];
const proofRetried = await generateComic({
  story, transcript, provider:'codex-cli', model:null, pages:3, panelsPerPage:8, timeoutSeconds:90,
  cliRequest:async options => {
    proofBudgets.push(options.timeoutMs);
    if (options.prompt.includes('Ești corector de limbă română') && proofTimeouts++ === 0) return { error:'timeout' };
    return cliComicRequest(twentyFourPanelComic, [])(options);
  },
});
assert.ok(proofRetried.comic, 'proofreading that runs out of time is asked again with more time');
assert.deepEqual(proofBudgets, [135000, 135000, 203000]);

let httpTimeouts = 0;
const httpTimeoutRetried = await generateComic({
  story, transcript, apiKey:'test', pages:3, panelsPerPage:8, retries:1,
  request:async (_url, opts) => {
    httpTimeouts++;
    if (httpTimeouts === 1) throw new DOMException('The operation timed out', 'TimeoutError');
    return mockedTextResponse(JSON.parse(opts.body), twentyFourPanelComic);
  },
});
assert.ok(httpTimeoutRetried.comic, 'an HTTP request that times out is asked again');

// A sixteen-panel comic keeps the original prompts and outcome.
assert.match(defaultSystemPrompt, /returnează \{"unavailable":true\}/);
assert.doesNotMatch(defaultSystemPrompt, /împarte momentele existente în mai multe panouri/);
assert.doesNotMatch(defaultSystemPrompt, /STRUCTURĂ OBLIGATORIE A COMICULUI/);


// Proofreading can be merged into the tone rewrite. The option stays off unless the caller asks for
// it, and the merged tone rewrite is told to proofread the text it returns.
const funnyTone = COMIC_TONES.find(tone => tone.id === 'amuzant');
const isProofreadingRequest = body => body.messages[0].content.includes('Ești corector de limbă română');
const isToneRequest = body => body.messages[0].content.includes('Ești autor român de benzi desenate');
const textReply = content => ({ ok:true, json:async () => ({ choices:[{ finish_reason:'stop', message:{ content } }] }) });

const englishScene = 'Itsi and Bitsi squeeze through a crack in the foothills. The camera frames their faces.';
const legacyPanel = {
  ...comic.pages[0].panels[0],
  scene:'La poalele munților, Iți și Biți se strecoară printr-o crăpătură',
  visual:'Crăpătura încadrează antenele și fețele copiilor în prim-plan',
  description:'Copiii privesc printre stânci',
};
const fourPanelComic = { continuity, pages:[{ panels:comic.pages[0].panels.map(panel => ({
  ...panel, ...legacyPanel, imagePrompt:`  ${englishScene}  `,
})) }] };
const fourPanelPhases = [];
const englishComic = await generateComic({
  story, transcript, apiKey:'test', pages:1, panelsPerPage:4, tone:funnyTone,
  onProgress:item => fourPanelPhases.push(item.phase),
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (!isProofreadingRequest(body) && !isToneRequest(body))
      assert.match(body.messages[0].content, /include an "imagePrompt" string/);
    return mockedTextResponse(body, fourPanelComic);
  },
});
assert.ok(fourPanelPhases.includes('4-panels'));
assert.ok(fourPanelPhases.includes('proofreading'));
assert.ok(fourPanelPhases.includes('tone-rewrite'));
const generatedPanel = englishComic.comic.pages[0].panels[0];
assert.equal(generatedPanel.imagePrompt, englishScene);
assert.equal(generatedPanel.scene, legacyPanel.scene);

async function illustrate(panel, { translate = () => textReply(englishScene), prompt } = {}) {
  let translationCalls = 0, imagePrompt;
  const result = await generateComicImage({
    story, panel, prompt, accountId, apiToken:'test-token', style:COMIC_STYLES[0],
    continuityPrompt:'Itsi and Bitsi are small children with antennae.',
    textOptions:{ provider:'nvidia', model:COMIC_MODEL, apiKey:'test-text', timeoutSeconds:10 },
    request:async (url, opts) => {
      const body = JSON.parse(opts.body);
      if (new URL(url).hostname === 'integrate.api.nvidia.com') {
        translationCalls++;
        assert.equal(body.model, COMIC_MODEL);
        assert.equal(opts.headers.authorization, 'Bearer test-text');
        assert.match(body.messages[0].content, /Translate the Romanian scene/);
        assert.ok(JSON.parse(body.messages[1].content).scene.includes(legacyPanel.scene));
        assert.match(JSON.parse(body.messages[1].content).continuityNotes, /Itsi and Bitsi/);
        return translate();
      }
      imagePrompt = body.prompt;
      return { ok:true, json:async () => ({ success:true, result:{ image:jpeg } }) };
    },
  });
  assert.ok(result.artwork, 'illustration completes even when the translation fails');
  return { translationCalls, imagePrompt };
}
const freshImage = await illustrate(generatedPanel);
assert.equal(freshImage.translationCalls, 0);
assert.ok(freshImage.imagePrompt.includes(`Scene: ${englishScene}`));
assert.ok(freshImage.imagePrompt.includes(`Scene details: ${englishScene}`));
assert.ok(freshImage.imagePrompt.includes(`Supporting visual anchor: ${legacyPanel.search}`));
for (const field of ['scene', 'visual', 'description'])
  assert.ok(!freshImage.imagePrompt.includes(legacyPanel[field]));

const resumedPanel = { ...legacyPanel, search:legacyPanel.scene };
const translatedImage = await illustrate(resumedPanel);
assert.equal(translatedImage.translationCalls, 1);
assert.ok(translatedImage.imagePrompt.includes(englishScene));
assert.ok(!translatedImage.imagePrompt.includes(legacyPanel.scene));
assert.equal(resumedPanel.imagePrompt, englishScene);
assert.equal((await illustrate(resumedPanel)).translationCalls, 0, 'cached translation survives image retries');

const invalidEnglish = { ...legacyPanel, imagePrompt:'IȚI trece prin crăpătură.' };
assert.equal((await illustrate(invalidEnglish)).translationCalls, 1);
assert.equal(invalidEnglish.imagePrompt, englishScene);

for (const translate of [
  () => ({ ok:false, status:503 }),
  () => { throw new DOMException('Timed out', 'TimeoutError'); },
  () => textReply('  '),
  () => textReply('Copiii trec prin crăpătură.'),
]) {
  const panel = { ...legacyPanel };
  const fallback = await illustrate(panel, { translate });
  assert.equal(fallback.translationCalls, 1);
  assert.ok(fallback.imagePrompt.includes(`Scene: ${legacyPanel.visual}`));
  assert.ok(fallback.imagePrompt.includes(`Scene details: ${legacyPanel.scene}`));
  assert.deepEqual(panel, legacyPanel);
}
const rewardPanel = { ...legacyPanel };
const override = await illustrate(rewardPanel, { prompt:'An English quiz reward illustration.' });
assert.equal(override.translationCalls, 0);
assert.match(override.imagePrompt, /An English quiz reward illustration\./);
assert.ok(!override.imagePrompt.includes(legacyPanel.scene));
assert.deepEqual(rewardPanel, legacyPanel);

let separateProofreadingRequests = 0, separateToneRequests = 0;
const separateToned = await generateComic({
  story, transcript, apiKey:'test', tone:funnyTone,
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (isProofreadingRequest(body)) separateProofreadingRequests++;
    if (isToneRequest(body)) separateToneRequests++;
    return mockedTextResponse(body);
  },
});
assert.deepEqual(separateToned.comic.pages, comic.pages);
assert.equal(separateProofreadingRequests, 2,
  'the option is off by default: proofreading still runs before and after the tone rewrite');
assert.equal(separateToneRequests, 4);
const disabledToneProgress = [];
let disabledToneRequests = 0;
const disabledTone = await generateComic({
  story, transcript, apiKey:'test', tone:funnyTone, toneRewriteEnabled:false,
  onProgress:item => { if (!item.outcome) disabledToneProgress.push(item.phase); },
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (isToneRequest(body)) disabledToneRequests++;
    return mockedTextResponse(body);
  },
});
assert.ok(disabledTone.comic);
assert.equal(disabledToneRequests, 0, 'no tone rewrite request is sent when it is disabled');
assert.equal(disabledToneProgress.includes('tone-rewrite'), false);
const mergedProgress = [];
let mergedProofreadingRequests = 0, mergedToneRequests = 0, mergedTonePrompt = '';
const mergedToned = await generateComic({
  story, transcript, apiKey:'test', tone:funnyTone, mergeProofreading:true,
  onProgress:item => mergedProgress.push(item),
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (isProofreadingRequest(body)) mergedProofreadingRequests++;
    if (isToneRequest(body)) {
      mergedToneRequests++;
      mergedTonePrompt = body.messages[0].content;
    }
    return mockedTextResponse(body);
  },
});
assert.deepEqual(mergedToned.comic.pages, comic.pages);
assert.equal(mergedProofreadingRequests, 0, 'merged mode makes no separate proofreading request');
assert.equal(mergedToneRequests, 4, 'the tone rewrite still works in four-panel batches');
assert.match(mergedTonePrompt, /CORECTURĂ OBLIGATORIE ÎN ACELAȘI PAS/);
assert.match(mergedTonePrompt, /corectează în același timp toate greșelile de gramatică, acord, punctuație și diacritice/);
assert.match(mergedTonePrompt, /Nu păstra nicio formă greșită doar pentru că apare în intrare/);
assert.match(mergedTonePrompt, /fără să elimini poanta ori comparația/);
assert.deepEqual([...new Set(mergedProgress.map(item => item.phase))], ['sixteen-panels', 'tone-rewrite'],
  'merged mode runs only generation and tone rewriting');
assert.deepEqual(mergedProgress.filter(item => item.phase === 'tone-rewrite').map(item => item.attempt), [6, 7, 8, 9],
  'tone rewriting starts right after the generation attempts');
assert.ok(mergedProgress.every(item => item.attempt <= item.totalAttempts));
assert.equal(mergedProgress.at(-1).totalAttempts, 13, 'the progress total counts the tone batches only');
let failedToneRequests = 0, fallbackProofreadingRequests = 0;
const mergedFallback = await generateComic({
  story, transcript, apiKey:'test', tone:funnyTone, mergeProofreading:true,
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (isToneRequest(body)) {
      failedToneRequests++;
      const panels = JSON.parse(body.messages[1].content).panels.map(({ caption, dialogue = [] }) => ({
        caption, dialogue,
        toneEvidence:{ caption:'această expresie nu există', dialogue:dialogue.map(() => 'această expresie nu există') },
      }));
      return textReply(JSON.stringify({ panels }));
    }
    if (isProofreadingRequest(body)) {
      fallbackProofreadingRequests++;
      const panels = JSON.parse(body.messages[1].content).panels.map(({ caption, dialogue = [] }) => ({ caption, dialogue }));
      panels[0].caption = 'Text corectat separat.';
      return textReply(JSON.stringify({ panels }));
    }
    return mockedTextResponse(body);
  },
});
assert.equal(failedToneRequests, 8, 'each rejected tone batch is retried once');
assert.equal(fallbackProofreadingRequests, 0,
  'validation failures keep unrepaired text without separate proofreading in merged mode');
assert.equal(mergedFallback.comic.toneRewriteDiagnostic.partial, true);
assert.equal(mergedFallback.comic.proofreadingSkipped, undefined);
assert.equal(mergedFallback.comic.toneRewriteDiagnostic.attempts.length, 8);
assert.equal(mergedFallback.comic.pages[0].panels[0].caption, comic.pages[0].panels[0].caption);
assert.equal(mergedFallback.comic.pages[0].panels[1].caption, comic.pages[0].panels[1].caption);
let creativeProofreadingRequests = 0;
const mergedCreative = await generateComic({
  story, transcript, storyFreedom:'light', apiKey:'test', tone:funnyTone, mergeProofreading:true,
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (isProofreadingRequest(body)) creativeProofreadingRequests++;
    return mockedTextResponse(body);
  },
});
assert.ok(mergedCreative.comic);
assert.equal(creativeProofreadingRequests, 0,
  'creative stories also skip separate proofreading when merged');
let noToneProofreadingRequests = 0;
const mergedWithoutTone = await generateComic({
  story, transcript, apiKey:'test', mergeProofreading:true,
  request:async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (isProofreadingRequest(body)) noToneProofreadingRequests++;
    return mockedTextResponse(body);
  },
});
assert.deepEqual(mergedWithoutTone, { comic });
assert.equal(noToneProofreadingRequests, 1,
  'without a tone there is nothing to merge, so proofreading stays separate');

console.log('Comic tests passed (mocked text response; no provider request).');
