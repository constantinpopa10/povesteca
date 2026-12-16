import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { pngCrc32, readCliImage } from './cli-image-artifact.mjs';

function chunk(type, data) {
  const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
  const contents = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(pngCrc32(contents));
  return Buffer.concat([length, contents, crc]);
}
const header = Buffer.alloc(13);
header.writeUInt32BE(1, 0); header.writeUInt32BE(1, 4); header[8] = 8; header[9] = 6;
const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
  chunk('IDAT', deflateSync(Buffer.from([0, 0, 0, 0, 255]))), chunk('IEND', Buffer.alloc(0))]);
const dir = await mkdtemp(path.join(tmpdir(), 'povesteca-image-test-'));
assert.equal(await readCliImage(dir), null);
await writeFile(path.join(dir, 'result.png'), png);
assert.match(await readCliImage(dir), /^data:image\/png;base64,/);
await writeFile(path.join(dir, 'result.png'), Buffer.from('not an image'));
assert.equal(await readCliImage(dir), null);
await writeFile(path.join(dir, 'result.png'), png.subarray(0, -4));
assert.equal(await readCliImage(dir), null);
console.log('CLI artifact: bounded PNG content validation passed.');
