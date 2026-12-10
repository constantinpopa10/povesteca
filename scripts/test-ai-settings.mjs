import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_AI_SETTINGS, loadAISettings, saveAISettings, validateAISettings,
} from './ai-settings.mjs';
import { IMAGE_MODELS, TEXT_MODELS } from '../src/ai-models.js';

const dir = await mkdtemp(path.join(os.tmpdir(), 'povesteca-ai-settings-'));
const file = path.join(dir, 'ai-settings.json');
try {
  assert.deepEqual(await loadAISettings(file), DEFAULT_AI_SETTINGS);
  const updated = {
    textModel:TEXT_MODELS[1].id,
    imageModel:IMAGE_MODELS[1].id,
    comicRetries:4,
    textTimeoutSeconds:180,
    quizPrompt:'Custom question instructions',
    comicPrompt:'Custom comic instructions',
  };
  assert.deepEqual(validateAISettings(updated), updated);
  assert.deepEqual(await saveAISettings(file, updated), updated);
  assert.deepEqual(await loadAISettings(file), updated);
  assert.deepEqual(Object.keys(JSON.parse(JSON.stringify(updated))).sort(), [
    'comicPrompt', 'comicRetries', 'imageModel', 'quizPrompt', 'textModel',
    'textTimeoutSeconds',
  ]);
  assert.equal(validateAISettings({ ...updated, comicRetries:6 }), null);
  assert.equal(validateAISettings({ ...updated, textTimeoutSeconds:301 }), null);
  assert.equal(validateAISettings({ ...updated, quizPrompt:' ' }), null);
  assert.equal(validateAISettings({ ...updated, comicPrompt:'x'.repeat(8001) }), null);
  assert.equal(validateAISettings({
    textModel:TEXT_MODELS[1].id, imageModel:IMAGE_MODELS[1].id, comicRetries:4,
  }).quizPrompt, DEFAULT_AI_SETTINGS.quizPrompt, 'old settings migrate to default prompts');
  assert.equal(validateAISettings({ ...updated, imageModel:'@cf/../../external/model' }), null);
  assert.ok(validateAISettings({ ...updated, imageModel:'edenai:image/generation/stabilityai/sd3.5-large' }));
  assert.ok(validateAISettings({ ...updated, imageModel:'pollinations:black-forest-labs/flux.1-schnell' }));
  assert.ok(validateAISettings({ ...updated, imageModel:'pollinations:community/sharktide/flux-2-pro:azure' }));
  assert.equal(validateAISettings({ ...updated, imageModel:'pollinations:../../external' }), null);
  assert.ok(validateAISettings({ ...updated, textModel:'@cf/meta/llama-3.1-8b-instruct' }));
  assert.equal(validateAISettings({ ...updated, textModel:'@cf/../../external' }), null);
  assert.equal(validateAISettings({ ...updated, textModel:'nvidia/../../external' }), null);
  console.log('AI settings: defaults, validation and persistent updates passed.');
} finally {
  await rm(dir, { recursive:true, force:true });
}
