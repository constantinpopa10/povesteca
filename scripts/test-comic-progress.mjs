import assert from 'node:assert/strict';
import { getComicImageProgress } from '../src/comic-progress.js';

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
console.log('comic progress: generated, remaining and active panel counts passed');
