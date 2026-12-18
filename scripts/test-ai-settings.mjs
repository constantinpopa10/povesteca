import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_AI_SETTINGS, loadAISettings, saveAISettings, validateAISettings,
} from './ai-settings.mjs';
import { LEGACY_CONTINUITY_IMAGE_PROMPT, LEGACY_DEFAULT_IMAGE_PROMPT } from './story-comic.mjs';
import { LEGACY_DEFAULT_QUIZ_PROMPT } from './story-quiz.mjs';
import { IMAGE_MODELS, TEXT_MODELS } from '../src/ai-models.js';
import { parseComicCount } from '../src/comic-structure.js';

const dir = await mkdtemp(path.join(os.tmpdir(), 'povesteca-ai-settings-'));
const file = path.join(dir, 'ai-settings.json');
const legacyFile = path.join(dir, 'legacy-ai-settings.json');
const legacyQuizFile = path.join(dir, 'legacy-quiz-settings.json');
try {
  assert.deepEqual(await loadAISettings(file), DEFAULT_AI_SETTINGS);
  for (const imageModel of ['comfyui:default', 'comfyui:folder/Local XL.safetensors']) {
    const settings = validateAISettings({ ...DEFAULT_AI_SETTINGS, imageProvider:'comfyui', imageModel });
    assert.equal(settings?.imageProvider, 'comfyui');
    assert.equal(settings?.imageModel, imageModel);
  }
  assert.equal(validateAISettings({ ...DEFAULT_AI_SETTINGS, imageProvider:'comfyui', imageModel:'comfyui:' }), null);
  assert.equal(validateAISettings({ ...DEFAULT_AI_SETTINGS, textProvider:'codex-cli',
    textModel:'codex-default' })?.textProvider, 'codex-cli');
  assert.equal(validateAISettings({ ...DEFAULT_AI_SETTINGS, textProvider:'pollinations',
    textModel:'openai/gpt-6.1-sol' })?.textProvider, 'pollinations');
  assert.equal(validateAISettings({ ...DEFAULT_AI_SETTINGS, textProvider:'pollinations',
    textModel:'google/gemma-4-31b-it:turbo' })?.textModel, 'google/gemma-4-31b-it:turbo');
  assert.equal(validateAISettings({ ...DEFAULT_AI_SETTINGS, textProvider:'deepseek',
    textModel:'deepseek-flash' })?.textProvider, 'deepseek');
  assert.equal(validateAISettings({ ...DEFAULT_AI_SETTINGS, textProvider:'deepseek',
    textModel:'not/deepseek' }), null);
  for (const [textProvider, textModel, imageModel] of [
    ['codex-cli', 'gpt-6.1-terra', 'codex-image-default'],
    ['antigravity-cli', 'gemini-4-neon-high', 'antigravity-image-default'],
  ]) {
    const settings = validateAISettings({ ...DEFAULT_AI_SETTINGS, textProvider, textModel,
      imageProvider:textProvider, imageModel });
    assert.equal(settings?.textProvider, textProvider);
    assert.equal(settings?.imageProvider, textProvider);
  }
  assert.equal(DEFAULT_AI_SETTINGS.comicStoryFreedom, 'faithful',
    'existing stories remain faithful unless creative freedom is explicitly enabled');
  for (const level of ['faithful', 'light', 'medium', 'high', 'unrelated'])
    assert.equal(validateAISettings({ ...DEFAULT_AI_SETTINGS, comicStoryFreedom:level })?.comicStoryFreedom, level);
  assert.equal(validateAISettings({ ...DEFAULT_AI_SETTINGS, comicStoryFreedom:'unknown' }), null);
  const enabledLevels = ['faithful', 'high'];
  assert.deepEqual(validateAISettings({ ...DEFAULT_AI_SETTINGS,
    comicStoryFreedom:'high', comicEnabledStoryFreedoms:enabledLevels }).comicEnabledStoryFreedoms, enabledLevels);
  for (const disabled of [[], ['high', 'high'], ['missing']])
    assert.equal(validateAISettings({ ...DEFAULT_AI_SETTINGS, comicEnabledStoryFreedoms:disabled }), null);
  assert.equal(validateAISettings({ ...DEFAULT_AI_SETTINGS, comicStoryFreedom:'medium',
    comicEnabledStoryFreedoms:enabledLevels }), null, 'the default must be available');
  const oldFreedomSettings = { ...DEFAULT_AI_SETTINGS, comicStoryFreedom:'unrelated' };
  delete oldFreedomSettings.comicEnabledStoryFreedoms;
  await writeFile(legacyFile, JSON.stringify(oldFreedomSettings));
  const migratedFreedom = await loadAISettings(legacyFile);
  assert.equal(migratedFreedom.comicStoryFreedom, 'unrelated', 'preserve the existing default');
  assert.deepEqual(migratedFreedom.comicEnabledStoryFreedoms,
    DEFAULT_AI_SETTINGS.comicEnabledStoryFreedoms, 'existing installations receive all choices');
  const updated = {
    ...DEFAULT_AI_SETTINGS,
    textModel:TEXT_MODELS[1].id,
    textProvider:TEXT_MODELS[1].provider,
    imageModel:IMAGE_MODELS[1].id,
    imageProvider:IMAGE_MODELS[1].provider,
    imagePrompt:DEFAULT_AI_SETTINGS.imagePrompt,
    transcriptionModel:DEFAULT_AI_SETTINGS.transcriptionModel,
    transcriptionProvider:DEFAULT_AI_SETTINGS.transcriptionProvider,
    showActivitiesEarly:false,
    comicRetries:4,
    textTimeoutSeconds:180,
    quizPrompt:'Custom question instructions',
    comicPrompt:'Custom comic instructions',
    comicStylePrompts:DEFAULT_AI_SETTINGS.comicStylePrompts,
    comicStyleOrder:[...DEFAULT_AI_SETTINGS.comicStyleOrder].reverse(),
    comicEnabledStyles:DEFAULT_AI_SETTINGS.comicEnabledStyles.filter(id => id !== 'balon'),
  };
  assert.deepEqual(validateAISettings(updated), updated);
  assert.deepEqual(await saveAISettings(file, updated), updated);
  assert.deepEqual(await loadAISettings(file), updated);
  const legacyStyleIds = ['acuarela', 'balon', 'dinamic', 'manga', 'colaj',
    'creion', 'retro', 'plat', 'gravura', 'somn'];
  const legacySettings = {
    ...updated,
    textModel:TEXT_MODELS[1].id,
    textProvider:TEXT_MODELS[1].provider,
    comicStylePrompts:{
      ...Object.fromEntries(legacyStyleIds.map(id => [id, updated.comicStylePrompts[id]])),
      balon:{ text:'Instrucțiune text personalizată', image:'Custom image direction' },
    },
    comicStyleOrder:[...legacyStyleIds].reverse(),
    comicEnabledStyles:legacyStyleIds.filter(id => id !== 'balon'),
  };
  await writeFile(legacyFile, JSON.stringify(legacySettings));
  const migratedStyles = await loadAISettings(legacyFile);
  const addedStyleIds = DEFAULT_AI_SETTINGS.comicStyleOrder.filter(id => !legacyStyleIds.includes(id));
  assert.equal(addedStyleIds.length, 13, 'thirteen styles are added after the original ten');
  assert.equal(migratedStyles.textModel, legacySettings.textModel,
    'adding styles preserves the saved text model');
  assert.equal(migratedStyles.textProvider, legacySettings.textProvider,
    'adding styles preserves the saved text provider');
  assert.deepEqual(migratedStyles.comicStyleOrder,
    [...legacySettings.comicStyleOrder, ...addedStyleIds],
    'new styles append after the previously saved order');
  assert.deepEqual(migratedStyles.comicEnabledStyles,
    [...legacySettings.comicEnabledStyles, ...addedStyleIds],
    'new styles appear in the selector while existing hidden styles stay hidden');
  assert.deepEqual(migratedStyles.comicStylePrompts.balon,
    legacySettings.comicStylePrompts.balon,
    'adding styles preserves custom prompts for existing styles');
  assert.deepEqual(addedStyleIds.map(id => migratedStyles.comicStylePrompts[id]),
    addedStyleIds.map(id => DEFAULT_AI_SETTINGS.comicStylePrompts[id]),
    'new styles receive their built-in prompts');
  const previousStyles = DEFAULT_AI_SETTINGS.comicStyleOrder.filter(id => !['minecraft', 'super-mario', 'real-world'].includes(id));
  const previousSettings = {
    ...updated,
    comicStyleOrder:[...previousStyles].reverse(),
    comicEnabledStyles:previousStyles.filter(id => id !== 'balon'),
    comicStylePrompts:Object.fromEntries(previousStyles.map(id => [id, updated.comicStylePrompts[id]])),
  };
  await writeFile(legacyFile, JSON.stringify(previousSettings));
  const migratedGames = await loadAISettings(legacyFile);
  assert.deepEqual(migratedGames.comicStyleOrder, [...previousSettings.comicStyleOrder, 'minecraft', 'super-mario', 'real-world']);
  assert.deepEqual(migratedGames.comicEnabledStyles, [...previousSettings.comicEnabledStyles, 'minecraft', 'super-mario', 'real-world']);
  assert.deepEqual(migratedGames.comicStylePrompts.minecraft, DEFAULT_AI_SETTINGS.comicStylePrompts.minecraft);
  assert.deepEqual(migratedGames.comicStylePrompts['super-mario'], DEFAULT_AI_SETTINGS.comicStylePrompts['super-mario']);
  const formerStyles = DEFAULT_AI_SETTINGS.comicStyleOrder.filter(id => id !== 'real-world');
  await writeFile(legacyFile, JSON.stringify({
    ...updated,
    comicStyleOrder:formerStyles,
    comicEnabledStyles:formerStyles.filter(id => id !== 'balon'),
    comicStylePrompts:Object.fromEntries(formerStyles.map(id => [id, updated.comicStylePrompts[id]])),
  }));
  const migratedRealWorld = await loadAISettings(legacyFile);
  assert.deepEqual(migratedRealWorld.comicStyleOrder, [...formerStyles, 'real-world']);
  assert.deepEqual(migratedRealWorld.comicEnabledStyles, [...formerStyles.filter(id => id !== 'balon'), 'real-world']);
  assert.deepEqual(migratedRealWorld.comicStylePrompts['real-world'], DEFAULT_AI_SETTINGS.comicStylePrompts['real-world']);
  const oldGamePrompts = {
    minecraft:"Minecraft-inspired 3D voxel art: render the entire scene, characters and scenery as recognizable blocky cubic forms with crisp pixelated textures and bright natural lighting. Preserve the story’s exact characters, objects and action; do not add game characters, interface or lettering.",
    'super-mario':'Super Mario-inspired colorful 3D platform-game illustration: rounded forms, expressive friendly characters, bright saturated colors, playful lighting and clean readable shapes. Preserve the story’s exact characters, objects, setting and action; do not add Mario, game characters, interface, lettering or unrelated props.',
  };
  for (const id of Object.keys(oldGamePrompts))
    assert.notEqual(oldGamePrompts[id], DEFAULT_AI_SETTINGS.comicStylePrompts[id].image,
      `${id} must use a more specific visual instruction`);
  await writeFile(legacyFile, JSON.stringify({
    ...updated, comicStylePrompts:{
      ...updated.comicStylePrompts,
      minecraft:{ ...updated.comicStylePrompts.minecraft, image:oldGamePrompts.minecraft },
      'super-mario':{ ...updated.comicStylePrompts['super-mario'], image:oldGamePrompts['super-mario'] },
    },
  }));
  const updatedGames = await loadAISettings(legacyFile);
  for (const id of Object.keys(oldGamePrompts))
    assert.equal(updatedGames.comicStylePrompts[id].image, DEFAULT_AI_SETTINGS.comicStylePrompts[id].image);
  await writeFile(legacyFile, JSON.stringify({
    ...updated, comicStylePrompts:{
      ...updated.comicStylePrompts, minecraft:{ text:'Custom text', image:'Custom visual style' },
    },
  }));
  assert.deepEqual((await loadAISettings(legacyFile)).comicStylePrompts.minecraft,
    { text:'Custom text', image:'Custom visual style' }, 'custom styles must not be overwritten');
  assert.deepEqual(Object.keys(JSON.parse(JSON.stringify(updated))).sort(), [
    'comicContinuityEnabled', 'comicContinuityPrompt', 'comicEnabledStoryFreedoms', 'comicEnabledStyles', 'comicFinalPrompt', 'comicFormatPrompt',
    'comicImageResolution', 'comicLanguagePrompt', 'comicMaxPages', 'comicMergeProofreading', 'comicPages', 'comicPanelsPerPage',
    'comicPrompt', 'comicProofreadingPrompt', 'comicRetries', 'comicRetryPrompt', 'comicRulesPrompt',
    'comicStoryFreedom', 'comicStyleOrder', 'comicStylePrompts', 'comicToneOrder', 'comicTonePrompts', 'defaultComicTone',
    'imageModel', 'imagePrompt', 'imageProvider', 'quizPrompt', 'quizRulesPrompt', 'showActivitiesEarly',
    'textModel', 'textProvider', 'textTimeoutSeconds',
    'transcriptionModel', 'transcriptionProvider',
    'videoModel', 'videoProvider', 'videoSeconds',
  ]);
  const videoSettings = { videoProvider:'minimax', videoModel:'minimax:MiniMax-H3', videoSeconds:30 };
  assert.deepEqual(validateAISettings({ ...updated, ...videoSettings }), { ...updated, ...videoSettings });
  for (const invalid of [{ videoSeconds:0 }, { videoSeconds:61 }, { videoSeconds:5.5 },
    { videoProvider:'codex-cli', videoModel:'gpt-6.1-terra' },
    { videoProvider:'antigravity-cli', videoModel:'gemini-4-neon-high' },
    { videoProvider:'puter' }, { videoModel:'../etc/passwd' }, { videoModel:17 }])
    assert.equal(validateAISettings({ ...updated, ...invalid }), null, JSON.stringify(invalid) + ' is refused');
  assert.equal(validateAISettings({
    textModel:TEXT_MODELS[1].id, imageModel:IMAGE_MODELS[1].id, comicRetries:4,
  }).videoProvider, DEFAULT_AI_SETTINGS.videoProvider, 'old settings receive the default video provider');
  await writeFile(legacyFile, JSON.stringify({ ...updated, videoProvider:'codex-cli', videoModel:'gpt-6.1-terra' }));
  const migratedVideo = await loadAISettings(legacyFile);
  assert.equal(migratedVideo.videoProvider, DEFAULT_AI_SETTINGS.videoProvider);
  assert.equal(migratedVideo.videoModel, DEFAULT_AI_SETTINGS.videoModel);
  assert.equal(migratedVideo.videoSeconds, DEFAULT_AI_SETTINGS.videoSeconds);
  assert.equal(migratedVideo.textModel, updated.textModel, 'only the video settings fall back');
  assert.equal(validateAISettings({ ...updated, comicRetries:6 }), null);
  assert.equal(validateAISettings({ ...updated, textModel:17 }), null);
  assert.equal(validateAISettings({ ...updated, textTimeoutSeconds:301 }), null);
  assert.equal(validateAISettings({ ...updated, quizPrompt:' ' }), null);
  assert.equal(validateAISettings({ ...updated, comicPrompt:'x'.repeat(8001) }), null);
  assert.equal(validateAISettings({ ...updated, comicImageResolution:'17x17' }), null);
  assert.equal(validateAISettings({ ...updated, comicContinuityPrompt:' ' }), null);
  assert.equal(validateAISettings({ ...updated, comicProofreadingPrompt:' ' }), null);
  assert.equal(validateAISettings({ ...updated, imagePrompt:' ' }), null);
  assert.equal(validateAISettings({ ...updated, imagePrompt:'x'.repeat(8001) }), null);
  assert.equal(validateAISettings({ ...updated, comicStylePrompts:{
    ...updated.comicStylePrompts, balon:{ ...updated.comicStylePrompts.balon, image:' ' },
  } }), null);
  assert.equal(validateAISettings({ ...updated, showActivitiesEarly:'yes' }), null);
  assert.equal(DEFAULT_AI_SETTINGS.comicPages, 4, 'the default comic still has four pages');
// A typed page or panel count is a plain whole number, nothing else.
assert.equal(parseComicCount('8'), 8);
assert.equal(parseComicCount(' 12 '), 12);
assert.equal(parseComicCount('08'), 8);
for (const bad of ['', '   ', '0', '00', '-1', '+2', '2.5', '2,5', '1e1', 'abc', '12 3', '12x', '١٢', '12345', null, undefined, 8])
  assert.equal(parseComicCount(bad), null, `${JSON.stringify(bad)} is not a page or panel count`);
  assert.equal(DEFAULT_AI_SETTINGS.comicPanelsPerPage, 4, 'the default page still has four panels');
  assert.equal(DEFAULT_AI_SETTINGS.comicMaxPages, 20, 'users may choose up to twenty pages by default');
  assert.deepEqual(validateAISettings({ ...updated, comicPages:2, comicPanelsPerPage:6, comicMaxPages:10 }),
    { ...updated, comicPages:2, comicPanelsPerPage:6, comicMaxPages:10 });
  assert.equal(validateAISettings({ ...updated, comicPages:11, comicMaxPages:10 }), null,
    'the default page count cannot exceed the user maximum');
  assert.equal(validateAISettings({ ...updated, comicMaxPages:51 }), null);
  assert.equal(validateAISettings({ ...updated, comicPanelsPerPage:13 }), null);
  assert.equal(validateAISettings({ ...updated, comicPages:0 }), null);
  assert.equal(validateAISettings({ ...updated, comicContinuityEnabled:'yes' }), null);
  assert.equal(DEFAULT_AI_SETTINGS.comicMergeProofreading, false,
    'merging proofreading into the tone rewrite stays off until Administration turns it on');
  assert.equal(validateAISettings({ ...updated, comicMergeProofreading:true })?.comicMergeProofreading, true);
  assert.equal(validateAISettings({ ...updated, comicMergeProofreading:'yes' }), null);
  const settingsWithoutMerge = { ...updated };
  delete settingsWithoutMerge.comicMergeProofreading;
  assert.equal(validateAISettings(settingsWithoutMerge)?.comicMergeProofreading, false,
    'settings saved before the option keep it off');
  assert.equal(validateAISettings({ ...updated, comicStyleOrder:['acuarela'] }), null);
  assert.equal(validateAISettings({ ...updated, comicEnabledStyles:[] }), null);
  assert.equal(validateAISettings({ ...updated, comicToneOrder:['bland'] }), null);
  assert.equal(validateAISettings({ ...updated, defaultComicTone:'missing' }), null);
  assert.equal(validateAISettings({
    ...updated, transcriptionProvider:'edenai', transcriptionModel:'edenai:whisper-large-v3-turbo',
  }).transcriptionModel, 'edenai:whisper-large-v3-turbo');
  assert.equal(validateAISettings({
    ...updated, transcriptionProvider:'moonshot', transcriptionModel:'whisper',
  }), null);
  assert.ok(validateAISettings({
    ...updated, transcriptionProvider:'pollinations',
    transcriptionModel:'pollinations:openai/whisper-large-v3',
  }));
  assert.ok(validateAISettings({
    ...updated, transcriptionProvider:'minimax', transcriptionModel:'minimax:asr-1.0',
  }));
  assert.equal(validateAISettings({
    textModel:TEXT_MODELS[1].id, imageModel:IMAGE_MODELS[1].id, comicRetries:4,
  }).quizPrompt, DEFAULT_AI_SETTINGS.quizPrompt, 'old settings migrate to default prompts');
  const migratedLegacyQuizPrompt = validateAISettings({
    ...DEFAULT_AI_SETTINGS, quizPrompt:LEGACY_DEFAULT_QUIZ_PROMPT,
  });
  assert.equal(migratedLegacyQuizPrompt.quizPrompt, DEFAULT_AI_SETTINGS.quizPrompt,
    'the saved built-in three-question quiz prompt migrates to the matching ten-question prompt');
  await writeFile(legacyQuizFile, JSON.stringify({
    ...DEFAULT_AI_SETTINGS, quizPrompt:LEGACY_DEFAULT_QUIZ_PROMPT,
  }));
  assert.equal((await loadAISettings(legacyQuizFile)).quizPrompt, DEFAULT_AI_SETTINGS.quizPrompt,
    'loading saved settings migrates the former built-in three-question prompt');
  assert.equal(validateAISettings({
    textModel:TEXT_MODELS[1].id, imageModel:IMAGE_MODELS[1].id, comicRetries:4,
  }).comicImageResolution, DEFAULT_AI_SETTINGS.comicImageResolution,
  'old settings migrate to the current image size');
  assert.equal(validateAISettings({ ...updated, imageModel:'@cf/../../external/model' }), null);
  assert.equal(validateAISettings({ ...updated, imagePrompt:LEGACY_DEFAULT_IMAGE_PROMPT }).imagePrompt,
    DEFAULT_AI_SETTINGS.imagePrompt, 'the built-in old image prompt migrates to the scene-focused prompt');
  assert.equal(validateAISettings({ ...updated, imagePrompt:LEGACY_CONTINUITY_IMAGE_PROMPT }).imagePrompt,
    DEFAULT_AI_SETTINGS.imagePrompt, 'the previous built-in continuity prompt migrates to the all-elements prompt');
  const savedContinuityDefaults = validateAISettings({
    ...updated,
    imagePrompt:'Depict the scene using the exact recurring character designs in the visual continuity notes: {{continuity}}.',
    comicContinuityPrompt:'Creează o fișă de design vizual canonică, unică pentru toate cele 16 panouri.',
    comicFormatPrompt:'Returnează JSON cu "continuityRefs". Pentru fiecare personaj recurent fixează aspectul.',
    comicRetryPrompt:'Răspunsul anterior nu a trecut validarea. Păstrează identic pentru fiecare personaj recurent specia.',
  });
  assert.equal(savedContinuityDefaults.imagePrompt, DEFAULT_AI_SETTINGS.imagePrompt,
    'saved built-in image prompts are upgraded to the stronger character-design instructions');
  const savedVisualDefaults = validateAISettings({
    ...updated,
    imagePrompt:'Depict the scene using the exact recurring visual designs and details in the continuity notes: {{continuity}}.',
  });
  assert.equal(savedVisualDefaults.imagePrompt, DEFAULT_AI_SETTINGS.imagePrompt,
    'the saved prompt without anatomy rules migrates to the coherent-anatomy default');
  assert.match(DEFAULT_AI_SETTINGS.imagePrompt, /head attaches at the front of the neck/);
  assert.equal(savedContinuityDefaults.comicContinuityPrompt, DEFAULT_AI_SETTINGS.comicContinuityPrompt);
  assert.equal(savedContinuityDefaults.comicFormatPrompt, DEFAULT_AI_SETTINGS.comicFormatPrompt);
  assert.equal(savedContinuityDefaults.comicRetryPrompt, DEFAULT_AI_SETTINGS.comicRetryPrompt);
  assert.ok(validateAISettings({ ...updated, imageProvider:'edenai', imageModel:'edenai:image/generation/stabilityai/sd3.5-large' }));
  assert.ok(validateAISettings({ ...updated, imageProvider:'edenai',
    imageModel:'edenai-universal:image/generation/ovhcloud/stable-diffusion-xl-base-v10' }));
  assert.ok(validateAISettings({ ...updated, imageProvider:'pollinations', imageModel:'pollinations:black-forest-labs/flux.1-schnell' }));
  assert.ok(validateAISettings({ ...updated, imageProvider:'pollinations', imageModel:'pollinations:community/sharktide/flux-2-pro:azure' }));
  assert.ok(validateAISettings({ ...updated, imageProvider:'puter', imageModel:'puter:black-forest-labs/flux-schnell' }));
  assert.ok(validateAISettings({ ...updated, imageProvider:'puter', imageModel:'puter:openai/gpt-image-2.6-flare' }));
  assert.equal(validateAISettings({ ...updated, imageModel:'pollinations:../../external' }), null);
  assert.ok(validateAISettings({ ...updated, textProvider:'cloudflare', textModel:'@cf/meta/llama-3.1-8b-instruct' }));
  assert.ok(validateAISettings({ ...updated, textProvider:'edenai',
    textModel:'edenai:ovhcloud/Olala-v1.0-mini-7A1B' }));
  assert.equal(validateAISettings({
    ...updated, textProvider:'edenai', textModel:'edenai:../../external/model',
  }), null);
  assert.equal(validateAISettings({ ...updated, textModel:'@cf/../../external' }), null);
  assert.equal(validateAISettings({ ...updated, textModel:'nvidia/../../external' }), null);
  const migrated = validateAISettings({
    ...updated,
    textProvider:'kimi-code-plan-global', textModel:'kimi-for-coding',
    imageProvider:'zai', imageModel:'zai:glm-image',
  });
  assert.equal(migrated.textProvider, DEFAULT_AI_SETTINGS.textProvider);
  assert.equal(migrated.imageProvider, DEFAULT_AI_SETTINGS.imageProvider);
  assert.equal(migrated.imagePrompt, updated.imagePrompt, 'migration preserves the custom image prompt');
  console.log('AI settings: defaults, validation and persistent updates passed.');
} finally {
  await rm(dir, { recursive:true, force:true });
}
