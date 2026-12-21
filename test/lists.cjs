'use strict';
const {chromium} = require(process.env.PWCORE || 'playwright-core');
const path = require('node:path');
const assert = require('node:assert/strict');
const ext = path.resolve(__dirname, '../extension');
const idealo = '<main><div class="wishlist-item-tile" style="position:relative"><a href="/preisvergleich/OffersOfProduct/123456_-shoe.html"><img alt="Schuhe"></a></div></main>';
const offer = '<li class="productOffers-listItem"><img class="productOffers-listItemOfferShopV2LogoImage" alt="Schuhshop (DE) - Shop aus Köln">' +
  '<a class="productOffers-listItemOfferPrice" href="/relocator/relocate?offerKey=x&sid=7&type=offer&productid=123456">1.234,56 € <span>1,00 €/Stück</span></a>' +
  '<div class="productOffers-listItemOfferShippingDetails">1.239,46 € inkl. Versand</div></li>';
const ghItem = (id, shop='', price='') => '<li><div class="product ' + (shop ? 'is-combo' : '') + '">' +
  '<div class="productname"><a href="/produkt-a'+id+'.html">Produkt '+id+'</a></div>' +
  (shop ? '<div class="merchant-wrapper"><a>'+shop+'</a><span class="shipping">zzgl. € 4,90 Versand</span></div>' +
  '<div class="offer-button-wrapper"><a href="/redir/'+shop+id+'">€ '+price+'</a></div>'
  : '<div class="product-price"><span class="bestprice">ab € 12,00</span></div>') + '</div></li>';
const gh = '<div id="svelte-wishlist"><ul class="wishlist-list">'+ghItem(12)+ghItem(13)+'</ul></div>';
const amazonItem = (i, shipping) => '<li data-itemid="'+i+'"><a id="itemName_'+i+'" href="/produkt/dp/B00000000'+i+'?ref=hidden">Buch '+i+'</a>' +
  '<span class="a-price"><span class="a-offscreen">'+(i === 2 ? '€20.00' : '20,00 €')+'</span></span><span id="itemMerchant_'+i+'">Verkauf durch Bücher</span>' +
  '<span id="itemShipping_'+i+'">'+shipping+'</span></li>';
const amazon = '<ul id="g-items">'+amazonItem(1,'3,00 €')+amazonItem(2,'GRATIS Lieferung ab 39 €')+
  '<li data-itemid="3"><a id="itemName_3" href="https://invalid.example/dp/B000000003">Other site</a></li></ul>';

(async () => {
  const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,
    args:['--host-resolver-rules=MAP * ~NOTFOUND','--disable-extensions-except='+ext,'--load-extension='+ext]});
  try {
    const errors=[], requests=[];
    const page=ctx.pages()[0];
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => errors.push(e.message));
    await ctx.route('**/*', route => {
      const url = new URL(route.request().url());
      if (!route.request().isNavigationRequest()) requests.push(url.href);
      const html = url.pathname.includes('OffersOfProduct') ? '<ul>'+offer+'</ul>' :
        url.hostname.includes('amazon') ? amazon : url.hostname.includes('geizhals') ? gh : idealo;
      return route.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><body>'+html+'</body>'});
    });
    const check = page.locator('.isw-select input');
    const order = page.locator('#isw-dock button').first();
    const total = page.locator('#isw-cart .total strong');
    await page.goto('https://www.idealo.de/wishlist/de/1');
    await page.locator('#isw button').click();
    await page.locator('.isw-shop').waitFor();
    assert.match(await page.innerText('.isw-badge'), /Schuhshop/);
    assert.match(await page.innerText('.isw-badge'), /1\.234,56\s+€ zzgl\. Versand/);
    await check.check();
    await order.click();
    assert.match(await total.innerText(),/1\.239,46/);
    assert.match(await page.innerText('#isw-cart header'),/Deutschland/);
    await page.goto('https://www.idealo.at/wishlist/de/1');
    await check.waitFor();
    assert.equal(await check.isChecked(),false);
    assert.equal(await page.locator('.isw-shop').count(),0);
    for (const host of ['geizhals.at','geizhals.de']) {
      await page.goto('https://'+host+'/wishlists/123');
      await page.locator('.isw-panel > summary').click();
      assert.equal(await check.count(),2);
      assert.ok(!await check.first().isChecked());
      await check.first().check();
      await check.last().check();
      await page.locator('#svelte-wishlist').evaluate((root,rows)=>{
        const d=document.createElement('dialog');
        d.innerHTML='<button aria-label="Dialog schließen">×</button><div class="dialog__content"><ul class="wishlist-list">'+rows+'</ul></div>';
        d.querySelector('button').onclick=()=>d.remove();
        root.append(d);
        d.showModal();
      },ghItem(12,'A','12,00')+ghItem(13,'B','12,00')+ghItem(12,'B','19,00'));
      await page.locator('.isw-return').click();
      await page.locator('#svelte-wishlist dialog').waitFor({state:'detached'});
      await page.locator('#isw label input').check();
      assert.equal(await page.locator('.isw-heading').count(),2);
      await order.click();
      assert.match(await total.innerText(),/33,80/);
      const singleShop = page.getByLabel('Nur ein Shop');
      await singleShop.check();
      assert.match(await total.innerText(),/35,90/);
      assert.match(await page.innerText('#isw-cart .total'),/Mit 2 Shops .*33,80/);
      assert.match(await page.innerText('#isw-cart .total b'),/2,10.*mehr/);
      assert.equal(await page.locator('#isw-cart .order').count(),1);
      assert.equal(await page.locator('.purchase .isw-shop').first().getAttribute('href'),'https://'+host+'/redir/B13');
      assert.equal(await page.locator('.purchase .isw-shop').last().getAttribute('href'),'https://'+host+'/redir/B12');
      await page.locator('#isw-cart summary').click();
      const threshold = page.getByLabel('B ab',{exact:true});
      await threshold.fill('31');
      await singleShop.uncheck();
      assert.equal(await page.locator('#isw-cart .order').count(),2);
      assert.equal(await threshold.inputValue(),'31');
      await singleShop.check();
      await page.locator('#isw-cart .apply').click();
      await page.locator('#isw-cart details[open]').waitFor({state:'hidden'});
      assert.match(await total.innerText(),/31,00/);
      assert.match(await page.innerText('#isw-cart .total b'),/Gleicher Preis/);
      await page.keyboard.press('Escape');
    }
    await page.goto('https://www.amazon.de/hz/wishlist/ls/LISTONE');
    await page.locator('.isw-panel > summary').click();
    assert.equal(await check.count(),2);
    await check.first().check();
    await check.last().check();
    await order.click();
    await page.getByText('Kein vollständiger Preis für die Auswahl').waitFor();
    await page.keyboard.press('Escape');
    const last=page.locator('.isw-product').last();
    await last.locator('summary').click();
    assert.equal(await last.getByLabel('Artikelpreis').inputValue(),'20,00');
    await last.getByLabel('Versand').fill('3');
    await last.getByLabel('Angebotslink').fill('http://invalid.example');
    await last.getByText('Hinzufügen').click();
    assert.match(await last.locator('[role=alert]').innerText(),/HTTPS/);
    await last.getByLabel('Angebotslink').fill('');
    await last.getByText('Hinzufügen').click();
    await order.click();
    assert.match(await total.innerText(),/43,00/);
    assert.equal(await page.locator('.purchase .isw-shop').first().getAttribute('href'),'https://www.amazon.de/dp/B000000001');
    await page.reload();
    await page.locator('.isw-panel > summary').click();
    assert.ok(await check.last().isChecked());
    assert.equal(await page.locator('.isw-product .isw-shop').count(),1);
    await page.goto('https://www.amazon.de/dp/B000000001');
    assert.equal(await page.locator('#isw-dock').count(),0);
    assert.deepEqual(requests,['https://www.idealo.de/preisvergleich/OffersOfProduct/123456_-shoe.html']);
    assert.deepEqual(errors,[]);
    console.log('Passed idealo.de prices, site isolation, Geizhals AT/DE dialog, Amazon offers, links and network limits.');
  } finally { await ctx.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
