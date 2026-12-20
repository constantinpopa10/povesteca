import { readFile, rename, writeFile } from 'node:fs/promises';
import { storyVideoFilename } from './story-video-store.mjs';

// Only explicitly recorded content-addressed assets are cleanup candidates. Entries remain
// until startup recovery has made the video snapshot durable and checked all references.
export function createStoryVideoJournal(filePath) {
  let entries = null;
  let queue = Promise.resolve();
  async function load() {
    try {
      const saved = JSON.parse(await readFile(filePath, 'utf8'));
      if (!Array.isArray(saved) || !saved.every(item => storyVideoFilename(item)))
        throw new Error('Invalid video cleanup journal');
      entries = new Set(saved);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      entries = new Set();
    }
    return [...entries];
  }
  function update(transform) {
    const operation = queue.catch(() => {}).then(async () => {
      if (!entries) throw new Error('Video cleanup journal unavailable');
      const next = transform(new Set(entries));
      const temporary = `${filePath}.tmp`;
      await writeFile(temporary, JSON.stringify([...next]), { mode:0o600 });
      await rename(temporary, filePath);
      entries = next;
    });
    queue = operation;
    return operation;
  }
  return {
    load,
    record(files) {
      if (!Array.isArray(files) || files.some(file => !storyVideoFilename(file)))
        return Promise.reject(new TypeError('Invalid video cleanup candidate'));
      if (!files.length) return Promise.resolve();
      return update(next => { for (const file of files) next.add(file); return next; });
    },
    clear:() => update(() => new Set()),
  };
}
