'use strict';
const fs = require('node:fs');
const out = 'dist/site';
// Never publish stray files, local credentials or stale build outputs.
const assets = [
  'index.html', 'style.css', 'app.js', 'inter.woff2', 'Inter-LICENSE.txt',
  'chrome.png', 'edge.png', 'firefox.png', 'bag.svg', 'camera.svg',
  'idealo.ico', 'geizhals-icon.png', 'amazon.ico',
  'headphones.svg', 'logo.svg', 'perfume.svg'
];
const files = [
  ...assets.map(name => 'site/' + name),
  'docs/wishlist.png', 'docs/geizhals.png', 'docs/amazon.png', 'extension/basket.js'
];
if (fs.existsSync('dist') && !fs.lstatSync('dist').isDirectory()) throw Error('Invalid dist directory');
fs.rmSync(out, {recursive:true, force:true});
fs.mkdirSync(out, {recursive:true});
for (const file of files) {
  if (!fs.lstatSync(file).isFile()) throw Error('Expected a regular file: ' + file);
  fs.copyFileSync(file, out + '/' + file.split('/').pop());
}
