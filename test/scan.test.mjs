import test from 'node:test';
import assert from 'node:assert/strict';
import { applyHistory, dedupe } from '../scripts/scan.mjs';
import { normalize as cs } from '../scripts/sources/cheapshark.mjs';
import { normalize as bb } from '../scripts/sources/bestbuy.mjs';
import { makePost, parseIssue } from '../scripts/posts.mjs';
import { parse as dn } from '../scripts/sources/dealnews.mjs';
import { pennyChance, pennyReports } from '../site/penny.js';
import { review } from '../scripts/penny-watch.mjs';
import { useSteam } from '../scripts/sources/steam.mjs';
import { normalize as gp } from '../scripts/sources/gamerpower.mjs';

test('keeps the cheapest store per game and skips weak discounts', () => {
  const row = (o) => ({ gameID: '1', title: 'A', storeID: '1', dealID: 'x%3D', salePrice: '5.00', normalPrice: '20.00', thumb: 'https://a.b/c.jpg', ...o });
  const out = cs([row(), row({ storeID: '2', salePrice: '4.00' }), row({ gameID: '2', salePrice: '19.00' }), row({ gameID: '3', storeID: '9' })], { 1: 'One', 2: 'Two' });
  assert.equal(out.length, 1);
  assert.equal(out[0].store, 'Two');
  assert.equal(out[0].off, 80);
});

test('giveaways: parses store and worth, drops ended ones', () => {
  const g = { id: 1, title: 'Thing (Steam) Key Giveaway', worth: '$9.99', status: 'Active', type: 'Game', platforms: 'PC, Steam', end_date: 'N/A', open_giveaway_url: 'https://a.b/c' };
  const [d] = gp([g]);
  assert.equal(d.title, 'Thing'); assert.equal(d.store, 'Steam'); assert.equal(d.was, 9.99);
  assert.equal(gp([{ ...g, end_date: '2020-01-01 23:59:00' }]).length, 0);
  assert.equal(gp([{ ...g, open_giveaway_url: 'javascript:alert(1)' }]).length, 0);
});

test('history: detects drops and lows, and is stable when run twice a day', () => {
  const d = p => [{ id: 'a', price: p }];
  const one = applyHistory(d(10), {}, '2026-01-01');
  assert.equal(one.deals[0].droppedFrom, null);
  const two = applyHistory(d(6), one.history, '2026-01-02');
  assert.equal(two.deals[0].droppedFrom, 10);
  assert.equal(two.deals[0].lowest, true);
  assert.equal(applyHistory(d(6), two.history, '2026-01-02').deals[0].droppedFrom, 10);
  const three = applyHistory(d(8), two.history, '2026-01-03');
  assert.equal(three.deals[0].lowest, false);
  assert.equal(three.deals[0].firstSeen, '2026-01-01');
});

test('the same free item from two sources is listed once, with its end date', () => {
  const a = { title: 'Fun Game', store: 'Steam', price: 0 }, b = { ...a, title: 'Fun game', ends: '2030-01-01' };
  assert.deepEqual(dedupe([a, b]), [b]);
  assert.equal(dedupe([a, { ...a, price: 5 }, { ...a, store: 'GOG' }]).length, 3);
});

test('deal form: reads answers, sorts penny finds, rejects bad input', () => {
  const body = '### Item name\n\nDrill <b>bit</b>\n\n### Store\n\nHome Depot\n\n### Price now\n\n$0.01\n\n### Price before\n\n24.98\n\n### Link\n\n_No response_\n\n### SKU or UPC\n\n1001\n\n### Store location\n\nAustin, TX\n\n### Days to show\n\n_No response_';
  const f = parseIssue(body), p = makePost(f, 'issue-1');
  assert.equal(p.category, 'Penny deals'); assert.equal(p.price, 0.01); assert.equal(p.url, null); assert.equal(p.sku, '1001');
  assert.equal(makePost({ ...f, price: '9' }, 'x').category, 'In-store clearance');
  for (const bad of [{ price: 'cheap' }, { price: '-5' }, { url: 'javascript:alert(1)' }, { location: '' }, { days: '900' }, { title: ' ' }])
    assert.throws(() => makePost({ ...f, ...bad }, 'x'), undefined, JSON.stringify(bad));
});

test('Best Buy: keeps real markdowns with safe links', () => {
  const p = { sku: 1, name: 'TV', salePrice: 60, regularPrice: 100, url: 'https://api.bestbuy.com/click/x', image: 'https://pisces.bbystatic.com/x.jpg', categoryPath: [{ name: 'Best Buy' }, { name: 'TV & Home Theater' }] };
  const out = bb([p, { ...p, salePrice: 95 }, { ...p, url: null }]);
  assert.equal(out.length, 1); assert.equal(out[0].off, 40); assert.equal(out[0].category, 'TV & Home Theater');
});

test('store feed: decodes text, leaves links unchanged, drops expired and unsafe items', () => {
  const item = (link, exp = '2099-01-01T00:00:00-05:00') => `<item><title>Men&#039;s &amp; Kids&apos; Boots</title><link>${link}</link><dealnews:retailer>Kohl&#039;s</dealnews:retailer><dealnews:expires>${exp}</dealnews:expires><dealnews:price>19.50</dealnews:price></item>`;
  const out = dn(item('https://www.dealnews.com/a/12.html?iref=rss') + item('javascript:alert(1)') + item('https://a.b/13.html', '2020-01-01T00:00:00Z'));
  assert.equal(out.length, 1);
  assert.equal(out[0].title, "Men's & Kids' Boots"); assert.equal(out[0].store, "Kohl's");
  assert.equal(out[0].url, 'https://www.dealnews.com/a/12.html?iref=rss'); assert.equal(out[0].price, 19.5);
});

test('penny chance rises with age, markdown and matching reports', () => {
  const now = Date.parse('2026-12-20'), c = (o, n) => pennyChance({ price: 5, was: 20, ...o }, n, now)?.level;
  assert.equal(c({ price: 18, tagged: '2026-12-15' }), 'Low');
  assert.equal(c({ price: 9, tagged: '2026-11-25' }), 'Medium');
  assert.equal(c({ tagged: '2026-09-01' }), 'High');
  assert.equal(c({ price: 9 }, 1), 'High');
  assert.equal(pennyChance({ price: null, was: null, tagged: null }), null);
  const p = (id, o) => ({ id, store: 'Home Depot', sku: '1001-234', price: 0.01, location: 'A', ...o });
  const item = p('x', { price: 6 });
  assert.equal(pennyReports(item, [item, p('a'), p('b', { sku: '1001 234', location: 'B' }), p('c', { store: 'Target' }), p('d', { price: 3 })]), 2);
});

test('deal form: checks the tag date and keeps clearance up longer', () => {
  const f = { title: 'Fan', store: 'Home Depot', price: '6', was: '24', location: 'Austin, TX', tagged: '2026-01-02' };
  const now = new Date('2026-02-01');
  assert.equal(makePost(f, 'x', now).ends.slice(0, 10), '2026-04-02');
  assert.throws(() => makePost({ ...f, tagged: 'last week' }, 'x', now));
  assert.throws(() => makePost({ ...f, tagged: '2027-01-01' }, 'x', now));
});

test('penny watch: alerts once when an item reaches High', () => {
  const now = Date.parse('2026-12-20');
  const a = { id: 'a', category: 'In-store clearance', store: 'Home Depot', sku: '1', price: 5, was: 20, tagged: '2026-12-01', location: 'A', ends: '2027-01-30' };
  const one = review([a], {}, now);
  assert.equal(one.alerts.length, 0);
  const penny = { ...a, id: 'b', category: 'Penny deals', price: 0.01, location: 'B' };
  const two = review([a, penny], one.levels, now);
  assert.deepEqual(two.alerts.map(x => x.id), ['a']);
  assert.equal(review([a, penny], two.levels, now).alerts.length, 0);
  assert.equal(review([{ ...a, ends: '2026-01-01' }, penny], {}, now).alerts.length, 0);
});

test('Steam: links direct only when Steam is as cheap or cheaper', () => {
  const d = { id: 'cs-1', appId: '620', store: 'Other shop', price: 2, was: 10, url: 'https://www.cheapshark.com/redirect?dealID=x' };
  const at = (final, currency = 'USD') => ({ 620: { success: true, data: { price_overview: { currency, initial: 999, final, discount_percent: 80 } } } });
  const [x] = useSteam([d], at(199));
  assert.equal(x.url, 'https://store.steampowered.com/app/620/'); assert.equal(x.store, 'Steam'); assert.equal(x.price, 1.99);
  for (const p of [at(300), at(199, 'EUR'), {}, { 620: { success: true, data: [] } }]) assert.equal(useSteam([d], p)[0].url, d.url);
});
