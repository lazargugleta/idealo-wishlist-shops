const assert = require('node:assert/strict');
const fs = require('node:fs');
const { shippingRules, optimize } = require('node:vm').runInNewContext(
  fs.readFileSync(require.resolve('../extension/basket.js'),'utf8') + '\n({shippingRules, optimize})',{performance});
const offer = (shop,item,fee,free=null) => ({shop,item,fee,free});
const product = (...offers) => ({offers});
const solve = p => optimize(p,shippingRules(p));
const oneShop = (p, rules=shippingRules(p)) => optimize(p,rules,{singleShop:true});
const split = [product(offer('A',900,100),offer('B',1200,200)),product(offer('B',1000,200),offer('C',900,100))];
assert.equal(solve(split).cost,2000);
assert.equal(oneShop(split).cost,2400);
assert.equal(oneShop(split).groups.get('B').items.length,2);
assert.equal(oneShop([product(offer('A',100,0)),product(offer('B',100,0))]),null);
// The higher-priced offer from the same shop qualifies the whole order for free shipping.
assert.equal(oneShop([product(offer('A',500,200),offer('A',550,200,1000)),product(offer('A',450,200))]).cost,1000);
const pair = [product(offer('A',1000,200),offer('B',1100,300)), product(offer('B',1000,300))];
assert.equal(solve(pair).cost,2400);
assert.equal(solve(pair).individual,2500);
assert.equal(solve([product(offer('A',3000,500,7000)),product(offer('A',4000,500))]).cost,7000);
assert.equal(solve([product(offer('A',3000,500,7000)),product(offer('A',3999,500))]).cost,7499);
assert.equal(solve([product(offer('deloox.at',1500,495)),product(offer('deloox.at',1500,495))]).cost,3195);
assert.equal(solve([product(offer('parfimo.at',12900,495))]).cost,12900);
assert.equal(solve([product(offer('A',200,120),offer('A',210,120,210))]).cost,210);
assert.equal(solve([product()]),null);
assert.equal(solve([product(offer('A',400,300)),product(offer('A',500,400))]).cost,1300);
let seed=255;
function random(n) { seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n; }
function brute(products, rules, i=0, plan=[]) {
  if(i<products.length) return Math.min(...products[i].offers.map(o=>brute(products,rules,i+1,[...plan,o])));
  let sum = 0;
  for (const [shop,rule] of rules) {
    const group=plan.filter(o=>o.shop===shop);
    if (!group.length) continue;
    const value=group.reduce((p,o)=>p+o.item,0);
    const fee=rule.fee ?? Math.max(...group.map(o=>o.fee));
    sum+=value+(rule.from && value>=rule.from ? Math.min(fee,rule.reduced):fee);
  }
  return sum;
}
for(let t=0;t<400;t++){
  const products=Array.from({length:1+random(6)},()=>product(...Array.from({length:1+random(4)},
    ()=>offer('Shop'+random(5),1+random(5000),random(950),random(3)===0?random(8000):null))));
  const rules=shippingRules(products);
  for(const r of rules.values()){
    if(random(3)===0)r.fee=random(650);
    r.reduced=random(300);
  }
  const plan=optimize(products,rules);
  assert.ok(plan.exact);
  assert.equal(plan.cost,brute(products,rules));
  assert.ok(plan.cost<=plan.individual);
  assert.equal([...plan.groups.values()].reduce((s,g)=>s+g.shipping+g.subtotal,0),plan.cost);
  const single=oneShop(products,rules);
  const costs=[...rules.keys()].map(shop=>brute(products.map(p=>product(...p.offers.filter(o=>o.shop===shop))),rules));
  assert.equal(single?.cost ?? Infinity,Math.min(...costs));
  if(single){
    assert.equal(single.groups.size,1);
    assert.equal([...single.groups.values()][0].items.length,products.length);
    assert.ok(single.cost>=plan.cost);
  }
}
const big=Array.from({length:69},(_,i)=>product(...Array.from({length:10},(_,j)=>offer('Shop'+j,2000+random(500),3000,250000))));
const approx=optimize(big,shippingRules(big),{limitMs:0});
assert.equal(approx.exact,false);
assert.equal([...approx.groups.values()].flatMap(g=>g.items).length,69);
assert.equal([...oneShop(big).groups.values()][0].items.length,69);
console.log('Passed 400 exhaustive comparisons in both modes, threshold and rate cases, incomplete baskets and 69-item timeout.');
