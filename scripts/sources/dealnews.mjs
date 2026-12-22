// Deals from many retailers, through DealNews's public RSS feeds.
// Their conditions: credit DealNews, leave links unchanged, and don't add or remove items.
// So these stay in their own section. We keep only the headline, link and basic facts, and never commit them.
import { getText, httpsUrl, money } from '../lib.mjs';

export const name = 'dealnews';
export const enabled = () => true;
const FEEDS = ['?rss=1&sort=time', '?rss=1&sort=hotness', 'f1682/Staff-Pick/?rss=1'];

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
    for (const d of parse(await getText(`https://www.dealnews.com/${f}`))) if (!byId.has(d.id)) byId.set(d.id, d);
    await new Promise(r => setTimeout(r, 2000)); // their robots.txt asks for 2 seconds between requests
  }
  if (!byId.size) throw new Error('dealnews: returned no deals');
  return [...byId.values()];
}
