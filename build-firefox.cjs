'use strict';

const fs = require('node:fs');
const path = require('node:path');
const src = path.join(__dirname, 'extension');
const dest = path.join(__dirname, 'dist', 'firefox');
const manifest = require('./extension/manifest.json');

manifest.background = { scripts: [manifest.background.service_worker] };
manifest.icons = { 48: 'shop.svg', 96: 'shop.svg' };
manifest.browser_specific_settings = {
  gecko: {
    id: 'idealo-wishlist-shops@lazargugleta.github.io',
    strict_min_version: '140.0',
    data_collection_permissions: { required: ['websiteContent', 'browsingActivity'] }
  },
  gecko_android: { strict_min_version: '142.0' }
};
fs.mkdirSync(dest, {recursive:true});
const files = manifest.content_scripts.flatMap(({js, css = []}) => [...js, ...css]);
for (const name of [...files, ...manifest.background.scripts, 'cart.html', 'cart.js', 'shop.svg']) {
  fs.copyFileSync(path.join(src, name), path.join(dest, name));
}
fs.writeFileSync(path.join(dest, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
