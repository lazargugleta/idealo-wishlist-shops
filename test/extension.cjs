// Run with Node and an installed Playwright Chromium. No live shopping traffic.
const { chromium } = require(process.env.PWCORE || 'playwright-core');
const path = require('node:path');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const ext = path.resolve(__dirname, '../extension');
const base = 'https://www.idealo.at';
const href = i => '/preisvergleich/OffersOfProduct/' + (210000000+i) + '_-product.html';
function card(i, type='tile') {
  const name = i===0 ? 'Kopfhörer' : i===3 ? 'Tastatur' : 'Produkt '+i;
  return '<div class="wishlist-item wishlist-item-'+type+'"><div class="wishlist-item-'+type+'-front--wrapper">'+
    '<a class="wishlist-item-'+type+'-front" href="'+href(i)+'">'+
    '<div class="wishlist-item-'+type+'-front-details"><strong>'+name+'</strong><br>€ 26,13</div></a></div></div>';
}
const shopPath = (shop,id) => '/relocator/relocate?offerKey='+shop+'&sid=111&productid='+id+'&type=offer';
const offer = (shop,item,shipping,merchant='',voucher=false) =>
  '<li class="productOffers-listItem"><a class="productOffers-listItemOfferPrice" href="'+shopPath(shop,'PRODUCT_ID')+'">€&nbsp;'+item+' <span>€ 260,00/Liter</span></a>'+
  '<div class="productOffers-listItemOfferShippingDetails"><a>'+shipping+'</a></div>'+
  '<img class="productOffers-listItemOfferShopV2LogoImage" alt="'+shop+' (AT) - Shop aus Wien">'+
  '<div class="productOffers-listItemOfferShopV2MarketPlaceMerchantName">'+merchant+'</div>'+
  (voucher?'<span class="productOffers-listItemOfferInfoTag--voucher">Gutschein</span>':'')+'</li>';
const normal = offer('A.at','26,13','€ 33,12 inkl. Versand').replace('</li>','<span>Gratisversand ab € 52,26</span></li>') +
  offer('B.at','26,29','€ 33,19 inkl. Versand') +
  offer('Marktplatz','30,16','€ 30,16 inkl. Versand','Shop C',true);
const scenarios = [normal,offer('A.at','1.002,00','€ 1.005,99 inkl. Versand').replace('PRODUCT_ID','123'),
  offer('B.at','20,00','zzgl. € 3,99 Versand').replace('/relocator/', 'https://other.invalid/relocator/'),normal];
(async()=>{
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'isw-test-'));
  const launch=()=>chromium.launchPersistentContext(profile,{
    channel:'chromium',headless:true,
    // Browser-initiated navigations from tabs.create can bypass Playwright routing.
    args:['--host-resolver-rules=MAP * ~NOTFOUND','--disable-extensions-except='+ext,'--load-extension='+ext]
  });
  let ctx=await launch();
  try {
    const page=ctx.pages()[0];
    const errors=[], requests=[], departures=[];
    page.setDefaultTimeout(7500);
    page.on('pageerror',err=>errors.push(err.message));
    const css=process.env.WISH_CSS ? fs.readFileSync(process.env.WISH_CSS,'utf8') :
      '.wishlist-item-tile{position:relative;min-height:110px}.wishlist-item-tile--container{display:grid;grid-template-columns:repeat(4,1fr)}';
    const handleRequest=async route=>{
      const u = new URL(route.request().url());
      if (u.origin!==base) return route.abort();
      if (u.pathname==='/relocator/relocate') {
        departures.push(u.href);
        return route.fulfill({contentType:'text/html',body:'<title>Shop offer</title>'});
      }
      if (u.pathname.startsWith('/wishlist/')) {
        const size=u.search ? 69 : 4;
        return route.fulfill({ contentType:'text/html; charset=utf-8',body:
          '<!DOCTYPE html><html lang="de"><style>'+css+'</style><body style="background:#f5f5f5"><main class="wishlist-container"><h1>Testliste</h1><div class="wishlist-item-tile--container">'+
          Array.from({length:size},(_,i)=>i===1 ?
            '<div class="wishlist-item wishlist-item-tile"><div class="wishlist-item-tile-front">Produkt 1<img class="wishlist-image" data-src="https://cdn.idealo.com/folder/Product/210000/0/210000001/s2_product/name.jpg"></div></div>' :
            card(i)).join('')+'</div></main></body></html>'});
      }
      const id=u.pathname.match(/OffersOfProduct\/(\d+)/)?.[1];
      if (!id) return route.abort();
      const i=+id-210000000;
      requests.push(i);
      if (i===4) return route.fulfill({status:429,body:'Paused'});
      return route.fulfill({contentType:'text/html; charset=utf-8',body:'<ul>'+scenarios[i].replaceAll('PRODUCT_ID',id)+'</ul>'});
    };
    await ctx.route('**/*',handleRequest);
    const url=base+'/wishlist/at';
    await page.goto(url);
    const button=page.locator('#isw button'), badges=page.locator('.isw-badge');
    const basis=page.getByLabel('Preisvergleich nach');
    assert.equal(await basis.inputValue(),'item');
    await button.click();
    await page.locator('#isw small').filter({hasText:'4 von 4'}).waitFor();
    assert.match(await badges.first().innerText(),/A.at.*\s+€\s+26,13 zzgl\. Versand/);
    await basis.selectOption('total');
    await page.locator('#isw small').filter({hasText:'3 von 4'}).waitFor();
    assert.deepEqual(requests,[0,1,2,3]);
    const labels=await badges.allTextContents();
    assert.match(labels[0],/Shop C · Marktplatz.*30,16.*Gutschein/);
    assert.match(labels[1],/1\.005,99/);
    assert.equal(await badges.nth(1).locator('a').getAttribute('href'),'/preisvergleich/OffersOfProduct/210000001.html#offerlist-head');
    assert.match(labels[2],/Kein Gesamtpreis/);
    assert.deepEqual(await badges.first().locator('a').allTextContents(),['Alle Angebote','Zum Shop']);
    assert.equal(await badges.first().evaluate(b=>getComputedStyle(b).backgroundColor),'rgb(255, 255, 255)');
    const layout=await badges.evaluateAll(nodes=>[nodes[0],nodes[1]].map(b=>{
      const actions=b.querySelector('.isw-actions');
      return [b.offsetHeight, actions.getBoundingClientRect().top-b.getBoundingClientRect().top];
    }));
    assert.deepEqual(layout[0],layout[1],'Coupon and non-coupon card actions must align');
    await page.setViewportSize({width:375,height:760});
    assert.ok(await page.locator('#isw').evaluate(el=>el.scrollWidth<=el.clientWidth));
    if (process.env.WISH_CSS) {
      assert.ok(await badges.first().evaluate(el=>el.scrollWidth<=el.clientWidth));
    }
    await page.setViewportSize({width:1280,height:720});
    assert.equal(await badges.first().locator('.isw-shop').getAttribute('href'),base+shopPath('Marktplatz',210000000));
    assert.equal(await badges.nth(1).locator('.isw-shop').count(),0);
    await page.locator('#isw input').check();
    const headings=page.locator('.isw-heading');
    assert.equal(await headings.count(),3);
    assert.equal(await headings.first().innerText(),'Shop C · Marktplatz · 2');
    const boxes=await badges.evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().top));
    assert.ok(boxes[3] < boxes[1], 'Cards must move with their group');
    const filter=page.locator('#isw select').last();
    await filter.selectOption('Shop C · Marktplatz');
    assert.equal(await page.locator('.isw-badge:visible').count(),2);
    await filter.selectOption('*');
    await filter.selectOption({label:'Ohne Ergebnis (1)'});
    assert.equal(await page.locator('.isw-badge:visible').count(),1);
    await filter.selectOption('*');
    await basis.selectOption('item');
    assert.equal(await badges.nth(2).locator('.isw-shop').count(),0);
    assert.match(await badges.first().innerText(),/A.at.*\s+€\s*26,13/);
    assert.equal(await headings.count(),2);
    await basis.selectOption('total');
    await page.locator('#isw input').uncheck();
    const picks = page.locator('.isw-select input');
    const cart = page.locator('#isw-cart');
    const open = page.getByRole('button',{name:'Warenkorb berechnen'});
    await picks.nth(0).check();
    await picks.nth(3).check();
    await page.reload();
    await open.waitFor();
    assert.equal(await page.locator('.isw-select input:checked').count(),2);
    assert.ok(await picks.nth(0).isChecked());
    assert.ok(await picks.nth(3).isChecked());
    await open.click();
    assert.match(await cart.locator('.order').innerText(),/Kopfhörer/);
    assert.match(await cart.locator('.order').innerText(),/Tastatur/);
    assert.match(await cart.locator('.total').innerText(),/52,26.*inkl\. Versand/);
    assert.match(await cart.locator('.total').innerText(),/8,06.*gespart/);
    const singleShop=cart.getByLabel('Nur ein Shop');
    assert.ok(!await singleShop.isChecked());
    await singleShop.check();
    assert.match(await cart.locator('.total').innerText(),/Gleicher Preis/);
    await singleShop.uncheck();
    assert.match(await cart.locator('.order').innerText(),/A.at/);
    assert.equal(await cart.locator('.order a:not(.isw-shop)').count(),2);
    const links=cart.locator('.order a.isw-shop');
    const targets=[0,3].map(i=>base+shopPath('A.at',210000000+i));
    assert.deepEqual(await links.evaluateAll(nodes=>nodes.map(a=>a.href)), targets);
    assert.deepEqual(departures,[]);
    const [shopTab]=await Promise.all([ctx.waitForEvent('page'),links.first().click()]);
    await shopTab.waitForLoadState();
    assert.equal(await shopTab.title(),'Shop offer');
    assert.equal(await shopTab.evaluate(()=>window.opener),null);
    assert.deepEqual(departures,[targets[0]]);
    await shopTab.close();
    assert.ok(await cart.isVisible());
    const all=cart.getByRole('button',{name:'Alle öffnen (2) · A.at'});
    assert.equal(await cart.getByRole('button',{name:/^In den Warenkorb/}).count(),0);
    await all.evaluate(button=>button.click());
    assert.deepEqual(departures,[targets[0]],'Ignore clicks synthesized by page scripts');
    const bothReady=ctx.waitForEvent('page',{predicate:()=>ctx.pages().length===3,timeout:6000});
    await Promise.all([bothReady,all.click()]);
    await cart.getByText('2 Tabs geöffnet',{exact:true}).waitFor();
    const tabs=ctx.pages().filter(p=>p!==page);
    assert.equal(tabs.length,2);
    // The local error document retains the original HTTPS navigation in Resource Timing.
    const destination=tab=>tab.evaluate(()=>performance.getEntriesByType('navigation')[0].name);
    assert.deepEqual((await Promise.all(tabs.map(destination))).sort(),targets);
    assert.ok(await cart.isVisible());
    assert.ok(await page.evaluate(()=>document.visibilityState==='visible'));
    await Promise.all(tabs.map(tab=>tab.close()));
    await cart.locator('summary').click();
    await cart.getByLabel('A.at ab',{exact:true}).fill('52,27');
    await cart.locator('.apply').click();
    await cart.locator('details[open]').waitFor({state:'hidden'});
    assert.match(await cart.locator('.total').innerText(),/59,25.*inkl\. Versand/);
    await cart.locator('summary').click();
    await cart.locator('.reset').click();
    await cart.locator('.apply').click();
    await cart.locator('details[open]').waitFor({state:'hidden'});
    await cart.locator('.vouchers input').uncheck();
    assert.match(await cart.locator('.total').innerText(),/52,26.*inkl\. Versand/);
    await page.keyboard.press('Escape');
    await picks.nth(2).check();
    await open.click();
    assert.match(await cart.locator('.bill').innerText(),/Kein vollständiger Preis/);
    await cart.locator('.bill button').click();
    assert.match(await cart.locator('.total').innerText(),/52,26/);
    await page.keyboard.press('Escape');
    await page.reload();
    await open.waitFor();
    assert.ok(!await picks.nth(2).isChecked());
    await page.locator('#isw-dock .quiet').click();
    assert.equal(await page.locator('.isw-select input:checked').count(),0);
    await page.reload();
    await page.locator('#isw small').filter({hasText:'4 von 4'}).waitFor();
    assert.equal(await basis.inputValue(),'item');
    assert.equal(await page.locator('.isw-select input:checked').count(),0);
    assert.equal(requests.length,4);
    // Idealo's new grid has no product link. Switching to rows replaces the whole list.
    await page.evaluate(()=>{
      document.querySelector('.wishlist-item-tile--container').outerHTML =
        '<ul style="display:grid"><li data-entry-id="entry-1"><button aria-expanded="false">'+
        '<img alt="" src="https://cdn.idealo.com/folder/Product/210000/0/210000001/s2_product.jpg">'+
        '<p>Test Duft</p><p>€ 999</p></button></li></ul>';
    });
    const perfume=page.getByLabel('Auswählen · Test Duft');
    await perfume.check();
    assert.equal(await badges.locator('a').first().getAttribute('href'),'/preisvergleich/OffersOfProduct/210000001.html#offerlist-head');
    await page.locator('#isw input').check();
    assert.equal(await page.locator('li[data-entry-id]').evaluate(el=>getComputedStyle(el).order),'1');
    await page.evaluate(()=>{
      document.querySelector('ul.isw-grouped').outerHTML =
        '<ul style="display:flex;flex-direction:column"><li data-entry-id="entry-1">'+
        '<h2><a href="/preisvergleich/OffersOfProduct/210000001.html">Test Duft</a></h2></li></ul>';
    });
    await page.locator('li[data-entry-id] h2').waitFor();
    await perfume.waitFor();
    assert.ok(await perfume.isChecked());
    assert.equal(await page.locator('ul.isw-grouped').evaluate(el=>getComputedStyle(el).display),'flex');
    assert.equal(await badges.count(),1);
    assert.equal(requests.length,4);
    await perfume.uncheck();
    await page.locator('#isw input').uncheck();
    await page.goto(url+'?large');
    await page.locator('#isw small').filter({hasText:'4 von 69'}).waitFor();
    await button.click();
    await page.locator('#isw small').filter({hasText:'HTTP 429'}).waitFor();
    assert.deepEqual(requests,[0,1,2,3,4]);
    await page.evaluate(row=>{
      document.querySelector('.wishlist-item-tile--container').outerHTML =
        '<div class="wishlist-item-list--container">'+row+'</div>';
    },card(1,'list'));
    await page.locator('.wishlist-item-list .isw-badge').waitFor();
    assert.equal(await page.locator('#isw').count(),1);
    assert.match(await badges.first().textContent(),/A.at/);
    await page.evaluate(() => {
      document.querySelector('.wishlist-item-list--container').insertAdjacentHTML('beforeend',
        '<div class="wishlist-item-list"><a href="/preisvergleich/OffersOfProduct/210000005.html">Zur Zeit keine Angebote</a></div>'+
        '<div class="wishlist-item-list"><h3>Manual</h3>€ 34,00 inkl. MwSt.</div>'+
        '<div class="wishlist-item-list"><h3>Direct</h3><a href="/relocator/relocate?type=oc_offer&offerKey=one&sid=123">Zum Produkt</a></div>');
    });
    await page.locator('#isw small').filter({hasText:'1 von 4 mit Shop · 2 Einzelangebote · 1 ohne Angebot'}).waitFor();
    assert.equal(await button.textContent(),'Aktualisieren');
    assert.equal(await badges.filter({hasText:'Einzelangebot'}).count(),2);
    assert.equal(await badges.filter({hasText:'Kein Angebot verfügbar'}).count(),1);
    await picks.nth(1).check();
    await open.click();
    await cart.locator('.manual input').nth(0).fill('Shop A');
    await cart.locator('.manual input').nth(1).fill('34,00');
    await cart.locator('.manual input').nth(2).fill('3,45');
    await cart.locator('.manual input[type=url]').fill('javascript:alert(1)');
    await cart.locator('.manual button').click();
    assert.equal(await links.count(),0);
    await cart.locator('.manual input[type=url]').fill('https://example.org/perfume');
    await cart.locator('.manual button').click();
    assert.equal(await links.first().getAttribute('href'),'https://example.org/perfume');
    assert.match(await cart.locator('.total').innerText(),/37,45/);
    await page.keyboard.press('Escape');
    await picks.nth(0).check();
    await picks.nth(2).check();
    await open.click();
    const second=cart.locator('.manual').locator('div').nth(1);
    await second.locator('input').nth(0).fill('Shop B');
    await second.locator('input').nth(1).fill('45');
    await second.locator('input').nth(2).fill('2');
    await second.locator('button').click();
    await singleShop.check();
    assert.match(await cart.locator('.bill').innerText(),/Kein Shop.*alle ausgewählten Artikel/);
    assert.equal(await cart.locator('.order').count(),0);
    await singleShop.uncheck();
    assert.equal(await cart.locator('.order').count(),3);
    assert.ok(await cart.getByRole('button',{name:'Alle öffnen (0) · A.at'}).isDisabled());
    assert.equal(await cart.locator('.open-all').count(),3);
    await Promise.all([ctx.waitForEvent('page',{timeout:6000}),
      cart.getByRole('button',{name:'Alle öffnen (1) · Shop B'}).click()]);
    await cart.getByText('1 Tab geöffnet',{exact:true}).waitFor();
    const other=ctx.pages().filter(p=>p!==page);
    assert.equal(other.length,1);
    assert.equal(await destination(other[0]),base+'/relocator/relocate?type=oc_offer&offerKey=one&sid=123');
    await other[0].close();
    await page.keyboard.press('Escape');
    await page.goto(url+'/list/electronics');
    await picks.nth(3).check();
    await picks.nth(0).check();
    await picks.nth(3).uncheck();
    const peer=await ctx.newPage();
    await peer.goto(url+'/list/second');
    await peer.locator('.isw-select input').nth(3).check();
    await open.click();
    await cart.locator('summary').click();
    const rate=(p,name)=>p.getByLabel(name,{exact:true});
    const saveRates=async p=>{
      await p.locator('#isw-cart .apply').click();
      await p.locator('#isw-cart details[open]').waitFor({state:'hidden',timeout:4000});
    };
    await rate(page,'A.at Versand').fill('1,99');
    await rate(page,'A.at ab').fill('26,14');
    await rate(page,'B.at Versand').fill('-1');
    await cart.locator('.apply').click();
    assert.match(await cart.locator('[role=alert]').innerText(),/Ungültige Versandkosten/);
    await rate(page,'B.at Versand').fill('15');
    await saveRates(page);
    assert.match(await cart.locator('.total').innerText(),/28,12/);
    // The second tab predates the save. Reopening its basket must see the shared rates.
    await peer.getByRole('button',{name:'Warenkorb berechnen'}).click();
    assert.match(await peer.locator('#isw-cart .total').innerText(),/28,12/);
    await peer.locator('#isw-cart summary').click();
    await rate(peer,'A.at ab').fill('26,13');
    await saveRates(peer);
    assert.match(await peer.locator('#isw-cart .total').innerText(),/26,13/);
    await peer.close();
    await page.goto(url+'/list/empty');
    await picks.first().waitFor();
    assert.equal(await page.locator('.isw-select input:checked').count(),0);
    await ctx.close();
    ctx=await launch();
    await ctx.route('**/*',handleRequest);
    const reopened=ctx.pages()[0];
    reopened.setDefaultTimeout(7500);
    for (const [list,product] of [['electronics','Kopfhörer'],['second','Tastatur']]) {
      await reopened.goto(url+'/list/'+list+'/?sort=price');
      await reopened.getByText('1 ausgewählt',{exact:true}).waitFor();
      assert.ok(await reopened.getByLabel('Auswählen · '+product).isChecked());
      await reopened.getByRole('button',{name:'Warenkorb berechnen'}).click();
      const basket=reopened.locator('#isw-cart');
      assert.match(await basket.locator('.total').innerText(),list==='electronics'?/26,13/:/30,16/);
      await basket.locator('summary').click();
      assert.equal(await rate(reopened,'B.at Versand').inputValue(),'15,00');
      if (list==='electronics') {
        assert.equal(await rate(reopened,'A.at Versand').inputValue(),'1,99');
        assert.equal(await rate(reopened,'A.at ab').inputValue(),'26,13');
        assert.equal(await rate(reopened,'A.at dann').inputValue(),'0,00');
        await basket.getByRole('button',{name:'A.at zurücksetzen'}).click();
        await saveRates(reopened);
      } else {
        assert.equal(await rate(reopened,'A.at Versand').inputValue(),'');
        assert.equal(await rate(reopened,'A.at ab').inputValue(),'52,26');
        assert.equal(await basket.locator('.rules .reset').count(),1);
        await rate(reopened,'A.at Versand').fill('0');
        await rate(reopened,'A.at ab').fill('');
        await saveRates(reopened);
        await reopened.reload();
        await reopened.getByRole('button',{name:'Warenkorb berechnen'}).click();
        assert.match(await basket.locator('.total').innerText(),/26,13/);
        await basket.locator('summary').click();
        assert.equal(await rate(reopened,'A.at Versand').inputValue(),'0,00');
        assert.equal(await rate(reopened,'A.at ab').inputValue(),'');
      }
    }
    assert.deepEqual(requests,[0,1,2,3,4]);
    await testShopCart(ctx,reopened);
    assert.deepEqual(errors,[]);
    console.log('Passed: Chrome MV3, links, shipping, coupons, filters, 69 cards, HTTP 429, row view, selections, saved shop rates across tabs, lists and restart, per-shop reset.');
  } finally {
    await ctx.close();
    fs.rmSync(profile,{recursive:true,force:true,maxRetries:3});
  }
})().catch(err=>{console.error(err);process.exitCode=1});

async function testShopCart(ctx,page) {
  const shop='https://www.parfum-zentrum.de';
  const ids=['220001','220002','220003'];
  const cart=new Set(['99',ids[0]]), additions=[];
  let unavailable=false;
  await ctx.route('**/*',route=>{
    const url=new URL(route.request().url());
    const html=body=>route.fulfill({contentType:'text/html; charset=utf-8',body});
    if (url.origin===base) {
      if (url.pathname.startsWith('/wishlist/')) return html('<ul>'+ids.map(id=>
        '<li data-entry-id="'+id+'"><h2><a href="/preisvergleich/OffersOfProduct/'+id+'.html">Duft '+id+'</a></h2></li>').join('')+'</ul>');
      if (url.pathname==='/relocator/relocate') {
        const id=url.searchParams.get('productid');
        return html('<script>location.replace("'+shop+'/duft_z'+id+'/")</script>');
      }
      const id=url.pathname.match(/OffersOfProduct\/(\d+)/)?.[1];
      if (ids.includes(id)) return html(offer('parfum-zentrum.de','20,00','€ 26,99 inkl. Versand').replace('PRODUCT_ID',id));
    }
    if (url.origin!==shop) return route.abort();
    if (url.pathname==='/warenkorb/') {
      if (url.search) {
        const product=url.searchParams.get('IDproduct');
        additions.push(url.search);
        cart.add(product);
        return route.fulfill({status:302,headers:{location:'/duft_z'+product+'/'}});
      }
      return html('<form id="cart">'+[...cart].map(id=>
        '<div data-cart="row" data-product-id="'+id+'"></div>').join('')+'</form>');
    }
    const id=url.pathname.match(/_z(\d+)/)?.[1];
    if (!ids.includes(id)) return route.abort();
    if (unavailable && id===ids[2]) return html('Ausverkauft');
    return html('<form data-buy-form action="/warenkorb/" method="get"><input name="act" value="add">'+
      '<input name="IDproduct" data-detail-productid value="'+id+'"><button type="submit">Hinzufügen</button></form>');
  });
  await page.goto(base+'/wishlist/list/perfume');
  for (const id of ids) await page.getByLabel('Auswählen · Duft '+id).check();
  await page.getByRole('button',{name:'Warenkorb berechnen'}).click();
  const fill=page.getByRole('button',{name:'In den Warenkorb (3)'});
  await fill.evaluate(b=>b.click());
  assert.equal(ctx.pages().length,1);
  for (let attempt=0;attempt<2;attempt++) {
    const [tab]=await Promise.all([ctx.waitForEvent('page'),fill.click()]);
    await tab.waitForURL(shop+'/warenkorb/',{timeout:8000});
    await page.getByText('3 Artikel im Shop-Warenkorb.',{exact:false}).waitFor();
    assert.equal(ctx.pages().length,2);
    assert.equal(await tab.locator('[data-cart="row"]').count(),4);
    assert.deepEqual(additions,ids.slice(1).map(id=>'?act=add&redir=1&IDproduct='+id+'&No=1'));
    await tab.close();
  }
  unavailable=true;
  cart.clear();
  await fill.click();
  await page.getByText('Warenkorb unvollständig.',{exact:false}).waitFor();
  assert.equal(additions.length,2,'Check every product before adding any');
}
