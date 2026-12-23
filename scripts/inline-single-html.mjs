import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const outputDir = 'dist-single';
const htmlPath = join(outputDir, 'index.html');
let html = await readFile(htmlPath, 'utf8');

function localAssetPath(assetUrl) {
  const url = new URL(assetUrl, 'https://reti1111.github.io');
  const pathname = decodeURIComponent(url.pathname);
  const marker = '/musical-broccoli/';
  const relative = pathname.includes(marker)
    ? pathname.slice(pathname.indexOf(marker) + marker.length)
    : pathname.replace(/^\/+/, '');
  if (!relative || relative.startsWith('..')) {
    throw new Error('Unexpected generated asset path: ' + assetUrl);
  }
  return join(outputDir, relative);
}

const cssLinks = [...html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi)];
for (const match of cssLinks) {
  const css = await readFile(localAssetPath(match[1]), 'utf8');
  html = html.replace(match[0], '<style>\n' + css + '\n</style>');
}

const scripts = [...html.matchAll(/<script\b([^>]*?)src=["']([^"']+)["']([^>]*)><\/script>/gi)];
for (const match of scripts) {
  const source = await readFile(localAssetPath(match[2]), 'utf8');
  const attributes = (match[1] + ' ' + match[3]).replace(/\bcrossorigin(?:=["'][^"']*["'])?/gi, '').trim();
  const type = /type=["']module["']/i.test(attributes) ? ' type="module"' : '';
  html = html.replace(match[0], '<script' + type + '>\n' + source + '\n</script>');
}

html = html.replace(/<link\b[^>]*rel=["']modulepreload["'][^>]*>/gi, '');
await writeFile(htmlPath, html, 'utf8');
console.log('Created single HTML file: ' + htmlPath + ' (' + Buffer.byteLength(html).toLocaleString() + ' bytes).');
console.log('Engine and worker runtime files are loaded from the published VEYRA CHESS site; this export is a single HTML document, not an offline self-contained bundle.');
