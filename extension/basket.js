'use strict';

// All prices and subtotals are integer cents.
function shippingRules(products, austrianDefaults = true) {
  const rules = new Map();
  for (const { offers } of products) {
    for (const { shop, free, fee } of offers) {
      if (!rules.has(shop)) rules.set(shop, { maxFee: 0, from: null, reduced: 0 });
      const rule = rules.get(shop);
      rule.maxFee = Math.max(rule.maxFee, fee);
      if (free) rule.from = Math.max(rule.from ?? 0, free);
    }
  }
  for (const [shop, rule] of rules) {
    if (rule.from) rule.source = 'idealo';
    else if (austrianDefaults && shop === 'parfimo.at') {
      rule.from = 12900;
      rule.source = 'https://www.parfimo.at/agb/';
    } else if (austrianDefaults && shop === 'deloox.at') {
      rule.from = 3000;
      rule.reduced = 195;
      rule.source = 'https://www.deloox.at/kundenservice.php';
    }
  }
  return rules;
}

function postage(rule, subtotal, fee) {
  if (!subtotal) return 0;
  const normal = rule.fee ?? fee;
  return rule.from && subtotal >= rule.from ? Math.min(normal, rule.reduced) : normal;
}

function optimize(products, rules, { limitMs = 450, singleShop = false } = {}) {
  if (!products.length || products.some(p => !p.offers.length)) return null;
  const shops = [...rules.keys()];
  const indices = new Map(shops.map((name, i) => [name, i]));
  const rates = [...rules.values()];
  const deadline = performance.now() + limitMs;
  const rows = products.map(product => {
    const choices = product.offers.map(o => {
      const index = indices.get(o.shop);
      const single = o.item + postage(rates[index], o.item, o.fee);
      return { ...o, product, index, single };
    });
    return choices.sort((a,b) => a.single - b.single || a.item - b.item);
  }).sort((a,b) => a.length - b.length);
  const individual = rows.reduce((sum, row) => sum + row[0].single, 0);
  const amount = new Array(shops.length).fill(0);
  const fees = new Array(shops.length).fill(0);
  let cost = Infinity, chosen = [], exact = true, visited = 0;

  // Seed with separate winners, lowest item prices, then each shop as a common supplier.
  function score(plan) {
    amount.fill(0);
    fees.fill(0);
    let price = 0;
    for (const { item, index, fee } of plan) {
      price += item;
      amount[index] += item;
      fees[index] = Math.max(fees[index], fee);
    }
    for (let i = 0; i < shops.length; i++) price += postage(rates[i], amount[i], fees[i]);
    if (price < cost) { cost = price; chosen = plan.slice(); }
  }
  if (!singleShop) {
    score(rows.map(r => r[0]));
    score(rows.map(r => r.reduce((a,b) => a.item <= b.item ? a : b)));
  }
  for (let i = 0; i < shops.length; i++) {
    const offers = rows.map(r => r.find(o => o.index === i));
    if (singleShop && offers.includes(undefined)) continue;
    score(offers.map((o,k) => o || rows[k][0]));
  }
  if (!chosen.length) return null;

  // Lower bound: cheapest unassigned items plus shipping that cannot disappear.
  const remaining = new Array(rows.length + 1).fill(0);
  const capacity = [amount.slice().fill(0)];
  for (let k = rows.length - 1; k >= 0; k--) {
    remaining[k] = remaining[k+1] + Math.min(...rows[k].map(o => o.item));
    const max = capacity[0].slice();
    for (const o of rows[k]) max[o.index] = Math.max(max[o.index], capacity[0][o.index] + o.item);
    capacity.unshift(max);
  }
  amount.fill(0);
  fees.fill(0);
  const plan = [];
  function visit(k, items) {
    if (items + remaining[k] >= cost) return;
    if ((++visited & 1023) === 0 && performance.now() >= deadline) { exact = false; return; }
    let lower = items + remaining[k];
    for (let i = 0; i < shops.length; i++) {
      if (amount[i]) lower += postage(rates[i], amount[i] + capacity[k][i], fees[i]);
    }
    if (lower >= cost) return;
    if (k === rows.length) { cost = lower; chosen = plan.slice(); return; }
    for (const o of rows[k]) {
      if (singleShop && k && o.index !== plan[0].index) continue;
      const i = o.index, oldFee = fees[i];
      fees[i] = Math.max(oldFee, o.fee);
      amount[i] += o.item;
      plan[k] = o;
      visit(k + 1, items + o.item);
      amount[i] -= o.item;
      fees[i] = oldFee;
      if (!exact) return;
    }
  }
  visit(0, 0);

  const groups = new Map();
  for (const offer of chosen) {
    const {shop, item, fee} = offer;
    if (!groups.has(shop)) groups.set(shop, { items: [], subtotal: 0, fee: 0 });
    const group = groups.get(shop);
    group.items.push(offer);
    group.subtotal += item;
    group.fee = Math.max(group.fee, fee);
    group.shipping = postage(rules.get(shop), group.subtotal, group.fee);
  }
  return { cost, individual, exact, groups };
}
