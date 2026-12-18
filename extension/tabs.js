'use strict';

const api = globalThis.browser ?? chrome;
const shop = 'https://www.parfum-zentrum.de';
let filling = false, waiting;

// Resolve every Idealo offer in the same disposable tab before changing the cart.
async function fillCart(windowId, urls) {
  const {id} = await api.tabs.create({windowId, active:false, url:'about:blank'});
  const ids = new Set();
  for (const url of urls) {
    let timer;
    try {
      const product = await new Promise((resolve, reject) => {
        waiting = {id, resolve};
        timer = setTimeout(() => resolve(null), 20000);
        api.tabs.update(id, {url}).catch(reject);
      });
      if (!product || ids.has(product)) return false;
      ids.add(product);
    } finally {
      clearTimeout(timer);
      waiting = null;
    }
  }
  const result = await api.tabs.sendMessage(id, {type:'addProducts', ids:[...ids]}, {frameId:0});
  await api.tabs.update(id, {url:shop + '/warenkorb/', active:true});
  return result?.ok === true;
}

api.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== api.runtime.id || sender.frameId !== 0 || !sender.tab || !sender.url) return;
  if (message?.type === 'parfumProduct') {
    if (waiting?.id !== sender.tab.id) return;
    const url = new URL(sender.url);
    const id = url.pathname.match(/_z(\d+)\/?$/)?.[1];
    if (url.origin === shop) waiting.resolve(id && id === message.id ? id : null);
    return;
  }
  if (!api.runtime.getManifest().content_scripts[0].matches.some(pattern => sender.url.startsWith(pattern.slice(0,-1)))) return;
  if (message?.type === 'prepareCart') {
    const {shop, items} = message;
    if (typeof shop !== 'string' || !Array.isArray(items) || !items.length ||
        !items.every(item => {
          if (typeof item?.name !== 'string' || typeof item.price !== 'string') return false;
          if (item.url === null) return true;
          const url = typeof item.url === 'string' && URL.parse(item.url);
          return url?.protocol === 'https:' && !url.username && !url.password;
        })) return;
    const key = 'cart:' + crypto.randomUUID();
    const url = api.runtime.getURL('cart.html#' + key);
    api.storage.session.set({[key]:{shop, items}}).then(() =>
      api.tabs.create({windowId:sender.tab.windowId, url})
    ).then(() => reply({ok:true}), () => {
      api.storage.session.remove(key);
      reply({ok:false});
    });
    return true;
  }
  if (!['openShop','fillCart'].includes(message?.type) || !Array.isArray(message.urls) || !message.urls.length) return;

  const urls = [...new Set(message.urls)];
  for (const raw of urls) {
    const url = typeof raw === 'string' && URL.parse(raw);
    if (!url || url.protocol !== 'https:' || url.username || url.password) return;
    if (message.type === 'fillCart' && (url.origin !== new URL(sender.url).origin ||
        !/^www\.idealo\.(at|de)$/.test(url.hostname) || url.pathname !== '/relocator/relocate' ||
        url.searchParams.get('type') !== 'offer' || !url.searchParams.get('offerKey') ||
        !url.searchParams.get('sid') || !/^\d+$/.test(url.searchParams.get('productid')))) return;
  }
  const windowId = sender.tab.windowId;
  if (message.type === 'fillCart') {
    if (filling) { reply({ok:false}); return; }
    filling = true;
    fillCart(windowId, urls).then(ok => reply({ok}), () => reply({ok:false}))
      .finally(() => { filling = false; });
    return true;
  }
  Promise.allSettled(urls.map(url => api.tabs.create({ windowId, url, active: false })))
    .then(results => reply({ opened: results.filter(r => r.status === 'fulfilled').length }));
  return true;
});
