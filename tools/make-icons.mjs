// Genera el logo (SVG) y los iconos PNG sin dependencias: un brote de dos hojas en su maceta.
// Uso: node tools/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const outDir = new URL('../icons/', import.meta.url);
mkdirSync(outDir, { recursive: true });

const BG = ['#8fe3a0', '#1f8a4c'];
const bezier = (p0, p1, p2, p3, n = 24) =>
  Array.from({ length: n }, (_, i) => {
    const t = i / n, u = 1 - t;
    return [0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]);
  });
// Figuras en una cuadrícula de 100×100, de atrás hacia delante.
const SHAPES = [
  { color: '#ffffff', points: [[47, 68], [47, 40], [53, 40], [53, 68]] },
  { color: '#ffffff', points: [...bezier([50, 46], [44, 26], [24, 22], [15, 28]), ...bezier([15, 28], [18, 44], [36, 52], [50, 46])] },
  { color: '#fff2b0', points: [...bezier([50, 40], [54, 18], [74, 14], [85, 20]), ...bezier([85, 20], [82, 38], [66, 46], [50, 40])] },
  { color: '#e8805f', points: [[29, 70], [71, 70], [65, 90], [35, 90]] },
  { color: '#ffa989', points: [[25, 62], [75, 62], [75, 72], [25, 72]] },
];

function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const [C1, C2] = BG.map(rgb);
const FILLS = SHAPES.map((s) => rgb(s.color));

function inRoundRect(x, y, r) {
  if (r <= 0) return true;
  const cx = Math.min(Math.max(x, r), 1 - r);
  const cy = Math.min(Math.max(y, r), 1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

function png(size, { radius, scale }) {
  const ss = 3;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      let hits = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = (x + (sx + 0.5) / ss) / size;
          const v = (y + (sy + 0.5) / ss) / size;
          if (!inRoundRect(u, v, radius)) continue;
          const bu = ((u - 0.5) / scale + 0.5) * 100;
          const bv = ((v - 0.5) / scale + 0.5) * 100;
          const top = SHAPES.findLastIndex((s) => inPoly(bu, bv, s.points));
          const col = top < 0 ? C1.map((c, i) => c + (C2[i] - c) * ((u + v) / 2)) : FILLS[top];
          col.forEach((c, i) => (sum[i] += c));
          hits++;
        }
      }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      for (let i = 0; i < 3; i++) raw[o + i] = hits ? Math.round(sum[i] / hits) : 0;
      raw[o + 3] = Math.round((255 * hits) / (ss * ss));
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const files = {
  'icon-192.png': png(192, { radius: 0.2, scale: 1 }),
  'icon-512.png': png(512, { radius: 0.2, scale: 1 }),
  'icon-maskable-512.png': png(512, { radius: 0, scale: 0.8 }),
  'apple-touch-icon.png': png(180, { radius: 0, scale: 0.95 }),
};
for (const [name, buf] of Object.entries(files)) writeFileSync(new URL(name, outDir), buf);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${BG[0]}"/><stop offset="1" stop-color="${BG[1]}"/></linearGradient></defs>
<rect width="100" height="100" rx="20" fill="url(#g)"/>
${SHAPES.map((s) => `<polygon points="${s.points.map((p) => p.map((n) => +n.toFixed(1)).join(',')).join(' ')}" fill="${s.color}"/>`).join('\n')}
</svg>
`;
writeFileSync(new URL('icon.svg', outDir), svg);
console.log('Iconos generados.');
