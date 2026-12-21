'use strict';

// These two sites use only what the shopper has loaded. No product fetches.
function visibleList(amazon) {
  const root = document.querySelector(amazon
    ? '#g-items, #wl-item-view, #wl-list-contents, [data-testid="wishlist-items"]'
    : '#svelte-wishlist');
  if (!root) return null;
  const items = new Map();
  const selector = amazon
    ? 'li[data-itemid], li[id^="item_"], [data-asin], [data-item-id], .g-item-sortable'
    : '.wishlist-list .product';
  for (const card of root.querySelectorAll(selector)) {
    const link = card.querySelector(amazon
      ? 'a[id^="itemName_"], a[href*="/dp/"], a[href*="/gp/product/"]'
      : '.productname a[href]');
    if (!link || link.origin !== location.origin) continue;
    const id = amazon ? link.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i)?.[1]
      : link.pathname.match(/-a(\d+)\.html$/)?.[1];
    if (!id) continue;
    const path = amazon ? '/dp/' + id : link.pathname;
    const text = sel => card.querySelector(sel)?.textContent.trim();
    const name = link.title || link.textContent.trim() || card.querySelector('img')?.alt;
    if (!name) continue;
    const entry = items.get(id) || {id, path, name, offers:[]};
    items.set(id, entry);
    let shop, item, delivery, shopUrl;
    if (amazon) {
      item = euros(text('.a-price:not(.a-text-price) .a-offscreen') || text('[id^="itemPrice_"], .a-color-price'));
      shop = text('[id^="itemMerchant_"], [data-csa-c-content-id="seller"], .a-seller-name, .merchant-name')
        ?.replace(/^(?:Verkauf durch|Verkäufer|Sold by)\s*:?\s*/i, '').trim();
      delivery = text('[id^="itemShipping_"], .shipping-price')
        || card.querySelector('[data-csa-c-delivery-price]')?.dataset.csaCDeliveryPrice;
      shopUrl = location.origin + path;
      entry.shopUrl = shopUrl;
    } else {
      entry.price ??= euros(text('.product-price .bestprice'));
      if (!card.classList.contains('is-combo')) continue;
      shop = text('.merchant-wrapper a');
      delivery = text('.merchant-wrapper .shipping');
      const offer = card.querySelector('.offer-button-wrapper a[href]');
      item = euros(offer?.textContent);
      if (offer?.origin === location.origin && offer.pathname.startsWith('/redir/') &&
          !offer.username && !offer.password) shopUrl = offer.href;
    }
    entry.price ??= item;
    entry.seller ||= shop;
    // A missing charge, Prime badge or conditional free shipping is not a zero fee.
    const fee = /^(gratisversand|versandkostenfrei|gratis|kostenlos(?:e lieferung)?|free(?: delivery)?|gratis[- ]lieferung|(?:€\s*0,00|0,00\s*€))$/i.test(delivery)
      ? 0 : delivery && !/\b(ab|from|prime)\b/i.test(delivery) ? euros(delivery) : null;
    if (shop && item && fee != null && !entry.offers.some(o => o.shop === shop && o.item === item && o.fee === fee)) {
      entry.offers.push({shop, item, fee, shopUrl});
    }
  }
  return {root, items};
}

// Keep selections separate from the site's own sorting, categories and quantities.
function listPanel(amazon, cache, pretty, repaint) {
  const panel = document.createElement('details');
  panel.className = 'isw-panel';
  panel.innerHTML = '<summary></summary><p></p><div class="isw-products"></div>';
  const list = panel.querySelector('div');
  const extra = new Map();
  const geizhals = new Map();
  let current, path;

  function rank(entry) {
    const offers = [...entry.offers, ...(extra.get(entry.id) || [])];
    const best = {time:Date.now(), offers};
    for (const offer of offers) {
      const total = offer.item + offer.fee;
      const result = {...offer, total};
      if (!best.item || offer.item < best.item.item) best.item = result;
      if (!best.total || total < best.total.total) best.total = result;
    }
    cache.set(entry.id, best);
  }

  function editor(card, entry) {
    const details = document.createElement('details');
    details.innerHTML = '<summary>Angebot ergänzen</summary><form>' +
      '<input aria-label="Shop" placeholder="Shop" required maxlength="100">' +
      '<input aria-label="Artikelpreis" placeholder="Preis €" inputmode="decimal" required>' +
      '<input aria-label="Versand" placeholder="Versand €" inputmode="decimal" required>' +
      '<input type="url" aria-label="Angebotslink" placeholder="HTTPS-Link (optional)">' +
      '<button>Hinzufügen</button><small role="alert"></small></form><div></div>';
    const [seller, item, fee, url] = details.querySelectorAll('input');
    seller.value = entry.seller || '';
    if (entry.price) item.value = (entry.price / 100).toFixed(2).replace('.', ',');
    const cents = field => /^\d{1,6}([.,]\d{1,2})?$/.test(field.value.trim())
      ? Math.round(Number(field.value.trim().replace(',','.')) * 100) : null;
    function refresh() {
      const buttons = details.querySelector('div');
      buttons.replaceChildren();
      for (const o of extra.get(entry.id) || []) {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = o.shop + ' · ' + pretty.format((o.item + o.fee) / 100) + ' entfernen';
        remove.onclick = () => {
          extra.set(entry.id, extra.get(entry.id).filter(value => value !== o));
          refresh();
          repaint();
        };
        buttons.append(remove);
      }
      rank(entry);
    }
    details.querySelector('form').onsubmit = event => {
      event.preventDefault();
      const error = details.querySelector('small');
      const shop = seller.value.trim();
      const target = url.value ? URL.parse(url.value) : null;
      if (!shop || !cents(item) || cents(fee) == null ||
          (url.value && (target?.protocol !== 'https:' || target.username || target.password))) {
        error.textContent = 'Shop, Preis und Versand (auch 0) prüfen. Nur HTTPS-Links.';
        return;
      }
      error.textContent = '';
      const offers = (extra.get(entry.id) || []).filter(o => o.shop !== shop);
      offers.push({shop, item:cents(item), fee:cents(fee), shopUrl:target?.href || entry.shopUrl});
      extra.set(entry.id, offers);
      refresh();
      repaint();
    };
    refresh();
    card.append(details);
  }

  return function sync() {
    const data = visibleList(amazon);
    if (!data?.items.size) {
      panel.remove();
      current = null;
      cache.clear();
      return null;
    }
    const {root, items} = data;
    if (path !== location.pathname) {
      extra.clear();
      geizhals.clear();
      current = null;
      path = location.pathname;
    }
    if (!amazon) {
      // Geizhals destroys the result rows when its comparison dialog closes.
      // Replace the previous set as a whole on each new result, including exclusions.
      const combo = root.querySelector('.product.is-combo');
      if (combo) {
        geizhals.clear();
        for (const entry of items.values()) geizhals.set(entry.id, entry.offers);
        const dialog = combo.closest('dialog');
        const body = dialog?.querySelector('.dialog__content');
        if (body && !body.querySelector('.isw-return')) {
          const back = document.createElement('button');
          back.className = 'isw-return';
          back.type = 'button';
          back.textContent = 'Angebote im Shopvergleich ansehen';
          back.onclick = () => {
            dialog.querySelector('[aria-label="Dialog schließen"]')?.click();
            panel.open = true;
            panel.scrollIntoView({block:'center'});
          };
          body.prepend(back);
        }
      } else if (root.querySelector('dialog[open]')?.textContent.includes('Keine Anbieter mit den aktuellen Filtereinstellungen')) {
        geizhals.clear();
      } else {
        for (const entry of items.values()) {
          entry.offers = geizhals.get(entry.id) || [];
          // Closing the comparison must not change the snapshot and dismiss an open basket.
          entry.seller = entry.offers[0]?.shop;
        }
      }
    }
    const snapshot = JSON.stringify([...items.values()]);
    if (root.previousElementSibling !== panel) root.before(panel);
    if (snapshot === current) return {unchanged:true};
    current = snapshot;
    cache.clear();
    list.replaceChildren();
    panel.querySelector('summary').textContent = 'Shopvergleich · ' + items.size + ' Produkte';
    panel.querySelector('p').textContent = amazon
      ? 'Nur geladene Listeneinträge. Fehlende Händler oder Versandkosten ergänzen. Amazon-Produktlinks können andere Verkäufer zeigen.'
      : 'Unten auf „Günstigste Anbieter für alle Produkte ermitteln“ klicken. Hier lassen sich geladene Geizhals-Angebote für eine Auswahl neu kombinieren.';
    for (const entry of items.values()) {
      const card = document.createElement('div');
      card.className = 'isw-product';
      const link = document.createElement('a');
      link.textContent = entry.name;
      link.href = entry.path;
      link.target = '_blank';
      link.rel = 'noopener';
      card.append(link);
      if (entry.price) {
        const price = document.createElement('small');
        price.textContent = 'Listenpreis ' + pretty.format(entry.price / 100);
        card.append(price);
      }
      editor(card, entry);
      list.append(card);
      entry.card = card;
    }
    return {list, entries:[...items.values()]};
  };
}
