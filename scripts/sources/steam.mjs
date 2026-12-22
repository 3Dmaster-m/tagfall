// Prices from Steam itself. When Steam matches or beats a listed price, the deal links straight to Steam.
import { getJson } from '../lib.mjs';

export function useSteam(deals, prices) {
  return deals.map(d => {
    const p = d.appId && prices[d.appId]?.success ? prices[d.appId].data?.price_overview : null;
    if (!p || p.currency !== 'USD' || !(p.discount_percent >= 40) || p.final / 100 > d.price) return d;
    return { ...d, store: 'Steam', price: p.final / 100, was: p.initial / 100, off: p.discount_percent,
      url: `https://store.steampowered.com/app/${d.appId}/`, direct: true };
  });
}

export async function goDirect(deals) {
  const ids = [...new Set(deals.map(d => d.appId).filter(Boolean))], prices = {};
  for (let i = 0; i < ids.length; i += 100) {
    try { Object.assign(prices, await getJson(`https://store.steampowered.com/api/appdetails?appids=${ids.slice(i, i + 100)}&cc=us&filters=price_overview`)); }
    catch (e) { console.error(`FAILED ${e.message}`); }
    await new Promise(r => setTimeout(r, 1500));
  }
  const out = useSteam(deals, prices);
  console.log(`steam: ${out.filter(d => d.direct).length} deals link straight to Steam`);
  return out;
}
