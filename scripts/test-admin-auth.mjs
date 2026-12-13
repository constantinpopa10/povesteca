import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  hashAdminPassword, loadAdminPassword, saveAdminPassword, verifyAdminPassword,
} from './admin-auth.mjs';

const dir = await mkdtemp(path.join(os.tmpdir(), 'povesteca-admin-auth-'));
const file = path.join(dir, 'admin-auth.json');
assert.equal(await loadAdminPassword(file, ''), null, 'administration stays locked without a password');
const record = await saveAdminPassword(file, 'test-password');
const saved = await readFile(file, 'utf8');
assert.equal(saved.includes('test-password'), false, 'the password is never stored in plain text');
if (process.platform !== 'win32')
  assert.equal((await stat(file)).mode & 0o777, 0o600, 'the password hash is private to the server user');
assert.equal(await verifyAdminPassword(record, 'test-password'), true, 'the newly saved record verifies');
assert.equal(await verifyAdminPassword(await loadAdminPassword(file, ''), 'test-password'), true);
assert.equal(await verifyAdminPassword(await loadAdminPassword(file, ''), 'wrong-password'), false);
assert.equal(await verifyAdminPassword(record, ''), false);
const first = await hashAdminPassword('same', Buffer.alloc(16, 1));
const second = await hashAdminPassword('same', Buffer.alloc(16, 2));
assert.notEqual(first.hash, second.hash, 'equal passwords use different derived values');
await assert.rejects(() => hashAdminPassword(''), /Password required/);
console.log('Admin authentication: password hashing, private storage and verification passed.');
