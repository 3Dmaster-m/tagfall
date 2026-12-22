// PC game prices across many stores. Free API, no key. Links must go through its redirect.
import { getJson, money, percentOff, httpsUrl } from '../lib.mjs';

const API = 'https://www.cheapshark.com/api/1.0';
export const name = 'cheapshark';

export function normalize(rows, stores) {
  const best = new Map();
  for (const d of rows) {
    const price = money(d.salePrice), was = money(d.normalPrice);
    const off = percentOff(price, was);
    if (price === null || off < 40 || !stores[d.storeID]) continue;
    const deal = {
      id: `cs-${d.gameID}`,
      source: name,
      title: d.title.replace(/^[\s\-–—]+/, '').trim(),
      store: stores[d.storeID],
      category: 'PC games',
      price, was, off,
      url: `https://www.cheapshark.com/redirect?dealID=${d.dealID}`,
      image: d.steamAppID
        ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${d.steamAppID}/header.jpg`
        : httpsUrl(d.thumb),
      thumb: httpsUrl(d.thumb),
      rating: Number(d.steamRatingPercent) || null,
      ratings: Number(d.steamRatingCount) || 0,
    };
    const seen = best.get(deal.id);
    if (!seen || deal.price < seen.price) best.set(deal.id, deal);
  }
  return [...best.values()];
}

export async function fetchDeals() {
  const stores = Object.fromEntries(
    (await getJson(`${API}/stores`)).filter(s => s.isActive).map(s => [s.storeID, s.storeName]));
  // Well-reviewed games only: the deepest raw discounts are mostly filler.
  const base = `${API}/deals?onSale=1&pageSize=60&steamRating=75`;
  const urls = [
    ...[0, 1, 2].map(p => `${base}&sortBy=Reviews&pageNumber=${p}`),
    ...[0, 1].map(p => `${base}&sortBy=DealRating&pageNumber=${p}`),
  ];
  const rows = [];
  for (const u of urls) {
    rows.push(...await getJson(u));
    await new Promise(r => setTimeout(r, 1000)); // go easy on a free service
  }
  return normalize(rows.filter(d => Number(d.steamRatingCount) >= 200), stores);
}
