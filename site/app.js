'use strict';

// Fictional offers in cents. Reuse the extension's optimizer, without network requests.
const products = [
  {offers:[{shop:'Soundhaus', item:12900, fee:995, free:30000}, {shop:'City Audio', item:12700, fee:895}]},
  {offers:[{shop:'Duftgarten', item:5990, fee:490}, {shop:'Parfümerie', item:6290, fee:400}]},
  {offers:[{shop:'Soundhaus', item:24900, fee:995, free:30000}, {shop:'Foto Welt', item:24700, fee:895}]}
];
const money = new Intl.NumberFormat('en-IE', {style:'currency', currency:'EUR'});
const price = cents => money.format(cents / 100);
const rows = [...document.querySelectorAll('#items label')];

function compare() {
  const selected = products.filter((_, i) => rows[i].querySelector('input').checked);
  const plan = optimize(selected, shippingRules(selected));
  document.querySelector('#count').textContent = selected.length + (selected.length === 1 ? ' item' : ' items');
  document.querySelector('#total').textContent = price(plan?.cost ?? 0);
  document.querySelector('#saving').textContent = price(plan ? plan.individual - plan.cost : 0);
  const offers = plan ? [...plan.groups.values()].flatMap(group => group.items) : [];
  for (const [i,row] of rows.entries()) {
    const offer = offers.find(o => o.product === products[i]);
    row.querySelector('small').textContent = offer?.shop ?? 'Not selected';
    row.querySelector('b').textContent = offer ? price(offer.item) : '—';
  }
}
document.querySelector('#items').addEventListener('change', compare);
compare();

const preview = document.querySelector('.screen');
const steps = document.querySelectorAll('.step');
for (const step of steps) {
  step.addEventListener('click', () => {
    for (const other of steps) other.setAttribute('aria-pressed', other === step);
    preview.href = preview.firstElementChild.src = step.dataset.image + '.png';
    preview.firstElementChild.alt = step.firstChild.textContent + ' in the wishlist extension';
  });
}

const dialog = document.querySelector('dialog');
const version = '1.8.0';
const zipUrl = build => 'https://github.com/lazargugleta/idealo-wishlist-shops/releases/download/v' + version + '/Idealo-Wishlist-Shops-' + build + '-' + version + '.zip';
document.querySelector('#chrome-zip').href = zipUrl('Chrome');

function installTarget(ua) {
  if (/Android|Mobile|iPhone|iPad|iPod/.test(ua)) return;
  if (/Firefox\//.test(ua)) return ['#firefox-store', 'Get for Firefox'];
  // Edge also reports Chrome in its user agent.
  if (/Edg\//.test(ua)) return ['#edge-store', 'Get for Edge'];
  if (/Chrome\//.test(ua) && !/OPR\/|Vivaldi\/|SamsungBrowser\//.test(ua) && !navigator.brave) {
    return ['#chrome-zip', 'Get Chrome ZIP'];
  }
}

const target = installTarget(navigator.userAgent);
if (target) {
  const [selector, label] = target;
  const source = document.querySelector(selector);
  const install = document.querySelector('.actions .primary');
  install.href = source.href;
  install.querySelector('span').textContent = label;
  if (source.target) {
    install.target = source.target;
    install.rel = source.rel;
    install.querySelector('use').setAttribute('href', '#external');
  }
}

for (const button of document.querySelectorAll('[data-browser]')) {
  button.addEventListener('click', () => {
    const browser = button.dataset.browser;
    const firefox = browser === 'firefox';
    const name = button.closest('.browser-card').querySelector('span').firstChild.textContent;
    const steps = firefox ? [
      'Download the Firefox ZIP. Keep it zipped.',
      'In Firefox 140 or later, open about:debugging#/runtime/this-firefox.',
      'Choose “Load Temporary Add-on” and select the ZIP. Reload your wishlist. Firefox removes temporary add-ons when it restarts.'
    ] : [
      'Download the Chromium ZIP and extract it to a permanent folder.',
      'Open ' + browser + '://extensions and enable Developer mode.',
      'Choose “Load unpacked” and select the folder containing manifest.json. Reload your wishlist.'
    ];
    dialog.querySelector('img').src = browser + '.png';
    dialog.querySelector('h2').textContent = name + ' ZIP install guide';
    dialog.querySelector('ol').replaceChildren(...steps.map(text => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }));
    dialog.querySelector('#zip').href = zipUrl(firefox ? 'Firefox' : 'Chrome');
    dialog.querySelector('.version').href = 'https://github.com/lazargugleta/idealo-wishlist-shops/releases/tag/v' + version;
    dialog.querySelector('.version').textContent = 'Version ' + version + ' release notes';
    dialog.showModal();
  });
}
