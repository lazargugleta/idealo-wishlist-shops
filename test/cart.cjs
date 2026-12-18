// Grant only mocked origins in this isolated copy. External DNS is disabled.
const {chromium}=require(process.env.PWCORE || 'playwright-core');
const path=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const ext=fs.mkdtempSync(path.join(os.tmpdir(),'shops-cart-'));
fs.cpSync(path.resolve(__dirname,'../extension'),ext,{recursive:true});
const manifest=path.join(ext,'manifest.json');
const config=JSON.parse(fs.readFileSync(manifest,'utf8'));
const origins=['store.test','notino.de','notino.at'].flatMap(host=>['https://'+host+'/*','https://www.'+host+'/*']);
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
      if(u.origin==='https://www.notino.de') return html('<script>location.replace("https://www.notino.at/offer/0")</script>');
      if(u.origin!==seller && u.origin!=='https://www.notino.at') return route.abort();
      if(u.pathname==='/warenkorb') {
        additions.push('native');
        return html('<table><tr><td>French Avenue Marmara 100 ml</td><td><input name="quantity" value="1"></td></tr></table>');
      }
      if(u.pathname==='/french-avenue-marmara-100-ml') return html('<main><h1>'+names[0]+'</h1>'+
        '<form method="post" action="/warenkorb"><button>1 Stück In den Warenkorb</button></form></main>');
      if(u.pathname==='/link') return html('<h1>'+names[0]+'</h1><a href="/warenkorb.aspx"></a>'+
        '<a href="#" class="button-add-to-cart" onclick="document.querySelector(\'header\').hidden=false">in den Warenkorb</a>'+
        '<header class="cart-popup-header" hidden>Artikel hinzugefügt Ihr Warenkorb enthält nun 1 Artikel</header>');
      if(u.pathname==='/item-100-ml') return html('<h1>French Avenue Marmara</h1><a href="/cart"></a>'+
        '<div>'+(u.searchParams.get('size')||100)+' ml<div><button onclick="document.querySelector(\'a\').innerText=1">In den Warenkorb</button></div></div>');
      if(u.pathname==='/variant') return html('<h1>'+names[0]+'</h1><script type="application/json" src="/cdn/shop/test"></script>'+
        '<button>Add to cart</button><form action="/cart/add"><input name="id" type="hidden" value="4711">'+
        '<input type="radio" name="option1" checked value="'+(u.searchParams.get('size')||100)+' ml"><button>Add to cart</button></form>');
      if(u.pathname==='/cart.js') return route.fulfill({json:{items:[...variants].map(variant_id=>({variant_id,quantity:1}))}});
      if(u.pathname==='/cart/add.js') {
        const {items}=route.request().postDataJSON();
        assert.deepEqual(items,[{id:'4712',quantity:1}]);
        variants.add(items[0].id);
        additions.push('variant');
        return route.fulfill({json:{items}});
      }
      if(['/cart','/cart/','/warenkorb.aspx'].includes(u.pathname)) return html('<h1>Warenkorb</h1>');
      if(u.pathname==='/record') {additions.push(u.search);return html('');}
      const i=Number(u.pathname.slice(-1));
      if(mode==='quantity') return html('<h1>'+names[0]+'</h1><a href="/cart/">Warenkorb</a>'+
        '<input type="number" name="No" title="Anzahl der Stücke" value="'+(u.searchParams.get('qty')||1)+'">'+
        '<button onclick="fetch(\'/record?quantity\');document.querySelector(\'output\').innerText=\'In den Warenkorb gelegt\'">In den Warenkorb</button><output role="status"></output>');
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
    mode='quantity';
    const single=async (shop,url,cart)=>{
      const tab=await ctx.newPage();
      await tab.goto(new URL('/cart.html',guide.url()).href);
      await tab.evaluate(plan=>transfer(plan),{shop,items:[{name:names[0],url,price:'€ 20'}]});
      if(!cart && shop==='amazon.de') return assert.equal(await tab.locator('button').isVisible(),false);
      await tab.bringToFront();
      await tab.locator('button').click();
      await tab.getByText(/1 von 1 erledigt|Nicht bestätigt|Bitte Angebote/).waitFor({timeout:24000});
      const status=await tab.locator('#status').innerText();
      if(cart) {
        assert.equal(status,'1 von 1 erledigt',url+' '+status);
        await tab.waitForFunction(async url=>(await chrome.tabs.query({active:true,currentWindow:true}))[0]?.url===url,cart);
      } else {
        assert.match(status,/Nicht bestätigt/);
        assert.equal(await tab.locator('input:checked').count(),0);
      }
      await tab.close();
    };
    await single('amazon.de',seller+'/offer/0');
    await single('store.test',seller+'/offer/0?qty=2');
    await single('store.test',seller+'/variant?variant=4711&size=50');
    await single('store.test',seller+'/variant?variant=4711',seller+'/cart');
    await single('store.test',seller+'/link',seller+'/warenkorb.aspx');
    await single('store.test',seller+'/item-100-ml?size=50');
    await single('store.test',seller+'/item-100-ml',seller+'/cart');
    await single('store.test',seller+'/french-avenue-marmara-100-ml',seller+'/warenkorb');
    await single('notino.de','https://www.notino.de/offer/0','https://www.notino.at/cart/');
    // Even an already permitted shop must not be used by a different seller.
    await single('notino.de',seller+'/offer/0');
    assert.deepEqual(additions,['?0','?1','variant','native','?quantity']);
    console.log('Passed: cart controls, country redirect, native navigation, variants and no checkout.');
  }finally{await ctx.close()}
})().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>fs.rmSync(ext,{recursive:true,force:true,maxRetries:3}));
