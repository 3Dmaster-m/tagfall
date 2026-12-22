import { readFile, writeFile, rename } from 'node:fs/promises';

export const DATA = new URL('../site/data/', import.meta.url);

export async function readJson(name, fallback) {
  let text;
  try { text = await readFile(new URL(name, DATA), 'utf8'); }
  catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
  return JSON.parse(text); // a corrupt file should stop the scan, not be overwritten
}

export async function writeJson(name, value) {
  const tmp = new URL(name + '.tmp', DATA);
  await writeFile(tmp, JSON.stringify(value, null, 1) + '\n');
  await rename(tmp, new URL(name, DATA));
}

export const getJson = async url => JSON.parse(await getText(url, 'application/json'));

export async function getText(url, accept = '*/*', tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'tagfall-scanner/1.0', Accept: accept },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      if (i >= tries) throw new Error(`${new URL(url).host}: ${e.message}`);
      await new Promise(r => setTimeout(r, 2000 * i));
    }
  }
}

export const money = v => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
};

export const percentOff = (price, was) =>
  was > 0 && price < was ? Math.floor((1 - price / was) * 100) : 0;

export const httpsUrl = u => {
  try { const x = new URL(u); return x.protocol === 'https:' ? x.href : null; } catch { return null; }
};
