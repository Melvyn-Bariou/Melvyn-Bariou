// Writes profile/preview.html: the README in light and dark, at GitHub's README width. Open it in a browser.
import { readFile, writeFile } from 'node:fs/promises';
const here = (p) => new URL(p, import.meta.url);
const readme = await readFile(here('../README.md'), 'utf8');
async function side(mode) {
  let html = readme.replace(/<!--.*?-->/s, '').replace(/<source[^>]*>/g, '').replace(/-light\.svg/g, `-${mode}.svg`);
  for (const f of new Set(html.match(/profile\/cards\/[\w-]+\.svg/g))) html = html.replaceAll(f, 'data:image/svg+xml;base64,' + (await readFile(here('../' + f))).toString('base64'));
  return `<section class="${mode}"><article>${html}</article></section>`;
}
await writeFile(here('preview.html'), `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>README preview</title>
<style>body{margin:0}section{padding:32px 16px}.dark{background:#0d1117}.light{background:#fff}article{max-width:846px;margin:auto;font:16px/1.5 sans-serif}p{margin:0 0 16px}img{max-width:100%;vertical-align:middle}</style>
${await side('dark')}${await side('light')}</html>`);
console.log('Open profile/preview.html in your browser');
