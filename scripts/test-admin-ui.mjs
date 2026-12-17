import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = file => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
const [admin, prompts, main, login, auth, strings] = await Promise.all([
  read('admin.jsx'), read('prompts.jsx'), read('main.jsx'), read('admin-login.jsx'),
  read('admin-auth.js'), read('i18n.js'),
]);

for (const [name, source] of [['admin.jsx', admin], ['prompts.jsx', prompts]]) {
  assert.equal(/fetch\('\/api\/admin\//.test(source), false, `${name} uses authenticated requests`);
  assert.match(source, /adminFetch\('\/api\/admin\//, `${name} imports the authenticated request helper`);
}
assert.match(auth, /authorization:`Bearer \$\{getAdminToken\(\)\}`/,
  'the administration token is sent as an authorization header');
assert.equal(auth.includes('document.cookie'), false, 'administration does not use cookies');
assert.match(login, /type="password"/, 'the login form masks the password');
assert.match(login, /autoComplete="current-password"/, 'the login form supports password managers');
assert.match(main, /<AdminGate><AdminPage \/><\/AdminGate>/);
assert.match(main, /<AdminGate><PromptSettingsPage \/><\/AdminGate>/);
assert.match(main, /fetch\('\/api\/admin\/session'\)/, 'the footer uses the public session probe');
for (const key of ['adminPassword', 'adminLogin', 'adminInvalidPassword', 'adminLogout', 'adminNotConfigured'])
  assert.equal((strings.match(new RegExp(`${key}:`,'g')) || []).length, 2, `${key} exists in both languages`);
for (const key of ['adminComicStructureTitle', 'adminComicMaxPages', 'adminComicPages', 'adminComicPanelsPerPage',
  'comicPagesLabel', 'comicPagesHint', 'comicBadPages'])
  assert.equal((strings.match(new RegExp(`${key}:`,'g')) || []).length, 2, `${key} exists in both languages`);
const videoKeys = [
  'videoTitle', 'videoOpen', 'videoOpenShort', 'videoClose',
  'videoIntro', 'videoIntroYoutube', 'videoStyleLabel', 'videoGeneratedMarker',
  'videoEstimateTitle', 'videoEstimateLine', 'videoEstimateTotal', 'videoEstimateCost',
  'videoEstimateAdjusted', 'videoEstimateNote', 'videoEstimateUnavailable', 'videoNotConfigured',
  'videoGenerate', 'videoRegenerate', 'videoResume', 'videoConfirmTitle',
  'videoConfirm', 'videoConfirmRegenerate', 'videoConfirmYes', 'videoConfirmNo',
  'videoCancel', 'videoCancelling', 'videoCancelError', 'videoStageLabel',
  'videoStagePreparing', 'videoStageTranscribing', 'videoStageScript', 'videoStageClips',
  'videoDoingPreparing', 'videoDoingTranscribing', 'videoDoingScript', 'videoDoingClipsSoon',
  'videoDoingClips', 'videoWaitingPreparing', 'videoWaitingTranscribing', 'videoWaitingScript',
  'videoWaitingScriptAttempt', 'videoWaitingClip', 'videoWaitingClipModel', 'videoElapsedStage',
  'videoElapsedTotal', 'videoClipCount', 'videoTimingTitle', 'videoTimingLastAttempt',
  'videoTimingPreparation', 'videoTimingScript', 'videoTimingClips', 'videoTimingTotal',
  'videoClipTook', 'videoClipsLabel', 'videoPlayAll', 'videoStopAll',
  'videoDelete', 'videoConfirmDelete', 'videoDeleteError', 'videoLoading',
  'videoError', 'videoUnavailable', 'videoInvalidResponse', 'videoModelUnavailable',
  'videoTooLarge', 'videoInvalidVideo', 'videoStorageUnavailable', 'videoCancelled',
  'videoInterrupted', 'videoSourceUnavailable', 'videoSourceUnavailableYoutube', 'videoTranscriptionUnavailable',
  'videoTranscriptionNotConfigured', 'videoAudioTooLarge', 'videoAudioTooLong', 'videoClipMissing',
  'videoTechnicalDetails', 'videoErrorRateLimit', 'videoErrorUnknown', 'adminVideoTitle',
  'adminVideoHint', 'adminVideoProvider', 'adminVideoModel', 'adminVideoSeconds',
  'adminVideoSecondsHint', 'adminVideoNoModels', 'adminVideoNotConfigured', 'adminVideoModelInfo',
  'adminVideoPricePerSecond', 'adminVideoPricePerVideo', 'adminVideoPlan', 'adminVideoPlanAdjusted',
  'adminVideoResolutionNote',
];
for (const key of videoKeys)
  assert.equal((strings.match(new RegExp(`${key}:`,'g')) || []).length, 2, `${key} exists in both languages`);
assert.equal(new Set([...strings.matchAll(/(?:^|[^A-Za-z0-9_])((?:admin)?[Vv]ideo[A-Za-z]*):/g)].map(match => match[1])).size,
  videoKeys.length, 'every video string is checked');
assert.equal(strings.includes('Meniul nu are parolă'), false, 'the obsolete no-password warning is removed');
console.log('Admin UI: login gate, authenticated requests and localized strings passed.');
