import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { COMIC_STYLES } from '../src/comic-styles.js';
import { comicStyleSampleSrc } from '../src/comic-style-samples.js';

function dimensions(bytes) {
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return { width:bytes.readUInt32BE(16), height:bytes.readUInt32BE(20) };
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
    const kind = bytes.toString('ascii', 12, 16);
    if (kind === 'VP8X')
      return {
        width:1 + bytes.readUIntLE(24, 3),
        height:1 + bytes.readUIntLE(27, 3),
      };
    if (kind === 'VP8 ') {
      let offset = 20;
      while (offset + 10 < bytes.length && !(bytes[offset] === 0x9d
        && bytes[offset + 1] === 0x01 && bytes[offset + 2] === 0x2a)) offset++;
      if (offset + 7 < bytes.length)
        return { width:bytes.readUInt16LE(offset + 3) & 0x3fff, height:bytes.readUInt16LE(offset + 5) & 0x3fff };
    }
    if (kind === 'VP8L' && bytes[20] === 0x2f)
      return {
        width:1 + ((bytes[22] & 0x3f) << 8) + bytes[21],
        height:1 + ((bytes[24] & 0x0f) << 10) + (bytes[23] << 2) + ((bytes[22] & 0xc0) >> 6),
      };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) { offset++; continue; }
      const marker = bytes[offset + 1];
      offset += 2;
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01
          || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > bytes.length) break;
      const segmentLength = bytes.readUInt16BE(offset);
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker))
        return { height:bytes.readUInt16BE(offset + 3), width:bytes.readUInt16BE(offset + 5) };
      offset += segmentLength;
    }
  }
  throw new Error('Unsupported or invalid sample image');
}

for (const style of COMIC_STYLES) {
  if (style.sample === false) continue;
  const publicPath = comicStyleSampleSrc(style.id);
  const file = path.join('public', publicPath.replace(/^\/+/, ''));
  const info = await stat(file);
  assert.ok(info.size > 10_000, `${style.id} sample should contain a full-size image`);
  const size = dimensions(await readFile(file));
  assert.ok(size.width >= 1024 && size.height >= 1024,
    `${style.id} sample must be at least 1024×1024, got ${size.width}×${size.height}`);
}

console.log(`Comic style samples: ${COMIC_STYLES.filter(style => style.sample !== false).length} full-size 1024×1024-or-larger images are present.`);
