// An isolated copy grants only the two mock store origins, so CI needs no permission dialog.
const {chromium}=require(process.env.PWCORE || 'playwright-core');
const path=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const ext=fs.mkdtempSync(path.join(os.tmpdir(),'shops-cart-'));
fs.cpSync(path.resolve(__dirname,'../extension'),ext,{recursive:true});
const manifest=path.join(ext,'manifest.json');
const config=JSON.parse(fs.readFileSync(manifest,'utf8'));
const origins=['https://store.test/*','https://www.store.test/*'];
assert.deepEqual(config.optional_host_permissions,['https://*/*']);
assert.equal(config.host_permissions,undefined);
config.host_permissions=origins;
fs.writeFileSync(manifest,JSON.stringify(config));
(async()=>{
  const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,
    args:['--host-resolver-rules=MAP * ~NOTFOUND','--disable-extensions-except='+ext,'--load-extension='+ext]});
  try {
    ctx.setDefaultTimeout(12000);
    const page=ctx.pages()[0], home='https://www.idealo.at', seller='https://www.store.test';
    const names=['French Avenue Marmara Eau de Parfum 100ml','Sony Wireless Headphones','Red Winter Jacket','Travel Mug'];
    const additions=[], variants=new Set(['4711']);
    let mode='default';
    await ctx.route('https://**/*',route=>{
      const u=new URL(route.request().url());
      const html=body=>route.fulfill({contentType:'text/html; charset=utf-8',body});
      if(u.origin===home) {
        if(u.pathname.startsWith('/wishlist/')) return html('<ul>'+names.map((name,i)=>
          '<li data-entry-id="'+i+'"><h2><a href="/preisvergleich/OffersOfProduct/12345'+i+'.html">'+name+'</a></h2></li>').join('')+'</ul>');
        if(u.pathname==='/relocator/relocate') return html('<script>location.replace("'+seller+'/offer/'+u.searchParams.get('productid')+'")</script>');
        const id=u.pathname.match(/OffersOfProduct\/(\d+)/)?.[1];
        if(id) return html('<li class="productOffers-listItem"><a class="productOffers-listItemOfferPrice" href="/relocator/relocate?type=offer&offerKey=key&sid=1&productid='+id+'">€ 20,00</a>'+
          '<div class="productOffers-listItemOfferShippingDetails">€ 26,99 inkl. Versand</div>'+
          '<img class="productOffers-listItemOfferShopV2LogoImage" alt="store.test"></li>');
      }
      if(u.origin!==seller) return route.abort();
      if(u.pathname==='/cart.js') return route.fulfill({json:{items:[...variants].map(variant_id=>({variant_id,quantity:1}))}});
      if(u.pathname==='/cart/add.js') {
        const {items}=route.request().postDataJSON();
        assert.deepEqual(items,[{id:'4712',quantity:1}]);
        variants.add(items[0].id);
        additions.push('variant');
        return route.fulfill({json:{items}});
      }
      if(u.pathname==='/cart'||u.pathname==='/cart/') return html('<h1>Warenkorb</h1>');
      if(u.pathname==='/record') {additions.push(u.search);return html('');}
      const i=Number(u.pathname.slice(-1));
      if(mode==='variants') return html('<main><h1>'+names[i]+'</h1><script type="application/json" src="/cdn/shop/test"></script>'+
        '<form action="/cart/add"><input name="id" type="hidden" value="'+(4711+i)+'"><button>Add to cart</button></form></main>');
      if(mode==='ambiguous') return html('<h1>French Avenue Marmara 100 ml</h1><button onclick="fetch(\'/record?wrong\')">In den Warenkorb</button><button>In den Warenkorb</button>');
      if(mode==='wrong') return html('<h1>French Avenue Marmara 50 ml</h1><button onclick="fetch(\'/record?wrong\')">In den Warenkorb</button>');
      return html('<a href="/cart/" aria-label="Warenkorb">Warenkorb</a><main><h1>'+names[i].split(' Eau')[0]+'</h1>'+
        (i===0?'<span id="q">Menge</span><div role="combobox" aria-labelledby="q">1</div><select aria-labelledby="q"><option>1</option></select>':'')+
        (i===2?'<select><option>Größe wählen</option></select>':'')+
        '<button type="button" '+(i===0?'aria-label="In den Warenkorb - French Avenue Marmara 100 ml"':'')+
        ' onclick="fetch(\'/record?'+i+'\');document.querySelector(\'output\').innerText=\'In den Warenkorb gelegt\'">In den Warenkorb</button>'+
        '<output role="status"></output><button onclick="fetch(\'/record?checkout\')">Jetzt kaufen</button></main>');
    });
    await page.goto(home+'/wishlist/list/generic');
    for (const name of names) await page.getByLabel('Auswählen · '+name).check();
    await page.getByRole('button',{name:'Warenkorb berechnen'}).click();
    const button=page.getByRole('button',{name:'Zum Warenkorb (4)'});
    await button.evaluate(b=>b.click());
    assert.equal(ctx.pages().length,1);
    const [guide]=await Promise.all([ctx.waitForEvent('page'),button.click()]);
    await guide.getByText('store.test',{exact:true}).waitFor();
    assert.equal(await guide.locator('li').count(),4);
    await guide.getByLabel('Travel Mug bereits im Warenkorb').check();
    await guide.getByRole('button',{name:'In den Warenkorb (3)'}).click();
    await guide.getByText(/Nicht bestätigt/).waitFor();
    assert.deepEqual(additions,['?0','?1']);
    assert.equal(await guide.locator('input:checked').count(),3);
    assert.equal(await guide.locator('#cart').getAttribute('href'),seller+'/cart/');
    assert.equal(await guide.locator('button').isVisible(),false);
    assert.equal(ctx.pages().length,3);
    const openPlan=async()=>{
      await page.bringToFront();
      const [tab]=await Promise.all([ctx.waitForEvent('page'),button.click()]);
      await tab.getByText('store.test',{exact:true}).waitFor();
      return tab;
    };
    mode='variants';
    const second=await openPlan();
    await second.getByLabel('Travel Mug bereits im Warenkorb').check();
    await second.getByLabel('Red Winter Jacket bereits im Warenkorb').check();
    const [basket]=await Promise.all([ctx.waitForEvent('page'),second.getByRole('button',{name:'In den Warenkorb (2)'}).click()]);
    await basket.waitForURL(seller+'/cart');
    assert.equal(await second.locator('input:checked').count(),4);
    assert.deepEqual(additions,['?0','?1','variant']);
    for (mode of ['wrong','ambiguous']) {
      const review=await openPlan();
      await review.getByRole('button',{name:'In den Warenkorb (4)'}).click();
      await review.getByText(/Nicht bestätigt/).waitFor();
      assert.deepEqual(additions,['?0','?1','variant']);
    }
    console.log('Passed: multi-category transfer, existing items, variant safety and no checkout.');
  }finally{await ctx.close()}
})().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>fs.rmSync(ext,{recursive:true,force:true,maxRetries:3}));
