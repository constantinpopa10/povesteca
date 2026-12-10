import { dirname } from 'node:path';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { COMIC_IMAGE_MODEL, COMIC_MODEL, DEFAULT_COMIC_PROMPT } from './story-comic.mjs';
import { DEFAULT_QUIZ_PROMPT, QUIZ_MODEL } from './story-quiz.mjs';
import { DEFAULT_TEXT_TIMEOUT_SECONDS } from './ai-text-provider.mjs';

export const DEFAULT_AI_SETTINGS = Object.freeze({
  textModel:QUIZ_MODEL || COMIC_MODEL,
  textProvider:'nvidia',
  imageModel:COMIC_IMAGE_MODEL,
  imageProvider:'cloudflare',
  showActivitiesEarly:false,
  comicRetries:3,
  textTimeoutSeconds:DEFAULT_TEXT_TIMEOUT_SECONDS,
  quizPrompt:DEFAULT_QUIZ_PROMPT,
  comicPrompt:DEFAULT_COMIC_PROMPT,
});

const validTextModel = (provider, value) => typeof value === 'string' && ({
  nvidia:/^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i,
  cloudflare:/^@cf\/[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i,
  moonshot:/^[a-z0-9][a-z0-9._-]{0,120}$/i,
  'kimi-code-plan-global':/^[a-z0-9][a-z0-9._-]{0,120}$/i,
  'minimax-coding-plan':/^[a-z0-9][a-z0-9._-]{0,120}$/i,
  zai:/^[a-z0-9][a-z0-9._-]{0,120}$/i,
  'zai-coding-plan':/^[a-z0-9][a-z0-9._-]{0,120}$/i,
}[provider]?.test(value) || false);
const validImageModel = (provider, value) => typeof value === 'string' && ({
  cloudflare:/^@cf\/[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i,
  edenai:/^edenai:image\/generation\/[a-z0-9][a-z0-9 ._/-]{1,250}$/i,
  pollinations:/^pollinations:[a-z0-9][a-z0-9._:/-]{1,200}$/i,
  minimax:/^minimax:(?:MiniMax-H3-Image(?:-Highspeed)?|image-01)$/i,
  zai:/^zai:(?:glm-image|cogView-4-250304)$/i,
}[provider]?.test(value) || false);

export function validateAISettings(value) {
  const textModel = typeof value?.textModel === 'string' ? value.textModel : '';
  const imageModel = typeof value?.imageModel === 'string' ? value.imageModel : '';
  const textProvider = value?.textProvider ?? (textModel.startsWith('@cf/') ? 'cloudflare' : 'nvidia');
  const imageProvider = value?.imageProvider ?? (imageModel.startsWith('edenai:') ? 'edenai'
    : imageModel.startsWith('pollinations:') ? 'pollinations'
      : imageModel.startsWith('minimax:') ? 'minimax'
        : imageModel.startsWith('zai:') ? 'zai' : 'cloudflare');
  const textTimeoutSeconds = value?.textTimeoutSeconds ?? DEFAULT_TEXT_TIMEOUT_SECONDS;
  const quizPrompt = value?.quizPrompt ?? DEFAULT_QUIZ_PROMPT;
  const comicPrompt = value?.comicPrompt ?? DEFAULT_COMIC_PROMPT;
  const showActivitiesEarly = value?.showActivitiesEarly ?? false;
  if (!value || !validTextModel(textProvider, value.textModel)
      || !validImageModel(imageProvider, value.imageModel)
      || !Number.isInteger(value.comicRetries) || value.comicRetries < 0 || value.comicRetries > 5
      || !Number.isInteger(textTimeoutSeconds) || textTimeoutSeconds < 15 || textTimeoutSeconds > 300
      || typeof quizPrompt !== 'string' || !quizPrompt.trim() || quizPrompt.length > 8000
      || typeof comicPrompt !== 'string' || !comicPrompt.trim() || comicPrompt.length > 8000
      || typeof showActivitiesEarly !== 'boolean')
    return null;
  return {
    textModel:value.textModel,
    textProvider,
    imageModel:value.imageModel,
    imageProvider,
    showActivitiesEarly,
    comicRetries:value.comicRetries,
    textTimeoutSeconds,
    quizPrompt,
    comicPrompt,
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
