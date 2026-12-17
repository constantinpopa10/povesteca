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
assert.equal(strings.includes('Meniul nu are parolă'), false, 'the obsolete no-password warning is removed');
console.log('Admin UI: login gate, authenticated requests and localized strings passed.');
