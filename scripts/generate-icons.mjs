import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZES = [16, 32, 48, 128];
const OUT_DIR = path.resolve('public/icon');

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function distToRoundedRect(x, y, cx, cy, halfW, halfH, r) {
  const dx = Math.max(Math.abs(x - cx) - halfW + r, 0);
  const dy = Math.max(Math.abs(y - cy) - halfH + r, 0);
  return Math.hypot(dx, dy) - r;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function coverageFromDistance(d) {
  return Math.max(0, Math.min(1, 0.75 - d));
}

/**
 * Bold, high-contrast black & white lens emblem designed to stay crisp at 16px-128px:
 * - Solid black squircle badge with subtle white rim
 * - Bold white magnifying/optical lens ring + diagonal handle
 * - Crisp center specular highlight dot
 */
function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const bgHalf = size * 0.47;
  const bgRadius = size * 0.25;

  // Shift lens slightly up-left so the diagonal handle fits cleanly inside the badge
  const lensCx = size * 0.44;
  const lensCy = size * 0.44;
  const ringR = size * 0.235;
  const ringStroke = Math.max(1.8, size * 0.105);

  const handleStartX = lensCx + ringR * 0.72;
  const handleStartY = lensCy + ringR * 0.72;
  const handleEndX = size * 0.77;
  const handleEndY = size * 0.77;
  const handleHalfW = Math.max(1.1, size * 0.062);

  const glintCx = lensCx - size * 0.065;
  const glintCy = lensCy - size * 0.065;
  const glintR = Math.max(1.0, size * 0.055);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const idx = (y * size + x) * 4;

      const dBg = distToRoundedRect(px, py, cx, cy, bgHalf, bgHalf, bgRadius);
      const bgAlpha = coverageFromDistance(dBg);
      if (bgAlpha <= 0) {
        buf[idx + 3] = 0;
        continue;
      }

      // Rich black squircle with subtle top-to-bottom depth & crisp hairline edge
      const gradT = py / size;
      let lum = Math.round(24 - gradT * 14);
      const dRim = Math.abs(dBg + size * 0.02) - Math.max(0.5, size * 0.015);
      const rimCov = coverageFromDistance(dRim);
      lum = Math.round(lum * (1 - rimCov * 0.25) + 255 * (rimCov * 0.25));

      // Bold white lens ring
      const dRing = Math.abs(Math.hypot(px - lensCx, py - lensCy) - ringR) - ringStroke * 0.5;
      const ringCov = coverageFromDistance(dRing);

      // Bold white handle
      const dHandle = distToSegment(px, py, handleStartX, handleStartY, handleEndX, handleEndY) - handleHalfW;
      const handleCov = coverageFromDistance(dHandle);

      // Center optical glint
      const dGlint = Math.hypot(px - glintCx, py - glintCy) - glintR;
      const glintCov = coverageFromDistance(dGlint);

      const whiteCov = Math.max(ringCov, handleCov, glintCov);
      lum = Math.round(lum * (1 - whiteCov) + 255 * whiteCov);

      buf[idx] = lum;
      buf[idx + 1] = lum;
      buf[idx + 2] = lum;
      buf[idx + 3] = Math.round(bgAlpha * 255);
    }
  }
  return encodePng(size, size, buf);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const size of SIZES) {
  const png = renderIcon(size);
  const outPath = path.join(OUT_DIR, `${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`Generated ${outPath} (${png.length} bytes)`);
}
