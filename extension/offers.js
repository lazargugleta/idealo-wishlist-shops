'use strict';

// Keep all comparisons in cents. Ignore the second amount (price per litre).
function euros(text) {
  const match = text?.replace(/[\s\u00ad\u200b]/g, '').match(/€(\d[\d.,]*[,.]\d{2})(?!\d)|(\d[\d.,]*[,.]\d{2})€/);
  if (!match) return null;
  const value = match[1] || match[2];
  if (!/^(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}$|^(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}$/.test(value)) return null;
  const cents = Number(value.replace(/[.,]/g, ''));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

// Preserve the exact Idealo offer key, including for marketplace merchants.
function shopLink(anchor, productId) {
  const raw = typeof anchor === 'string' ? anchor : anchor?.getAttribute('href');
  if (!raw || !URL.canParse(raw, location.origin)) return null;
  const url = new URL(raw, location.origin);
  const params = url.searchParams;
  if (url.origin !== location.origin || url.username || url.password ||
      url.pathname !== '/relocator/relocate' || !params.get('offerKey') || !params.get('sid')) return null;
  if (productId ? params.get('type') !== 'offer' || params.get('productid') !== productId
                : params.get('type') !== 'oc_offer') return null;
  return url.href;
}

function readOffers(doc, productId) {
  const best = { item: null, total: null, offers: [] };
  const rows = doc.querySelectorAll('li.productOffers-listItem');
  for (const row of rows) {
    const logo = row.querySelector('img.productOffers-listItemOfferShopV2LogoImage, [class*="ShopV2Logo"] img');
    const platform = logo?.alt.split(/\s+[-–]\s+Shop\b/i)[0].replace(/\s*\((?:AT|DE)\)$/i, '').trim();
    const merchant = row.querySelector('.productOffers-listItemOfferShopV2MarketPlaceMerchantName')?.textContent.trim();
    const shop = merchant && platform ? merchant + ' · ' + platform : merchant || platform;
    const price = row.querySelector('.productOffers-listItemOfferPrice');
    const item = euros(price?.textContent);
    const shipping = row.querySelector('.productOffers-listItemOfferShippingDetails');
    const label = shipping?.textContent.trim() || shipping?.title;
    const amount = /inkl\.?\s*Versand/i.test(label) ? euros(label) :
      /^(?:versandkostenfrei|gratisversand)$/i.test(label) ? item : null;
    const total = amount && (!item || amount >= item) ? amount : null;
    const coupon = !!row.querySelector('[class*="--voucher"]');
    const shopUrl = shopLink(price, productId) ||
      shopLink(row.querySelector('a[href*="/relocator/relocate"]'), productId);
    const offer = { shop, item, total, coupon, shopUrl };
    if (shop && item && total) {
      const text = row.textContent.replace(/[\u00ad\u200b]/g, '').replace(/\s+/g, ' ');
      const threshold = text.match(/(?:gratis\s*versand|versandkostenfrei|versandfrei|kostenloser versand)\s*ab\s*(?:€\s*([\d.]+(?:,\d{2})?)|([\d.]+(?:,\d{2})?)\s*€)/i);
      const value = threshold && (threshold[1] || threshold[2]);
      const free = value ? euros('€' + value + (value.includes(',') ? '' : ',00')) : null;
      best.offers.push({ shop, item, fee: total - item, coupon, free, shopUrl });
    }
    for (const key of ['item', 'total']) {
      if (!offer[key]) continue;
      const prev = best[key];
      if (!prev || offer[key] < prev[key] ||
          (offer[key] === prev[key] && (total ?? Infinity) < (prev.total ?? Infinity))) {
        best[key] = offer;
      }
    }
  }
  for (const key of ['item', 'total']) {
    if (!best[key]?.shop) best[key] = null;
  }
  return best;
}

function product(card) {
  if (/zur\s*zeit keine angebote/i.test(card.textContent)) {
    return { unavailable: true };
  }
  for (const link of card.querySelectorAll('a[href]')) {
    if (link.closest('.isw-badge')) continue;
    const url = new URL(link.href, location.href);
    if (url.origin === location.origin && url.pathname === '/relocator/relocate' &&
        url.searchParams.get('type') === 'oc_offer') return { direct: true, shopUrl: shopLink(link) };
    const id = url.pathname.match(/^\/preisvergleich\/OffersOfProduct\/(\d+)(?:_[^/]*)?\.html$/i)?.[1];
    if (id && url.origin === location.origin) return { id, path: url.pathname };
  }
  // Some card layouts only expose the product ID through the image.
  const img = card.querySelector('img.wishlist-image, .wishlist-item-tile-front-image img, img');
  const image = img?.currentSrc || img?.getAttribute('data-src') || img?.src;
  const id = card.dataset.productId || image?.match(/\/Product\/(?:\d+\/){0,2}(\d{5,})(?:\/|[._])/i)?.[1];
  if (/^\d{5,12}$/.test(id)) return { id, path: '/preisvergleich/OffersOfProduct/' + id + '.html' };
  if (/inkl\.\s*MwSt\./i.test(card.textContent)) return { direct: true };
}

async function compare(product, signal) {
  const response = await fetch(product.path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    credentials: 'same-origin', cache: 'no-store'
  });
  if ([401, 403, 429, 503].includes(response.status)) {
    throw new Error('Zugriff pausiert (HTTP ' + response.status + '). Bitte später fortsetzen.');
  }
  if (!response.ok) return null;
  const page = new URL(response.url);
  const id = page.pathname.match(/\/OffersOfProduct\/(\d+)/i)?.[1];
  if (page.origin !== location.origin || id !== product.id) return null;
  // Read offer data in a separate document. Never insert remote nodes into the wishlist.
  const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
  const best = readOffers(doc, id);
  if (best.item || best.total) return best;
  if (/captcha|access denied|something has gone wrong|zugriff verweigert/i.test(doc.documentElement.textContent.slice(0,2000))) {
    throw new Error('Zugriff pausiert. Bitte idealo öffnen und später fortsetzen.');
  }
  return null;
}
