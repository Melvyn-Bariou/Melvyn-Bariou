// Draws every card (light and dark) into profile/cards/ and writes README.md.
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import subsetFont from 'subset-font';
import * as icons from 'simple-icons';

const here = (p) => new URL(p, import.meta.url);
const cfg = JSON.parse(await readFile(here('config.json'), 'utf8'));
const data = existsSync(here('data/github.json')) ? JSON.parse(await readFile(here('data/github.json'), 'utf8')) : {};
const fonts = {
  400: await readFile(here('node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2')),
  700: await readFile(here('node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2')),
};

// ---------- helpers ----------
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n = (x) => +x.toFixed(2);
const fmt = (x) => x.toLocaleString('en-US');
const rng = (seed) => () => { // small seeded generator, so the same input always gives the same file
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const day = (iso, opts = { month: 'short', day: 'numeric' }) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' });

// The resting style of everything is the finished card. Each card builds once, quietly, then stays still.
const CSS = `.a{animation:fade .6s ease-out backwards}
.line{animation:line 1.6s ease-out backwards;transform-box:fill-box;transform-origin:top}
@keyframes fade{from{opacity:0}}
@keyframes line{from{transform:scaleY(0)}}
@media (prefers-reduced-motion:reduce){.a,.line{animation:none}}`;
const anim = (delay) => `class="a" style="animation-delay:${n(delay)}s"`;

class Card {
  constructor(w, h, c, title) { Object.assign(this, { w, h, c, title, body: [], chars: { 400: new Set(), 700: new Set() } }); }
  add(...s) { this.body.push(...s); return this; }
  text(x, y, s, { size = 20, weight = 400, fill = this.c.text, anchor, attrs = '' } = {}) {
    for (const ch of String(s)) this.chars[weight].add(ch);
    return `<text x="${n(x)}" y="${n(y)}" font-size="${size}"${weight === 700 ? ' font-weight="700"' : ''} fill="${fill}"${anchor ? ` text-anchor="${anchor}"` : ''} ${attrs}>${esc(s)}</text>`;
  }
  sq(x, y, s, fill, attrs = '') { return `<rect x="${n(x)}" y="${n(y)}" width="${n(s)}" height="${n(s)}" rx="${n(s * 0.2)}" fill="${fill}" ${attrs}/>`; }
  heading(label, cmd, sample) {
    this.add(this.sq(36, 33, 14, this.c.accent), this.text(62, 47, label, { size: 22, weight: 700 }));
    this.add(this.text(62 + label.length * 13.2 + 18, 47, cmd, { size: 18, fill: this.c.muted }));
    if (sample) this.add(this.text(this.w - 36, 47, 'Sample data', { size: 17, fill: this.c.accent, anchor: 'end' }));
  }
  async svg() {
    let faces = '';
    for (const w of [400, 700]) {
      if (!this.chars[w].size) continue;
      const buf = await subsetFont(fonts[w], [...this.chars[w]].sort().join(''), { targetFormat: 'woff2' });
      faces += `@font-face{font-family:JBM;font-weight:${w};src:url(data:font/woff2;base64,${buf.toString('base64')}) format("woff2")}\n`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img" aria-label="${esc(this.title)}">
<title>${esc(this.title)}</title>
<style>${faces}text{font-family:JBM,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace,'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji';white-space:pre}
${CSS}</style>
<rect x="1" y="1" width="${this.w - 2}" height="${this.h - 2}" rx="16" fill="${this.c.card}" stroke="${this.c.border}" stroke-width="2"/>
${this.body.join('\n')}
</svg>
`;
  }
}

// ---------- icons ----------
// Simple line icons for logos that simple-icons does not include.
const LINE = {
  linkedin: '<rect x="2" y="2" width="20" height="20" rx="3"/><path d="M7 10v7M7 6.8v.1M11.5 17v-7M11.5 13.2c0-4 5.5-4.4 5.5-.2v4"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2c6 6 6 14 0 20M12 2c-6 6-6 14 0 20"/>',
  code: '<path d="M8 6l-6 6 6 6M16 6l6 6-6 6"/>',
};
function icon(slug, x, y, size, color) {
  const si = icons['si' + slug[0].toUpperCase() + slug.slice(1)];
  const tr = `transform="translate(${n(x)} ${n(y)}) scale(${n(size / 24)})"`;
  if (!si) return `<g ${tr} fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${LINE[slug] ?? LINE.code}</g>`;
  return `<path ${tr} fill="${color}" d="${si.path}"/>`;
}

// ---------- pixel letters ----------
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

// ---------- data ----------
const sampleStats = { commits: 128, prs: 12, issues: 7, stars: 24, repos: 18 };
const sampleLanguages = { Python: 45, JavaScript: 25, PHP: 15, C: 10, Other: 5 };
function sampleCalendar() {
  const r = rng(7), end = Date.now() - (Date.now() % 864e5), days = [];
  for (let i = 364 + new Date(end).getUTCDay() - 1; i >= 0; i--) {
    const level = Math.max(0, Math.floor(r() * 8) - 3);
    days.push({ date: new Date(end - i * 864e5).toISOString().slice(0, 10), count: level * 2, level });
  }
  return { total: days.reduce((a, d) => a + d.count, 0), days };
}
function streaks(days) {
  let run = [], longest = [];
  for (const d of days) {
    run = d.count ? [...run, d] : [];
    if (run.length >= longest.length && run.length) longest = run;
  }
  const last = days.at(-1).count ? days.length : days.length - 1; // today may still be empty
  let i = last;
  while (i > 0 && days[i - 1].count) i--;
  return { longest, current: days.slice(i, last) };
}
const range = (run) => (run.length ? (run.length === 1 ? day(run[0].date) : `${day(run[0].date)} - ${day(run.at(-1).date)}`) : 'none right now');

// ---------- cards ----------
function header(c) {
  const name = cfg.name.toUpperCase().normalize('NFD').replace(/[^A-Z0-9 .-]/g, '').slice(0, 8);
  const cols = 93, rows = 9, p = 1208 / cols, size = p * 0.8, X = 36, Y = 96;
  const k = new Card(1280, Math.round(Y + rows * p + 84), c, `${cfg.greeting} ${cfg.fullName}. ${cfg.role}, ${cfg.location}.`);
  k.add(k.text(X, 68, cfg.greeting, { size: 32, weight: 700 }));
  const lit = (x, y) => { const l = Math.floor((x - 1) / 6), cx = (x - 1) % 6; return x > 0 && y > 0 && y < 8 && cx < 5 && FONT[name[l]]?.split(' ')[y - 1][cx] === '1'; };
  for (let x = 0; x < cols; x++) {
    let base = '', letters = '';
    for (let y = 0; y < rows; y++) {
      const a = [X + x * p, Y + y * p, size];
      base += k.sq(...a, c.squares[0]);
      if (lit(x, y)) letters += k.sq(...a, c.accent);
    }
    k.add(base);
    if (letters) k.add(`<g ${anim(0.2 + x * 0.03)}>${letters}</g>`);
  }
  const ty = Y + rows * p + 44;
  k.add(k.text(X, ty, cfg.role, { size: 25, weight: 700 }), k.text(1244, ty, cfg.location, { size: 20, fill: c.muted, anchor: 'end' }));
  return k;
}

function about(c) {
  const step = 50, top = 96, L = cfg.about.length;
  const k = new Card(1280, top + L * step + 10, c, 'About me: ' + cfg.about.map((a) => `${a.message} (${a.date})`).join('; '));
  k.heading('about', 'git log --graph');
  k.add(`<rect x="50" y="${top + 8}" width="3" height="${(L - 1) * step}" fill="${c.accent}" class="line"/>`);
  cfg.about.forEach((a, i) => {
    const y = top + i * step, hash = createHash('sha1').update(a.message).digest('hex').slice(0, 7), d = 0.1 + i * 0.2;
    const dot = i ? k.sq(43.5, y, 16, c.accent, anim(d)) : `<rect x="43.5" y="${y}" width="16" height="16" rx="8" fill="${c.card}" stroke="${c.accent}" stroke-width="3" ${anim(d)}/>`;
    let x = 86, t = k.text(x, y + 15, hash, { fill: c.muted }); x += 96;
    if (!i) { t += k.text(x, y + 15, '(HEAD -> main)', { weight: 700, fill: c.accent }); x += 180; }
    t += k.text(x, y + 15, a.message) + k.text(1244, y + 15, a.date, { size: 18, fill: c.muted, anchor: 'end' });
    k.add(dot, `<g ${anim(d + 0.1)}>${t}</g>`);
  });
  return k;
}

function stack(c) {
  const items = cfg.stack.slice(0, 16), w = 1208 / 8, h = 104, rows = Math.ceil(items.length / 8);
  const k = new Card(1280, 84 + rows * h + 12, c, 'Stack: ' + items.map((i) => i.name).join(', '));
  k.heading('stack', 'ls ~/stack');
  items.forEach((it, i) => {
    const cx = 36 + ((i % 8) + 0.5) * w, y = 84 + Math.floor(i / 8) * h;
    k.add(`<g ${anim(i * 0.05)}>${icon(it.icon, cx - 18, y + 6, 36, c.text)}${k.text(cx, y + 72, it.name, { size: 18, fill: c.muted, anchor: 'middle' })}</g>`);
  });
  return k;
}

function stats(c) {
  const s = data.stats ?? sampleStats, order = ['commits', 'prs', 'issues', 'stars', 'repos'], label = { prs: 'PRs' };
  const k = new Card(630, 400, c, `${data.stats ? '' : 'Sample data. '}GitHub stats: ` + order.map((o) => `${fmt(s[o])} ${label[o] ?? o}`).join(', '));
  k.heading('stats', 'gh stats', !data.stats);
  const max = Math.max(...order.map((o) => s[o]), 1), R = 10, b = 22, w = 2, colW = 558 / 5, floor = 344;
  order.forEach((o, i) => {
    const cx = 36 + colW * (i + 0.5), h = s[o] ? Math.max(1, Math.round((Math.log10(s[o] + 1) / Math.log10(max + 1)) * R)) : 0;
    for (let y = 0; y < h; y++) {
      const row = Array.from({ length: w }, (_, x) => k.sq(cx - (w * b) / 2 + x * b + 1.5, floor - (y + 1) * b + 1.5, b - 3, c.accent)).join('');
      k.add(`<g ${anim(i * 0.18 + y * 0.13)}>${row}</g>`);
    }
    if (!h) k.add(...Array.from({ length: w }, (_, x) => k.sq(cx - (w * b) / 2 + x * b + 1.5, floor - b + 1.5, b - 3, c.squares[0])));
    k.add(`<g ${anim(i * 0.18 + h * 0.13 + 0.2)}>${k.text(cx, floor - Math.max(h, 1) * b - 12, fmt(s[o]), { size: 23, weight: 700, anchor: 'middle' })}</g>`);
    k.add(k.text(cx, 374, label[o] ?? o, { size: 18, fill: c.muted, anchor: 'middle' }));
  });
  return k;
}

function languages(c) {
  const src = data.languages && Object.keys(data.languages).length ? data.languages : null;
  const all = Object.entries(src ?? sampleLanguages).sort((a, b) => b[1] - a[1]), total = all.reduce((a, l) => a + l[1], 0);
  let top = all.slice(0, all.length > 6 ? 5 : 6);
  if (all.length > 6) top.push(['Other', all.slice(5).reduce((a, l) => a + l[1], 0)]);
  // Largest remainder, so the squares always add up to exactly 100.
  top = top.map(([name, v]) => ({ name, exact: (v / total) * 100 })).map((l) => ({ ...l, sq: Math.floor(l.exact) }));
  [...top].sort((a, b) => b.exact - b.sq - (a.exact - a.sq)).slice(0, 100 - top.reduce((a, l) => a + l.sq, 0)).forEach((l) => l.sq++);
  const short = { 'Jupyter Notebook': 'Jupyter', 'Objective-C': 'Obj-C' };
  top.forEach((l) => (l.name = short[l.name] ?? l.name));
  const k = new Card(630, 400, c, `${src ? '' : 'Sample data. '}Languages: ` + top.map((l) => `${l.name} ${l.sq}%`).join(', '));
  k.heading('languages', '1 square = 1%', !src);
  const p = 29, x0 = 36, y0 = 80;
  let i = 0;
  top.forEach((l, j) => {
    const start = i;
    for (let q = 0; q < l.sq; q++, i++) k.add(k.sq(x0 + (i % 10) * p, y0 + Math.floor(i / 10) * p, 24, c.languages[j], anim(i * 0.01)));
    const y = y0 + 17 + j * 48;
    k.add(`<g ${anim(start * 0.01 + 0.1)}>${k.sq(372, y - 14, 15, c.languages[j])}${k.text(398, y, l.name.length > 13 ? l.name.slice(0, 12) + '.' : l.name, { size: 19, weight: 700 })}${k.text(398, y + 21, l.sq ? `${l.sq}%` : '<1%', { size: 18, fill: c.muted })}</g>`);
  });
  return k;
}

function streak(c) {
  const real = !!data.calendar, cal = data.calendar ?? sampleCalendar(), { longest, current } = streaks(cal.days);
  const unit = (x) => `${x} day${x === 1 ? '' : 's'}`;
  const k = new Card(1280, 300, c, `${real ? '' : 'Sample data. '}${fmt(cal.total)} contributions in the last year. Current streak: ${unit(current.length)}. Longest streak: ${unit(longest.length)}${longest.length ? ` (${range(longest)})` : ''}.`);
  k.heading('streak', 'git log --since="1 year ago"', !real);
  const p = 17.1, s = 14, x0 = 36, y0 = 128, off = new Date(cal.days[0].date + 'T00:00:00Z').getUTCDay();
  const pos = cal.days.map((_, i) => [x0 + Math.floor((i + off) / 7) * p, y0 + ((i + off) % 7) * p]);
  const weeks = [];
  let lastMonth = '', lastX = -99;
  cal.days.forEach((d, i) => {
    const w = Math.floor((i + off) / 7);
    (weeks[w] ??= { base: '', on: '' }).base += k.sq(...pos[i], s, c.squares[0]);
    if (d.level) weeks[w].on += k.sq(...pos[i], s, c.squares[d.level], anim(w * 0.015));
    const m = day(d.date, { month: 'short' });
    if (m !== lastMonth && +d.date.slice(8) <= 7) { if (pos[i][0] - lastX > 40) { k.add(k.text(pos[i][0], y0 - 14, m, { size: 16, fill: c.muted })); lastX = pos[i][0]; } }
    lastMonth = m;
  });
  weeks.forEach((w) => k.add(w.base, w.on));
  const gap = Math.min(0.2, 2 / Math.max(longest.length, 1));
  longest.forEach((d, i) => {
    const [x, y] = pos[cal.days.indexOf(d)];
    k.add(`<rect x="${n(x - 1)}" y="${n(y - 1)}" width="${s + 2}" height="${s + 2}" rx="4" fill="${c.squares[4]}" stroke="${c.text}" stroke-width="2" ${anim(1 + i * gap)}/>`);
  });
  [[fmt(cal.total), 'contributions', 'in the last year'], [unit(current.length), 'current', range(current)], [unit(longest.length), 'longest', range(longest)]].forEach(([big, l, sub], i) => {
    const y = 106 + i * 64;
    k.add(`<g ${anim(0.8 + i * 0.5)}>${k.sq(984, y - 17, 8, i === 2 ? c.squares[4] : c.accent)}${k.text(1004, y, big, { size: 25, weight: 700 })}${k.text(1004 + big.length * 15 + 12, y, l, { size: 17 })}${k.text(1004, y + 24, sub, { size: 17, fill: c.muted })}</g>`);
  });
  return k;
}

function projectsHeading(c) {
  const k = new Card(1280, 80, c, 'Projects');
  k.heading('projects', 'ls ~/projects');
  return k;
}

function project(c, pr, i) {
  const k = new Card(630, 236, c, `${pr.name}: ${pr.description} ${pr.language}. ${pr.tags.join(', ')}`);
  const lines = [''];
  for (const w of pr.description.split(' ')) (lines.at(-1) + ' ' + w).trim().length > 47 ? lines.push(w) : (lines[lines.length - 1] = (lines.at(-1) + ' ' + w).trim());
  k.add(`<g ${anim(0.15 + i * 0.25)}>${k.text(36, 53, pr.name, { size: 24, weight: 700 })}</g>`);
  lines.slice(0, 3).forEach((l, j) => k.add(`<g ${anim(0.4 + i * 0.25 + j * 0.2)}>${k.text(36, 96 + j * 28, l, { size: 19.5, fill: c.muted })}</g>`));
  let t = `<circle cx="44" cy="195" r="8" fill="${c.accent}"/>` + k.text(62, 201, pr.language, { size: 18 });
  let x = 62 + pr.language.length * 10.8 + 22;
  k.add(`<g ${anim(0.9 + i * 0.25)}>${t}</g>`);
  pr.tags.forEach((tag, j) => {
    const w = tag.length * 10.2 + 22;
    k.add(`<g ${anim(1 + i * 0.25 + j * 0.15)}><rect x="${n(x)}" y="178" width="${n(w)}" height="34" rx="7" fill="${c.squares[0]}"/>${k.text(x + w / 2, 201, tag, { size: 17, anchor: 'middle' })}</g>`);
    x += w + 10;
  });
  return k;
}

function link(c, l, i) {
  const k = new Card(300, 88, c, l.label), w = 32 + 16 + l.label.length * 13.2, x = (300 - w) / 2;
  k.add(`<g ${anim(i * 0.2)}>${icon(l.icon, x, 28, 32, c.text)}</g>`, `<g ${anim(0.15 + i * 0.2)}>${k.text(x + 48, 52, l.label, { size: 22, weight: 700 })}</g>`);
  return k;
}

// ---------- write ----------
const cards = {
  header, about, stack, stats, languages, streak, projects: projectsHeading,
  ...Object.fromEntries(cfg.projects.map((p, i) => [`project-${i + 1}`, (c) => project(c, p, i)])),
  ...Object.fromEntries(cfg.links.map((l, i) => [`link-${i + 1}`, (c) => link(c, l, i)])),
};
await rm(here('cards/'), { recursive: true, force: true });
await mkdir(here('cards/'), { recursive: true });
const alt = {};
for (const [name, draw] of Object.entries(cards)) for (const mode of ['light', 'dark']) {
  const card = draw(cfg.colors[mode]);
  alt[name] = card.title;
  await writeFile(here(`cards/${name}-${mode}.svg`), await card.svg());
}

const pic = (name, width) => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" width="${width}" alt="${esc(alt[name])}"></picture>`;
const a = (url, inner) => `<a href="${esc(url)}">${inner}</a>`;
const row = (...items) => `<p align="center">\n${items.map((i) => '  ' + i).join('\n')}\n</p>`;
const pairs = [];
cfg.projects.forEach((p, i) => (i % 2 ? pairs.at(-1) : (pairs.push([]), pairs.at(-1))).push(a(p.url, pic(`project-${i + 1}`, '49%'))));
await writeFile(here('../README.md'), [
  '<!-- Generated by profile/render.mjs. Edit profile/config.json, not this file. -->',
  row(pic('header', '100%')), row(pic('about', '100%')), row(pic('stack', '100%')),
  row(pic('stats', '49%'), pic('languages', '49%')),
  row(pic('streak', '100%')), row(pic('projects', '100%')), ...pairs.map((p) => row(...p)),
  row(...cfg.links.map((l, i) => a(l.url, pic(`link-${i + 1}`, '23%')))),
].join('\n\n') + '\n');
console.log(`Rendered ${Object.keys(cards).length * 2} cards and README.md`);
