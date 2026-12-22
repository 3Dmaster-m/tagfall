// Deals from many retailers, through DealNews's public RSS feeds.
// Their conditions: credit DealNews, leave links unchanged, and don't add or remove items.
// So these stay in their own section. We keep only the headline, link and basic facts, and never commit them.
import { getText, httpsUrl, money } from '../lib.mjs';

export const name = 'dealnews';
export const enabled = () => true;
const STORES = ['s313/Amazon', 's321/Walmart', 's318/Target', 's560/Best-Buy', 's958/Home-Depot', 's1308/Lowes',
  's897/Costco', 's857/Sams-Club', 's288/Macys', 's1009/Kohls', 's50/eBay', 's504/Newegg', 's274/Staples',
  's1909/Harbor-Freight-Tools', 's289/Walgreens', 's1186/Nike', 's870/adidas', 's38875/Wayfair', 's549/REI',
  's1692/Woot-An-Amazon-Company', 's415/Apple', 's6058/Samsung', 's604/Dell-Technologies', 's786/HP', 's1662/Lenovo',
  's320/JCPenney', 's508/Nordstrom', 's41081/Nordstrom-Rack', 's2278/Belk', 's363/Overstock-com', 's2002/Bed-Bath-Beyond',
  's1216/Pottery-Barn', 's40155/Joss-Main', 's40109/All-Modern', 's424/Office-Depot-and-Office-Max', 's620/Micro-Center',
  's503/Game-Stop', 's1688/Buy-Dig', 's562/Northern-Tool', 's927/Hobby-Lobby', 's1693/Bath-Body-Works', 's532/Vitacost',
  's2181/QVC', 's399/HSN', 's510/Sears', 's659/Foot-Locker', 's682/Finish-Line', 's2658/Under-Armour', 's38814/Columbia',
  's5796/Crocs', 's1491/Levis', 's279/J-Crew', 's5230/Carters', 's600/Gymboree', 's361/Disney-Store', 's42512/lululemon',
  's40852/Fanatics', 's3071/Guitar-Center', 's44411/Ali-Express'];
const FEEDS = ['?rss=1&sort=time', '?rss=1&sort=hotness', 'f1682/Staff-Pick/?rss=1', ...STORES.map(s => `${s}/?rss=1`)]
  .slice(0, Number(process.env.FEED_LIMIT) || undefined); // FEED_LIMIT keeps local test runs short

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const decode = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, hex, dec, n) =>
    n ? NAMED[n.toLowerCase()] : String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec))).trim();

export function parse(xml, now = Date.now()) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item]) => {
    const get = tag => decode(item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`))?.[1] ?? '');
    const link = get('link'), title = get('title'), store = get('dealnews:retailer');
    const ends = Date.parse(get('dealnews:expires')), posted = Date.parse(get('pubDate'));
    if (!httpsUrl(link) || !title || (ends && ends <= now)) return [];
    return [{
      id: `dn-${link.match(/\/(\d+)\.html/)?.[1] ?? link}`, source: name, title, store: store || 'Other',
      category: get('dealnews:category') || null, price: money(get('dealnews:price')), url: link,
      posted: posted ? new Date(posted).toISOString() : null, ends: ends ? new Date(ends).toISOString() : null,
    }];
  });
}

export async function fetchDeals() {
  const byId = new Map();
  for (const f of FEEDS) {
    try {
      for (const d of parse(await getText(`https://www.dealnews.com/${f}`, '*/*', 2))) if (!byId.has(d.id)) byId.set(d.id, d);
    } catch (e) { console.error(`FAILED ${f}: ${e.message}`); }
    await new Promise(r => setTimeout(r, 2000)); // their robots.txt asks for 2 seconds between requests
  }
  if (!byId.size) throw new Error('dealnews: returned no deals');
  return [...byId.values()];
}
