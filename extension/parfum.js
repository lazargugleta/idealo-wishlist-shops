'use strict';

(() => {
  const api = globalThis.browser ?? chrome;
  const id = location.pathname.match(/_z(\d+)\/?$/)?.[1];
  const form = document.querySelector('form[data-buy-form] input[data-detail-productid][name="IDproduct"]')?.form;
  const available = id && form?.action === location.origin + '/warenkorb/' &&
    form.method === 'get' && form.elements.act?.value === 'add' && form.elements.IDproduct?.value === id &&
    form.querySelector('button[type="submit"]:enabled');

  async function cart(product) {
    const url = new URL('/warenkorb/', location.origin);
    if (product) url.search = new URLSearchParams({act:'add', redir:'1', IDproduct:product, No:'1'});
    const response = await fetch(url, {
      mode:'same-origin', cache:'no-store', redirect:'manual', signal:AbortSignal.timeout(15000)
    });
    // The shop can redirect an add back to the referring product. Only read the cart again.
    if (product && response.type === 'opaqueredirect') return cart();
    if (!response.ok || new URL(response.url).pathname !== '/warenkorb/') throw Error('Cart unavailable');
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    if (!doc.querySelector('form#cart')) throw Error('Cart not recognized');
    return new Set([...doc.querySelectorAll('[data-cart="row"][data-product-id]')].map(row => row.dataset.productId));
  }

  async function addMissing(ids) {
    let present = await cart();
    for (const product of ids) {
      if (present.has(product)) continue;
      present = await cart(product);
      if (!present.has(product)) return false;
    }
    return ids.every(product => present.has(product));
  }

  if (available) api.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== api.runtime.id || sender.tab || message?.type !== 'addProducts' ||
        !Array.isArray(message.ids) || message.ids.at(-1) !== id ||
        !message.ids.every(product => /^\d+$/.test(product))) return;
    addMissing(message.ids).then(ok => reply({ok}), () => reply({ok:false}));
    return true;
  });
  api.runtime.sendMessage({type:'parfumProduct', id:available ? id : null}).catch(() => {});
})();
