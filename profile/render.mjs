// Draws profile/cards/sheet.webp, a single "contact sheet" for the profile, and writes README.md.
// Top: project screenshots as dot matrices. Middle: the name in pixel letters around a key and a
// padlock drawn in ASCII. Bottom: one column of dots per day of GitHub contributions.
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import opentype from 'opentype.js';
import sharp from 'sharp';

const here = (p) => new URL(p, import.meta.url);
const cfg = JSON.parse(await readFile(here('config.json'), 'utf8'));
const S = cfg.sheet;
const C = S.colors;
const data = existsSync(here('data/github.json')) ? JSON.parse(await readFile(here('data/github.json'), 'utf8')) : {};
const loadFont = async (w) => {
  const buf = await readFile(here(`node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff`));
  return opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
};
const font = { 400: await loadFont(400), 700: await loadFont(700) };

// ---------- helpers ----------
const W = 1200, H = 620, SCALE = 2, M = 25; // logical size, output scale, side margin
const n = (x) => +x.toFixed(2);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmt = (x) => x.toLocaleString('en-US');
const day = (iso, opts = { month: 'short', day: 'numeric', year: 'numeric' }) =>
  new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' });
const rng = (seed) => () => { // seeded, so the same input always gives the same picture
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');

/** Text drawn as a path, so the picture does not depend on the fonts installed. */
function text(s, x, y, size, { weight = 700, fill = C.text, anchor = 'start' } = {}) {
  const f = font[weight], w = f.getAdvanceWidth(s, size);
  const x0 = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x;
  return `<path fill="${fill}" d="${f.getPath(s, x0, y, size).toPathData(2)}"/>`;
}
const textWidth = (s, size, weight = 700) => font[weight].getAdvanceWidth(s, size);
const rule = (y) => `<rect x="${M}" y="${y}" width="${W - 2 * M}" height="1" fill="${C.rule}"/>`;

// ---------- top: screenshots as dot matrices ----------
async function halftone({ file }, x, y, w, h, pitch = 4.2) {
  const cols = Math.floor(w / pitch), rows = Math.floor(h / pitch);
  const { data: px } = await sharp(await readFile(here(file)))
    .normalise()
    .resize(cols, rows, { fit: 'cover', position: 'top', kernel: 'lanczos3' })
    .sharpen()
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let out = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.panel}"/>`;
  const ox = x + (w - cols * pitch) / 2 + pitch / 2, oy = y + (h - rows * pitch) / 2 + pitch / 2;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = (r * cols + c) * 3, [R, G, B] = [px[i], px[i + 1], px[i + 2]];
    const l = (0.2126 * R + 0.7152 * G + 0.0722 * B) / 255;
    const color = mix('#' + [R, G, B].map((v) => v.toString(16).padStart(2, '0')).join(''), '#FFFFFF', 0.15);
    out += `<circle cx="${n(ox + c * pitch)}" cy="${n(oy + r * pitch)}" r="${n(pitch * (0.14 + 0.34 * Math.pow(l, 0.8)))}" fill="${color}"/>`;
  }
  return out;
}

// ---------- middle: pixel letters ----------
const FONT = { // 5x7 pixel letters
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110', C: '01111 10000 10000 10000 10000 10000 01111',
  D: '11110 10001 10001 10001 10001 10001 11110', E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01111 10000 10000 10011 10001 10001 01111', H: '10001 10001 10001 11111 10001 10001 10001', I: '11111 00100 00100 00100 00100 00100 11111',
  J: '00111 00010 00010 00010 00010 10010 01100', K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 11001 10101 10011 10001 10001 10001', O: '01110 10001 10001 10001 10001 10001 01110',
  P: '11110 10001 10001 11110 10000 10000 10000', Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100', U: '10001 10001 10001 10001 10001 10001 01110',
  V: '10001 10001 10001 10001 10001 01010 00100', W: '10001 10001 10001 10101 10101 11011 10001', X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 01010 00100 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111', ' ': '00000 00000 00000 00000 00000 00000 00000',
  '-': '00000 00000 00000 11111 00000 00000 00000', '.': '00000 00000 00000 00000 00000 00000 00100',
  0: '01110 10001 10011 10101 11001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110', 2: '01110 10001 00001 00110 01000 10000 11111',
  3: '11110 00001 00001 01110 00001 00001 11110', 4: '10010 10010 10010 11111 00010 00010 00010', 5: '11111 10000 11110 00001 00001 10001 01110',
  6: '01110 10000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 00100 00100 00100', 8: '01110 10001 10001 01110 10001 10001 01110', 9: '01110 10001 10001 01111 00001 00001 01110',
};
const P = 9, SQ = 7.2; // pixel letters: pitch and square size
const nameWidth = (s) => [...s].reduce((a, ch) => a + (ch === '.' ? 2 : 6) * P, 0) - P;
function pixelName(s, x, y) {
  let out = '';
  for (const ch of s) {
    if (ch === '.') { out += `<rect x="${n(x)}" y="${n(y + 6 * P)}" width="${SQ}" height="${SQ}" rx="1.8" fill="${C.text}"/>`; x += 2 * P; continue; }
    FONT[ch].split(' ').forEach((row, r) => [...row].forEach((bit, c) => {
      if (bit === '1') out += `<rect x="${n(x + c * P)}" y="${n(y + r * P)}" width="${SQ}" height="${SQ}" rx="1.8" fill="${C.text}"/>`;
    }));
    x += 6 * P;
  }
  return out;
}

// ---------- middle: a Breton lighthouse sweeping its beams toward the name, in ASCII ----------
// Grey levels drive the characters: white is dense (@, %), dark grey is light (., :).
const ART = { w: 480, h: 140 };
const ART_SHAPE = `<svg xmlns="http://www.w3.org/2000/svg" width="${ART.w}" height="${ART.h}" viewBox="0 0 ${ART.w} ${ART.h}">
<defs>
  <linearGradient id="l" x1="1" x2="0"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <linearGradient id="r" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
</defs>
<rect width="100%" height="100%" fill="#000"/>
<polygon points="229,28 4,4 4,60 229,38" fill="url(#l)"/>
<polygon points="251,28 476,4 476,60 251,38" fill="url(#r)"/>
<path d="M0 133q12-6 24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0V140H0z" fill="#4a4a4a"/>
<polygon points="218,135 262,135 253,48 227,48" fill="#fff"/>
<polygon points="225.5,62 254.5,62 255.5,72 224.5,72" fill="#5c5c5c"/>
<polygon points="223.2,84 256.8,84 257.8,94 222.2,94" fill="#5c5c5c"/>
<polygon points="220.9,106 259.1,106 260.1,116 219.9,116" fill="#5c5c5c"/>
<rect x="221" y="42" width="38" height="6" rx="1" fill="#e2e2e2"/>
<rect x="229" y="24" width="22" height="18" fill="#fff"/>
<rect x="234.5" y="24" width="2" height="18" fill="#9a9a9a"/><rect x="243.5" y="24" width="2" height="18" fill="#9a9a9a"/>
<polygon points="224,24 256,24 240,10" fill="#d4d4d4"/>
<rect x="239" y="2" width="2" height="9" fill="#d4d4d4"/>
<rect x="235" y="122" width="10" height="13" rx="4" fill="#1e1e1e"/>
</svg>`;
async function asciiArt(x, y) {
  const size = 7.4, cw = font[700].getAdvanceWidth('M', size), lh = 6.4;
  const cols = Math.floor(ART.w / cw), rows = Math.floor(ART.h / lh);
  const sample = async (blur) => {
    let img = sharp(Buffer.from(ART_SHAPE)).greyscale();
    if (blur) img = img.blur(blur);
    return (await img.resize(cols, rows, { fit: 'fill' }).raw().toBuffer());
  };
  const [shape, soft] = await Promise.all([sample(0), sample(4)]);
  const RAMP = ' .:-=+*#%@', rand = rng(42), glyphs = new Map();
  let out = '';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, g = shape[i] / 255, depth = soft[i] / 255;
    let v = g * (0.8 + 0.2 * depth) + (rand() - 0.5) * 0.12 * g;
    if (g < 0.08) v = depth > 0.1 && rand() < 0.06 ? 0.1 : 0; // a little dust around the edges
    const k = Math.max(0, Math.min(RAMP.length - 1, Math.round(v * (RAMP.length - 1))));
    if (!k && v <= 0) continue;
    const ch = RAMP[Math.max(k, 1)];
    if (!glyphs.has(ch)) glyphs.set(ch, font[700].getPath(ch, 0, 0, size).toPathData(2));
    out += `<use href="#g${RAMP.indexOf(ch)}" x="${n(x + c * cw)}" y="${n(y + (r + 1) * lh)}" fill="${v < 0.2 ? C.dim : mix(C.dots, C.text, Math.min(1, (v - 0.3) / 0.6))}"/>`;
  }
  const defs = [...glyphs].map(([ch, d]) => `<path id="g${RAMP.indexOf(ch)}" d="${d}"/>`).join('');
  return { defs, out };
}

// ---------- bottom: contributions, one column of dots per day ----------
function sampleCalendar() {
  const r = rng(7), end = Date.now() - (Date.now() % 864e5), days = [];
  for (let i = 364; i >= 0; i--) days.push({ date: new Date(end - i * 864e5).toISOString().slice(0, 10), count: Math.max(0, Math.floor(r() * 10) - 5) });
  return { total: days.reduce((a, d) => a + d.count, 0), days };
}
function chart(cal, real) {
  const days = cal.days.slice(-365), total = days.reduce((a, d) => a + d.count, 0);
  const base = 566, maxDots = 29, vp = 3.2, pitch = (W - 2 * M) / days.length, dot = Math.min(2.4, pitch * 0.78);
  const max = Math.max(1, ...days.map((d) => d.count));
  let out = text(fmt(total), M, 452, 30);
  out += text('CONTRIBUTIONS', M + textWidth(fmt(total), 30) + 28, 450, 21);
  out += text(real ? 'LAST 12 MONTHS' : 'SAMPLE DATA', W - M, 450, 21, { anchor: 'end' });
  const months = [];
  days.forEach((d, i) => {
    const x = M + i * pitch + (pitch - dot) / 2, m = d.date.slice(0, 7);
    if (months.at(-1)?.m !== m) months.push({ m, from: i, to: i }); else months.at(-1).to = i;
    const h = d.count ? Math.max(1, Math.round((d.count / max) * maxDots)) : 0;
    if (!h) { out += `<rect x="${n(x)}" y="${n(base - dot)}" width="${n(dot)}" height="${n(dot)}" fill="${C.rule}"/>`; return; }
    for (let k = 0; k < h; k++) {
      out += `<rect x="${n(x)}" y="${n(base - dot - k * vp)}" width="${n(dot)}" height="${n(dot)}" rx="0.5" fill="${k === h - 1 ? C.text : C.dots}"/>`;
    }
  });
  months.forEach(({ m, from, to }, j) => {
    const x0 = M + from * pitch, x1 = M + (to + 1) * pitch;
    if (j) out += `<line x1="${n(x0)}" y1="470" x2="${n(x0)}" y2="${base + 2}" stroke="${C.rule}" stroke-width="1" stroke-dasharray="1 3"/>`;
    if (x1 - x0 > 44) out += text(day(m + '-01', { month: 'short' }), (x0 + x1) / 2, 602, 21, { anchor: 'middle' });
  });
  return { svg: out, total, last: days.at(-1).date };
}

// ---------- assemble ----------
const real = !!data.calendar;
const cal = data.calendar ?? sampleCalendar();
const gap = 14, pw = (W - 2 * M - 2 * gap) / 3;
const panels = await Promise.all(S.panels.slice(0, 3).map((p, i) => halftone(p, n(M + i * (pw + gap)), 20, n(pw), 225)));
const leftW = nameWidth(S.nameLeft), rightW = nameWidth(S.nameRight), nameY = 304;
const artX = M + leftW + (W - 2 * M - leftW - rightW - ART.w) / 2;
const art = await asciiArt(artX, 267);
const bars = chart(cal, real);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>${art.defs}</defs>
<rect width="${W}" height="${H}" fill="${C.background}"/>
${panels.join('\n')}
${rule(262)}
${pixelName(S.nameLeft, M, nameY)}
${art.out}
${pixelName(S.nameRight, W - M - rightW, nameY)}
${rule(410)}
${bars.svg}
</svg>`;

await rm(here('cards/'), { recursive: true, force: true });
await mkdir(here('cards/'), { recursive: true });
const info = await sharp(Buffer.from(svg), { density: 72 * SCALE }).webp({ quality: 90, effort: 6 }).toFile(here('cards/sheet.webp').pathname);

const labels = S.panels.slice(0, 3).map((p) => p.label);
const alt = `Dot-matrix screenshots of ${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}, above the name ${S.fullName} in pixel letters around a Breton lighthouse drawn in ASCII, and a daily chart of ${fmt(bars.total)} GitHub contributions over the last 12 months${real ? '' : ' (sample data)'}.`;
await writeFile(here('../README.md'), [
  '<!-- Generated by profile/render.mjs. Edit profile/config.json, not this file. -->',
  `# ${cfg.title}`,
  `![${esc(alt)}](./profile/cards/sheet.webp)`,
  `## ${cfg.headline}`,
  cfg.lines.join('\\\n'),
  cfg.links.map((l) => `[${l.label}](${l.url})`).join(' · '),
  `<sub>Chart through ${day(bars.last)}, refreshed every day by a GitHub Action.</sub>`,
].join('\n\n') + '\n');
console.log(`Rendered cards/sheet.webp (${info.width}x${info.height}, ${Math.round(info.size / 1024)} KB) and README.md`);
