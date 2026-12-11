import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_AI_SETTINGS, loadAISettings, saveAISettings, validateAISettings,
} from './ai-settings.mjs';
import { LEGACY_DEFAULT_IMAGE_PROMPT } from './story-comic.mjs';
import { IMAGE_MODELS, TEXT_MODELS } from '../src/ai-models.js';

const dir = await mkdtemp(path.join(os.tmpdir(), 'povesteca-ai-settings-'));
const file = path.join(dir, 'ai-settings.json');
try {
  assert.deepEqual(await loadAISettings(file), DEFAULT_AI_SETTINGS);
  const updated = {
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
  assert.deepEqual(Object.keys(JSON.parse(JSON.stringify(updated))).sort(), [
    'comicEnabledStyles', 'comicPrompt', 'comicRetries', 'comicStyleOrder', 'comicStylePrompts',
    'imageModel', 'imagePrompt', 'imageProvider', 'quizPrompt', 'showActivitiesEarly',
    'textModel', 'textProvider', 'textTimeoutSeconds',
    'transcriptionModel', 'transcriptionProvider',
  ]);
  assert.equal(validateAISettings({ ...updated, comicRetries:6 }), null);
  assert.equal(validateAISettings({ ...updated, textModel:17 }), null);
  assert.equal(validateAISettings({ ...updated, textTimeoutSeconds:301 }), null);
  assert.equal(validateAISettings({ ...updated, quizPrompt:' ' }), null);
  assert.equal(validateAISettings({ ...updated, comicPrompt:'x'.repeat(8001) }), null);
  assert.equal(validateAISettings({ ...updated, imagePrompt:' ' }), null);
  assert.equal(validateAISettings({ ...updated, imagePrompt:'x'.repeat(8001) }), null);
  assert.equal(validateAISettings({ ...updated, comicStylePrompts:{
    ...updated.comicStylePrompts, balon:{ ...updated.comicStylePrompts.balon, image:' ' },
  } }), null);
  assert.equal(validateAISettings({ ...updated, showActivitiesEarly:'yes' }), null);
  assert.equal(validateAISettings({ ...updated, comicStyleOrder:['acuarela'] }), null);
  assert.equal(validateAISettings({ ...updated, comicEnabledStyles:[] }), null);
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
  assert.equal(validateAISettings({ ...updated, imageModel:'@cf/../../external/model' }), null);
  assert.equal(validateAISettings({ ...updated, imagePrompt:LEGACY_DEFAULT_IMAGE_PROMPT }).imagePrompt,
    DEFAULT_AI_SETTINGS.imagePrompt, 'the built-in old image prompt migrates to the scene-focused prompt');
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
