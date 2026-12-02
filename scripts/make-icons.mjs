// Renders the app icons straight to PNG: no image library, no transparency.
// The mark is the site's speech bubble on the paper background.

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const CREAM = [242, 235, 221];
const INK = [27, 23, 18];
const RED = [200, 68, 44];

const CRC_TABLE = (() => {
  const values = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    values[n] = c;
  }
  return values;
})();

function crc32(buffer) {
  let crc = -1;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

// 8-bit RGB (colour type 2), so the icon can never be transparent.
function encodePng(width, height, pixels) {
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function inRoundedRect(px, py, x0, y0, x1, y1, radius) {
  if (px < x0 || px > x1 || py < y0 || py > y1) return false;
  const cx = Math.min(Math.max(px, x0 + radius), x1 - radius);
  const cy = Math.min(Math.max(py, y0 + radius), y1 - radius);
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function inTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNegative = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPositive = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNegative && hasPositive);
}

// All coordinates are in a 512 x 512 design space.
function paint(x, y) {
  if (inRoundedRect(x, y, 74, 84, 438, 348, 58)) return INK;
  if (inTriangle(x, y, 140, 322, 258, 342, 148, 434)) return INK;
  if (inRoundedRect(x, y, 140, 146, 372, 176, 15)) return CREAM;
  if (inRoundedRect(x, y, 140, 208, 318, 238, 15)) return CREAM;
  if (inRoundedRect(x, y, 140, 270, 296, 300, 15)) return CREAM;
  if (inRoundedRect(x, y, 316, 270, 372, 300, 15)) return RED;
  return CREAM;
}

function renderIcon(size, samples = 4) {
  const pixels = Buffer.alloc(size * size * 3);
  const factor = (size * samples) / 512;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let red = 0;
      let green = 0;
      let blue = 0;
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const color = paint(
            (x * samples + sx + 0.5) / factor,
            (y * samples + sy + 0.5) / factor
          );
          red += color[0];
          green += color[1];
          blue += color[2];
        }
      }
      const total = samples * samples;
      const index = (y * size + x) * 3;
      pixels[index] = Math.round(red / total);
      pixels[index + 1] = Math.round(green / total);
      pixels[index + 2] = Math.round(blue / total);
    }
  }

  return encodePng(size, size, pixels);
}

const here = path.dirname(fileURLToPath(import.meta.url));
const output = path.join(here, '..', 'public', 'icons');
mkdirSync(output, { recursive: true });

const icons = [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['apple-touch-icon.png', 180],
];

for (const [name, size] of icons) {
  const file = path.join(output, name);
  writeFileSync(file, renderIcon(size));
  console.log(`${name}: ${size}x${size} RGB`);
}
