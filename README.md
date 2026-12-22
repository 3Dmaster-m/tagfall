# Tagfall

A free deals site that updates itself every hour: https://3dmaster-m.github.io/tagfall/

GitHub Actions scans the sources, saves the results and publishes the site to GitHub Pages. No other service is needed.

## Post a deal

[Fill in the deal form](https://github.com/3Dmaster-m/tagfall/issues/new?template=deal.yml). It works on a phone.

- The owner's deals publish by themselves within a few minutes.
- Anyone else's wait until the owner adds the `approved` label.
- Deals at $0.05 or less appear under Penny.

## Penny watch

Every scan rates reported clearance items again. When one newly reaches a High penny chance, a `penny-alert` issue is assigned to the owner, and GitHub sends a notification. Stores don't publish penny prices, so it can only watch items someone has reported.

## Turn on Best Buy

1. Get a free key at https://developer.bestbuy.com
2. In this repository, open Settings > Secrets and variables > Actions > New repository secret.
3. Name it `BESTBUY_API_KEY`, paste the key and save. Never put the key in a file here.

Best Buy's terms limit storing its data to 72 hours, so those deals are published but never committed.

## Work on it

Needs Node 22 or newer. `npm run scan` fetches deals, `npm start` opens http://localhost:4173, and `npm test` runs the checks.

To add a store, put a file in `scripts/sources/` and list it in `scripts/scan.mjs`. Use official APIs or affiliate feeds, and read their terms first.
