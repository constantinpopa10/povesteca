import { createHash, randomBytes } from 'node:crypto';
import path from 'node:path';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';

const DATA_URI = /^data:(image\/(?:jpeg|png|webp|svg\+xml));base64,([a-z0-9+/=]+)$/i;
const EXTENSION = Object.freeze({
  'image/jpeg':'jpg',
  'image/png':'png',
  'image/webp':'webp',
  'image/svg+xml':'svg',
});
const ASSET = /^asset:([a-f0-9]{64})\.(jpg|png|webp|svg)$/;

export function comicImageFilename(value) {
  const match = typeof value === 'string' ? value.match(ASSET) : null;
  return match ? `${match[1]}.${match[2]}` : null;
}

export function comicImageUrl(value) {
  const filename = comicImageFilename(value);
  return filename ? `/api/comic-images/${filename}` : value;
}

export async function storeComicImage(value, directory) {
  const match = typeof value === 'string' ? value.match(DATA_URI) : null;
  if (!match) return value;
  const mime = match[1].toLowerCase();
  const extension = EXTENSION[mime];
  if (!extension) return value;
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > 6_000_000) return value;
  const filename = `${createHash('sha256').update(bytes).digest('hex')}.${extension}`;
  const target = path.join(directory, filename);
  try {
    await stat(target);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await mkdir(directory, { recursive:true });
    const temporary = `${target}.${randomBytes(6).toString('hex')}.tmp`;
    try {
      await writeFile(temporary, bytes, { mode:0o600, flag:'wx' });
      await rename(temporary, target);
    } catch (writeError) {
      await rm(temporary, { force:true }).catch(() => {});
      if (writeError.code !== 'EEXIST') throw writeError;
    }
  }
  return `asset:${filename}`;
}

export async function migrateComicImages(comics, directory) {
  let migrated = 0;
  for (const variants of Object.values(comics || {})) {
    for (const comic of Object.values(variants || {})) {
      for (const page of comic?.pages || []) {
        for (const panel of page?.panels || []) {
          if (typeof panel?.artwork !== 'string' || !panel.artwork.startsWith('data:image/')) continue;
          const stored = await storeComicImage(panel.artwork, directory);
          if (stored !== panel.artwork) {
            panel.artwork = stored;
            migrated++;
          }
        }
      }
    }
  }
  return migrated;
}

export async function readComicImage(filename, directory) {
  if (typeof filename !== 'string' || !ASSET.test(`asset:${filename}`)) return null;
  try { return await readFile(path.join(directory, filename)); }
  catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export function comicImageMime(filename) {
  const extension = filename.split('.').at(-1);
  return extension === 'jpg' ? 'image/jpeg'
    : extension === 'png' ? 'image/png'
      : extension === 'webp' ? 'image/webp'
        : extension === 'svg' ? 'image/svg+xml' : null;
}

export async function removeUnreferencedComicImages(artworks, comics, directory) {
  const candidates = new Set(artworks.map(comicImageFilename).filter(Boolean));
  if (!candidates.size) return;
  for (const variants of Object.values(comics || {})) {
    for (const comic of Object.values(variants || {})) {
      for (const page of comic?.pages || []) {
        for (const panel of page?.panels || []) {
          const filename = comicImageFilename(panel?.artwork);
          if (filename) candidates.delete(filename);
        }
      }
    }
  }
  await Promise.all([...candidates].map(filename => rm(path.join(directory, filename), { force:true })));
}
