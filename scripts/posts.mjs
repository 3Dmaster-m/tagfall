// Turns a filled-in deal form into a post, with every field checked.
import { money, percentOff, httpsUrl } from './lib.mjs';

const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function makePost(f, id, now = new Date()) {
  const title = clean(f.title, 120), store = clean(f.store, 40), location = clean(f.location, 80);
  const priceText = clean(f.price, 20);
  const price = /^\$?\d[\d,]*(\.\d{1,2})?$/.test(priceText) ? money(priceText) : null;
  const was = clean(f.was, 20) ? money(f.was) : null;
  const url = clean(f.url, 500), tagged = clean(f.tagged, 10);
  const penny = price > 0 && price <= 0.05;
  const days = f.days ? Number(f.days) : penny ? 14 : location ? 60 : 7; // clearance stays up so its penny chance can build
  if (!title) throw new Error('Title is missing.');
  if (!store) throw new Error('Store is missing.');
  if (price === null) throw new Error('Price must be a number, such as 0.01 or 29.99.');
  if (url && !httpsUrl(url)) throw new Error('The link must start with https://');
  if (!url && !location) throw new Error('Add a link, or the store location for an in-store deal.');
  if (tagged && !(/^\d{4}-\d\d-\d\d$/.test(tagged) && Date.parse(tagged) <= now.getTime())) throw new Error('The clearance tag date must look like 2026-11-30 and not be in the future.');
  if (!(days >= 1 && days <= 60)) throw new Error('Days must be between 1 and 60.');
  return {
    id, source: 'posts', title, store,
    category: penny ? 'Penny deals' : location ? 'In-store clearance' : 'Store finds',
    price, was, off: was ? percentOff(price, was) : 0,
    url: url ? httpsUrl(url) : null, image: null,
    sku: clean(f.sku, 40) || null, location: location || null, tagged: tagged || null, note: clean(f.note, 280) || null,
    firstSeen: now.toISOString().slice(0, 10),
    ends: new Date(now.getTime() + days * 864e5).toISOString(),
  };
}

export const current = (posts, now = new Date()) => posts.filter(p => new Date(p.ends) > now);

const LABELS = { 'Item name': 'title', Store: 'store', 'Price now': 'price', 'Price before': 'was', Link: 'url',
  'SKU or UPC': 'sku', 'Store location': 'location', 'Clearance tag date': 'tagged', Note: 'note', 'Days to show': 'days' };

/** GitHub writes form answers as "### Question", a blank line, then the answer. */
export function parseIssue(body) {
  const out = {};
  for (const part of String(body ?? '').replace(/\r/g, '').split(/^### /m).slice(1)) {
    const [label, ...rest] = part.split('\n');
    const value = rest.join('\n').trim();
    const key = LABELS[label.trim()];
    if (key && !(key in out) && value !== '_No response_') out[key] = value;
  }
  return out;
}
