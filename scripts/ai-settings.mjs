import { dirname } from 'node:path';
import { textTokenLimit } from '../src/text-token-limits.js';
import { DEFAULT_VIDEO_SOUNDTRACK, validVideoSoundtrack } from '../src/video-soundtrack.js';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import {
  COMIC_IMAGE_MODEL, COMIC_MODEL, DEFAULT_COMIC_FORMAT_PROMPT, DEFAULT_COMIC_FINAL_PROMPT,
  DEFAULT_COMIC_CONTINUITY_PROMPT, DEFAULT_COMIC_LANGUAGE_PROMPT, DEFAULT_COMIC_PROMPT, DEFAULT_COMIC_RETRY_PROMPT,
  DEFAULT_COMIC_RULES_PROMPT, DEFAULT_IMAGE_PROMPT,
  LEGACY_CONTINUITY_IMAGE_PROMPT, LEGACY_DEFAULT_IMAGE_PROMPT,
} from './story-comic.mjs';
import {
  DEFAULT_QUIZ_PROMPT, DEFAULT_QUIZ_RULES_PROMPT, LEGACY_DEFAULT_QUIZ_PROMPT, QUIZ_MODEL,
} from './story-quiz.mjs';
import { DEFAULT_TEXT_TIMEOUT_SECONDS } from './ai-text-provider.mjs';
import {
  DEFAULT_COMFYUI_SAMPLER, DEFAULT_COMFYUI_SCHEDULER, DEFAULT_COMFYUI_STEPS, DEFAULT_COMFYUI_CFG,
  sanitizeComfyUIOption, sanitizeComfyUISteps, sanitizeComfyUICfg,
} from './comfyui-image.mjs';
import { COMIC_STYLES, DEFAULT_COMIC_STYLE_PROMPTS, isComicStyle } from '../src/comic-styles.js';
import {
  DEFAULT_VIDEO_MODEL, DEFAULT_VIDEO_PROVIDER, DEFAULT_VIDEO_SECONDS, isVideoProvider, isVideoSeconds,
  validVideoModel,
} from '../src/video-models.js';
import { COMIC_TONES, DEFAULT_COMIC_TONE, isComicTone } from '../src/comic-tones.js';
import { DEFAULT_COMIC_PROOFREADING_PROMPT } from './story-comic.mjs';
import { DEFAULT_COMIC_IMAGE_RESOLUTION, isComicImageResolution } from '../src/comic-image-resolutions.js';
import { COMIC_STORY_FREEDOM_LEVELS, DEFAULT_COMIC_STORY_FREEDOM, isComicStoryFreedom } from '../src/comic-story-freedom.js';
import {
  DEFAULT_COMIC_MAX_PAGES, DEFAULT_COMIC_PAGES, DEFAULT_COMIC_PANELS_PER_PAGE,
  isComicPages, isComicPanelsPerPage,
} from '../src/comic-structure.js';

export const DEFAULT_AI_SETTINGS = Object.freeze({
  adminRequirePassword:true,
  textModel:QUIZ_MODEL || COMIC_MODEL,
  textProvider:'nvidia',
  textTokenLimits:{},
  imageModel:COMIC_IMAGE_MODEL,
  imageProvider:'cloudflare',
  videoProvider:DEFAULT_VIDEO_PROVIDER,
  videoModel:DEFAULT_VIDEO_MODEL,
  videoSeconds:DEFAULT_VIDEO_SECONDS,
  videoSoundtrack:DEFAULT_VIDEO_SOUNDTRACK,
  imagePrompt:DEFAULT_IMAGE_PROMPT,
  comicImageResolution:DEFAULT_COMIC_IMAGE_RESOLUTION,
  comfyuiSampler:DEFAULT_COMFYUI_SAMPLER,
  comfyuiScheduler:DEFAULT_COMFYUI_SCHEDULER,
  comfyuiSteps:DEFAULT_COMFYUI_STEPS,
  comfyuiCfg:DEFAULT_COMFYUI_CFG,
  comfyuiPresetRanks:{ flux:1, xlturbo:1, lcm:1 },
  comfyuiRefinePass:true,
  comfyuiTimeoutSeconds:300,
  comicContinuityEnabled:true,
  comicMergeProofreading:false,
  comicToneRewriteEnabled:true,
  comicShowTextOnVerifyFail:true,
  comicPages:DEFAULT_COMIC_PAGES,
  comicPanelsPerPage:DEFAULT_COMIC_PANELS_PER_PAGE,
  comicMaxPages:DEFAULT_COMIC_MAX_PAGES,
  comicStoryFreedom:DEFAULT_COMIC_STORY_FREEDOM,
  comicEnabledStoryFreedoms:COMIC_STORY_FREEDOM_LEVELS.map(level => level.id),
  transcriptionModel:'@cf/openai/whisper-large-v3-turbo',
  transcriptionProvider:'cloudflare',
  showActivitiesEarly:false,
  comicRetries:3,
  textTimeoutSeconds:DEFAULT_TEXT_TIMEOUT_SECONDS,
  quizPrompt:DEFAULT_QUIZ_PROMPT,
  quizRulesPrompt:DEFAULT_QUIZ_RULES_PROMPT,
  comicPrompt:DEFAULT_COMIC_PROMPT,
  comicContinuityPrompt:DEFAULT_COMIC_CONTINUITY_PROMPT,
  comicRulesPrompt:DEFAULT_COMIC_RULES_PROMPT,
  comicLanguagePrompt:DEFAULT_COMIC_LANGUAGE_PROMPT,
  comicFormatPrompt:DEFAULT_COMIC_FORMAT_PROMPT,
  comicRetryPrompt:DEFAULT_COMIC_RETRY_PROMPT,
  comicFinalPrompt:DEFAULT_COMIC_FINAL_PROMPT,
  comicProofreadingPrompt:DEFAULT_COMIC_PROOFREADING_PROMPT,
  comicStylePrompts:DEFAULT_COMIC_STYLE_PROMPTS,
  comicStyleOrder:COMIC_STYLES.map(style => style.id),
  comicEnabledStyles:COMIC_STYLES.map(style => style.id),
  comicToneOrder:COMIC_TONES.map(tone => tone.id),
  defaultComicTone:DEFAULT_COMIC_TONE,
  comicTonePrompts:Object.fromEntries(COMIC_TONES.map(tone => [tone.id, {
    text:tone.textPrompt, image:tone.imagePrompt,
  }])),
});

const validTextModel = (provider, value) => typeof value === 'string' && ({
  nvidia:/^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i,
  cloudflare:/^@cf\/[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i,
  edenai:/^edenai:[a-z0-9][a-z0-9._-]{0,80}\/[a-z0-9@][a-z0-9@._:/-]{0,250}$/i,
  'minimax-coding-plan':/^[a-z0-9][a-z0-9._-]{0,120}$/i,
  glm:/^(?:glm[-_][a-z0-9._-]{1,120}|[a-z0-9][a-z0-9._-]{0,120})$/i,
  'codex-cli':/^[a-z0-9][a-z0-9._:/-]{0,200}$/i,
  'antigravity-cli':/^[a-z0-9][a-z0-9._:/-]{0,200}$/i,
  pollinations:/^[a-z0-9][a-z0-9.:/_-]{1,200}$/i,
  deepseek:/^[a-z0-9][a-z0-9._-]{0,120}$/i,
  'opencode-go':/^[a-z0-9][a-z0-9._:/-]{0,200}$/i,
}[provider]?.test(value) || false);
const validImageModel = (provider, value) => typeof value === 'string' && ({
  cloudflare:/^@cf\/[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i,
  edenai:/^(?:edenai:image\/generation\/|edenai-universal:image\/generation\/)[a-z0-9][a-z0-9 ._/-]{1,250}$/i,
  pollinations:/^pollinations:[a-z0-9][a-z0-9._:/-]{1,200}$/i,
  minimax:/^minimax:(?:MiniMax-H3-Image(?:-Highspeed)?|image-01)$/i,
  puter:/^puter:(?:[a-z0-9][a-z0-9._-]*\/){1,2}[a-z0-9][a-z0-9._-]*$/i,
  comfyui:/^comfyui:.+$/,
  'codex-cli':/^codex-image-default$/,
  'antigravity-cli':/^antigravity-image-default$/,
}[provider]?.test(value) || false);
const validTranscriptionModel = (provider, value) => typeof value === 'string' && ({
  cloudflare:/^@cf\/[a-z0-9][a-z0-9._/-]*$/i,
  edenai:/^edenai:[a-z0-9][a-z0-9._/-]{0,150}$/i,
  pollinations:/^pollinations:[a-z0-9][a-z0-9._:/-]{1,200}$/i,
  minimax:/^minimax:asr-1\.0$/i,
}[provider]?.test(value) || false);

export function validateAISettings(value) {
  const textTokenLimits = {};
  const rawTokenLimits = value?.textTokenLimits;
  if (rawTokenLimits != null) {
    if (typeof rawTokenLimits !== 'object' || Array.isArray(rawTokenLimits)) return null;
    for (const [provider, entries] of Object.entries(rawTokenLimits)) {
      if (!['nvidia', 'cloudflare', 'edenai', 'minimax-coding-plan', 'glm', 'pollinations', 'deepseek', 'opencode-go'].includes(provider)
          || !entries || typeof entries !== 'object' || Array.isArray(entries)) return null;
      const cleanEntries = {};
      for (const [model, limit] of Object.entries(entries)) {
        if (!validTextModel(provider, model) || textTokenLimit({ [provider]:{ [model]:limit } }, provider, model) === undefined)
          return null;
        Object.defineProperty(cleanEntries, model, { value:limit, enumerable:true });
      }
      textTokenLimits[provider] = cleanEntries;
    }
  }
  let textModel = typeof value?.textModel === 'string' ? value.textModel : '';
  let imageModel = typeof value?.imageModel === 'string' ? value.imageModel : '';
  const savedImagePrompt = value?.imagePrompt;
  const imagePrompt = savedImagePrompt === LEGACY_DEFAULT_IMAGE_PROMPT
    || savedImagePrompt === LEGACY_CONTINUITY_IMAGE_PROMPT
    || (typeof savedImagePrompt === 'string'
      && ((savedImagePrompt.startsWith('Depict this exact action as the main subject:')
        && savedImagePrompt.includes('Stable story continuity: {{continuity}}'))
        || savedImagePrompt.startsWith('Depict the scene using the exact recurring character designs')
        || savedImagePrompt.startsWith('Depict the scene using the exact recurring visual designs')))
    ? DEFAULT_IMAGE_PROMPT : savedImagePrompt ?? DEFAULT_IMAGE_PROMPT;
  const comicImageResolution = value?.comicImageResolution ?? DEFAULT_COMIC_IMAGE_RESOLUTION;
  const savedComfyuiTimeout = value?.comfyuiTimeoutSeconds;
  const comfyuiTimeoutSeconds = typeof savedComfyuiTimeout === 'number' || typeof savedComfyuiTimeout === 'string'
    ? Math.round(Number(savedComfyuiTimeout)) : NaN;
  const savedComfyuiPresetRank = value?.comfyuiPresetRank;
  const sanitizeComfyuiPresetRank = rank => {
    const rounded = Math.round(Number(rank));
    return [1, 2, 3].includes(rounded) ? rounded : 1;
  };
  const savedComfyuiPresetRanks = (value?.comfyuiPresetRanks && typeof value.comfyuiPresetRanks === 'object'
    && !Array.isArray(value.comfyuiPresetRanks)) ? value.comfyuiPresetRanks : {};
  const comfyuiPresetRanks = {
    flux:sanitizeComfyuiPresetRank(savedComfyuiPresetRanks.flux ?? savedComfyuiPresetRank),
    xlturbo:sanitizeComfyuiPresetRank(savedComfyuiPresetRanks.xlturbo ?? savedComfyuiPresetRank),
    lcm:sanitizeComfyuiPresetRank(savedComfyuiPresetRanks.lcm ?? savedComfyuiPresetRank),
  };
  for (const family of ['zimage', 'animagine', 'sd35', 'lightning', 'fluxdev']) {
    if (Object.hasOwn(savedComfyuiPresetRanks, family))
      comfyuiPresetRanks[family] = sanitizeComfyuiPresetRank(savedComfyuiPresetRanks[family]);
  }
  const comicContinuityEnabled = value?.comicContinuityEnabled ?? true;
  const comicMergeProofreading = value?.comicMergeProofreading ?? false;
  const comicToneRewriteEnabled = value?.comicToneRewriteEnabled ?? true;
  const comicMaxPages = value?.comicMaxPages ?? DEFAULT_COMIC_MAX_PAGES;
  const comicPages = value?.comicPages ?? DEFAULT_COMIC_PAGES;
  const comicPanelsPerPage = value?.comicPanelsPerPage ?? DEFAULT_COMIC_PANELS_PER_PAGE;
  const comicStoryFreedom = value?.comicStoryFreedom ?? DEFAULT_COMIC_STORY_FREEDOM;
  const comicEnabledStoryFreedoms = value?.comicEnabledStoryFreedoms
    ?? COMIC_STORY_FREEDOM_LEVELS.map(level => level.id);
  let textProvider = value?.textProvider ?? (textModel.startsWith('@cf/') ? 'cloudflare'
    : textModel.startsWith('edenai:') ? 'edenai' : 'nvidia');
  let imageProvider = value?.imageProvider ?? (imageModel.startsWith('edenai') ? 'edenai'
    : imageModel.startsWith('pollinations:') ? 'pollinations'
      : imageModel.startsWith('minimax:') ? 'minimax'
        : imageModel.startsWith('puter:') ? 'puter'
          : imageModel.startsWith('comfyui:') ? 'comfyui' : 'cloudflare');
  if (!['nvidia', 'cloudflare', 'edenai', 'minimax-coding-plan', 'codex-cli', 'antigravity-cli', 'pollinations', 'deepseek', 'glm', 'opencode-go'].includes(textProvider)
      && /^[a-z0-9][a-z0-9-]{0,80}$/i.test(textProvider || '')
      && typeof textModel === 'string' && /^[a-z0-9][a-z0-9._/-]{1,250}$/i.test(textModel)) {
    textProvider = DEFAULT_AI_SETTINGS.textProvider;
    textModel = DEFAULT_AI_SETTINGS.textModel;
  }
  if (!['cloudflare', 'edenai', 'pollinations', 'minimax', 'puter', 'codex-cli', 'antigravity-cli', 'comfyui'].includes(imageProvider)
      && /^[a-z0-9][a-z0-9-]{0,80}$/i.test(imageProvider || '')
      && typeof imageModel === 'string' && /^[a-z0-9][a-z0-9._:/-]{1,250}$/i.test(imageModel)) {
    imageProvider = DEFAULT_AI_SETTINGS.imageProvider;
    imageModel = DEFAULT_AI_SETTINGS.imageModel;
  }
  const transcriptionModel = value?.transcriptionModel ?? '@cf/openai/whisper-large-v3-turbo';
  const transcriptionProvider = value?.transcriptionProvider ?? 'cloudflare';
  const textTimeoutSeconds = value?.textTimeoutSeconds ?? DEFAULT_TEXT_TIMEOUT_SECONDS;
  const videoProvider = value?.videoProvider ?? DEFAULT_VIDEO_PROVIDER;
  const videoModel = value?.videoModel ?? DEFAULT_VIDEO_MODEL;
  const videoSeconds = value?.videoSeconds ?? DEFAULT_VIDEO_SECONDS;
  const videoSoundtrack = value?.videoSoundtrack ?? DEFAULT_VIDEO_SOUNDTRACK;
  const savedQuizPrompt = value?.quizPrompt;
  const quizPrompt = savedQuizPrompt === LEGACY_DEFAULT_QUIZ_PROMPT
    ? DEFAULT_QUIZ_PROMPT : savedQuizPrompt ?? DEFAULT_QUIZ_PROMPT;
  const quizRulesPrompt = value?.quizRulesPrompt ?? DEFAULT_QUIZ_RULES_PROMPT;
  const comicPrompt = value?.comicPrompt ?? DEFAULT_COMIC_PROMPT;
  const savedContinuityPrompt = value?.comicContinuityPrompt;
  const comicContinuityPrompt = typeof savedContinuityPrompt === 'string'
    && (savedContinuityPrompt.startsWith('Pe lângă scenariu, creează o fișă vizuală comună')
      || savedContinuityPrompt.startsWith('Creează o fișă de design vizual canonică, unică'))
    ? DEFAULT_COMIC_CONTINUITY_PROMPT : savedContinuityPrompt ?? DEFAULT_COMIC_CONTINUITY_PROMPT;
  const comicRulesPrompt = value?.comicRulesPrompt ?? DEFAULT_COMIC_RULES_PROMPT;
  const comicLanguagePrompt = value?.comicLanguagePrompt ?? DEFAULT_COMIC_LANGUAGE_PROMPT;
  const savedFormatPrompt = value?.comicFormatPrompt;
  const comicFormatPrompt = typeof savedFormatPrompt === 'string'
    && ((savedFormatPrompt.includes('fișa vizuală comună')
      && savedFormatPrompt.includes('"continuityRefs"'))
      || savedFormatPrompt.includes('Pentru fiecare personaj recurent fixează'))
    ? DEFAULT_COMIC_FORMAT_PROMPT : savedFormatPrompt ?? DEFAULT_COMIC_FORMAT_PROMPT;
  const savedRetryPrompt = value?.comicRetryPrompt;
  const comicRetryPrompt = typeof savedRetryPrompt === 'string'
    && (savedRetryPrompt.includes('Fișa trebuie să aibă cel puțin un reper world')
      || savedRetryPrompt.startsWith('Răspunsul anterior nu a trecut validarea.')
        && savedRetryPrompt.includes('Păstrează identic pentru fiecare personaj recurent specia'))
    ? DEFAULT_COMIC_RETRY_PROMPT : savedRetryPrompt ?? DEFAULT_COMIC_RETRY_PROMPT;
  const comicFinalPrompt = value?.comicFinalPrompt ?? DEFAULT_COMIC_FINAL_PROMPT;
  const comicProofreadingPrompt = value?.comicProofreadingPrompt ?? DEFAULT_COMIC_PROOFREADING_PROMPT;
  const comicStylePrompts = value?.comicStylePrompts ?? DEFAULT_COMIC_STYLE_PROMPTS;
  const comicStyleOrder = value?.comicStyleOrder ?? COMIC_STYLES.map(style => style.id);
  const comicEnabledStyles = value?.comicEnabledStyles ?? COMIC_STYLES.map(style => style.id);
  const comicToneOrder = value?.comicToneOrder ?? COMIC_TONES.map(tone => tone.id);
  const defaultComicTone = value?.defaultComicTone ?? DEFAULT_COMIC_TONE;
  const comicTonePrompts = value?.comicTonePrompts ?? DEFAULT_AI_SETTINGS.comicTonePrompts;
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
  const validComicToneOrder = Array.isArray(comicToneOrder) && comicToneOrder.length === COMIC_TONES.length
    && comicToneOrder.every(isComicTone) && new Set(comicToneOrder).size === comicToneOrder.length
    && COMIC_TONES.every(tone => comicToneOrder.includes(tone.id));
  const validComicTonePrompts = comicTonePrompts && typeof comicTonePrompts === 'object'
    && !Array.isArray(comicTonePrompts)
    && COMIC_TONES.every(tone => {
      const prompts = comicTonePrompts[tone.id];
      return prompts && typeof prompts === 'object' && !Array.isArray(prompts)
        && typeof prompts.text === 'string' && prompts.text.trim() && prompts.text.length <= 2000
        && typeof prompts.image === 'string' && prompts.image.trim() && prompts.image.length <= 2000;
    })
    && Object.keys(comicTonePrompts).length === COMIC_TONES.length;
  const showActivitiesEarly = value?.showActivitiesEarly ?? false;
  if (!value || !validTextModel(textProvider, textModel)
      || !validImageModel(imageProvider, imageModel)
      || typeof imagePrompt !== 'string' || !imagePrompt.trim() || imagePrompt.length > 8000
      || !isComicImageResolution(comicImageResolution)
      || typeof comicContinuityEnabled !== 'boolean'
      || typeof comicMergeProofreading !== 'boolean'
      || typeof comicToneRewriteEnabled !== 'boolean'
      || !isComicPages(comicMaxPages) || !isComicPages(comicPages, comicMaxPages)
      || !isComicPanelsPerPage(comicPanelsPerPage)
      || !isComicStoryFreedom(comicStoryFreedom)
      || !Array.isArray(comicEnabledStoryFreedoms) || !comicEnabledStoryFreedoms.length
      || !comicEnabledStoryFreedoms.every(isComicStoryFreedom)
      || new Set(comicEnabledStoryFreedoms).size !== comicEnabledStoryFreedoms.length
      || !comicEnabledStoryFreedoms.includes(comicStoryFreedom)
      || !validVideoModel(videoProvider, videoModel) || !isVideoSeconds(videoSeconds)
      || !validVideoSoundtrack(videoSoundtrack)
      || !validTranscriptionModel(transcriptionProvider, transcriptionModel)
      || !Number.isInteger(value.comicRetries) || value.comicRetries < 0 || value.comicRetries > 5
      || !Number.isInteger(textTimeoutSeconds) || textTimeoutSeconds < 0
      || typeof quizPrompt !== 'string' || !quizPrompt.trim() || quizPrompt.length > 8000
      || typeof quizRulesPrompt !== 'string' || !quizRulesPrompt.trim() || quizRulesPrompt.length > 8000
      || typeof comicPrompt !== 'string' || !comicPrompt.trim() || comicPrompt.length > 8000
      || typeof comicContinuityPrompt !== 'string' || !comicContinuityPrompt.trim() || comicContinuityPrompt.length > 8000
      || typeof comicRulesPrompt !== 'string' || !comicRulesPrompt.trim() || comicRulesPrompt.length > 8000
      || typeof comicLanguagePrompt !== 'string' || !comicLanguagePrompt.trim() || comicLanguagePrompt.length > 8000
      || typeof comicFormatPrompt !== 'string' || !comicFormatPrompt.trim() || comicFormatPrompt.length > 8000
      || typeof comicRetryPrompt !== 'string' || !comicRetryPrompt.trim() || comicRetryPrompt.length > 8000
      || typeof comicFinalPrompt !== 'string' || !comicFinalPrompt.trim() || comicFinalPrompt.length > 8000
      || typeof comicProofreadingPrompt !== 'string' || !comicProofreadingPrompt.trim() || comicProofreadingPrompt.length > 8000
      || !validComicStylePrompts || !validComicTonePrompts
      || !validComicStyleOrder || !validComicEnabledStyles || !validComicToneOrder || !isComicTone(defaultComicTone)
      || typeof showActivitiesEarly !== 'boolean')
    return null;
  return {
    adminRequirePassword:value?.adminRequirePassword !== false,
    textModel,
    textProvider,
    imageModel,
    imageProvider,
    videoProvider,
    videoModel,
    videoSeconds,
    videoSoundtrack,
    imagePrompt,
    comicImageResolution,
    comfyuiSampler:sanitizeComfyUIOption(value?.comfyuiSampler, DEFAULT_COMFYUI_SAMPLER),
    comfyuiScheduler:sanitizeComfyUIOption(value?.comfyuiScheduler, DEFAULT_COMFYUI_SCHEDULER),
    comfyuiSteps:sanitizeComfyUISteps(value?.comfyuiSteps),
    comfyuiCfg:sanitizeComfyUICfg(value?.comfyuiCfg),
    comfyuiPresetRanks, textTokenLimits,
    comfyuiRefinePass:typeof value?.comfyuiRefinePass === 'boolean' ? value.comfyuiRefinePass : DEFAULT_AI_SETTINGS.comfyuiRefinePass,
    comfyuiTimeoutSeconds:comfyuiTimeoutSeconds >= 1
      ? comfyuiTimeoutSeconds : DEFAULT_AI_SETTINGS.comfyuiTimeoutSeconds,
    comicContinuityEnabled,
    comicMergeProofreading,
    comicToneRewriteEnabled,
    comicShowTextOnVerifyFail:value?.comicShowTextOnVerifyFail !== false,
    comicPages,
    comicPanelsPerPage,
    comicMaxPages,
    comicStoryFreedom,
    comicEnabledStoryFreedoms,
    transcriptionModel,
    transcriptionProvider,
    showActivitiesEarly,
    comicRetries:value.comicRetries,
    textTimeoutSeconds,
    quizPrompt,
    quizRulesPrompt,
    comicPrompt,
    comicContinuityPrompt,
    comicRulesPrompt,
    comicLanguagePrompt,
    comicFormatPrompt,
    comicRetryPrompt,
    comicFinalPrompt,
    comicProofreadingPrompt,
    comicStylePrompts,
    comicStyleOrder,
    comicEnabledStyles,
    comicToneOrder,
    defaultComicTone,
    comicTonePrompts,
  };
}

function migrateComicStyleSettings(value) {
  const formerGameImagePrompts = {
    minecraft:'Minecraft-inspired 3D voxel art: render the entire scene, characters and scenery as recognizable blocky cubic forms with crisp pixelated textures and bright natural lighting. Preserve the story’s exact characters, objects and action; do not add game characters, interface or lettering.',
    'super-mario':'Super Mario-inspired colorful 3D platform-game illustration: rounded forms, expressive friendly characters, bright saturated colors, playful lighting and clean readable shapes. Preserve the story’s exact characters, objects, setting and action; do not add Mario, game characters, interface, lettering or unrelated props.',
  };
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
        && saved.image !== formerGameImagePrompts[style.id]
        ? saved.image : defaults.image,
    }];
  }));
  const savedToneOrder = Array.isArray(value.comicToneOrder)
    ? [...new Set(value.comicToneOrder.filter(isComicTone))] : [];
  const savedToneIds = new Set(savedToneOrder);
  const newToneIds = DEFAULT_AI_SETTINGS.comicToneOrder.filter(id => !savedToneIds.has(id));
  const comicToneOrder = [...savedToneOrder, ...newToneIds];
  const savedTonePrompts = value.comicTonePrompts && typeof value.comicTonePrompts === 'object'
    ? value.comicTonePrompts : {};
  const comicTonePrompts = Object.fromEntries(COMIC_TONES.map(tone => {
    const defaults = DEFAULT_AI_SETTINGS.comicTonePrompts[tone.id];
    const saved = savedTonePrompts[tone.id];
    return [tone.id, {
      text:typeof saved?.text === 'string' && saved.text.trim() && saved.text.length <= 2000
        ? saved.text : defaults.text,
      image:typeof saved?.image === 'string' && saved.image.trim() && saved.image.length <= 2000
        ? saved.image : defaults.image,
    }];
  }));
  // A saved video model that no longer passes its provider's rule falls back to the default
  // video settings alone; the other settings are kept.
  const videoValid = isVideoProvider(value.videoProvider) && validVideoModel(value.videoProvider, value.videoModel)
    && isVideoSeconds(value.videoSeconds);
  return {
    ...value, comicStyleOrder, comicEnabledStyles, comicStylePrompts,
    comicToneOrder, comicTonePrompts,
    ...(videoValid ? {} : {
      videoProvider:DEFAULT_VIDEO_PROVIDER, videoModel:DEFAULT_VIDEO_MODEL, videoSeconds:DEFAULT_VIDEO_SECONDS,
    }),
  };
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
