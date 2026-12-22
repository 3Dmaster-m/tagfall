import { pennyChance, pennyReports, isPenny } from './penny.js';

const $ = s => document.querySelector(s);
const main = $('#main');
const PAGE = 48;
const SUBMIT = 'https://github.com/3Dmaster-m/tagfall/issues/new?template=deal.yml';
const BIG = ['Amazon', 'Walmart', 'Target', 'Best Buy', 'Home Depot', 'Lowe\'s', 'Costco', 'Sam\'s Club', 'Macy\'s', 'Kohl\'s', 'eBay', 'Walgreens'];
const GAMES = ['cheapshark', 'gamerpower'];
const CLEARANCE = /\b(clearance|liquidation|closeout|last chance|final sale|overstock)\b/i;
const LOCAL = ['Penny deals', 'In-store clearance'];

const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
  return n;
};
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
const usd = n => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const safe = u => (/^https:\/\//.test(u ?? '') ? u : null);

let deals = [], feed = [], updated = null;
const savedRaw = store.get('tagfall-saved', []);
// Saved deals are stored whole, so they stay on the page after a sale ends.
let saved = Array.isArray(savedRaw) ? savedRaw : [];

let toastTimer;
function toast(msg) {
  $('#toast').textContent = msg;
  $('#toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('on'), 2200);
}
function savedCount() {
  $('#saved-count').hidden = !saved.length;
  $('#saved-count').textContent = saved.length;
}

function icon(d) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', d);
  s.append(p); return s;
}

function priceNode(d) {
  if (d.price === 0) return el('div', { class: 'price' }, 'FREE');
  const [whole, cents] = d.price.toFixed(2).split('.');
  return el('div', { class: 'price', 'aria-label': usd(d.price) }, '$' + Number(whole).toLocaleString('en-US'), el('sup', {}, cents));
}

function endsText(iso) {
  const h = (new Date(iso) - Date.now()) / 36e5;
  if (h < 24) return 'Ends within a day';
  return 'Ends ' + new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function card(d) {
  const pic = el('div', { class: 'pic' });
  const sources = [safe(d.image), safe(d.thumb)].filter(Boolean);
  if (sources.length) {
    const img = el('img', { src: sources.shift(), alt: '', loading: 'lazy', decoding: 'async' });
    img.addEventListener('error', () => { sources.length ? img.src = sources.shift() : pic.replaceChildren(d.store); });
    pic.append(img);
  } else pic.append(d.store);

  const flag = d.expired ? 'No longer in today’s scan'
    : d.droppedFrom ? `Dropped from ${usd(d.droppedFrom)}`
    : LOCAL.includes(d.category) ? `Seen ${new Date(d.firstSeen + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}. Scan in store to confirm.`
    : d.source !== 'posts' && d.ends ? endsText(d.ends)
    : d.price > 0 && d.lowest && d.tracked >= 7 ? `Lowest in ${d.tracked} days of tracking` : null;

  const chance = LOCAL.includes(d.category) && !isPenny(d) ? pennyChance(d, pennyReports(d, deals)) : null;
  const isSaved = saved.some(s => s.id === d.id);
  const btn = el('button', {
    class: 'icon save', type: 'button', 'aria-pressed': String(isSaved), 'aria-label': `Save ${d.title}`,
    onclick() {
      const had = saved.some(s => s.id === d.id);
      saved = had ? saved.filter(s => s.id !== d.id) : [d, ...saved];
      btn.setAttribute('aria-pressed', String(!had));
      savedCount();
      toast(!store.set('tagfall-saved', saved) ? 'This browser is blocking saved deals' : had ? 'Removed from saved' : 'Saved on this device');
    },
  }, icon('M6 4h12v16l-6-4.5L6 20z'));

  return el('li', { class: 'deal' }, pic,
    el('div', { class: 'info' }, btn,
      el('h3', {}, safe(d.url) ? el('a', { href: safe(d.url), target: '_blank', rel: 'noopener' }, d.title) : d.title),
      el('p', { class: 'meta' }, d.store + (d.location ? `, ${d.location}` : '') + (d.rating ? `, ${d.rating}% positive reviews` : d.stars ? `, rated ${d.stars} out of 5` : '')),
      d.sku ? el('p', { class: 'meta' }, `SKU ${d.sku}`) : null,
      d.source === 'posts' && d.note ? el('p', { class: 'meta' }, d.note) : null,
      d.source === 'cheapshark' && !d.direct ? el('p', { class: 'meta' }, 'Opens through CheapShark') : null,
      flag ? el('p', { class: 'flag' }, flag) : null,
      chance ? el('p', { class: 'chance' }, el('b', {}, `${chance.level} penny chance`), `: ${chance.reasons.join(', ')}`) : null),
    el('div', { class: 'label' }, priceNode(d),
      d.was > d.price ? el('div', { class: 'was' }, d.price ? el('b', {}, `${d.off}% off`) : null, el('span', {}, 'was ', el('s', {}, usd(d.was)))) : null));
}

const SORTS = {
  picks: ['Best picks', (a, b) => score(b) - score(a)],
  off: ['Biggest discount', (a, b) => b.off - a.off || b.was - a.was],
  low: ['Lowest price', (a, b) => a.price - b.price],
  save: ['Most money saved', (a, b) => ((b.was ?? 0) - b.price) - ((a.was ?? 0) - a.price)],
  new: ['Newest', (a, b) => b.firstSeen.localeCompare(a.firstSeen)],
};
const score = d => (d.source === 'posts' ? 500 : 0) + (d.source === 'cheapshark' && !d.direct ? 0 : 300) + (d.droppedFrom ? 40 : 0) + d.off
  + (d.rating ?? (d.stars ? d.stars * 19 : 50)) + Math.log10((d.ratings ?? 0) + 1) * 14;

function intro(title, text) { return el('div', { class: 'intro' }, el('h1', {}, title), text ? el('p', {}, text) : null); }

const tally = list => {
  const n = new Map();
  for (const d of list) n.set(d.store, (n.get(d.store) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};
// One deal from each store in turn, so a big store doesn't fill the first screen.
function mix(list) {
  const by = new Map();
  for (const d of list) by.set(d.store, [...(by.get(d.store) ?? []), d]);
  const out = [], queues = [...by.values()].sort((a, b) => b.length - a.length);
  for (let i = 0; out.length < list.length; i++) for (const q of queues) if (q[i]) out.push(q[i]);
  return out;
}

function row(d) {
  return el('li', { class: 'row' },
    el('div', { class: 'label' }, d.price === null ? el('div', { class: 'price' }, 'SALE') : priceNode(d)),
    el('div', {}, el('h3', {}, el('a', { href: safe(d.url), target: '_blank', rel: 'noopener' }, d.title)),
      el('p', { class: 'meta' }, [d.store, d.category].filter(Boolean).join(', '))));
}

function browse(pool, title, text, params, route) {
  const f = {
    q: params.get('q') ?? '', store: params.get('store') ?? '', cat: params.get('cat') ?? '',
    max: params.get('max') ?? '', sort: SORTS[params.get('sort')] ? params.get('sort') : 'picks',
  };
  let shown = PAGE;
  const uniq = k => [...new Set(pool.map(d => d[k]))].sort((a, b) => a.localeCompare(b));
  const select = (key, label, opts) => {
    const s = el('select', { onchange: e => { f[key] = e.target.value; shown = PAGE; draw(); } },
      opts.map(([v, t]) => el('option', { value: v, selected: f[key] === v }, t)));
    return el('label', {}, label, s);
  };
  const form = el('form', { class: 'filters', role: 'search', onsubmit: e => e.preventDefault() },
    el('label', {}, 'Search', el('input', { type: 'search', value: f.q, placeholder: 'Title or store', oninput: e => { f.q = e.target.value; shown = PAGE; draw(); } })),
    select('cat', 'Type', [['', 'All types'], ...uniq('category').map(c => [c, c])]),
    select('store', 'Store', [['', 'All stores'], ...uniq('store').map(c => [c, c])]),
    select('max', 'Price', [['', 'Any price'], ['0', 'Free'], ['5', 'Under $5'], ['10', 'Under $10'], ['25', 'Under $25'], ['50', 'Under $50'], ['100', 'Under $100']]),
    select('sort', 'Sort by', Object.entries(SORTS).map(([k, v]) => [k, v[0]])));
  const count = el('span', { role: 'status' });
  const clear = el('button', { class: 'link', type: 'button', onclick: () => { location.hash = route; render(); } }, 'Clear filters');
  const grid = el('ul', { class: 'grid' });
  const more = el('div', { class: 'more' }, el('button', { class: 'btn', type: 'button', onclick: () => {
    const from = shown; shown += PAGE; draw(); grid.children[from]?.querySelector('a, button').focus();
  } }, 'Show more deals'));
  const none = el('div', { class: 'empty' }, 'No deals match those filters. Try a higher price or a different store.');

  function draw() {
    const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = pool.filter(d =>
      (!f.store || d.store === f.store) && (!f.cat || d.category === f.cat) &&
      (f.max === '' || (f.max === '0' ? d.price === 0 : d.price < Number(f.max))) &&
      words.every(w => `${d.title} ${d.store} ${d.category} ${d.sku ?? ''} ${d.location ?? ''}`.toLowerCase().includes(w))).sort(SORTS[f.sort][1]);
    grid.replaceChildren(...list.slice(0, shown).map(card));
    count.textContent = `${list.length} ${list.length === 1 ? 'deal' : 'deals'}`;
    more.hidden = list.length <= shown;
    none.hidden = list.length > 0;
    const p = new URLSearchParams(Object.entries(f).filter(([k, v]) => v !== '' && !(k === 'sort' && v === 'picks')));
    clear.hidden = !p.size;
    history.replaceState(null, '', route + (p.size ? '?' + p : ''));
  }
  main.replaceChildren(intro(title, text), form, el('div', { class: 'result' }, count, clear), grid, none, more);
  draw();
}

function checker() {
  const out = el('p', { class: 'verdict', role: 'status' }, 'Enter the two prices, the tag date, or both.');
  const field = (label, props) => { const i = el('input', { ...props, oninput: update }); return [i, el('label', {}, label, i)]; };
  const [was, wasL] = field('Price before', { type: 'number', min: 0, step: '0.01', inputmode: 'decimal', placeholder: '24.98' });
  const [now, nowL] = field('Price now', { type: 'number', min: 0, step: '0.01', inputmode: 'decimal', placeholder: '6.24' });
  const [tag, tagL] = field('Clearance tag date', { type: 'date', max: new Date().toISOString().slice(0, 10) });
  function update() {
    const price = parseFloat(now.value), before = parseFloat(was.value);
    if (price > 0 && price <= 0.05) { out.textContent = 'That’s already a penny deal.'; return; }
    const c = pennyChance({ price: price > 0 ? price : null, was: price > 0 && before > 0 ? before : null, tagged: tag.value || null });
    out.replaceChildren(...(c ? [el('b', {}, `${c.level} penny chance`), `: ${c.reasons.join(', ')}.`] : ['Enter the two prices, the tag date, or both.']));
  }
  return el('section', { class: 'checker' }, el('h2', {}, 'Could it become a penny?'),
    el('p', { class: 'meta' }, 'Check a clearance item you’ve seen in a store. This is an estimate from age and markdown, not a store schedule.'),
    el('div', { class: 'filters three' }, wasL, nowL, tagL), out);
}

const pages = {
  '#/'(p) {
    const own = deals.filter(d => !GAMES.includes(d.source)); // shopper finds and Best Buy
    const all = tally(feed), mixed = mix(feed);
    let pick = all.some(([s]) => s === p.get('from')) ? p.get('from') : '', q = p.get('find') ?? '', shown = PAGE;
    const rows = el('ul', { class: 'rows' });
    const count = el('p', { class: 'result', role: 'status' });
    const more = el('div', { class: 'more' }, el('button', { class: 'btn', type: 'button', onclick() {
      const from = shown; shown += PAGE; draw(); rows.children[from]?.querySelector('a').focus();
    } }, 'Show more deals'));
    const select = el('select', { onchange: e => choose(e.target.value) },
      el('option', { value: '' }, `All stores (${feed.length})`),
      all.map(([s, c]) => el('option', { value: s, selected: s === pick }, `${s} (${c})`)));
    const chips = el('div', { class: 'chips' }, BIG.filter(b => all.some(([s]) => s === b)).map(s =>
      el('button', { type: 'button', 'data-store': s, onclick: () => choose(pick === s ? '' : s) }, s)));
    function choose(s) { pick = s; select.value = s; shown = PAGE; draw(); }
    function draw() {
      const words = q.toLowerCase().split(/\s+/).filter(Boolean);
      const list = mixed.filter(d => (!pick || d.store === pick) &&
        words.every(w => `${d.title} ${d.store} ${d.category ?? ''}`.toLowerCase().includes(w)));
      rows.replaceChildren(...list.slice(0, shown).map(row));
      count.textContent = list.length ? `${list.length} ${list.length === 1 ? 'deal' : 'deals'}` : 'No deals match. Try another word or store.';
      more.hidden = list.length <= shown;
      chips.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.store === pick)));
      const u = new URLSearchParams(Object.entries({ from: pick, find: q }).filter(([, v]) => v));
      history.replaceState(null, '', '#/' + (u.size ? '?' + u : ''));
    }
    main.replaceChildren(...[
      intro('Today’s store deals', `${all.length} stores checked every hour, with no account needed.`),
      own.length ? el('section', { class: 'feed' }, el('h2', {}, 'Shopper finds'), el('ul', { class: 'grid' }, own.slice(0, 8).map(card))) : null,
      feed.length ? el('section', {},
        el('form', { class: 'filters two', role: 'search', onsubmit: e => e.preventDefault() },
          el('label', {}, 'Search', el('input', { type: 'search', value: q, placeholder: 'Headphones, drill, jacket', oninput: e => { q = e.target.value; shown = PAGE; draw(); } })),
          el('label', {}, 'Store', select)),
        chips, count, rows, more,
        el('p', { class: 'meta credit' }, 'Store headlines from ', el('a', { href: 'https://www.dealnews.com', target: '_blank', rel: 'noopener' }, 'DealNews'), '. Each link opens their page for the deal.'))
        : el('div', { class: 'empty' }, 'Store deals are being refreshed. Check back within the hour.', el('a', { class: 'btn', href: '#/games' }, 'See game deals')),
    ].filter(Boolean));
    if (feed.length) draw();
  },
  '#/games'(p) {
    browse(deals.filter(d => GAMES.includes(d.source)), 'Game deals', 'Well-reviewed games at 40% off or more, plus giveaways.', p, '#/games');
  },
  '#/free'(p) {
    browse(deals.filter(d => d.price === 0), 'Free right now', 'Full games and add-ons you can claim for nothing. Some end soon.', p, '#/free');
  },
  '#/penny'(p) {
    const list = deals.filter(d => LOCAL.includes(d.category));
    const text = 'In-store finds reported by shoppers. Prices vary by store, so scan the item before you count on it.';
    if (list.length) browse(list, 'Penny and in-store deals', text, p, '#/penny');
    else main.replaceChildren(intro('Penny and in-store deals', text));
    const watch = mix(feed.filter(d => CLEARANCE.test(d.title)));
    main.append(checker(), watch.length ? el('section', { class: 'feed' }, el('h2', {}, 'Clearance sales online now'),
      el('p', { class: 'meta' }, 'Checked every hour. Headlines from ', el('a', { href: 'https://www.dealnews.com', target: '_blank', rel: 'noopener' }, 'DealNews'), '.'),
      el('ul', { class: 'rows' }, watch.slice(0, 30).map(row))) : '', el('div', { class: 'prose' },
      list.length ? null : el('p', {}, 'No finds are posted right now. If you spot one at Home Depot, Lowe’s, Walmart or anywhere else, share it here.'),
      el('p', {}, el('a', { class: 'btn', href: SUBMIT, target: '_blank', rel: 'noopener' }, 'Share a find')),
      el('p', { class: 'meta' }, 'Sharing needs a free GitHub account. Your GitHub name and what you write are public, and each find is reviewed before it’s posted.'),
      el('h2', {}, 'How penny deals work'),
      el('p', {}, 'Some stores drop leftover clearance stock to $0.01 in their system when it’s due to come off the shelf. Stores don’t advertise it, and an item can ring up at a penny in one branch and full price in another.'),
      el('h2', {}, 'How the penny chance works'),
      el('p', {}, 'An item scores higher the longer it has been on clearance, the deeper its markdown, and when shoppers report the same SKU at a penny elsewhere. We ignore price endings, because shoppers disagree about what they mean.'),
      el('h2', {}, 'How to check one'),
      el('p', {}, 'Match the SKU, then scan the barcode at a price checker or self-checkout. The shelf tag may still show the old price. Staff can decline the sale, so be polite if they do.')));
  },
  '#/saved'() {
    const live = new Map(deals.map(d => [d.id, d]));
    const list = saved.map(s => live.get(s.id) ?? { ...s, expired: true });
    main.replaceChildren(intro('Your saved deals', 'Kept in this browser only.'),
      list.length ? el('ul', { class: 'grid' }, list.map(card))
        : el('div', { class: 'empty' }, 'Nothing saved yet. Use the bookmark on any deal to keep it here.', el('a', { class: 'btn', href: '#/' }, 'Browse deals')));
  },
  '#/guide'() {
    const s = (h, ...ps) => [el('h2', {}, h), ...ps.map(t => el('p', {}, t))];
    main.replaceChildren(intro('How to tell a real deal'), el('div', { class: 'prose' },
      s('Judge the price, not the percentage', 'The “was” price is the store’s own list price, and some items are rarely sold at it. Compare the price you would pay with two or three other stores.'),
      s('What our labels mean', '“Dropped from” shows the higher price we saw on an earlier day. “Lowest in 30 days of tracking” covers only the days we have been watching, not all time.'),
      s('Check in-store clearance', 'Shelf tags can lag behind the register. Scan the barcode in the store’s app or at a price checker before you queue, because markdowns often differ between branches.'),
      s('Before you pay', 'Add shipping and tax, read the return policy on clearance items, and check who the seller is on marketplace listings.')));
  },
};

function render() {
  const [route, query = ''] = (location.hash || '#/').split('?');
  const key = pages[route] ? route : '#/';
  document.querySelectorAll('nav a').forEach(a =>
    a.getAttribute('href') === key ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  pages[key](new URLSearchParams(query));
}
addEventListener('hashchange', () => { render(); scrollTo(0, 0); main.focus({ preventScroll: true }); });

$('.skip').addEventListener('click', e => { e.preventDefault(); main.focus(); });
$('#theme').addEventListener('click', () => {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  try { localStorage.setItem('tagfall-theme', root.dataset.theme); } catch {}
});

const load = async f => { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error(f); return r.json(); };
try {
  const [scan, posts, live] = await Promise.all([load('data/deals.json'),
    load('data/posts.json').catch(() => []), load('data/live.json').catch(() => ({ deals: [] }))]);
  const recent = Date.now() - new Date(live.updated) < 72 * 36e5 ? live.deals.filter(d => !d.ends || new Date(d.ends) > Date.now()) : [];
  const liveDeals = recent.filter(d => d.source !== 'dealnews');
  feed = recent.filter(d => d.source === 'dealnews');
  $('#bestbuy-credit').hidden = !liveDeals.length;
  updated = new Date(scan.updated);
  deals = [...posts, ...liveDeals, ...scan.deals].filter(d => !d.ends || new Date(d.ends) > Date.now());
  $('#updated').textContent = 'Last scan: ' + updated.toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' });
  savedCount();
  render();
} catch (e) {
  console.error(e);
  main.replaceChildren(el('div', { class: 'empty' }, 'The deals didn’t load. Check your connection, then try again.',
    el('button', { class: 'btn', type: 'button', onclick: () => location.reload() }, 'Try again')));
}
