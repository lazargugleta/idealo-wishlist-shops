'use strict';

const api = globalThis.browser ?? chrome;
api.runtime.onMessage.addListener((message, sender, reply) => {
  if (message?.type !== 'openShop' || sender.id !== api.runtime.id ||
      sender.frameId !== 0 || !sender.tab || !sender.url ||
      !api.runtime.getManifest().content_scripts[0].matches.some(pattern => sender.url.startsWith(pattern.slice(0,-1))) ||
      !Array.isArray(message.urls) || !message.urls.length) return;

  const urls = [...new Set(message.urls)];
  for (const raw of urls) {
    const url = typeof raw === 'string' && URL.parse(raw);
    if (!url || url.protocol !== 'https:' || url.username || url.password) return;
  }
  const windowId = sender.tab.windowId;
  Promise.allSettled(urls.map(url => api.tabs.create({ windowId, url, active: false })))
    .then(results => reply({ opened: results.filter(r => r.status === 'fulfilled').length }));
  return true;
});
