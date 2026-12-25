import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';

// Enumerate *all* locally hosted files rather than assuming assets only live
// under dist/assets. This includes both app fonts and every ASL diagram.
function walk(root, relative = '') {
  return readdirSync(join(root, relative), { withFileTypes: true })
    .flatMap(entry => {
      const path = posix.join(relative, entry.name);
      return entry.isDirectory() ? walk(root, path) : entry.isFile() ? [path] : [];
    });
}
const root = 'dist';
// Use the exact already-bundled app fonts for the static privacy page.
// Refer to Vite's content-hashed local files rather than introducing a CDN,
// a second font copy or a dependency on the interactive app's CSS.
const appFonts = [
  ['DM Sans Variable', 'dm-sans-latin-wght-normal-'],
  ['Outfit Variable', 'outfit-latin-wght-normal-']
];
const assetNames = readdirSync(join(root, 'assets'));
const fontStyles = appFonts.map(([family, prefix]) => {
  const asset = assetNames.find(name => name.startsWith(prefix) && name.endsWith('.woff2'));
  if (!asset) throw new Error('Missing bundled privacy font: ' + family);
  return `@font-face{font-family:"${family}";font-style:normal;font-weight:100 900;font-display:swap;src:url("/assets/${asset}") format("woff2");}`;
}).join('\n');
writeFileSync(join(root, 'privacy', 'fonts.css'), fontStyles + '\n');
const release = JSON.parse(readFileSync(join(root, 'version.json'), 'utf8'));
const files = walk(root).filter(path => path !== 'sw.js' && path !== 'CNAME' && !path.startsWith('.')).sort();
if (!files.includes('index.html') || !files.includes('manifest.webmanifest'))
  throw new Error('Offline shell files are missing from dist/');

const urls = files.map(path => '/' + path.split('/').map(encodeURIComponent).join('/'));
const hash = createHash('sha256');
hash.update(readFileSync(join(root, 'sw.js')));
for (const path of files) {
  hash.update(path);
  hash.update(readFileSync(join(root, path)));
}
const revision = hash.digest('hex').slice(0, 16);
const swPath = join(root, 'sw.js');
let source = readFileSync(swPath, 'utf8');
if (!source.includes("const CACHE_REVISION = 'DEV';") || !source.includes('const PRECACHE_URLS = [];') || !source.includes('const APP_RELEASE = null;'))
  throw new Error('Service worker offline placeholders not found');
source = source
  .replace("const CACHE_REVISION = 'DEV';", `const CACHE_REVISION = '${revision}';`)
  .replace('const APP_RELEASE = null;', `const APP_RELEASE = ${JSON.stringify(release)};`)
  .replace('const PRECACHE_URLS = [];', `const PRECACHE_URLS = ${JSON.stringify(urls)};`);
writeFileSync(swPath, source);
console.log(`Offline bundle: ${files.length} files, build ${revision}`);
