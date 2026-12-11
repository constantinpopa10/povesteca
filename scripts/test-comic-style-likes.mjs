import assert from 'node:assert/strict';
import {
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

console.log('Comic style favorites: per-story storage, toggling and selector order passed.');
