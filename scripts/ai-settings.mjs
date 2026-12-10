import { dirname } from 'node:path';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { COMIC_IMAGE_MODEL, COMIC_MODEL } from './story-comic.mjs';
import { QUIZ_MODEL } from './story-quiz.mjs';

export const DEFAULT_AI_SETTINGS = Object.freeze({
  textModel:QUIZ_MODEL || COMIC_MODEL,
  imageModel:COMIC_IMAGE_MODEL,
  comicRetries:3,
});

const validTextModel = value => typeof value === 'string'
  && (
    /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i.test(value)
    || /^@cf\/[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i.test(value)
  );
const validImageModel = value => typeof value === 'string'
  && (
    /^@cf\/[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i.test(value)
    || /^edenai:image\/generation\/[a-z0-9][a-z0-9 ._/-]{1,250}$/i.test(value)
    || /^pollinations:[a-z0-9][a-z0-9._:/-]{1,200}$/i.test(value)
  );

export function validateAISettings(value) {
  if (!value || !validTextModel(value.textModel) || !validImageModel(value.imageModel)
      || !Number.isInteger(value.comicRetries) || value.comicRetries < 0 || value.comicRetries > 5)
    return null;
  return {
    textModel:value.textModel,
    imageModel:value.imageModel,
    comicRetries:value.comicRetries,
  };
}

export async function loadAISettings(filePath) {
  try {
    return validateAISettings(JSON.parse(await readFile(filePath, 'utf8'))) || { ...DEFAULT_AI_SETTINGS };
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('AI settings could not be loaded:', error.message);
    return { ...DEFAULT_AI_SETTINGS };
  }
}

export async function saveAISettings(filePath, value) {
  const settings = validateAISettings(value);
  if (!settings) throw new TypeError('Invalid AI settings');
  await mkdir(dirname(filePath), { recursive:true });
  const temporary = `${filePath}.tmp`;
  await writeFile(temporary, JSON.stringify(settings, null, 2), { mode:0o600 });
  await rename(temporary, filePath);
  return settings;
}
