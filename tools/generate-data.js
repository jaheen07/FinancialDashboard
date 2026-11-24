// Generates the dummy dataset used by the demo dashboard.
// Run: node tools/generate-data.js
// Output: data/data.json  (no real client store or product names are used)

const fs = require('fs');
const path = require('path');

// ---- seeded random so the data is the same on every run ----
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261124);
const between = (a, b) => a + rnd() * (b - a);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const round2 = (n) => Math.round(n * 100) / 100;

// ---- dates: 20 days, 6 Nov 2026 to 25 Nov 2026 ----
const START = new Date(Date.UTC(2026, 10, 6));
const DAYS = 20;
const dates = [];
for (let i = 0; i < DAYS; i++) {
  const d = new Date(START.getTime() + i * 86400000);
  dates.push(d.toISOString().slice(0, 10));
}

// ---- stores ----
const stores = ['Store A', 'Store B', 'Store C', 'Store D', 'Store E', 'Store F', 'Store G'];
// relative size of each store (drives revenue)
const storeWeight = [1.9, 1.0, 0.9, 0.7, 1.1, 0.6, 1.2];

// ---- products (dummy names built from word lists) ----
const adjectives = ['Wireless', 'Portable', 'Magnetic', 'Foldable', 'Smart', 'Compact', 'Premium', 'Eco'];
const nouns = [
  'Phone Holder', 'Desk Lamp', 'Travel Organizer', 'Kitchen Scale', 'Water Bottle', 'Key Finder',
  'Cable Set', 'Storage Box', 'Neck Fan', 'Mini Blender', 'Yoga Mat', 'Wall Hook'
];
const all = [];
adjectives.forEach((a) => nouns.forEach((n) => all.push(`${a} ${n}`)));
// shuffle
for (let i = all.length - 1; i > 0; i--) {
  const j = Math.floor(rnd() * (i + 1));
  [all[i], all[j]] = [all[j], all[i]];
}
const products = all; // 96 products

// ---- per store assortment ----
const catalog = []; // {s, p, price, cogsRatio, orders, ads, roas, active}
stores.forEach((_, s) => {
  const count = 32 + Math.floor(rnd() * 26); // 32..57 products per store
  const chosen = new Set();
  while (chosen.size < count) chosen.add(Math.floor(rnd() * products.length));
  chosen.forEach((p) => {
    const hero = rnd() < 0.12; // a few best sellers
    catalog.push({
      s, p,
      price: round2(between(14, 78)),
      cogsRatio: between(0.36, 0.47),
      orders: (hero ? between(2.5, 6) : between(0.2, 1.6)) * storeWeight[s],
      roas: between(1.6, 6.2),
      active: between(0.55, 0.97),
      advertised: rnd() < 0.8
    });
  });
});

// ---- day factors: weekend lift, a spike on 15 Nov, a lighter one on 22 Nov ----
function dayFactor(i) {
  const dow = new Date(dates[i] + 'T00:00:00Z').getUTCDay(); // 0 Sun
  let f = 1;
  if (dow === 0 || dow === 6) f *= 1.08;
  if (dates[i] === '2026-11-15') f *= 1.45;
  if (dates[i] === '2026-11-22') f *= 1.2;
  if (dates[i] === '2026-11-18') f *= 0.88;
  return f * between(0.93, 1.07);
}

const rows = []; // [dateIdx, storeIdx, productIdx, revenue, cogs, fees, ads, orders]
for (let d = 0; d < DAYS; d++) {
  const df = dayFactor(d);
  // Seed visible loss cases and a 270% ROAS example in the default all-store table.
  const cogsFactor = d === 0 ? 2.5 : 1;
  const adsFactor = d === 1 ? 2 : d === 2 ? 1.22 : 1;
  catalog.forEach((c) => {
    if (rnd() > c.active) return;
    const orders = Math.round(c.orders * df * between(0.5, 1.6));
    let revenue = orders * c.price;
    let ads = 0;
    if (c.advertised) {
      ads = revenue > 0 ? revenue / (c.roas * between(0.75, 1.3)) : between(0.6, 14);
    }
    // a few days where a product has sales but a bad ads day (loss)
    if (revenue > 0 && rnd() < 0.04) ads *= between(1.8, 3);
    if (revenue === 0 && ads === 0) return;
    const cogs = revenue * c.cogsRatio;
    const fees = revenue * between(0.088, 0.095);
    rows.push([d, c.s, c.p, round2(revenue), round2(cogs * cogsFactor), round2(fees), round2(ads * adsFactor), orders]);
  });
}

// keep only products that appear in at least one row
const used = new Set(rows.map((r) => r[2]));
const remap = new Map();
const finalProducts = [];
products.forEach((name, i) => {
  if (used.has(i)) { remap.set(i, finalProducts.length); finalProducts.push(name); }
});
rows.forEach((r) => { r[2] = remap.get(r[2]); });

const out = {
  meta: {
    generated: 'dummy data, not real',
    currency: 'EUR',
    columns: ['dateIndex', 'storeIndex', 'productIndex', 'revenue', 'cogs', 'platformFees', 'adsSpent', 'orders'],
    breakEvenRoas: 2.0,
    lastSynced: '2026-11-24T09:11:54'
  },
  dates,
  stores,
  products: finalProducts,
  rows
};

const target = path.join(__dirname, '..', 'data', 'data.json');
fs.writeFileSync(target, JSON.stringify(out));

// quick summary
let rev = 0, ads = 0, cogs = 0, fees = 0;
rows.forEach((r) => { rev += r[3]; cogs += r[4]; fees += r[5]; ads += r[6]; });
console.log('rows:', rows.length, 'products:', finalProducts.length, 'stores:', stores.length);
console.log('revenue', Math.round(rev), 'ads', Math.round(ads), 'net', Math.round(rev - cogs - fees - ads),
  'margin', ((rev - cogs - fees - ads) / rev * 100).toFixed(1) + '%', 'roas', (rev / ads * 100).toFixed(0) + '%');
console.log('size KB:', (fs.statSync(target).size / 1024).toFixed(0));
