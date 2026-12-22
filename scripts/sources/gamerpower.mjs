// Free games and in-game items. Free API, no key, attribution link required (it is in the footer).
import { getJson, money, httpsUrl } from '../lib.mjs';

export const name = 'gamerpower';

// Order matters: the specific store wins over the general platform.
const STORES = [
  [/epic/i, 'Epic Games Store'], [/steam/i, 'Steam'], [/indiegala/i, 'IndieGala'], [/\bgog\b/i, 'GOG'],
  [/itch\.?io/i, 'itch.io'], [/stove/i, 'Stove'], [/xbox/i, 'Xbox'], [/playstation|\bps[45]\b/i, 'PlayStation'],
  [/switch|nintendo/i, 'Nintendo'], [/android/i, 'Android'], [/\bios\b/i, 'iOS'],
];
const match = text => STORES.find(([re]) => re.test(text))?.[1];

function split(raw, platforms) {
  const tags = [...raw.matchAll(/\(([^)]+)\)/g)].map(m => m[1]);
  const tag = tags.find(match);
  const title = (tag ? raw.replace(`(${tag})`, ' ') : raw)
    .replace(/\s*(Key\s+)?Giveaway\s*$/i, '').replace(/\s+/g, ' ').trim();
  return { title, store: (tag && match(tag)) || match(platforms) || 'Other' };
}

export function normalize(rows, now = Date.now()) {
  return rows.flatMap(g => {
    const ends = /^\d{4}-/.test(g.end_date) ? new Date(g.end_date.replace(' ', 'T') + 'Z') : null;
    const url = httpsUrl(g.open_giveaway_url);
    if (g.status !== 'Active' || !url || (ends && ends <= now)) return [];
    const was = money(g.worth);
    const { title, store } = split(g.title, g.platforms);
    return [{
      id: `gp-${g.id}`,
      source: name,
      title, store,
      category: g.type === 'Game' ? 'Free games' : 'Free add-ons',
      price: 0, was, off: 100,
      url,
      image: httpsUrl(g.image), thumb: httpsUrl(g.thumbnail),
      note: g.platforms,
      ends: ends ? ends.toISOString() : null,
    }];
  });
}

export async function fetchDeals() {
  const rows = await getJson('https://www.gamerpower.com/api/giveaways?sort-by=date');
  if (!Array.isArray(rows)) throw new Error('gamerpower: unexpected response');
  return normalize(rows);
}
