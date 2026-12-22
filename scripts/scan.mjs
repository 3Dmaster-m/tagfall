// Daily scan: ask every source, compare with earlier prices, write the site's data.
import { pathToFileURL } from 'node:url';
import { readJson, writeJson, getJson } from './lib.mjs';
import * as cheapshark from './sources/cheapshark.mjs';
import { goDirect } from './sources/steam.mjs';
import * as gamerpower from './sources/gamerpower.mjs';
import * as bestbuy from './sources/bestbuy.mjs';
import * as dealnews from './sources/dealnews.mjs';

const SOURCES = [cheapshark, gamerpower];
const TEMPORARY = [bestbuy, dealnews]; // published, but never committed or kept in history

/** Adds firstSeen / low / dropped to each deal, and returns the updated history. */
export function applyHistory(deals, history, today) {
  const next = { ...history };
  const out = deals.map(d => {
    const h = history[d.id];
    const back = !h || (h.day !== today && dayGap(h.day, today) > 7);
    const rec = {
      first: back ? today : h.first,
      since: h?.since ?? today,
      low: h ? Math.min(h.low, d.price) : d.price,
      price: d.price,
      prev: h && h.day !== today ? h.price : h?.prev ?? null,
      day: today,
    };
    next[d.id] = rec;
    return {
      ...d,
      firstSeen: rec.first,
      tracked: dayGap(rec.since, today),
      lowest: d.price <= rec.low,
      droppedFrom: rec.prev !== null && rec.prev > d.price ? rec.prev : null,
    };
  });
  for (const id of Object.keys(next)) if (dayGap(next[id].day, today) > 365) delete next[id];
  return { deals: out, history: next };
}
/** The same free item can come from two sources: keep the one that knows its end date. */
export function dedupe(deals) {
  const key = d => `${d.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')}|${d.store}`;
  const free = new Map();
  for (const d of deals) {
    if (d.price !== 0) continue;
    const seen = free.get(key(d));
    if (!seen || (!seen.ends && d.ends)) free.set(key(d), d);
  }
  return deals.filter(d => d.price !== 0 || free.get(key(d)) === d);
}
const dayGap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

async function main() {
  const now = new Date(), today = now.toISOString().slice(0, 10);
  const old = await readJson('deals.json', { deals: [], sources: {} });
  const history = await readJson('history.json', {});
  const fresh = [], sources = {};

  await Promise.all(SOURCES.map(async s => {
    try {
      const deals = await s.fetchDeals();
      if (!deals.length) throw new Error(`${s.name}: returned no deals`);
      fresh.push(...deals);
      sources[s.name] = { ok: true, count: deals.length, updated: now.toISOString() };
      console.log(`${s.name}: ${deals.length} deals`);
    } catch (e) {
      console.error(`FAILED ${e.message}`);
      sources[s.name] = { ...old.sources[s.name], ok: false };
    }
  }));
  const live = [], got = {};
  // If one of these fails, reuse what the live site has, for up to a day.
  let before = { deals: [], got: {} };
  if (process.env.SITE_URL) try { before = await getJson(`${process.env.SITE_URL}data/live.json?t=${now.getTime()}`); } catch {}
  await Promise.all(TEMPORARY.map(async s => {
    if (!s.enabled()) return console.log(`${s.name}: skipped, no key yet`);
    try {
      const found = await s.fetchDeals();
      live.push(...found.map(d => ({ ...d, firstSeen: today })));
      got[s.name] = now.toISOString();
      console.log(`${s.name}: ${found.length} deals`);
    } catch (e) { console.error(`FAILED ${e.message}`);
      const since = before.got?.[s.name];
      if (now - Date.parse(since) < 864e5) { live.push(...before.deals.filter(d => d.source === s.name)); got[s.name] = since; }
    }
  }));
  await writeJson('live.json', { updated: now.toISOString(), got, deals: live });
  if (!fresh.length) throw new Error('Every source failed. Kept the previous data.');

  const { deals, history: next } = applyHistory(await goDirect(fresh), history, today);
  // A source that failed today keeps yesterday's deals, for up to 2 days.
  const kept = old.deals.filter(d => !sources[d.source]?.ok &&
    now - Date.parse(old.sources[d.source]?.updated ?? 0) < 2 * 864e5);

  const all = dedupe([...deals, ...kept]);
  await writeJson('deals.json', { updated: now.toISOString(), sources, deals: all });
  await writeJson('history.json', next);
  console.log(`Wrote ${all.length} deals`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch(e => { console.error(e.message); process.exit(1); });
