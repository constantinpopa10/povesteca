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

function byteImageExtension(bytes) {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return 'webp';
  return null;
}

export function comicImageFilename(value) {
  const match = typeof value === 'string' ? value.match(ASSET) : null;
  return match ? `${match[1]}.${match[2]}` : null;
}

export function comicImageUrl(value) {
  const filename = comicImageFilename(value);
  return filename ? `/api/comic-images/${filename}` : value;
}

export async function storeComicImage(value, directory) {
  if (value instanceof Uint8Array) {
    const extension = byteImageExtension(value);
    return extension ? storeImageBytes(value, extension, directory) : value;
  }
  const match = typeof value === 'string' ? value.match(DATA_URI) : null;
  if (!match) return value;
  const mime = match[1].toLowerCase();
  const extension = EXTENSION[mime];
  if (!extension) return value;
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > 6_000_000) return value;
  return storeImageBytes(bytes, extension, directory);
}

async function storeImageBytes(bytes, extension, directory) {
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
          const artwork = panel?.artwork;
          let input;
          if (typeof artwork === 'string' && artwork.startsWith('data:image/')) {
            input = artwork;
          } else if (artwork && Object.getPrototypeOf(artwork) === Object.prototype
            && artwork.type === 'Buffer' && Array.isArray(artwork.data)
            && artwork.data.every(byte => Number.isInteger(byte) && byte >= 0 && byte <= 255)) {
            input = Buffer.from(artwork.data);
          } else {
            continue;
          }
          const stored = await storeComicImage(input, directory);
          if (stored !== input) {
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
