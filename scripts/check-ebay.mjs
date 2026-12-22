// Checks the eBay keys with one sign-in and one small search. Never prints the keys or the token.
const id = process.env.EBAY_CLIENT_ID?.trim(), secret = process.env.EBAY_CLIENT_SECRET?.trim();
const stop = m => { console.log(`RESULT: ${m}`); process.exit(1); };
if (!id) stop('EBAY_CLIENT_ID is not saved.');
if (!secret) stop('EBAY_CLIENT_SECRET is not saved.');
if (/SBX/.test(id) || /^SBX/.test(secret)) stop('These are Sandbox keys. Use the Production ones.');

const signal = () => AbortSignal.timeout(20000);
const login = await fetch('https://api.ebay.com/identity/v1/oauth2/token', {
  method: 'POST', signal: signal(),
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}` },
  body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'https://api.ebay.com/oauth/api_scope' }),
});
const auth = await login.json().catch(() => ({}));
if (!login.ok || !auth.access_token) stop(`eBay rejected the keys (HTTP ${login.status}, ${auth.error ?? 'no reason given'}).`);
console.log('Sign-in worked.');

const res = await fetch('https://api.ebay.com/buy/browse/v1/item_summary/search?q=headphones&limit=5', {
  signal: signal(), headers: { Authorization: `Bearer ${auth.access_token}`, 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_US' },
});
const data = await res.json().catch(() => ({}));
if (!res.ok) stop(`The keys are valid, but eBay refused the search (HTTP ${res.status}, error ${data.errors?.[0]?.errorId ?? 'unknown'}).`);
console.log(`RESULT: The keys work. The test search returned ${data.itemSummaries?.length ?? 0} items.`);
