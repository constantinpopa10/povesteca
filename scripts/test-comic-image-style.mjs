import assert from 'node:assert/strict';
import { DEFAULT_IMAGE_PROMPT, generateComicImage } from './story-comic.mjs';
import { COMIC_STYLES } from '../src/comic-styles.js';

const story = { title:'Planeta cu spini' };
const continuity = Array.from({ length:12 }, (_, index) =>
  `- character (person${index}): a recurring character with distinctive clothes, colors and accessories.`).join('\n');
const bytes = Uint8Array.from([0xff, 0xd8, 0xff, 0x00]);
const longTemplate = DEFAULT_IMAGE_PROMPT;
let calls = 0;
for (const style of COMIC_STYLES) {
  for (let index = 0; index < 16; index++) {
    const visual = `Two children discover story moment ${index + 1} among giant thorns.`;
    let prompt = '';
    const result = await generateComicImage({
      story, panel:{ scene:`Momentul ${index + 1}.`, visual },
      model:'pollinations:black-forest-labs/flux.1-schnell',
      pollinationsApiKey:'test-key', promptTemplate:longTemplate,
      continuityPrompt:continuity, style,
      request:async url => {
        calls++;
        prompt = decodeURIComponent(new URL(url).pathname.slice('/image/'.length));
        return { ok:true, arrayBuffer:async () => bytes.buffer };
      },
    });
    assert.ok(result.artwork);
    assert.ok(prompt.indexOf(style.imagePrompt) >= 0 && prompt.indexOf(style.imagePrompt) < 80,
      `${style.id} panel ${index + 1}: the chosen style must be at the start of the actual provider prompt`);
    assert.ok(prompt.indexOf(visual) < prompt.indexOf(continuity),
      `${style.id} panel ${index + 1}: the scene must precede long continuity notes`);
    assert.ok(prompt.includes(continuity), `${style.id} panel ${index + 1}: preserve all continuity notes`);
  }
}
assert.equal(calls, COMIC_STYLES.length * 16);

let overridePrompt = '';
await generateComicImage({
  story, panel:{ scene:'A child opens a door.' }, prompt:'A custom scene.',
  promptTemplate:DEFAULT_IMAGE_PROMPT,
  model:'minimax:image-01', minimaxApiKey:'test-key',
  style:{ imagePrompt:'Distinctive stained-glass art' },
  tone:{ imagePrompt:'Soft evening light' },
  continuityPrompt:'- world (world): a blue-and-gold village.',
  request:async (_url, options) => {
    overridePrompt = JSON.parse(options.body).prompt;
    return { ok:true, json:async () => ({
      base_resp:{ status_code:0 }, data:{ image_base64:[Buffer.from(bytes).toString('base64')] },
    }) };
  },
});
assert.ok(overridePrompt.indexOf('Distinctive stained-glass art') < 80);
assert.match(overridePrompt, /A custom scene\./);
assert.match(overridePrompt, /blue-and-gold village/);
assert.match(overridePrompt, /Soft evening light/);
console.log('Comic image styles: all styles and panels are front-loaded with visual continuity preserved.');
