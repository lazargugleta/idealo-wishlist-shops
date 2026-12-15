'use strict';
const fs = require('node:fs');
const out = 'dist/site';
fs.mkdirSync(out, {recursive:true});
fs.cpSync('site', out, {recursive:true});
for (const name of ['wishlist', 'basket', 'shipping']) {
  fs.copyFileSync('docs/' + name + '.png', out + '/' + name + '.png');
}
fs.copyFileSync('extension/basket.js', out + '/basket.js');
