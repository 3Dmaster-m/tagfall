// Post a deal from this computer:
// npm run post -- --title "Air fryer" --store Target --price 40 --was 130 --url https://...
// In store: --location "Austin, TX" --sku 123456 instead of --url
import { parseArgs } from 'node:util';
import { readJson, writeJson } from './lib.mjs';
import { makePost, current } from './posts.mjs';

const keys = ['title', 'store', 'price', 'was', 'url', 'sku', 'location', 'tagged', 'note', 'days'];
const { values } = parseArgs({ options: Object.fromEntries(keys.map(k => [k, { type: 'string' }])) });
try {
  const post = makePost(values, `post-${Date.now()}`);
  await writeJson('posts.json', [post, ...current(await readJson('posts.json', []))]);
  console.log(`Posted "${post.title}" under ${post.category}.`);
} catch (e) { console.error(e.message); process.exit(1); }
