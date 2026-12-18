'use strict';

const api = globalThis.browser ?? chrome;

// Runs in the isolated world of the shop tab. Never submit a general form or
// select a variant. An uncertain result requires a manual check, never a retry.
async function addAtShop(origin, name) {
  if (location.origin !== origin) return;
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible';
  const clean = s => (s || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'')
    .replace(/(\d)([a-z])/g,'$1 $2').replace(/[^a-z0-9]+/g,' ').trim();
  const buttons = [...document.querySelectorAll('button,input[type="submit"],a.button-add-to-cart,a[data-checkout="add_to_cart"],a[role="button"]')].filter(el => {
    if (!visible(el) || el.matches(':disabled,[aria-disabled="true"]') ||
        el.closest('aside,footer,nav,[role="dialog"],[inert],[aria-hidden="true"]')) return false;
    if (el.tagName === 'A') {
      const href = el.getAttribute('href');
      if (href && href !== '#' && href !== 'javascript:Cart.Insert()') return false;
    }
    const labels = [el.innerText,el.value,el.title,el.getAttribute('aria-label')].filter(Boolean);
    return labels.some(label => /^(?:1 stück )?(?:in den warenkorb(?: legen)?|zum warenkorb hinzufügen|add to (?:cart|bag|basket))(?: [-–] .+)?$/i.test(label.trim().replace(/\s+/g,' '))) &&
      !/kaufen|bestellen|bezahlen|buy now|checkout|subscribe|abonnieren|\b(?:[2-9]|\d{2,})\s*stück/i.test(labels.join(' '));
  });
  const cartLink = () => [...document.links].find(a => a.origin === location.origin && !a.search &&
    !a.username && !a.password && /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:cart|warenkorb|basket|shopping-cart|shopping-bag|einkaufstasche|warenkorb\.aspx|bestellen\/warenkorb\.php)\/?$/i.test(a.pathname));
  const cart = cartLink()?.pathname;
  const manual = {cart};
  if (!buttons.length || /\/(?:checkout|kasse|payment|order|login|account)(?:\/|$)/i.test(location.pathname)) return manual;
  const variant = new URL(location.href).searchParams.get('variant');
  const shopify = !!document.querySelector('script[src*="cdn.shopify.com"],script[src*="/cdn/shop/"]');
  // Only an explicit matching Shopify variant can disambiguate multiple buttons.
  const matched = shopify && variant ? buttons.filter(b => b.form?.elements.namedItem('id')?.value === variant &&
    /\/cart\/add\/?$/.test(new URL(b.form.action).pathname)) : buttons;
  if (matched.length !== 1) return manual;
  const button = matched[0];
  const form = button.form;
  const action = button.formAction && button.hasAttribute('formaction') ? button.formAction : form?.action;
  if (action && (new URL(action).origin !== location.origin ||
      /checkout|payment|kasse|bestellen|subscribe|buy-now/i.test(action))) return manual;
  const area = button.closest('[itemtype$="/Product"],[data-product-detail],main') || document.body;
  const title = area.querySelector('h1');
  if (!title || button.closest('article,li,[data-product-card],.product-card')?.contains(title) === false) return manual;
  const label = button.getAttribute('aria-label') || '';
  const route = shopify && form && action && new URL(action).pathname.match(/^(\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?)cart\/add\/?$/i);
  const linkedVariant = route && variant && form.elements.namedItem('id')?.value === variant;
  const options = linkedVariant ? [...form.elements].filter(el => /^option\d+$/.test(el.name) &&
    (el.checked || el.tagName === 'SELECT')).map(el => el.value) : [];
  const words = clean(title.innerText + ' ' + label + ' ' + document.title).split(' ');
  const generic = /^(eau|de|du|la|parfum|perfume|toilette|edp|edt|spray|extrait|extrakt|fur|mit|for|ml|cl|l|mg|g|kg|gb|tb|cm|mm)$/;
  const expected = [...new Set(clean(name).split(' ').filter(x => x && !generic.test(x) && !/^\d+$/.test(x)))];
  const size = s => clean(s).match(/\b\d+\s+(?:ml|cl|l|mg|g|kg|gb|tb|cm|mm)\b/g) || [];
  let details = [title.innerText,label,document.title,...options].join(' ');
  // A size outside the heading must be a single label beside the button
  // and agree with the product URL. Ignore price-per-unit text.
  if (!size(details).length && size(name).length === 1) {
    const sizes = size(location.pathname);
    if (sizes.length === 1) {
      let box = button.parentElement;
      for (let i=0;i<3 && box;i++,box=box.parentElement) {
        const labels = box.innerText.split('\n').map(clean).filter(line => size(line)[0] === line);
        if (!labels.length) continue;
        if (labels.length === 1 && labels[0] === sizes[0]) details += ' ' + labels[0];
        break;
      }
    }
  }
  const selectedSizes = size(options.join(' '));
  if (selectedSizes.length && size(name).some(s => !selectedSizes.includes(s))) return manual;
  const concentration = text => clean(text).replace('eau de toilette','edt').replace('eau de parfum','edp').match(/\b(edp|edt)\b/)?.[0];
  if (concentration(name) && concentration(details) && concentration(name) !== concentration(details)) return manual;
  if (expected.length < 2 || !expected.every(x => words.includes(x)) ||
      size(name).some(s => !size(details).includes(s))) return manual;
  const numbers = clean(name).replace(/\b\d+\s+(?:ml|cl|l|mg|g|kg|gb|tb|cm|mm)\b/g,'').match(/\b\d+\b/g) || [];
  if (numbers.some(n => !words.includes(n))) return manual;
  const fields = 'select,input[type="radio"],input[type="number"],input[name="quantity"],[role="radiogroup"],[role="listbox"],[role="combobox"]';
  const controls = linkedVariant ? [...form.elements].filter(el => el.matches(fields)) : area.querySelectorAll(fields);
  for (const field of controls) {
    if (!visible(field) && !(form && field.form === form)) continue;
    if (linkedVariant && /^option\d+$/.test(field.name) && (field.type === 'radio' || field.tagName === 'SELECT')) continue;
    const labels = (field.getAttribute('aria-labelledby') || '').split(/\s+/).map(id => id && document.getElementById(id)?.textContent);
    const quantity = /menge|quantity|\bqty\b|anzahl der stücke/i.test([field.name,field.title,field.getAttribute('aria-label'),...labels].join(' ')) ||
      (field.type === 'number' && field.name === 'No' && field.hasAttribute('data-product-buycount-target'));
    if (!quantity || String(field.value || field.innerText).trim() !== '1') return manual;
  }

  // Shopify's variant-specific Ajax cart can verify both existing and new lines.
  if (route) {
    const id = form.elements.namedItem('id')?.value;
    if (!/^\d+$/.test(id) || (variant && id !== variant) || form.querySelector('[name="selling_plan"],[name^="properties["]')) return manual;
    const root = route[1] + 'cart';
    const options = {mode:'same-origin', cache:'no-store', redirect:'error'};
    const present = async () => {
      const response = await fetch(root + '.js', {...options,signal:AbortSignal.timeout(8000)});
      if (!response.ok) throw Error();
      const data = await response.json();
      return data.items.some(row => String(row.variant_id) === id && row.quantity > 0);
    };
    if (await present()) return {cart:root,ok:true,existing:true};
    const response = await fetch(root + '/add.js', {...options,method:'POST',signal:AbortSignal.timeout(8000),
      headers:{'Content-Type':'application/json'},body:JSON.stringify({items:[{id,quantity:1}]})});
    return {cart:root,ok:response.ok && await present()};
  }

  const count = () => {
    const link = cartLink();
    if (!link) return NaN;
    const text = (link.getAttribute('aria-label') || '') + ' ' + link.innerText;
    // An icon-only cart may acquire its first count badge after the click.
    if (!text.trim()) return 0;
    return Number(text.match(/(?<![\d.,])\b\d+\b(?![.,]\d)/)?.[0] ?? NaN);
  };
  const confirmation = () => [...document.querySelectorAll('[role="status"],[aria-live],[role="alert"],dialog[open],[role="dialog"],.woocommerce-message,.cart-popup-header')]
    .some(el => visible(el) && /(?:in den|zum) warenkorb (?:gelegt|hinzugefügt)|\b1\s+Artikel hinzugefügt|Artikel hinzugefügt\s+Ihr Warenkorb enthält nun \d+ Artikel|added to (?:your |the )?(?:cart|bag|basket)/i.test(el.innerText) &&
      !/nicht |fehler|error|failed|keine /i.test(el.innerText));
  const before = count();
  if (confirmation()) return manual;
  button.click();
  for (let i=0;i<24;i++) {
    await new Promise(resolve => setTimeout(resolve,250));
    if (count() === before + 1 || confirmation()) return {ok:true,cart:cartLink()?.pathname || cart};
  }
  return manual;
}

// A native form submission can replace the product document mid-click. Read
// the resulting cart once, without submitting again or trusting its URL alone.
function checkCartRow(product) {
  const source = new URL(product);
  if (location.origin !== source.origin || !/^\/(?:cart|warenkorb|basket)\/?$/i.test(location.pathname)) return false;
  const variant = source.searchParams.get('variant');
  return [...document.querySelectorAll('tr,[data-cart="row"],.cart-item,[data-cart-item]')].some(row => {
    const quantity = row.querySelector('input[name="quantity"],select[name="quantity"],input[name="No"]');
    if (quantity?.value !== '1' || !quantity.getClientRects().length) return false;
    if ([...row.querySelectorAll('a[href]')].some(link => link.origin === source.origin &&
        link.pathname === source.pathname && (!variant || new URL(link.href).searchParams.get('variant') === variant))) return true;
    // Some carts show only plain text. Require the entire product slug, including size.
    if (variant || source.search || !row.cells) return false;
    return [...row.cells].some(cell => {
      const slug = cell.innerText.trim().toLowerCase().replace(/ü/g,'ue').replace(/ö/g,'oe').replace(/ä/g,'ae')
        .replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,'-');
      return slug.length >= 12 && source.pathname === '/' + slug;
    });
  });
}

async function transfer(plan) {
  const domain = plan.shop.toLowerCase().replace(/^www\./,'');
  const direct = /^[a-z0-9][a-z0-9-]*\.(?:co\.|com\.)?[a-z]{2,}$/.test(domain) &&
    !/^(?:amazon|ebay|kaufland|idealo|geizhals)\./.test(domain) &&
    new Set(plan.items.map(item => item.url)).size === plan.items.length;
  // Country domains can have different owners. Only pair verified storefronts.
  const domains = domain === 'notino.de' ? [domain, 'notino.at'] : [domain];
  const origins = domains.flatMap(host => ['https://' + host,'https://www.' + host]);
  const permissions = {origins:origins.map(origin => origin + '/*')};
  let cartOrigin;
  const status = document.querySelector('#status');
  const start = document.querySelector('button');
  const cart = document.querySelector('#cart');
  document.querySelector('h1').textContent = plan.shop;
  document.querySelector('#help').textContent = direct
    ? 'Hake Artikel ab, die bereits im Warenkorb sind. Erlaube den Zugriff auf diesen Shop, um die übrigen Artikel je einmal hinzuzufügen. Prüfe danach Mengen, Varianten und Preise. Du kannst den Zugriff in den Erweiterungseinstellungen widerrufen.'
    : 'Öffne die Angebote einzeln und prüfe Verkäufer und Variante. Lege die Artikel im Shop in den Warenkorb und hake sie hier ab.';
  if (direct && domains.length > 1) {
    document.querySelector('#help').textContent += ' Angebote von notino.de können zu notino.at führen. Dafür wird Zugriff auf beide Shops angefragt.';
  }
  const rows = plan.items.map(item => {
    const li = document.createElement('li');
    const done = document.createElement('input');
    done.type = 'checkbox';
    done.setAttribute('aria-label',item.name + ' bereits im Warenkorb');
    const link = document.createElement(item.url ? 'a' : 'span');
    link.textContent = item.name;
    if (item.url) {
      link.href = item.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    const price = document.createElement('b');
    price.textContent = item.price;
    const note = document.createElement('small');
    note.textContent = item.url ? 'Offen' : 'Kein Shoplink · bitte im Shop suchen';
    li.append(done,link,price,note);
    document.querySelector('ul').append(li);
    return {item,done,note};
  });
  const pending = () => rows.filter(r => !r.done.checked && r.item.url && !r.attempted);
  function update() {
    const n = pending().length;
    start.hidden = !direct || !n;
    start.textContent = 'In den Warenkorb (' + n + ')';
    status.textContent = rows.filter(r => r.done.checked).length + ' von ' + rows.length + ' erledigt';
  }
  for (const row of rows) row.done.onchange = () => {
    row.note.textContent = row.done.checked ? 'Abgehakt' : row.attempted ? 'Bitte im Shop prüfen' : 'Offen';
    update();
  };
  update();
  start.onclick = async event => {
    if (!event.isTrusted || start.disabled) return;
    start.disabled = true;
    rows.forEach(r => r.done.disabled = true);
    let tab;
    try {
      if (!direct || !await api.permissions.request(permissions)) throw Error();
      for (const row of pending()) {
        row.note.textContent = 'Angebot wird geprüft …';
        status.textContent = row.item.name;
        tab ??= await api.tabs.create({url:'about:blank',active:false});
        await api.tabs.update(tab.id,{url:row.item.url});
        let result;
        row.attempted = true;
        const until = Date.now() + 18000;
        while (Date.now() < until) {
          await new Promise(resolve => setTimeout(resolve,400));
          const current = await api.tabs.get(tab.id);
          if (current.status !== 'complete' || !current.url) continue;
          const origin = new URL(current.url).origin;
          if (!origins.includes(origin)) continue;
          if (cartOrigin && cartOrigin !== origin) break;
          try {
            const [frame] = await api.scripting.executeScript({target:{tabId:tab.id},func:addAtShop,args:[origin,row.item.name]});
            result = frame.result;
          } catch {
            // A navigation can interrupt the reply. Never repeat the add.
          }
          if (!result) {
            let after = await api.tabs.get(tab.id);
            for (let i=0;i<15 && (after.status !== 'complete' || after.url === current.url);i++) {
              await new Promise(resolve => setTimeout(resolve,200));
              after = await api.tabs.get(tab.id);
            }
            if (after.url && new URL(after.url).origin === origin && after.url !== current.url) {
              const [check] = await api.scripting.executeScript({target:{tabId:tab.id},func:checkCartRow,args:[current.url]});
              if (check.result) result = {ok:true,cart:new URL(after.url).pathname};
            }
          }
          if (result?.ok || result?.cart) cartOrigin = origin;
          break;
        }
        row.note.textContent = 'Bitte im Shop prüfen und bei Bedarf selbst hinzufügen.';
        if (result?.cart && /^\/(?!\/)/.test(result.cart)) {
          cart.href = cartOrigin + result.cart;
          cart.hidden = false;
        }
        if (!result?.ok) {
          update();
          status.textContent = 'Nicht bestätigt. Prüfe den Shop-Tab, bevor du fortfährst.';
          await api.tabs.update(tab.id,{active:true});
          return;
        }
        row.done.checked = true;
        row.note.textContent = result.existing ? 'Bereits im Warenkorb' : 'Vom Shop bestätigt';
      }
      update();
      if (tab) {
        const current = await api.tabs.get(tab.id);
        if (!cart.hidden && current.url !== cart.href) await api.tabs.update(tab.id,{url:cart.href,active:true});
        else await api.tabs.update(tab.id,{active:true});
      }
    } catch {
      for (const row of rows) if (!row.done.checked && row.attempted) row.note.textContent = 'Bitte im Shop prüfen';
      update();
      status.textContent = 'Bitte Angebote über die Links öffnen und den Warenkorb im Shop prüfen.';
    } finally {
      start.disabled = false;
      rows.forEach(r => r.done.disabled = false);
    }
  };
}

(async () => {
  const key = location.hash.slice(1);
  if (!/^cart:[a-f0-9-]+$/.test(key)) return;
  const plan = (await api.storage.session.get(key))[key];
  if (!plan) return;
  await api.storage.session.remove(key);
  await transfer(plan);
})();
