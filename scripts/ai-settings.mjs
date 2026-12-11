import { dirname } from 'node:path';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import {
  COMIC_IMAGE_MODEL, COMIC_MODEL, DEFAULT_COMIC_PROMPT, DEFAULT_IMAGE_PROMPT, LEGACY_DEFAULT_IMAGE_PROMPT,
} from './story-comic.mjs';
import { DEFAULT_QUIZ_PROMPT, QUIZ_MODEL } from './story-quiz.mjs';
import { DEFAULT_TEXT_TIMEOUT_SECONDS } from './ai-text-provider.mjs';
import { COMIC_STYLES, DEFAULT_COMIC_STYLE_PROMPTS, isComicStyle } from '../src/comic-styles.js';

export const DEFAULT_AI_SETTINGS = Object.freeze({
  textModel:QUIZ_MODEL || COMIC_MODEL,
  textProvider:'nvidia',
  imageModel:COMIC_IMAGE_MODEL,
  imageProvider:'cloudflare',
  imagePrompt:DEFAULT_IMAGE_PROMPT,
  transcriptionModel:'@cf/openai/whisper-large-v3-turbo',
  transcriptionProvider:'cloudflare',
  showActivitiesEarly:false,
  comicRetries:3,
  textTimeoutSeconds:DEFAULT_TEXT_TIMEOUT_SECONDS,
  quizPrompt:DEFAULT_QUIZ_PROMPT,
  comicPrompt:DEFAULT_COMIC_PROMPT,
  comicStylePrompts:DEFAULT_COMIC_STYLE_PROMPTS,
  comicStyleOrder:COMIC_STYLES.map(style => style.id),
  comicEnabledStyles:COMIC_STYLES.map(style => style.id),
});

const validTextModel = (provider, value) => typeof value === 'string' && ({
  nvidia:/^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i,
  cloudflare:/^@cf\/[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i,
  edenai:/^edenai:[a-z0-9][a-z0-9._-]{0,80}\/[a-z0-9@][a-z0-9@._:/-]{0,250}$/i,
  'minimax-coding-plan':/^[a-z0-9][a-z0-9._-]{0,120}$/i,
}[provider]?.test(value) || false);
const validImageModel = (provider, value) => typeof value === 'string' && ({
  cloudflare:/^@cf\/[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i,
  edenai:/^(?:edenai:image\/generation\/|edenai-universal:image\/generation\/)[a-z0-9][a-z0-9 ._/-]{1,250}$/i,
  pollinations:/^pollinations:[a-z0-9][a-z0-9._:/-]{1,200}$/i,
  minimax:/^minimax:(?:MiniMax-H3-Image(?:-Highspeed)?|image-01)$/i,
  puter:/^puter:(?:[a-z0-9][a-z0-9._-]*\/){1,2}[a-z0-9][a-z0-9._-]*$/i,
}[provider]?.test(value) || false);
const validTranscriptionModel = (provider, value) => typeof value === 'string' && ({
  cloudflare:/^@cf\/[a-z0-9][a-z0-9._/-]*$/i,
  edenai:/^edenai:[a-z0-9][a-z0-9._/-]{0,150}$/i,
  pollinations:/^pollinations:[a-z0-9][a-z0-9._:/-]{1,200}$/i,
  minimax:/^minimax:asr-1\.0$/i,
}[provider]?.test(value) || false);

export function validateAISettings(value) {
  let textModel = typeof value?.textModel === 'string' ? value.textModel : '';
  let imageModel = typeof value?.imageModel === 'string' ? value.imageModel : '';
  const imagePrompt = value?.imagePrompt === LEGACY_DEFAULT_IMAGE_PROMPT
    ? DEFAULT_IMAGE_PROMPT : value?.imagePrompt ?? DEFAULT_IMAGE_PROMPT;
  let textProvider = value?.textProvider ?? (textModel.startsWith('@cf/') ? 'cloudflare'
    : textModel.startsWith('edenai:') ? 'edenai' : 'nvidia');
  let imageProvider = value?.imageProvider ?? (imageModel.startsWith('edenai') ? 'edenai'
    : imageModel.startsWith('pollinations:') ? 'pollinations'
      : imageModel.startsWith('minimax:') ? 'minimax'
        : imageModel.startsWith('puter:') ? 'puter' : 'cloudflare');
  if (!['nvidia', 'cloudflare', 'edenai', 'minimax-coding-plan'].includes(textProvider)
      && /^[a-z0-9][a-z0-9-]{0,80}$/i.test(textProvider || '')
      && typeof textModel === 'string' && /^[a-z0-9][a-z0-9._/-]{1,250}$/i.test(textModel)) {
    textProvider = DEFAULT_AI_SETTINGS.textProvider;
    textModel = DEFAULT_AI_SETTINGS.textModel;
  }
  if (!['cloudflare', 'edenai', 'pollinations', 'minimax', 'puter'].includes(imageProvider)
      && /^[a-z0-9][a-z0-9-]{0,80}$/i.test(imageProvider || '')
      && typeof imageModel === 'string' && /^[a-z0-9][a-z0-9._:/-]{1,250}$/i.test(imageModel)) {
    imageProvider = DEFAULT_AI_SETTINGS.imageProvider;
    imageModel = DEFAULT_AI_SETTINGS.imageModel;
  }
  const transcriptionModel = value?.transcriptionModel ?? '@cf/openai/whisper-large-v3-turbo';
  const transcriptionProvider = value?.transcriptionProvider ?? 'cloudflare';
  const textTimeoutSeconds = value?.textTimeoutSeconds ?? DEFAULT_TEXT_TIMEOUT_SECONDS;
  const quizPrompt = value?.quizPrompt ?? DEFAULT_QUIZ_PROMPT;
  const comicPrompt = value?.comicPrompt ?? DEFAULT_COMIC_PROMPT;
  const comicStylePrompts = value?.comicStylePrompts ?? DEFAULT_COMIC_STYLE_PROMPTS;
  const comicStyleOrder = value?.comicStyleOrder ?? COMIC_STYLES.map(style => style.id);
  const comicEnabledStyles = value?.comicEnabledStyles ?? COMIC_STYLES.map(style => style.id);
  const validStyleList = list => Array.isArray(list) && list.every(isComicStyle)
    && new Set(list).size === list.length;
  const validComicStyleOrder = validStyleList(comicStyleOrder)
    && comicStyleOrder.length === COMIC_STYLES.length
    && COMIC_STYLES.every(style => comicStyleOrder.includes(style.id));
  const validComicEnabledStyles = validStyleList(comicEnabledStyles) && comicEnabledStyles.length > 0;
  const validComicStylePrompts = comicStylePrompts && typeof comicStylePrompts === 'object'
    && !Array.isArray(comicStylePrompts)
    && COMIC_STYLES.every(style => {
      const prompts = comicStylePrompts[style.id];
      return prompts && typeof prompts === 'object' && !Array.isArray(prompts)
        && typeof prompts.text === 'string' && prompts.text.trim() && prompts.text.length <= 2000
        && typeof prompts.image === 'string' && prompts.image.trim() && prompts.image.length <= 2000;
    })
    && Object.keys(comicStylePrompts).length === COMIC_STYLES.length;
  const showActivitiesEarly = value?.showActivitiesEarly ?? false;
  if (!value || !validTextModel(textProvider, textModel)
      || !validImageModel(imageProvider, imageModel)
      || typeof imagePrompt !== 'string' || !imagePrompt.trim() || imagePrompt.length > 8000
      || !validTranscriptionModel(transcriptionProvider, transcriptionModel)
      || !Number.isInteger(value.comicRetries) || value.comicRetries < 0 || value.comicRetries > 5
      || !Number.isInteger(textTimeoutSeconds) || textTimeoutSeconds < 15 || textTimeoutSeconds > 300
      || typeof quizPrompt !== 'string' || !quizPrompt.trim() || quizPrompt.length > 8000
      || typeof comicPrompt !== 'string' || !comicPrompt.trim() || comicPrompt.length > 8000
      || !validComicStylePrompts
      || !validComicStyleOrder || !validComicEnabledStyles
      || typeof showActivitiesEarly !== 'boolean')
    return null;
  return {
    textModel,
    textProvider,
    imageModel,
    imageProvider,
    imagePrompt,
    transcriptionModel,
    transcriptionProvider,
    showActivitiesEarly,
    comicRetries:value.comicRetries,
    textTimeoutSeconds,
    quizPrompt,
    comicPrompt,
    comicStylePrompts,
    comicStyleOrder,
    comicEnabledStyles,
  };
}

function migrateComicStyleSettings(value) {
  const savedOrder = Array.isArray(value.comicStyleOrder)
    ? [...new Set(value.comicStyleOrder.filter(isComicStyle))] : [];
  const savedStyleIds = new Set(savedOrder);
  const newStyleIds = DEFAULT_AI_SETTINGS.comicStyleOrder.filter(id => !savedStyleIds.has(id));
  const comicStyleOrder = [...savedOrder, ...newStyleIds];
  const savedEnabled = Array.isArray(value.comicEnabledStyles)
    ? [...new Set(value.comicEnabledStyles.filter(isComicStyle))]
    : [...DEFAULT_AI_SETTINGS.comicEnabledStyles];
  const comicEnabledStyles = [
    ...savedEnabled,
    ...newStyleIds.filter(id => !savedEnabled.includes(id)),
  ];
  const savedPrompts = value.comicStylePrompts && typeof value.comicStylePrompts === 'object'
    ? value.comicStylePrompts : {};
  const comicStylePrompts = Object.fromEntries(COMIC_STYLES.map(style => {
    const defaults = DEFAULT_COMIC_STYLE_PROMPTS[style.id];
    const saved = savedPrompts[style.id];
    return [style.id, {
      text:typeof saved?.text === 'string' && saved.text.trim() && saved.text.length <= 2000
        ? saved.text : defaults.text,
      image:typeof saved?.image === 'string' && saved.image.trim() && saved.image.length <= 2000
        ? saved.image : defaults.image,
    }];
  }));
  return { ...value, comicStyleOrder, comicEnabledStyles, comicStylePrompts };
}

export async function loadAISettings(filePath) {
  try {
    const saved = JSON.parse(await readFile(filePath, 'utf8'));
    return validateAISettings(migrateComicStyleSettings(saved)) || { ...DEFAULT_AI_SETTINGS };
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
