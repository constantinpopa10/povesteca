import assert from 'node:assert/strict';
import { pickComicToneId } from '../src/comic-tone-default.js';

assert.equal(pickComicToneId({ defaultComicTone: 'poetic' }), 'poetic');
assert.equal(pickComicToneId({ defaultComicTone: 'unknown' }), 'bland');
assert.equal(pickComicToneId(), 'bland');
assert.equal(pickComicToneId({ defaultComicTone: 'poetic' }, [{ id: 'bland' }]), 'bland');

const savedComic = { toneId: 'bland' };
assert.equal(pickComicToneId({ ...savedComic, defaultComicTone: 'poetic' }), 'poetic');
assert.equal(pickComicToneId({ toneId: 'poetic' }), 'bland');

console.log('Comic tone default tests passed.');
