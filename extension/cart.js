'use strict';

const api = globalThis.browser ?? chrome;

// Runs in the isolated world of the shop tab. Never submit a general form or
// select a variant. An uncertain result requires a manual check, never a retry.
async function addAtShop(domain, name) {
  if (location.origin !== 'https://' + domain && location.origin !== 'https://www.' + domain) return;
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible';
  const clean = s => (s || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'')
    .replace(/(\d)([a-z])/g,'$1 $2').replace(/[^a-z0-9]+/g,' ').trim();
  const buttons = [...document.querySelectorAll('button,input[type="submit"]')].filter(el => {
    if (!visible(el) || el.matches(':disabled,[aria-disabled="true"]') ||
        el.closest('aside,footer,nav,[role="dialog"],[inert],[aria-hidden="true"]')) return false;
    const labels = [el.innerText,el.value,el.title,el.getAttribute('aria-label')].filter(Boolean);
    return labels.some(label => /^(?:in den warenkorb(?: legen)?|zum warenkorb hinzufügen|add to (?:cart|bag|basket))(?:\s+[-–]\s+.+)?$/i.test(label.trim())) &&
      !/kaufen|bestellen|bezahlen|buy now|checkout|subscribe|abonnieren/i.test(labels.join(' '));
  });
  const cartLink = () => [...document.links].find(a => a.origin === location.origin && !a.search &&
    !a.username && !a.password && /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:cart|warenkorb|basket|shopping-cart|shopping-bag|einkaufstasche)\/?$/i.test(a.pathname));
  const cart = cartLink()?.pathname;
  const manual = {cart};
  if (buttons.length !== 1 || /\/(?:checkout|kasse|payment|order|login|account)(?:\/|$)/i.test(location.pathname)) return manual;
  const button = buttons[0];
  const form = button.form;
  const action = button.formAction && button.hasAttribute('formaction') ? button.formAction : form?.action;
  if (action && (new URL(action).origin !== location.origin ||
      /checkout|payment|kasse|bestellen|subscribe|buy-now/i.test(action))) return manual;
  const area = button.closest('[itemtype$="/Product"],[data-product-detail],main') || document.body;
  const title = area.querySelector('h1');
  if (!title || button.closest('article,li,[data-product-card],.product-card')?.contains(title) === false) return manual;
  const label = button.getAttribute('aria-label') || '';
  const words = clean(title.innerText + ' ' + label + ' ' + document.title).split(' ');
  const generic = /^(eau|de|du|la|parfum|perfume|toilette|edp|edt|spray|extrait|extrakt|fur|mit|for|ml|cl|l|mg|g|kg|gb|tb|cm|mm)$/;
  const expected = [...new Set(clean(name).split(' ').filter(x => x && !generic.test(x) && !/^\d+$/.test(x)))];
  const size = s => clean(s).match(/\b\d+\s+(?:ml|cl|l|mg|g|kg|gb|tb|cm|mm)\b/g) || [];
  const details = [title.innerText,label,form?.innerText,document.title].join(' ');
  const concentration = text => clean(text).replace('eau de toilette','edt').replace('eau de parfum','edp').match(/\b(edp|edt)\b/)?.[0];
  if (concentration(name) && concentration(details) && concentration(name) !== concentration(details)) return manual;
  if (expected.length < 2 || !expected.every(x => words.includes(x)) ||
      size(name).some(s => !size(details).includes(s))) return manual;
  const numbers = clean(name).replace(/\b\d+\s+(?:ml|cl|l|mg|g|kg|gb|tb|cm|mm)\b/g,'').match(/\b\d+\b/g) || [];
  if (numbers.some(n => !words.includes(n))) return manual;
  for (const field of area.querySelectorAll('select,input[type="radio"],input[type="number"],input[name="quantity"],[role="radiogroup"],[role="listbox"],[role="combobox"]')) {
    if (!visible(field) && !(form && field.form === form)) continue;
    const labels = (field.getAttribute('aria-labelledby') || '').split(/\s+/).map(id => id && document.getElementById(id)?.textContent);
    const quantity = /menge|quantity|\bqty\b/i.test([field.name,field.getAttribute('aria-label'),...labels].join(' '));
    if (!quantity || String(field.value || field.innerText).trim() !== '1') return manual;
  }

  // Shopify's variant-specific Ajax cart can verify both existing and new lines.
  const route = action && new URL(action).pathname.match(/^(\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?)cart\/add\/?$/i);
  if (route && form && document.querySelector('script[src*="cdn.shopify.com"],script[src*="/cdn/shop/"]')) {
    const id = form.elements.namedItem('id')?.value;
    const variant = new URL(location.href).searchParams.get('variant');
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
    return Number((link?.getAttribute('aria-label') + ' ' + link?.innerText).match(/\b\d+\b/)?.[0] ?? NaN);
  };
  const confirmation = () => [...document.querySelectorAll('[role="status"],[aria-live],[role="alert"],dialog[open],[role="dialog"],.woocommerce-message')]
    .some(el => visible(el) && /(?:in den|zum) warenkorb (?:gelegt|hinzugefügt)|zum warenkorb\b|added to (?:your |the )?(?:cart|bag|basket)/i.test(el.innerText) &&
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

async function transfer(plan) {
  const domain = plan.shop.toLowerCase().replace(/^www\./,'');
  const direct = /^[a-z0-9][a-z0-9-]*\.(?:co\.|com\.)?[a-z]{2,}$/.test(domain) &&
    !/^(?:amazon|ebay|kaufland|idealo|geizhals)\./.test(domain) &&
    new Set(plan.items.map(item => item.url)).size === plan.items.length;
  const permissions = {origins:['https://' + domain + '/*','https://www.' + domain + '/*']};
  const status = document.querySelector('#status');
  const start = document.querySelector('button');
  const cart = document.querySelector('#cart');
  document.querySelector('h1').textContent = plan.shop;
  document.querySelector('#help').textContent = direct
    ? 'Hake Artikel ab, die bereits im Warenkorb sind. Erlaube den Zugriff auf diesen Shop, um die übrigen Artikel je einmal hinzuzufügen. Prüfe danach Mengen, Varianten und Preise. Du kannst den Zugriff in den Erweiterungseinstellungen widerrufen.'
    : 'Öffne die Angebote einzeln und prüfe Verkäufer und Variante. Lege die Artikel im Shop in den Warenkorb und hake sie hier ab.';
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
          if ((await api.tabs.get(tab.id)).status !== 'complete') continue;
          try {
            const [frame] = await api.scripting.executeScript({target:{tabId:tab.id},func:addAtShop,args:[domain,row.item.name]});
            result = frame.result;
          } catch {
            // Never repeat an injection. Navigation may have interrupted a successful add.
          }
          break;
        }
        row.note.textContent = 'Bitte im Shop prüfen und bei Bedarf selbst hinzufügen.';
        if (result?.cart && /^\/(?!\/)/.test(result.cart)) {
          const current = new URL((await api.tabs.get(tab.id)).url);
          if ([domain,'www.'+domain].includes(current.hostname) && current.protocol === 'https:') {
            cart.href = current.origin + result.cart;
            cart.hidden = false;
          }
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
      if (tab && !cart.hidden) await api.tabs.update(tab.id,{url:cart.href,active:true});
      else if (tab) await api.tabs.update(tab.id,{active:true});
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
