import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, stat, utimes } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  comicImageFilename, comicImageMime, comicImageUrl, migrateComicImages,
  readComicImage, removeUnreferencedComicImages, storeComicImage,
} from './comic-image-store.mjs';

const directory = await mkdtemp(path.join(os.tmpdir(), 'povesteca-comic-images-'));
try {
  const oldArtwork = 'data:image/jpeg;base64,/9j/AAAA';
  const newArtwork = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const pngName = `${createHash('sha256').update(png).digest('hex')}.png`;
  const pngPath = path.join(directory, pngName);
  const pngAsset = await storeComicImage(png, directory);
  assert.equal(pngAsset, `asset:${pngName}`);
  assert.deepEqual(await readFile(pngPath), png);
  await utimes(pngPath, 946684800, 946684800);
  const { mtimeMs } = await stat(pngPath);
  assert.equal(await storeComicImage(Buffer.from(png), directory), pngAsset);
  assert.equal((await stat(pngPath)).mtimeMs, mtimeMs, 'identical bytes do not rewrite the file');

  const jpeg = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0);
  const jpegAsset = await storeComicImage(jpeg, directory);
  assert.match(jpegAsset, /^asset:[a-f0-9]{64}\.jpg$/);
  assert.deepEqual(await readComicImage(comicImageFilename(jpegAsset), directory), Buffer.from(jpeg));

  const garbage = Buffer.from('not an image');
  const files = await readdir(directory);
  assert.equal(await storeComicImage(garbage, directory), garbage);
  assert.deepEqual(await readdir(directory), files);
  const invalidLegacy = garbage.toJSON();

  const comics = {
    'story-one':{
      acuarela:{ pages:[{ panels:[{ artwork:oldArtwork, caption:'Kept text.' }] }] },
      manga:{ pages:[{ panels:[
        { artwork:newArtwork }, { artwork:png.toJSON() }, { artwork:invalidLegacy },
      ] }] },
    },
  };
  assert.equal(await migrateComicImages(comics, directory), 3);
  const oldAsset = comics['story-one'].acuarela.pages[0].panels[0].artwork;
  const newAsset = comics['story-one'].manga.pages[0].panels[0].artwork;
  assert.equal(newAsset, await storeComicImage(newArtwork, directory));
  assert.equal(comics['story-one'].manga.pages[0].panels[1].artwork, pngAsset);
  assert.equal(comics['story-one'].manga.pages[0].panels[2].artwork, invalidLegacy);
  assert.equal(await migrateComicImages(comics, directory), 0, 'migration is safe to repeat after restart');
  assert.match(oldAsset, /^asset:[a-f0-9]{64}\.jpg$/);
  assert.match(newAsset, /^asset:[a-f0-9]{64}\.png$/);
  assert.equal(comics['story-one'].acuarela.pages[0].panels[0].caption, 'Kept text.');
  assert.equal(comicImageFilename(oldAsset), oldAsset.slice('asset:'.length));
  assert.equal(comicImageUrl(oldAsset), `/api/comic-images/${oldAsset.slice('asset:'.length)}`);
  assert.equal(comicImageUrl('data:image/jpeg;base64,abc'), 'data:image/jpeg;base64,abc');
  assert.equal(comicImageMime(comicImageFilename(newAsset)), 'image/png');
  assert.deepEqual(await readComicImage(comicImageFilename(oldAsset), directory), Buffer.from('/9j/AAAA', 'base64'));
  assert.equal(await readComicImage('../comics.json', directory), null, 'asset names cannot escape the image directory');

  const repeated = await storeComicImage(oldArtwork, directory);
  assert.equal(repeated, oldAsset, 'content-addressed images are reusable');
  await removeUnreferencedComicImages([oldAsset], comics, directory);
  assert.ok(await readFile(path.join(directory, comicImageFilename(oldAsset))));
  delete comics['story-one'].acuarela.pages[0].panels[0].artwork;
  await removeUnreferencedComicImages([oldAsset], comics, directory);
  assert.equal(await readComicImage(comicImageFilename(oldAsset), directory), null);
} finally {
  await rm(directory, { recursive:true, force:true });
}

console.log('Comic image store: migration, immutable URLs, retrieval and safe cleanup passed.');
