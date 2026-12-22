// Best Buy sale prices. Needs a free key in BESTBUY_API_KEY.
// Their terms cap storage at 72 hours, so this source is never committed or added to price history.
import { getJson, money, percentOff, httpsUrl } from '../lib.mjs';

export const name = 'bestbuy';
export const temporary = true;
export const enabled = () => Boolean(process.env.BESTBUY_API_KEY);

export function normalize(products) {
  return products.flatMap(p => {
    const price = money(p.salePrice), was = money(p.regularPrice), url = httpsUrl(p.url);
    const off = percentOff(price, was);
    if (!price || !url || off < 25) return [];
    return [{
      id: `bb-${p.sku}`, source: name, title: p.name, store: 'Best Buy',
      category: p.categoryPath?.[1]?.name ?? 'Electronics',
      price, was, off, url,
      image: httpsUrl(p.image), thumb: null,
      stars: Number(p.customerReviewAverage) || null,
      ratings: Number(p.customerReviewCount) || 0,
    }];
  });
}

export async function fetchDeals() {
  const show = 'sku,name,salePrice,regularPrice,url,image,customerReviewAverage,customerReviewCount,categoryPath.name';
  const filter = '(onSale=true&type=HardGood&onlineAvailability=true&customerReviewAverage>=4&customerReviewCount>50)';
  const products = [];
  for (let page = 1, pages = 1; page <= Math.min(pages, 10); page++) {
    const q = new URLSearchParams({ format: 'json', show, pageSize: 100, page, sort: 'customerReviewCount.dsc', apiKey: process.env.BESTBUY_API_KEY });
    const res = await getJson(`https://api.bestbuy.com/v1/products${encodeURI(filter)}?${q}`);
    pages = res.totalPages ?? 1;
    products.push(...(res.products ?? []));
    await new Promise(r => setTimeout(r, 400));
  }
  return normalize(products).sort((a, b) => b.off - a.off).slice(0, 300);
}
