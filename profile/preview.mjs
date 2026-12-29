// Writes profile/preview.html: the README as GitHub shows it, in light and dark. Open it in a browser.
import { readFile, writeFile } from 'node:fs/promises';
const here = (p) => new URL(p, import.meta.url);
const md = (await readFile(here('../README.md'), 'utf8')).replace(/<!--.*?-->/s, '');
const img = 'data:image/webp;base64,' + (await readFile(here('cards/sheet.webp'))).toString('base64');
// Just enough Markdown for this README: headings, the image, links and line breaks.
const inline = (s) => s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
const html = md.trim().split(/\n{2,}/).map((block) => {
  if (block.startsWith('## ')) return `<h2>${inline(block.slice(3))}</h2>`;
  if (block.startsWith('# ')) return `<h1>${inline(block.slice(2))}</h1>`;
  const image = block.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
  if (image) return `<p><img src="${img}" alt="${image[1]}"></p>`;
  return `<p>${inline(block).replace(/\\\n/g, '<br>')}</p>`;
}).join('\n');
const side = (mode) => `<section class="${mode}"><article>${html}</article></section>`;
await writeFile(here('preview.html'), `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>Profile preview</title>
<style>
body{margin:0;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans",Helvetica,Arial,sans-serif}
section{padding:32px 16px}.dark{background:#0d1117;color:#f0f6fc}.light{background:#fff;color:#1f2328}
article{max-width:846px;margin:auto;padding:24px;border:1px solid #3d444d;border-radius:6px}.light article{border-color:#d1d9e0}
h1,h2{font-weight:600;line-height:1.25;margin:24px 0 16px;padding-bottom:.3em;border-bottom:1px solid #3d444db3}.light h1,.light h2{border-color:#d1d9e0b3}
h1{font-size:2em;margin-top:0}h2{font-size:1.5em}p{margin:0 0 16px}a{color:#4493f8;text-decoration:none}.light a{color:#0969da}
img{max-width:100%;display:block}sub{font-size:75%}
</style>
${side('dark')}${side('light')}</html>`);
console.log('Open profile/preview.html in your browser');
