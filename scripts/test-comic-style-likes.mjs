import assert from 'node:assert/strict';
import {
  comicStyleLikesFromShared, comicStyleLikesToOps, missingComicStyleLikeOps,
  normalizeComicStyleLikes, orderComicStylesByLikes, toggleComicStyleLike,
} from '../src/comic-style-likes.js';

const original = {
  'povestea-1':['manga', 'acuarela', 'manga', 'unknown-style'],
  'povestea-2':['pixel'],
  invalid:['not-a-style'],
};
const normalized = normalizeComicStyleLikes(original);
assert.deepEqual(normalized, {
  'povestea-1':['manga', 'acuarela'],
  'povestea-2':['pixel'],
});
assert.deepEqual(original['povestea-1'],
  ['manga', 'acuarela', 'manga', 'unknown-style'], 'normalizing does not mutate saved preferences');

const styles = [{ id:'acuarela' }, { id:'manga' }, { id:'pixel' }, { id:'balon' }];
assert.deepEqual(orderComicStylesByLikes(styles, ['pixel', 'manga']).map(style => style.id),
  ['manga', 'pixel', 'acuarela', 'balon'],
  'liked styles are listed first while preserving their relative combo order');
assert.deepEqual(orderComicStylesByLikes(styles, []).map(style => style.id),
  styles.map(style => style.id), 'without likes, the configured combo order is unchanged');

const toggled = toggleComicStyleLike(normalized, 'povestea-1', 'pixel');
assert.deepEqual(toggled['povestea-1'], ['manga', 'acuarela', 'pixel']);
assert.deepEqual(toggled['povestea-2'], ['pixel'], 'likes are independent for each story');
assert.deepEqual(toggleComicStyleLike(toggled, 'povestea-1', 'manga')['povestea-1'],
  ['acuarela', 'pixel'], 'toggling an existing favorite removes only that story-style pair');
assert.deepEqual(toggleComicStyleLike(toggled, 'povestea-2', 'pixel'), {
  'povestea-1':['manga', 'acuarela', 'pixel'],
}, 'empty story entries are removed');
assert.deepEqual(toggleComicStyleLike(normalized, 'povestea-1', 'not-a-style'), normalized,
  'unknown styles cannot be favorited');

let at = 100;
const timestamp = () => ++at;
const shareLikes = comicStyleLikesToOps({}, { storyA:['manga', 'acuarela'] }, timestamp);
assert.deepEqual(shareLikes.map(({ storyId, styleId, value }) => ({ storyId, styleId, value })),
  [{ storyId:'storyA', styleId:'manga', value:true }, { storyId:'storyA', styleId:'acuarela', value:true }]);
const missingLikes = missingComicStyleLikeOps({ storyA:['manga'] }, {}, timestamp);
assert.equal(missingLikes.length, 1, 'a saved local like can migrate after other shared data was migrated');
assert.equal(missingComicStyleLikeOps({ storyA:['manga'] }, {
  storyA:{ manga:{ value:false, at:55 } },
}, timestamp).length, 0, 'a shared unlike is not overwritten by an old local like');
assert.deepEqual(comicStyleLikesFromShared({
  storyA:{
    manga:{ value:true, at:102 },
    acuarela:{ value:true, at:101 },
    dinamic:{ value:false, at:103 },
  },
}), { storyA:['manga', 'acuarela'] }, 'another device restores shared likes in most-recent-first order');
assert.deepEqual(comicStyleLikesToOps(
  { storyA:['manga'] }, {}, timestamp,
).map(({ storyId, styleId, value }) => ({ storyId, styleId, value })),
[{ storyId:'storyA', styleId:'manga', value:false }], 'unliking is sent as a tombstone operation');

console.log('Comic style favorites: per-story storage, toggling and selector order passed.');
