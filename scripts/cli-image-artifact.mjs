import { lstat, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { inflateSync } from 'node:zlib';

export function pngCrc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// Only import a bounded, non-symlink PNG at the requested job-local path.
export async function readCliImage(job) {
  try {
    const file = path.join(job, 'result.png');
    const info = await lstat(file);
    if (!info.isFile() || info.isSymbolicLink() || info.size < 45 || info.size > 6_000_000)
      return null;
    if (await realpath(file) !== file) return null;
    const bytes = await readFile(file);
    if (bytes.length !== info.size || !bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')))
      return null;
    let offset = 8, width, height, channels, ended = false;
    const parts = [];
    while (offset + 12 <= bytes.length) {
      const length = bytes.readUInt32BE(offset);
      if (length > bytes.length - offset - 12) return null;
      const type = bytes.toString('ascii', offset + 4, offset + 8);
      const data = bytes.subarray(offset + 8, offset + 8 + length);
      if (pngCrc32(bytes.subarray(offset + 4, offset + 8 + length)) !== bytes.readUInt32BE(offset + 8 + length))
        return null;
      if (type === 'IHDR') {
        if (offset !== 8 || length !== 13 || data[8] !== 8 || data[10] !== 0 || data[11] !== 0 || data[12] !== 0)
          return null;
        width = data.readUInt32BE(0); height = data.readUInt32BE(4);
        channels = ({ 0:1, 2:3, 4:2, 6:4 })[data[9]];
        if (!width || !height || width > 4096 || height > 4096 || !channels || width * height > 12_000_000)
          return null;
      } else if (type === 'IDAT') parts.push(data);
      else if (type === 'IEND') { if (length !== 0) return null; ended = true; offset += 12; break; }
      offset += length + 12;
    }
    if (!ended || offset !== bytes.length || !width || !parts.length) return null;
    const row = width * channels + 1;
    const raw = inflateSync(Buffer.concat(parts), { maxOutputLength:row * height });
    if (raw.length !== row * height) return null;
    for (let i = 0; i < height; i++) if (raw[i * row] > 4) return null;
    return `data:image/png;base64,${bytes.toString('base64')}`;
  } catch { return null; }
}
