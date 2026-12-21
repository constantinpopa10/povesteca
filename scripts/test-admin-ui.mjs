import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = file => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
const [admin, prompts, main, login, auth, strings, comic] = await Promise.all([
  read('admin.jsx'), read('prompts.jsx'), read('main.jsx'), read('admin-login.jsx'),
  read('admin-auth.js'), read('i18n.js'), read('comic.jsx'),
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
// Only Romanian strings are required now: an English counterpart is optional.
for (const key of ['adminPassword', 'adminLogin', 'adminInvalidPassword', 'adminLogout', 'adminNotConfigured'])
  assert.ok((strings.match(new RegExp(`${key}:`,'g')) || []).length >= 1, `${key} exists in the interface strings`);
for (const key of ['adminComicStructureTitle', 'adminComicMaxPages', 'adminComicPages', 'adminComicPanelsPerPage',
  'adminComicMaxPagesError', 'adminComicPagesError', 'adminComicPanelsPerPageError', 'adminComicStructureInvalid',
  'comicPagesLabel', 'comicPagesHint', 'comicBadPages', 'comicPagesInvalid'])
  assert.ok((strings.match(new RegExp(`${key}:`,'g')) || []).length >= 1, `${key} exists in the interface strings`);
// The page and panel counts are typed, not picked from a list.
for (const id of ['admin-comic-max-pages', 'admin-comic-pages', 'admin-comic-panels-per-page'])
  assert.match(admin, new RegExp(`type="text" id="${id}"`), `${id} is a free-text box`);
assert.equal(/<select value=\{settings\.comic(MaxPages|Pages|PanelsPerPage)\}/.test(admin), false,
  'the administration no longer uses lists for pages and panels');
assert.match(comic, /type="text" id="comic-pages-choice"/, 'the generation window lets the reader type the number of pages');
assert.match(strings, /comicRegenerateImages:'Regenerează imaginile'/);
assert.match(comic, /onClick=\{\(\) => start\(\{ action:'reimages' \}\)\}>\s*\{ui\.comicRegenerateImages\}/);
assert.match(strings, /comicResumeImages:'Reia panourile lipsă'/);
assert.match(comic, /onClick=\{\(\) => start\(\{ action:'resume-images' \}\)\}>\s*\{ui\.comicResumeImages\}/);
assert.equal(comic.includes('<select id="comic-pages-choice"'), false,
  'the generation window no longer uses a list for pages');

// Proofreading can be merged into the tone rewrite; Administration owns the switch.
for (const key of ['adminComicMergeProofreading', 'adminComicMergeProofreadingHint'])
  assert.ok((strings.match(new RegExp(`${key}:`,'g')) || []).length >= 1, `${key} exists in the interface strings`);
assert.match(admin, /checked=\{settings\.comicMergeProofreading\}/,
  'administration shows the merge proofreading checkbox');

const videoKeys = [
  'videoTitle', 'videoOpen', 'videoOpenShort', 'videoClose',
  'videoIntro', 'videoIntroYoutube', 'videoStyleLabel', 'videoGeneratedMarker',
  'videoEstimateTitle', 'videoEstimateLine', 'videoEstimateTotal', 'videoEstimateCost',
  'videoEstimateAdjusted', 'videoEstimateNote', 'videoEstimateNativeSound', 'videoEstimateUnavailable',
  'videoNotConfigured',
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
  'adminVideoResolutionNote', 'adminVideoNativeSound', 'adminVideoNativeSoundNote',
  'videoLocalCost', 'videoLocalKnownCost', 'videoLocalKnownConfirm', 'videoLocalKnownConfirmRegenerate',
  'videoLocalConfirm', 'videoLocalConfirmRegenerate', 'videoLocalUnavailable', 'videoLocalReasons',
  'videoSoundtrackError', 'adminVideoCheckOnUse', 'adminLocalVideoNote', 'adminLocalVideoPlan',
  'videoLocalSilent', 'videoLocalSilentConfirm', 'videoLocalSilentConfirmRegenerate',
];
for (const key of videoKeys)
  assert.ok((strings.match(new RegExp(`${key}:`,'g')) || []).length >= 1, `${key} exists in the interface strings`);
assert.equal(new Set([...strings.matchAll(/(?:^|[^A-Za-z0-9_])((?:admin)?[Vv]ideo[A-Za-z]*):/g)].map(match => match[1])).size,
  videoKeys.length, 'every video string is checked');
assert.equal(strings.includes('Meniul nu are parolă'), false, 'the obsolete no-password warning is removed');
console.log('Admin UI: login gate, authenticated requests, typed page counts and localized strings passed.');
