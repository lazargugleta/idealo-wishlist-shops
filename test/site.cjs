'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PWCORE || 'playwright-core');

(async () => {
  const browser = await chromium.launch({channel:'chromium', headless:true});
  try {
    const page = await browser.newPage({reducedMotion:'reduce'});
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('requestfailed', r => errors.push(r.url()));
    await page.goto(process.env.SITE_URL || pathToFileURL(path.resolve('dist/site/index.html')).href);
    await page.evaluate(() => document.fonts.ready);
    const table = page.getByRole('table', {name:'Supported wishlist sites by country'});
    const domains = table.getByRole('link');
    const logos = table.getByRole('img');
    assert.deepEqual(await logos.evaluateAll(images => images.map(img => img.alt)), ['idealo','Geizhals','Amazon']);
    await logos.evaluateAll(images => Promise.all(images.map(img => img.decode())));
    for (const [country, code] of [['Austria','at'],['Germany','de']]) {
      const links = table.getByRole('row', {name:new RegExp(country,'i')}).getByRole('link');
      assert.deepEqual(await links.allTextContents(), ['idealo.'+code, 'Geizhals.'+code, 'Amazon.de']);
      assert.deepEqual(await links.evaluateAll(items => items.map(link => link.href)), [
        'https://www.idealo.'+code+'/wishlist/'+code, 'https://geizhals.'+code+'/wishlists',
        'https://www.amazon.de/hz/wishlist/ls'
      ]);
    }
    const sites = new Set(await domains.allTextContents());
    for (const width of [320,390,411,768,951,1024,1440]) {
      await page.setViewportSize({width,height:850});
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Overflow at ' + width);
      assert.ok(await domains.evaluateAll(nodes => nodes.every(node => {
        const box = node.getBoundingClientRect();
        return box.width && box.height && box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight;
      })), 'Supported domains outside the first screen at ' + width);
      const saved = await page.locator('.saved').boundingBox();
      const total = await page.locator('.total div').boundingBox();
      assert.ok(saved.x + saved.width < total.x, 'Overlapping totals at ' + width);
    }

    const items = page.getByRole('checkbox');
    const totals = ['0.00','135.95','64.80','200.75','255.95','378.00','320.75','442.80'];
    for (const [mask, total] of totals.entries()) {
      for (let i=0; i<3; i++) await items.nth(i).setChecked(Boolean(mask & (1 << i)));
      assert.equal(await page.textContent('#total'), '€' + total);
      assert.equal(await page.textContent('#saving'), (mask & 5) === 5 ? '€13.90' : '€0.00');
    }

    const stores = [
      ['Open Firefox Add-ons', 'https://addons.mozilla.org/en-US/firefox/addon/merkzettel-shopvergleich/'],
      ['Open Edge Add-ons', 'https://microsoftedge.microsoft.com/addons/detail/merkzettel-%C2%B7-shopvergleic/fhgpkejjgofgaiamcakakfhdoihmgbkh']
    ];
    const chromeZip = await page.locator('#chrome-zip').getAttribute('href');
    for (const [userAgent,label,url] of [
      ['Mozilla/5.0 Gecko/20100101 Firefox/140.0', 'Get for Firefox', stores[0][1]],
      ['Mozilla/5.0 Chrome/140.0 Safari/537.36 Edg/140.0', 'Get for Edge', stores[1][1]],
      ['Mozilla/5.0 Chrome/140.0 Safari/537.36', 'Get Chrome ZIP', chromeZip],
      ['Mozilla/5.0 (Android) Chrome/140.0 Mobile Safari/537.36', 'Get extension', '#extensions'],
      ['Mozilla/5.0 Version/18.0 Safari/605.1.15', 'Get extension', '#extensions']
    ]) {
      const tab = await browser.newPage({userAgent, reducedMotion:'reduce'});
      tab.setDefaultTimeout(5000);
      await tab.goto(page.url());
      const install = tab.locator('.actions .primary');
      assert.equal(await install.innerText(), label);
      assert.equal(await install.getAttribute('href'), url);
      if (url === '#extensions') {
        await install.click();
        assert.equal(new URL(tab.url()).hash, '#extensions');
      } else if (url === chromeZip) {
        await tab.route(url, route => route.fulfill({headers:{'Content-Disposition':'attachment; filename=Chrome.zip'}, body:'ZIP'}));
        const [download] = await Promise.all([tab.waitForEvent('download'), install.click()]);
        assert.equal(download.url(), url);
      } else {
        await tab.context().route(url, route => route.fulfill({body:'Store listing'}));
        const [store] = await Promise.all([tab.waitForEvent('popup'), install.click()]);
        assert.equal(store.url(), url);
        assert.equal(await store.evaluate(() => window.opener), null);
      }
      await tab.context().close();
    }
    for (const [,url] of stores) await page.context().route(url, route => route.fulfill({body:'Store listing'}));
    for (const width of [390,1280]) {
      await page.setViewportSize({width,height:850});
      const dialog = page.getByRole('dialog');
      for (const [label,url] of stores) {
        const link = page.getByRole('link', {name:new RegExp(label)});
        assert.equal(await link.getAttribute('href'), url);
        assert.equal(await link.getAttribute('target'), '_blank');
        const [store] = await Promise.all([page.waitForEvent('popup'), link.click()]);
        assert.equal(store.url(), url);
        await store.close();
        assert.ok(!await dialog.isVisible());
      }
      for (const name of ['chrome','firefox','edge']) {
        await page.getByRole('button', {name:new RegExp('ZIP install guide for ' + name, 'i')}).click();
        assert.ok(await dialog.isVisible());
        const {version} = require('../extension/manifest.json');
        const url = new URL(await dialog.locator('#zip').getAttribute('href'));
        assert.equal(url.host, 'github.com');
        const build = name === 'firefox' ? 'Firefox' : 'Chrome';
        assert.equal(url.pathname, '/lazargugleta/idealo-wishlist-shops/releases/download/v'+version+'/Idealo-Wishlist-Shops-'+build+'-'+version+'.zip');
        assert.match(await dialog.innerText(), new RegExp(name, 'i'));
        const instructions = await dialog.innerText();
        if (name === 'chrome') assert.equal(await page.locator('#chrome-zip').getAttribute('href'), url.href);
        assert.ok(instructions.includes(name === 'firefox' ? 'Load Temporary Add-on' : name + '://extensions'));
        assert.ok((await dialog.locator('.version').getAttribute('href')).endsWith('/v'+version));
        for (const site of sites) assert.ok(instructions.includes(site));
        await page.keyboard.press('Escape');
        assert.ok(!await dialog.isVisible());
      }
    }

    const guide = await page.locator('#guide').innerText();
    for (const site of sites) assert.ok(guide.includes(site));
    for (const step of await page.locator('.step').all()) {
      await step.click();
      assert.equal(await step.getAttribute('aria-pressed'), 'true');
      const img = page.locator('.screen img');
      assert.equal(await img.getAttribute('src'), await step.getAttribute('data-image') + '.png');
      await img.evaluate(el => el.decode());
    }
    for (const summary of await page.locator('summary').all()) await summary.click();
    assert.equal(await page.locator('details[open]').count(), 6);
    assert.match(await page.locator('details').filter({hasText:'Zum Warenkorb'}).innerText(), /In den Warenkorb/);
    assert.deepEqual(errors, []);
    console.log('Passed website layouts, eight baskets, browser guides, screenshots and FAQ.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
