'use strict';

function createBasket(cache, pretty, scan, selections, overrides, api, scope, partner) {
  const market = partner ? location.hostname : location.hostname.endsWith('.at') ? 'Österreich' : 'Deutschland';
  const selected = new Map();
  let listKey, remembered;
  const money = n => pretty.format(n / 100);
  const decimal = n => n == null ? '' : (n / 100).toFixed(2).replace('.', ',');
  const cents = field => {
    const value = field.value.trim();
    return /^\d{1,6}([.,]\d{1,2})?$/.test(value) ? Math.round(Number(value.replace(',', '.')) * 100) : null;
  };
  function add(parent, tag, text, cls) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (cls) el.className = cls;
    if (tag === 'button') el.type = 'button';
    parent.append(el);
    return el;
  }

  const dock = add(document.body, 'div');
  dock.id = 'isw-dock';
  dock.hidden = true;
  const count = add(dock, 'span');
  count.setAttribute('role','status');
  const open = add(dock, 'button', 'Warenkorb berechnen');
  const empty = add(dock, 'button', 'Auswahl löschen', 'quiet');
  const modal = add(document.body, 'dialog');
  modal.id = 'isw-cart';
  modal.setAttribute('aria-label', 'Warenkorb für ' + market);
  modal.innerHTML = `
    <header><strong></strong><button type="button" aria-label="Schließen">×</button></header>
    <div class="inside">
      <div class="options">
        <label class="vouchers"><input type="checkbox" checked> Gutscheinpreise berücksichtigen</label>
        <label><input class="single-shop" type="checkbox"> Nur ein Shop</label>
      </div>
      <section class="manual"></section>
      <section class="bill" aria-live="polite"></section>
      <details><summary>Versandkosten und Grenzen bearbeiten</summary>
        <p>Die gespeicherten Werte gelten für diesen Shop in allen Merkzetteln auf diesem Gerät. Versand leer lassen für den höchsten Einzelversand. Für Gratisversand ab einem Bestellwert bei „Dann“ 0 eintragen. Alle Angaben in Euro.</p>
        <div class="rules"></div>
        <button type="button" class="apply">Speichern und neu berechnen</button>
        <p role="alert"></p>
      </details>
      <p class="note">Je ein Stück. Nur geladene Angebote mit Preis und Versand. Schwellen beziehen sich auf den Warenwert nach Rabatt. Gutscheine, Versand und Verfügbarkeit bitte vor dem Kauf im Shop prüfen.</p>
    </div>`;
  modal.querySelector('header strong').textContent = 'Warenkorb · ' + market;
  const coupons = modal.querySelector('.vouchers input');
  const singleShop = modal.querySelector('.single-shop');
  if (partner) {
    coupons.parentElement.remove();
    modal.querySelector('.note').textContent = 'Je ein Stück. Nur geladene und ergänzte Angebote. Händler, Lieferland und Versand bitte beim Kauf prüfen. Eigene Angebote gelten nur bis zum Neuladen.';
    modal.querySelector('details p').textContent = 'Gilt für alle Listen auf dieser Website. Versand leer lassen für den höchsten Einzelversand. Für Gratisversand ab einem Bestellwert bei „Dann“ 0 eintragen.';
  }
  const bill = modal.querySelector('.bill');
  const editor = modal.querySelector('.rules');
  const warning = modal.querySelector('[role=alert]');
  const manual = modal.querySelector('.manual');
  const manualOffers = new Map();
  let active = false, loading = false, cancelled = false, message = '';
  modal.querySelector('header button').onclick = () => modal.close();
  modal.onclick = e => { if (e.target === modal && e.clientX < modal.getBoundingClientRect().left) modal.close(); };

  function update(busy = active, notice = '') {
    active = busy;
    message = notice;
    const ready = [...selected.values()].filter(e => !e.id || cache.get(e.id)?.offers).length;
    dock.hidden = !selected.size;
    count.textContent = loading ? 'Angebote geladen · ' + ready + ' / ' + selected.size :
      selected.size + ' ausgewählt';
    open.textContent = loading ? 'Anhalten' : 'Warenkorb berechnen';
    open.disabled = active && !loading;
    empty.disabled = loading;
  }
  function reset() {
    selected.clear();
    manualOffers.clear();
    modal.close();
    for (const box of document.querySelectorAll('.isw-select input')) box.checked = false;
    update();
  }
  function useList(path) {
    const key = scope + 'selection:' + path.replace(/\/+$/, '');
    if (key === listKey) return;
    if (listKey) reset();
    listKey = key;
    remembered = selections.get(key) || new Set();
    selections.set(key, remembered);
  }
  async function save() {
    try {
      if (remembered.size) await api.storage.local.set({ [listKey]: [...remembered] });
      else await api.storage.local.remove(listKey);
    } catch {
      dock.hidden = false;
      count.textContent = 'Auswahl konnte nicht gespeichert werden.';
    }
  }
  empty.onclick = () => {
    reset();
    remembered.clear();
    save();
  };

  function choose(entry, checked) {
    if (checked) {
      remembered.add(entry.key);
      selected.set(entry.key, entry);
    } else {
      remembered.delete(entry.key);
      selected.delete(entry.key);
    }
    update();
    save();
  }

  function reconcile(entries) {
    const activeIds = new Set(entries.map(e => e.id));
    for (const id of selected.keys()) if (!activeIds.has(id)) selected.delete(id);
    if (modal.open) modal.close();
    update();
  }

  function attach({ card, id, path, direct, shopUrl, name: title }) {
    const img = card.querySelector('img.wishlist-image, img');
    const name = title || img?.alt || card.querySelector('.wishlist-item-tile-front-details-title, h2, h3, button[aria-expanded] p, strong')?.textContent.trim()
      || 'Produkt ' + id;
    const key = id || (direct && 'direct:' + name);
    let label = card.querySelector('.isw-select');
    if (!key) { label?.remove(); return; }
    // Rebuild entries from current cards, never from old prices or shop links.
    const entry = {key, id, path, name, shopUrl};
    if (remembered.has(key)) selected.set(key, entry);
    if (!label) {
      label = document.createElement('label');
      label.className = 'isw-select';
      label.innerHTML = '<input type="checkbox"><span>Auswählen</span>';
      label.onclick = e => e.stopPropagation();
      label.onkeydown = e => e.stopPropagation();
      (card.querySelector('.wishlist-item-list--data') || card).prepend(label);
    }
    const box = label.querySelector('input');
    box.setAttribute('aria-label', 'Auswählen · ' + name);
    box.checked = selected.has(key);
    box.disabled = loading;
    box.onchange = () => choose(entry, box.checked);
  }

  function field(row, name, value, placeholder = '') {
    const input = add(row, 'input');
    input.type = 'text';
    input.inputMode = 'decimal';
    input.setAttribute('aria-label', name);
    input.value = decimal(value);
    input.placeholder = placeholder;
    return input;
  }

  function editRates(rules, detected) {
    editor.replaceChildren();
    warning.textContent = '';
    const table = add(editor, 'table');
    const tr = table.createTHead().insertRow();
    for (const title of ['Shop', 'Versand', 'Ab', 'Dann']) add(tr, 'th', title);
    const tbody = table.createTBody();
    for (const shop of [...rules.keys()].sort((a,b) => a.localeCompare(b,'de'))) {
      const row = tbody.insertRow();
      const rule = rules.get(shop);
      const label = row.insertCell();
      add(label, 'span', shop);
      if (overrides.has(shop)) add(label, 'small', 'Gespeichert');
      else if (rule.source?.startsWith('https:')) {
        const a = add(label, 'a', 'Versandinfo ↗');
        a.href = rule.source;
        a.target = '_blank';
        a.rel = 'noopener';
      } else add(label, 'small', rule.source || 'aus Angeboten');
      const base = field(row.insertCell(), shop + ' Versand', rule.fee, 'bis ' + decimal(rule.maxFee));
      const from = field(row.insertCell(), shop + ' ab', rule.from, '–');
      const reduced = field(row.insertCell(), shop + ' dann', rule.reduced);
      for (const input of [base, from, reduced]) input.oninput = () => { input.dataset.edited = 'yes'; };
      if (overrides.has(shop)) {
        const reset = add(label, 'button', 'Zurücksetzen', 'reset');
        reset.setAttribute('aria-label', shop + ' zurücksetzen');
        reset.onclick = () => {
          const defaults = detected.get(shop);
          base.value = '';
          from.value = decimal(defaults.from);
          reduced.value = decimal(defaults.reduced);
          for (const input of [base, from, reduced]) delete input.dataset.edited;
          row.dataset.reset = 'yes';
          label.querySelector('small').textContent = 'Standard nach Speichern';
          reset.remove();
        };
      }
    }
    const apply = modal.querySelector('.apply');
    apply.onclick = async () => {
      const changes = new Map();
      for (const row of tbody.rows) {
        if (!row.dataset.reset && !row.querySelector('[data-edited]')) continue;
        const shop = row.cells[0].querySelector('span').textContent;
        const [base, threshold, after] = row.querySelectorAll('input');
        const fee = cents(base), from = cents(threshold), reduced = cents(after);
        if ((base.value.trim() && fee == null) || (threshold.value.trim() && !from) ||
            reduced == null || (from && fee != null && reduced > fee)) {
          warning.textContent = 'Ungültige Versandkosten für ' + shop + '. Beispiel 4,95';
          return;
        }
        const rate = row.dataset.reset ? {} : { ...overrides.get(shop) };
        if (base.dataset.edited) {
          if (fee == null) delete rate.fee;
          else rate.fee = fee;
        }
        if (threshold.dataset.edited || after.dataset.edited) Object.assign(rate, { from, reduced });
        changes.set(shop, rate);
      }
      const save = {}, remove = [];
      for (const [shop, rate] of changes) {
        if (Object.keys(rate).length) save[scope + 'shipping:' + shop] = rate;
        else remove.push(scope + 'shipping:' + shop);
      }
      apply.disabled = true;
      try {
        if (Object.keys(save).length) await api.storage.local.set(save);
        if (remove.length) await api.storage.local.remove(remove);
      } catch {
        warning.textContent = 'Versandregeln konnten nicht vollständig gespeichert werden. Bitte erneut versuchen.';
        return;
      } finally {
        apply.disabled = false;
      }
      for (const [shop, rate] of changes) {
        if (Object.keys(rate).length) overrides.set(shop, rate);
        else overrides.delete(shop);
      }
      render();
      modal.querySelector('details').open = false;
      modal.scrollTop = 0;
    };
  }

  function render(event) {
    bill.replaceChildren();
    const products = [...selected.values()].map(entry => {
      const data = cache.get(entry.id);
      const offers = manualOffers.has(entry.key) ? [manualOffers.get(entry.key)] :
        (data && (partner || Date.now() - data.time < 3600000) ? data.offers : null) || [];
      return { ...entry, offers: offers.filter(o => coupons.checked || !o.coupon) };
    });
    const detected = shippingRules(products, !scope);
    const rules = new Map();
    for (const [shop, rule] of detected) rules.set(shop, { ...rule, ...overrides.get(shop) });
    if (event?.target !== singleShop) editRates(rules, detected);
    const missing = products.filter(p => !p.offers.length);
    if (missing.length) {
      add(bill, 'strong', 'Kein vollständiger Preis für die Auswahl');
      if (message) add(bill, 'p', message);
      for (const p of missing) {
        const line = add(bill, 'p', p.name + ' · ' + (!p.id ? 'Einzelangebot oben eintragen' :
          !coupons.checked && cache.get(p.id)?.offers?.length ? 'nur mit Gutschein' : 'kein Preis mit Versand'));
        const remove = add(line, 'button', 'Abwählen', 'reset');
        remove.onclick = () => {
          choose(p, false);
          const input = [...document.querySelectorAll('.isw-select input')].find(el => el.getAttribute('aria-label') === 'Auswählen · ' + p.name);
          if (input) input.checked = false;
          if (!selected.size) modal.close();
          else { showManual(); render(); }
        };
      }
      return;
    }
    const best = optimize(products, rules);
    const plan = singleShop.checked && best.groups.size > 1
      ? optimize(products, rules, { singleShop:true }) : best;
    const comparison = (best.groups.size === 1 ? 'Ohne Einschränkung' : 'Mit ' + best.groups.size + ' Shops') +
      ' ' + money(best.cost) + (best.exact ? '' : ' (Suche zeitlich begrenzt)');
    if (!plan) {
      add(bill, 'strong', 'Kein Shop hat alle ausgewählten Artikel in den geladenen Angeboten.');
      add(bill, 'p', comparison + ' inkl. Versand. „Nur ein Shop“ abwählen, um die Angebote zu sehen.');
      return;
    }
    const { cost, individual, exact, groups } = plan;
    const hero = add(bill, 'div', null, 'total');
    const title = add(hero, 'div');
    const heading = singleShop.checked ? 'Günstigster Shop für alle Artikel' : 'Günstigste Kombination nach Versandregeln';
    add(title, 'small', exact ? heading : 'Beste gefundene Kombination · Suche zeitlich begrenzt');
    add(title, 'strong', money(cost) + ' inkl. Versand');
    add(title, 'span', products.length + ' Artikel · ' + groups.size + (groups.size === 1 ? ' Shop' : ' Shops'));
    const saving = add(hero, 'div');
    if (singleShop.checked) {
      const diff = cost - best.cost;
      add(saving, 'small', comparison);
      add(saving, 'b', diff ? money(Math.abs(diff)) + (diff > 0 ? ' mehr' : ' weniger') : 'Gleicher Preis',
        diff > 0 ? 'extra' : '');
    } else {
      add(saving, 'small', 'Einzeln bestellt ' + money(individual));
      add(saving, 'b', money(individual - cost) + ' gespart');
    }
    for (const [shop, group] of groups) {
      const rule = rules.get(shop);
      const block = add(bill, 'section', null, 'order');
      const head = add(block, 'div');
      add(head, 'strong', shop);
      const urls = new Set();
      const openAll = add(head, 'button', '', 'open-all');
      const feedback = add(block, 'small', '', 'tab-status');
      feedback.setAttribute('role', 'status');
      for (const o of group.items) {
        const line = add(block, 'div', null, 'purchase');
        const link = add(line, o.product.path ? 'a' : 'span', o.product.name + (o.coupon ? ' · Gutschein' : ''));
        if (o.product.path) {
          link.href = o.product.path + (partner ? '' : '#offerlist-head');
          link.target = '_blank';
          link.rel = 'noopener';
        }
        add(line, 'span', money(o.item));
        const url = o.shopUrl || o.product.shopUrl;
        if (url) {
          urls.add(url);
          const visit = add(line, 'a', partner && url === o.product.shopUrl ? 'Zu Amazon' : 'Zum Shop', 'isw-shop');
          visit.href = url;
          visit.target = '_blank';
          visit.rel = 'noopener';
          visit.setAttribute('aria-label', 'Zum Shop · ' + shop + ' · ' + o.product.name);
        } else {
          add(line, 'small', 'Kein Shoplink');
        }
      }
      openAll.textContent = 'Alle öffnen (' + urls.size + ')';
      openAll.setAttribute('aria-label', openAll.textContent + ' · ' + shop);
      openAll.disabled = !urls.size;
      if (!partner && shop === 'parfum-zentrum.de' && urls.size === group.items.length &&
          group.items.every(o => o.product.id && shopLink(o.shopUrl, o.product.id))) {
        const fill = add(head, 'button', 'In den Warenkorb (' + urls.size + ')', 'fill-cart');
        fill.title = 'Fehlende Artikel einmal bei ' + shop + ' hinzufügen und Warenkorb öffnen';
        fill.onclick = async event => {
          if (!event.isTrusted || fill.disabled) return;
          fill.disabled = openAll.disabled = true;
          feedback.textContent = 'Shoplinks werden geprüft …';
          try {
            const result = await api.runtime.sendMessage({type:'fillCart', urls:[...urls]});
            feedback.textContent = result?.ok
              ? urls.size + ' Artikel im Shop-Warenkorb. Bitte Preise und Mengen prüfen.'
              : 'Warenkorb unvollständig. Bitte im Shop prüfen oder „Alle öffnen“ verwenden.';
          } catch {
            feedback.textContent = 'Bitte den Warenkorb im Shop prüfen.';
          } finally {
            fill.disabled = openAll.disabled = false;
          }
        };
      } else if (urls.size) {
        const guide = add(head, 'button', 'Zum Warenkorb (' + group.items.length + ')', 'fill-cart');
        guide.title = 'Warenkorb für ' + shop + ' vorbereiten und Angebote prüfen';
        guide.onclick = async event => {
          if (!event.isTrusted || guide.disabled) return;
          guide.disabled = true;
          try {
            const items = group.items.map(o => ({
              name:o.product.name, price:money(o.item), url:o.shopUrl || o.product.shopUrl || null
            }));
            const result = await api.runtime.sendMessage({type:'prepareCart', shop, items});
            if (!result?.ok) throw Error();
            feedback.textContent = 'Warenkorbhilfe in neuem Tab geöffnet.';
          } catch {
            feedback.textContent = 'Bitte die Angebote einzeln öffnen.';
          } finally {
            guide.disabled = false;
          }
        };
      }
      add(head, 'strong', money(group.subtotal + group.shipping));
      openAll.onclick = async event => {
        if (!event.isTrusted || openAll.disabled) return;
        openAll.disabled = true;
        feedback.textContent = 'Tabs werden geöffnet …';
        try {
          const { opened } = await api.runtime.sendMessage({ type: 'openShop', urls: [...urls] });
          feedback.textContent = opened === urls.size
            ? (opened === 1 ? '1 Tab geöffnet' : opened + ' Tabs geöffnet')
            : opened + ' von ' + urls.size + ' Tabs geöffnet. Bitte die übrigen Links einzeln öffnen.';
        } catch {
          feedback.textContent = 'Öffnen fehlgeschlagen. Bitte die Links einzeln öffnen.';
        } finally {
          openAll.disabled = false;
        }
      };
      const foot = add(block, 'div', null, 'shipping');
      const label = rule.from ? (rule.reduced ? money(rule.reduced) + ' Versand' : 'Gratisversand') + ' ab ' + money(rule.from) : 'Versand';
      add(foot, 'span', 'Warenwert ' + money(group.subtotal) + ' · ' + label);
      add(foot, 'b', group.shipping ? '+ ' + money(group.shipping) : 'Gratis');
    }
    if (groups.size && [...groups.values()].some(g => g.items.some(o => o.coupon))) {
      add(bill, 'p', 'Enthält Gutscheinpreise. Die Kombination mehrerer Rabatte kann im Shop eingeschränkt sein.', 'caution');
    }
  }

  function showManual() {
    manual.replaceChildren();
    for (const e of selected.values()) {
      if (e.id) continue;
      const prev = manualOffers.get(e.key);
      add(manual, 'strong', e.name);
      add(manual, 'p', 'Einzelangebot · Shop wie in der Liste schreiben, damit der Versand kombiniert wird.');
      const row = add(manual, 'div');
      const seller = add(row, 'input');
      seller.placeholder = 'Shop';
      seller.setAttribute('aria-label','Shop');
      seller.value = prev?.shop || '';
      const item = field(row, 'Artikelpreis', prev?.item, 'Preis €');
      const fee = field(row, 'Versandkosten', prev?.fee, 'Versand €');
      const url = !e.shopUrl && add(row, 'input');
      if (url) {
        url.type = 'url';
        url.placeholder = 'Produktlink (optional)';
        url.setAttribute('aria-label', url.placeholder);
        url.value = prev?.shopUrl || '';
      }
      const apply = add(row, 'button', 'Übernehmen');
      const error = add(manual, 'small');
      row.oninput = () => {
        manualOffers.delete(e.key);
        bill.textContent = 'Bitte das Einzelangebot übernehmen.';
      };
      apply.onclick = () => {
        const shop = seller.value.trim();
        if (!shop || !cents(item) || cents(fee) == null) {
          error.textContent = 'Shop, Preis und Versand in Euro eintragen.';
          return;
        }
        error.textContent = '';
        const shopUrl = url && url.value.trim() ? URL.parse(url.value.trim()) : null;
        if (url && url.value.trim() && (shopUrl?.protocol !== 'https:' || shopUrl.username || shopUrl.password)) {
          error.textContent = 'Bitte einen gültigen HTTPS-Produktlink eintragen.';
          return;
        }
        manualOffers.set(e.key, {shop, item:cents(item), fee:cents(fee), shopUrl: shopUrl?.href});
        render();
      };
    }
  }

  coupons.onchange = render;
  singleShop.onchange = render;
  open.onclick = async () => {
    if (loading) { cancelled = true; await scan([]); return; }
    loading = true;
    cancelled = false;
    update();
    await scan([...selected.values()], true);
    loading = false;
    for (const el of document.querySelectorAll('.isw-select input')) el.disabled = false;
    update(false, message);
    if (!cancelled && selected.size) {
      showManual();
      render();
      modal.querySelector('details').open = false;
      modal.showModal();
      modal.scrollTop = 0;
    }
  };
  return { attach, update, useList, reconcile };
}
