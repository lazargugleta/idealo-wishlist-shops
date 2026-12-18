'use strict';

(async () => {
  const api = globalThis.browser ?? chrome;
  const amazon = location.hostname === 'www.amazon.de';
  const partner = amazon || location.hostname.startsWith('geizhals.');
  const locale = location.hostname.endsWith('.de') ? 'de-DE' : 'de-AT';
  const pretty = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' });
  // Preserve existing Austrian selections and isolate the new sites.
  const scope = location.hostname === 'www.idealo.at' ? '' : location.hostname + ':';
  const rateKey = scope + 'shipping:';
  const cacheKey = scope + 'shop:';
  const hour = 3600000;
  const cache = new Map();
  const selections = new Map();
  const overrides = new Map();
  function readRate(key, value) {
    if (!key.startsWith(rateKey)) return;
    const shop = key.slice(rateKey.length);
    const valid = n => Number.isInteger(n) && n >= 0 && n <= 99999999;
    const rate = {};
    if (valid(value?.fee)) rate.fee = value.fee;
    if ((value?.from === null || (valid(value?.from) && value.from > 0)) && valid(value.reduced)) {
      rate.from = value.from;
      rate.reduced = value.reduced;
    }
    if (Object.keys(rate).length) overrides.set(shop, rate);
    else overrides.delete(shop);
  }
  api.storage.local.onChanged.addListener(changes => {
    for (const [key, change] of Object.entries(changes)) readRate(key, change.newValue);
  });
  const failed = new Set();
  const remove = [];
  for (const [key, value] of Object.entries(await api.storage.local.get(null))) {
    readRate(key, value);
    if (key.startsWith(scope + 'selection:') && Array.isArray(value)) selections.set(key, new Set(value));
    if (partner || !key.startsWith(cacheKey)) continue;
    if (Date.now() - value.time < hour) cache.set(key.slice(cacheKey.length), value);
    else remove.push(key);
  }
  if (remove.length) api.storage.local.remove(remove);

  const bar = document.createElement('section');
  bar.id = 'isw';
  bar.setAttribute('aria-label', 'Shopvergleich');
  bar.innerHTML = `
    <div><strong>Shopvergleich</strong><small role="status"></small></div>
    <select aria-label="Preisvergleich nach">
      <option value="total">Inkl. Versand</option>
      <option value="item">Ohne Versand</option>
    </select>
    <select aria-label="Nach günstigstem Shop filtern"></select>
    <label><input type="checkbox"> Nach Shop gruppieren</label>
    <button type="button">Shops prüfen</button>`;
  const [basis, filter] = bar.querySelectorAll('select');
  const group = bar.querySelector('input');
  const status = bar.querySelector('small');
  const action = bar.querySelector('button');
  let list, entries = [], run, notice = '', route = '';
  const best = entry => cache.get(entry.id)?.[basis.value];
  const basket = createBasket(cache, pretty, scan, selections, overrides, api, scope, partner);
  const sync = partner && listPanel(amazon, cache, pretty, paint);
  action.hidden = partner;

  function paint() {
    if (!list) return;
    observer.disconnect();
    list.querySelectorAll('.isw-heading').forEach(node => node.remove());
    const counts = new Map();
    const seen = new Set();
    let found = 0, missing = 0, unavailable = 0, direct = 0;
    for (const entry of entries) {
      const offer = best(entry);
      const shop = offer?.shop ?? '';
      counts.set(shop, (counts.get(shop) || 0) + 1);
      if (offer) found++;
      if (entry.unavailable) unavailable++;
      else if (entry.direct) direct++;
      else if (!entry.id) missing++;
    }
    const names = [...counts.keys()].sort((a,b) => !a ? 1 : !b ? -1 :
      counts.get(b) - counts.get(a) || a.localeCompare(b, 'de'));
    const selected = filter.options.length ? filter.value : '*';
    filter.replaceChildren(new Option('Alle Shops (' + entries.length + ')', '*'));
    for (const name of names) {
      filter.add(new Option((name || 'Ohne Ergebnis') + ' (' + counts.get(name) + ')', name));
    }
    if (counts.has(selected)) filter.value = selected;
    filter.disabled = !found;
    group.disabled = !found;
    const grouped = group.checked && found > 0;
    list.classList.toggle('isw-grouped', grouped);
    for (const entry of entries) {
      const { card, id, path } = entry;
      basket.attach(entry);
      const offer = best(entry);
      const name = offer?.shop ?? '';
      const hidden = filter.value !== '*' && filter.value !== name;
      card.classList.toggle('isw-hidden', hidden);
      const order = names.indexOf(name) * 2;
      if (grouped) card.style.setProperty('--isw-order', order + 1);
      else card.style.removeProperty('--isw-order');
      if (grouped && !hidden && !seen.has(name)) {
        const heading = document.createElement('h3');
        heading.className = 'isw-heading';
        heading.style.order = order;
        heading.textContent = (name || 'Ohne Ergebnis') + ' · ' + counts.get(name);
        list.append(heading);
        seen.add(name);
      }

      let badge = card.querySelector('.isw-badge');
      if (!badge) {
        badge = document.createElement('div');
        badge.className = 'isw-badge';
        const target = card.querySelector('.wishlist-item-tile-front, .wishlist-item-list--data, .wishlist-item-list-front--top') || card;
        const anchor = target.closest('a');
        if (anchor && card.contains(anchor) && anchor !== card) anchor.after(badge);
        else target.append(badge);
      }
      badge.replaceChildren();
      badge.removeAttribute('title');
      if (!offer) {
        badge.textContent = entry.unavailable ? 'Kein Angebot verfügbar' :
          entry.direct ? 'Einzelangebot · Versand im Shop prüfen' :
          partner ? 'Shop, Preis oder Versand ergänzen' :
          !id ? 'Produktlink fehlt' : failed.has(id) || cache.has(id)
          ? 'Kein ' + (basis.value === 'total' ? 'Gesamtpreis' : 'Preis') + ' gefunden'
          : run ? 'Wird geprüft …' : 'Noch nicht geprüft';
        continue;
      }
      const seller = document.createElement('strong');
      seller.textContent = name.replace(/ · Amazon Marketplace$/i, ' · Amazon');
      seller.title = name;
      const amount = document.createElement('span');
      const price = document.createElement('b');
      price.textContent = pretty.format(offer[basis.value] / 100);
      amount.append(price, basis.value === 'total' ? ' inkl. Versand' : ' zzgl. Versand');
      badge.title = name + ' · ' + amount.textContent + (offer.coupon ? ' · Gutschein' : '') + ' · ' +
        new Date(cache.get(id).time).toLocaleTimeString(locale);
      badge.append(seller, amount);
      if (offer.coupon) {
        const coupon = document.createElement('small');
        coupon.textContent = 'Gutschein';
        badge.append(coupon);
      }
      if (badge.closest('a')) continue;
      const actions = document.createElement('div');
      actions.className = 'isw-actions';
      actions.onclick = e => e.stopPropagation();
      badge.append(actions);
      if (path) {
        const link = document.createElement('a');
        link.href = path + (partner ? '' : '#offerlist-head');
        link.target = '_blank';
        link.rel = 'noopener';
        link.setAttribute('aria-label', (partner ? 'Produkt ansehen · ' : 'Angebote bei idealo ansehen · ') + name);
        link.textContent = partner ? 'Produkt' : 'Alle Angebote';
        actions.append(link);
      }
      if (offer.shopUrl) {
        const shop = document.createElement('a');
        shop.href = offer.shopUrl;
        shop.target = '_blank';
        shop.rel = 'noopener';
        shop.className = 'isw-shop';
        shop.textContent = amazon && offer.shopUrl === entry.shopUrl ? 'Zu Amazon' : 'Zum Shop';
        shop.setAttribute('aria-label', 'Zum Shop · ' + name + ' · ' + (card.querySelector('img')?.alt || id));
        actions.append(shop);
      }
    }
    const pending = entries.some(e => e.id && (!cache.has(e.id) || failed.has(e.id)));
    action.disabled = !entries.some(e => e.id);
    action.textContent = run ? 'Anhalten' : !pending ? 'Aktualisieren' :
      found || failed.size ? 'Weiter prüfen' : 'Shops prüfen';
    status.textContent = (notice ? notice + ' ' : '') + found + ' von ' + entries.length +
      ' mit Shop' + (direct ? ' · ' + direct + ' Einzelangebot' + (direct > 1 ? 'e' : '') : '') +
      (unavailable ? ' · ' + unavailable + ' ohne Angebot' : '') +
      (missing ? ' · ' + missing + ' ohne Produktlink' : '');
    basket.update(!!run, notice);
    watch();
  }

  action.onclick = () => scan(entries);
  async function scan(selection, basketOnly = false) {
    if (partner) return;
    if (run) { run.abort(); return; }
    const items = [...new Map(selection.filter(e => e.id).map(e => [e.id, e])).values()];
    const missing = items.filter(e => !cache.has(e.id) || failed.has(e.id) ||
      (basketOnly && (!cache.get(e.id).offers?.every(o => 'shopUrl' in o) ||
        Date.now() - cache.get(e.id).time >= hour)));
    if (basketOnly && !missing.length) return;
    const job = run = new AbortController();
    notice = '';
    paint();
    try {
      let errors = 0;
      const queue = missing.length ? missing : items;
      for (const entry of queue) {
        if (job.signal.aborted) break;
        let result;
        try {
          result = await compare(entry, job.signal);
        } catch (error) {
          if (job.signal.aborted) break;
          if (error.message.startsWith('Zugriff')) { notice = error.message; break; }
        }
        if (job.signal.aborted) break;
        if (result) {
          result.time = Date.now();
          cache.set(entry.id, result);
          failed.delete(entry.id);
          api.storage.local.set({ [cacheKey + entry.id]: result }).catch(() => {
            notice = 'Ergebnisse nur in diesem Tab verfügbar.';
          });
          errors = 0;
        } else {
          failed.add(entry.id);
          if (++errors >= 3) {
            notice = 'Drei Produkte ohne Ergebnis. Bitte später fortsetzen.';
            break;
          }
        }
        paint();
        if (entry !== queue.at(-1)) await new Promise(resolve => setTimeout(resolve, 1400));
      }
    } finally {
      if (run === job) { run = null; paint(); }
    }
  }

  basis.onchange = () => { filter.value = '*'; paint(); };
  group.onchange = paint;
  filter.onchange = paint;

  function update() {
    if (partner) {
      basket.useList(location.pathname.split('/ref=')[0]);
      observer.disconnect();
      const data = sync();
      if (!data?.unchanged) {
        list = data?.list;
        entries = data?.entries || [];
        basket.reconcile(entries);
        if (list) {
          list.before(bar);
          paint();
        } else bar.remove();
      }
      watch();
      return;
    }
    const cards = [...document.querySelectorAll('.wishlist-item-tile, .wishlist-item-list, ul > li[data-entry-id]')];
    const parent = cards[0]?.parentElement;
    basket.useList(location.pathname);
    if (route !== location.href || parent !== list) {
      run?.abort();
      run = null;
      notice = '';
      filter.value = '*';
      route = location.href;
    }
    list = parent;
    if (!list) { bar.remove(); return; }
    entries = cards.filter(card => card.parentElement === list).map(card => ({card, ...product(card)}));
    if (list.previousElementSibling !== bar) list.before(bar);
    paint();
  }
  let timer;
  const observer = new MutationObserver(changes => {
    if (changes.every(c => (c.target.closest ? c.target : c.target.parentElement)?.closest('#isw-dock, #isw-cart, .isw-panel'))) return;
    clearTimeout(timer);
    timer = setTimeout(update, 160);
  });
  function watch() {
    observer.observe(document.body, { childList: true, subtree: true, characterData:partner, attributes: true,
      attributeFilter: ['href', 'src', 'data-src', 'data-product-id', 'data-entry-id'] });
  }
  watch();
  update();
})();
