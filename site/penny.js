// Estimates how close a clearance item is to a penny. A rough guide, not a store's real schedule.
// Price endings are ignored on purpose: shoppers' guides disagree about what they mean.
const WEEK = 7 * 864e5;
export const isPenny = d => d.price > 0 && d.price <= 0.05;
const norm = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** item: { price, was, tagged }. pennyElsewhere: other places that reported this SKU at a penny. */
export function pennyChance(item, pennyElsewhere = 0, now = Date.now()) {
  const reasons = [];
  let points = 0;
  const weeks = item.tagged ? Math.floor((now - Date.parse(item.tagged)) / WEEK) : null;
  if (weeks !== null && weeks >= 0) {
    points += weeks >= 14 ? 3 : weeks >= 7 ? 2 : weeks >= 3 ? 1 : 0;
    reasons.push(weeks < 1 ? 'tagged this week' : `on clearance ${weeks} ${weeks === 1 ? 'week' : 'weeks'}`);
  }
  const off = item.was > item.price ? Math.floor((1 - item.price / item.was) * 100) : null;
  if (off !== null) {
    points += off >= 75 ? 3 : off >= 50 ? 2 : off >= 25 ? 1 : 0;
    reasons.push(`${off}% off`);
  }
  if (pennyElsewhere) {
    points += 4;
    reasons.push(`a penny at ${pennyElsewhere} other ${pennyElsewhere === 1 ? 'place' : 'places'}`);
  }
  if (!reasons.length) return null;
  return { level: points >= 5 ? 'High' : points >= 3 ? 'Medium' : 'Low', reasons };
}

export const pennyReports = (item, all) => !item.sku ? 0 : new Set(all
  .filter(d => d.id !== item.id && isPenny(d) && norm(d.sku) === norm(item.sku) && norm(d.store) === norm(item.store))
  .map(d => norm(d.location))).size;
