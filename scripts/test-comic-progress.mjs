import assert from 'node:assert/strict';
import { getComicImageProgress, getComicProgressTiming, formatComicDuration, getComicImageEstimate, rememberComicImageDuration, getComicPanelProgress } from '../src/comic-progress.js';

const comic = {
  phase:'illustrating',
  currentImage:4,
  panelCount:4,
  pages:[{ panels:[
    { artwork:'data:image/jpeg;base64,one' },
    { artwork:'data:image/jpeg;base64,two' },
    {},
    {},
  ] }],
};
assert.deepEqual(getComicImageProgress(comic), {
  generated:2, total:4, remaining:2, currentImage:4,
});
assert.deepEqual(getComicImageProgress({
  pages:[{ panels:[{}, { artwork:'data:image/jpeg;base64,one' }, {}] }],
}), { generated:1, total:3, remaining:2, currentImage:1 });
assert.equal(getComicImageProgress({
  currentImage:99, pages:[{ panels:[{}, {}] }],
}).currentImage, 2, 'active image index cannot exceed the actual panel count');
assert.deepEqual(getComicImageProgress({ phase:'sixteen-panels', pages:[] }), {
  generated:0, total:0, remaining:0, currentImage:null,
});
assert.deepEqual(getComicProgressTiming({ startedAt:1000, stepStartedAt:1500 }, 2000), { step:500, total:1000 });
assert.deepEqual(getComicProgressTiming({}, 2000), { step:null, total:null },
  'a comic without timing marks shows no elapsed time');
assert.deepEqual(getComicProgressTiming({ startedAt:5000, stepStartedAt:5000 }, 2000), { step:0, total:0 },
  'a clock behind the server never shows negative time');
assert.equal(formatComicDuration(0), '0 s');
assert.equal(formatComicDuration(999), '0 s');
assert.equal(formatComicDuration(45000), '45 s');
assert.equal(formatComicDuration(72000), '1 min 12 s');
assert.equal(formatComicDuration(3725000), '1 h 02 min');
assert.equal(formatComicDuration(null), '');
assert.equal(formatComicDuration(-1), '');

const storage = { value:'{}', getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
assert.equal(getComicImageEstimate('cloudflare', 'model-a', storage), 90_000);
rememberComicImageDuration('cloudflare', 'model-a', 60_000, storage);
assert.equal(getComicImageEstimate('cloudflare', 'model-a', storage), 60_000);
assert.equal(getComicPanelProgress({
  status:'generating', phase:'illustrating', currentImage:3, stepStartedAt:1000,
  pages:[{ panels:[{}, {}, {}] }],
}, 2, 31_000, 60_000), 50);
assert.equal(getComicPanelProgress({
  status:'generating', phase:'illustrating', currentImage:3, stepStartedAt:1000,
  pages:[{ panels:[{}, { artwork:'image' }, {}] }],
}, 1, 31_000, 60_000), 100);
assert.equal(getComicPanelProgress({
  status:'generating', phase:'illustrating', currentImage:3, stepStartedAt:1000,
  pages:[{ panels:[{}, {}, {}] }],
}, 0, 31_000, 60_000), 0);
assert.equal(getComicPanelProgress({
  status:'generating', phase:'illustrating', currentImage:3, currentImageProgress:42,
  pages:[{ panels:[{}, {}, {}] }],
}, 2, 31_000, 60_000), 42, 'actual provider progress takes priority over the duration estimate');

console.log('comic progress: generated, remaining, active panel counts and elapsed time passed');
