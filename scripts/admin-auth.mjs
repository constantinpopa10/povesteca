import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const KEY_LENGTH = 64;
const ADMIN_PASSWORD = process.env.POVESTECA_ADMIN_PASSWORD;

export async function hashAdminPassword(password, salt = randomBytes(16)) {
  if (typeof password !== 'string' || !password.length) throw new Error('Password required');
  const derived = await scrypt(password, salt, KEY_LENGTH);
  return { version:1, salt:salt.toString('hex'), hash:Buffer.from(derived).toString('hex') };
}

export async function saveAdminPassword(file, password) {
  const record = await hashAdminPassword(password);
  await mkdir(path.dirname(file), { recursive:true });
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, JSON.stringify(record), { mode:0o600 });
  await rename(temporary, file);
  return {
    version:1, salt:Buffer.from(record.salt, 'hex'), hash:Buffer.from(record.hash, 'hex'),
  };
}

export async function loadAdminPassword(file, initialPassword = ADMIN_PASSWORD) {
  try {
    const record = JSON.parse(await readFile(file, 'utf8'));
    const salt = /^[a-f0-9]{32}$/.test(record?.salt || '') ? Buffer.from(record.salt, 'hex') : null;
    const hash = /^[a-f0-9]{128}$/.test(record?.hash || '') ? Buffer.from(record.hash, 'hex') : null;
    return record?.version === 1 && salt && hash ? { version:1, salt, hash } : null;
  } catch (error) {
    if (error.code !== 'ENOENT') return null;
  }
  return typeof initialPassword === 'string' && initialPassword.length
    ? saveAdminPassword(file, initialPassword) : null;
}

export async function verifyAdminPassword(record, password) {
  if (!record || typeof password !== 'string' || !password.length) return false;
  const candidate = Buffer.from(await scrypt(password, record.salt, KEY_LENGTH));
  return candidate.length === record.hash.length && timingSafeEqual(candidate, record.hash);
}
