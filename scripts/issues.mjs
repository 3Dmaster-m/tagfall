// Runs on GitHub. "take" posts deals from the owner, or ones labeled "approved". "close" closes them once saved.
import { execFileSync } from 'node:child_process';
import { readJson, writeJson } from './lib.mjs';
import { makePost, parseIssue, current } from './posts.mjs';

const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8' });
const issues = JSON.parse(gh('issue', 'list', '--state', 'open', '--label', 'deal', '--limit', '200', '--json', 'number,body,author,labels'));
const posts = await readJson('posts.json', []);
const posted = n => posts.some(p => p.id === `issue-${n}`);

if (process.argv[2] === 'close') {
  for (const i of issues.filter(i => posted(i.number)))
    gh('issue', 'close', String(i.number), '--comment', 'Posted to the site. Thank you!');
} else {
  const fresh = [];
  for (const i of issues) {
    const labels = i.labels.map(l => l.name);
    const ok = labels.includes('approved') || i.author.login === process.env.GITHUB_REPOSITORY_OWNER;
    if (!ok || labels.includes('needs-fix') || posted(i.number)) continue;
    try { fresh.push(makePost(parseIssue(i.body), `issue-${i.number}`)); }
    catch (e) {
      gh('issue', 'comment', String(i.number), '--body', `This deal wasn't posted. ${e.message} Edit it, then remove the needs-fix label.`);
      gh('issue', 'edit', String(i.number), '--add-label', 'needs-fix');
    }
  }
  await writeJson('posts.json', [...fresh, ...current(posts)]);
  console.log(`Posted ${fresh.length} submitted deals`);
}
