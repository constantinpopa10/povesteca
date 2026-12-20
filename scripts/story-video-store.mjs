import { createHash, randomBytes } from 'node:crypto';
import path from 'node:path';
import { mkdir, open, rename, rm, stat } from 'node:fs/promises';
import { VIDEO_MAX_CLIP_BYTES } from '../src/video-models.js';

const ASSET = /^asset:([a-f0-9]{64})\.mp4$/;
const FILENAME = /^[a-f0-9]{64}\.mp4$/;

// A replacement is not committed until its previous record is removed from the snapshot.
export function recoverInterruptedStoryVideos(videos, now = Date.now()) {
  const stagedFiles = [];
  let changed = false;
  for (const variants of Object.values(videos || {}))
    for (const [style, video] of Object.entries(variants || {}))
      if (video?.previousVideo && typeof video.previousVideo === 'object') {
        stagedFiles.push(...(video.clips || []).map(clip => clip.file).filter(Boolean));
        variants[style] = { ...video.previousVideo, error:'interrupted', updatedAt:now };
        changed = true;
      } else if (video?.status === 'generating') {
        video.status = 'failed';
        video.error = 'interrupted';
        video.updatedAt = now;
        changed = true;
      }
  return { changed, stagedFiles };
}

// A clip can be held by several in-flight replacements at once.
export function createStoryVideoFileProtection() {
  const counts = new Map();
  return {
    has:filename => (counts.get(filename) || 0) > 0,
    protect(files) {
      const names = [...new Set(files.map(storyVideoFilename).filter(Boolean))];
      for (const name of names) counts.set(name, (counts.get(name) || 0) + 1);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        for (const name of names) {
          const count = counts.get(name) || 0;
          if (count <= 1) counts.delete(name);
          else counts.set(name, count - 1);
        }
      };
    },
  };
}

export function storyVideoFilename(value) {
  const match = typeof value === 'string' ? value.match(ASSET) : null;
  return match ? `${match[1]}.mp4` : null;
}

export function storyVideoUrl(value) {
  const filename = storyVideoFilename(value);
  return filename ? `/api/story-videos/${filename}` : null;
}

export function isStoryVideoFilename(filename) {
  return typeof filename === 'string' && FILENAME.test(filename);
}

// An MP4 file starts with a four-byte box size followed by the "ftyp" box type.
export function isMp4(bytes) {
  return bytes.length >= 12 && bytes.toString('ascii', 4, 8) === 'ftyp';
}

async function* chunksOf(source) {
  if (source?.bytes) { yield source.bytes; return; }
  const stream = source?.body;
  if (!stream) return;
  if (typeof stream.getReader === 'function') {
    const reader = stream.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) yield value;
      }
    } finally { reader.releaseLock?.(); }
    return;
  }
  yield* stream;
}

// Writes the clip to disk as it arrives, so a large file never sits in memory, and names it after
// the sha256 of its bytes. Returns the reference stored in the video record.
export async function storeStoryVideo(source, directory, {
  maxBytes = VIDEO_MAX_CLIP_BYTES, signal, beforePublish = async () => {},
} = {}) {
  if (!source || (!source.body && !source.bytes)) return { error:'invalid_video' };
  await mkdir(directory, { recursive:true });
  const temporary = path.join(directory, `${randomBytes(8).toString('hex')}.tmp`);
  const handle = await open(temporary, 'wx', 0o600);
  const hash = createHash('sha256');
  let size = 0;
  let head = Buffer.alloc(0);
  try {
    for await (const chunk of chunksOf(source)) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      if (size === 0) head = Buffer.from(bytes.subarray(0, 12));
      size += bytes.length;
      if (size > maxBytes) {
        await handle.close();
        await rm(temporary, { force:true });
        return { error:'video_too_large' };
      }
      hash.update(bytes);
      await handle.write(bytes);
    }
  } catch (error) {
    await handle.close().catch(() => {});
    await rm(temporary, { force:true }).catch(() => {});
    if (signal?.aborted || error.name === 'AbortError') return { error:'cancelled' };
    if (error.name === 'TimeoutError') return { error:'video_timeout' };
    throw error;
  }
  await handle.close();
  if (!size || !isMp4(head)) {
    await rm(temporary, { force:true });
    return { error:'invalid_video' };
  }
  const filename = `${hash.digest('hex')}.mp4`;
  try {
    // Record and protect the final content-addressed name before it can appear on disk.
    await beforePublish(`asset:${filename}`);
    if (signal?.aborted) {
      await rm(temporary, { force:true });
      return { error:'cancelled' };
    }
    await rename(temporary, path.join(directory, filename));
  } catch (error) {
    await rm(temporary, { force:true }).catch(() => {});
    throw error;
  }
  return { file:`asset:${filename}`, bytes:size };
}

export async function storyVideoSize(filename, directory) {
  if (!isStoryVideoFilename(filename)) return null;
  try { return (await stat(path.join(directory, filename))).size; }
  catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export async function removeUnreferencedStoryVideos(files, videos, directory, protectedFiles) {
  const candidates = new Set(files.map(storyVideoFilename).filter(Boolean));
  if (!candidates.size) return;
  for (const variants of Object.values(videos || {})) {
    for (const video of Object.values(variants || {})) {
      for (const clip of video?.clips || []) candidates.delete(storyVideoFilename(clip?.file));
      for (const clip of video?.previousVideo?.clips || []) candidates.delete(storyVideoFilename(clip?.file));
    }
  }
  await Promise.all([...candidates].filter(filename => !protectedFiles?.has(filename))
    .map(filename => rm(path.join(directory, filename), { force:true })));
}
