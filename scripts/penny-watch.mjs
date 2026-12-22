// Runs with every scan. Rates each reported clearance item again, and alerts the owner when one newly reaches "High".
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { readJson, writeJson } from './lib.mjs';
import { pennyChance, pennyReports, isPenny } from '../site/penny.js';

const LOCAL = ['Penny deals', 'In-store clearance'];

export function review(posts, before, now = Date.now()) {
  const levels = {}, alerts = [];
  for (const d of posts) {
    if (!LOCAL.includes(d.category) || isPenny(d) || new Date(d.ends) <= now) continue;
    const c = pennyChance(d, pennyReports(d, posts), now);
    if (!c) continue;
    levels[d.id] = c.level;
    if (c.level === 'High' && before[d.id] !== 'High') alerts.push({ ...d, reasons: c.reasons });
  }
  return { levels, alerts };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { levels, alerts } = review(await readJson('posts.json', []), await readJson('watch.json', {}));
  const plain = s => String(s ?? '').replace(/[@#<>`\[\]]/g, ' ').trim(); // no mentions, links or markup
  for (const a of alerts) {
    const body = [`${plain(a.title)} at ${plain(a.store)}, ${plain(a.location)}`, a.sku ? `SKU ${plain(a.sku)}` : '',
      `Last seen at $${a.price.toFixed(2)}. Why: ${a.reasons.join(', ')}.`, 'This is an estimate. Scan it in the store to check.'].filter(Boolean).join('\n\n');
    execFileSync('gh', ['issue', 'create', '--title', `Penny alert: ${plain(a.title)}`, '--label', 'penny-alert',
      '--assignee', process.env.GITHUB_REPOSITORY_OWNER, '--body', body], { stdio: 'inherit' });
  }
  await writeJson('watch.json', levels);
  console.log(`Penny watch: ${Object.keys(levels).length} items checked, ${alerts.length} new alerts`);
}
