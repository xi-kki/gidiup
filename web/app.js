// Gidiup front end. All API text goes in with textContent, never innerHTML.
import { drawMap } from './viz.js';
import { setWallet } from './chat.js';
import { jupiterQuote, quoteText, marketCheck, marketText } from './quote.js';
import { makeReceipt } from './share.js';
const $ = id => document.getElementById(id);
const addr = $('addr'), go = $('go'), statusEl = $('status'), out = $('out');

const usd = n => {
  if (!Number.isFinite(n)) return '$0';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + 'M';
  if (n >= 1e4) return '$' + Math.round(n / 1e3) + 'K';
  if (n >= 100) return '$' + Math.round(n).toLocaleString('en-US');
  return '$' + n.toFixed(2);
};
const ngn = (n, rate) => (rate ? '≈ ₦' + Math.round(n * rate).toLocaleString('en-US') : '');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const MARK = { Fine: '✓ ', Check: '! ', Risky: '✕ ', Unknown: '? ' };

function setStatus(msg, isErr) { statusEl.textContent = msg; statusEl.className = isErr ? 'err' : ''; }

// One screen: decide what fills the space under the search bar.
let hasWallet = false, mapRows = [];
function layout() {
  const token = $('tokenRow').hidden === false;
  const showToken = token && $('buyOut').hidden === false;
  const showWallet = !token && hasWallet;
  $('out').hidden = !showWallet;
  $('stage').hidden = showToken || showWallet;
  globalThis.document.body?.classList.toggle('has-result', showToken || showWallet);
}
function showTab(name) {
  for (const t of ['sum', 'map', 'list']) $('pane-' + t).hidden = t !== name;
  for (const b of globalThis.document.querySelectorAll?.('[data-tab]') || []) b.setAttribute('aria-selected', String(b.dataset.tab === name));
  // The map is drawn when seen, because it needs the real width of its box.
  if (name === 'map') drawMap($('map'), mapRows, pick);
}
for (const b of globalThis.document.querySelectorAll?.('[data-tab]') || []) b.addEventListener('click', () => showTab(b.dataset.tab));
$('howOpen').addEventListener('click', () => $('how').showModal());
$('howClose').addEventListener('click', () => $('how').close());
$('how').addEventListener('click', e => { if (e.target === $('how')) $('how').close(); });

// Home arrow: the result blurs away and the first screen comes back clean.
function goHome() {
  const page = globalThis.document.querySelector('main');
  const reset = () => {
    hasWallet = false;
    addr.value = $('mint').value = '';
    $('buyOut').hidden = true;
    $('tokenRow').hidden = true;
    $('walletRow').hidden = false;
    closeDetail();
    setStatus('', false);
    setWallet(null);
    layout();
    globalThis.dispatchEvent?.(new Event('resize')); // the magnifying glass measures its box again
    page.classList.remove('leaving');
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return reset();
  page.classList.add('leaving');
  setTimeout(reset, 450);
}
$('home').addEventListener('click', goHome);

let shown = null, latest = null;
async function checkMarket(d) {
  const line = $('market');
  latest = d;
  line.hidden = false;
  line.textContent = 'Checking your biggest tokens against live Jupiter quotes…';
  const got = await marketCheck(fetch, d.holdings || [], d.cashOutUsd).catch(() => null);
  if (latest !== d) return; // another wallet was checked meanwhile
  if (got) line.textContent = marketText(got, d.cashOutUsd, usd);
  else line.hidden = true;
}
function render(d) {
  shown = {
    paper: usd(d.paperUsd), cash: usd(d.cashOutUsd), tokens: d.totalHoldings,
    per100: d.paperUsd > 0 ? Math.round((d.cashOutUsd / d.paperUsd) * 100) : 0,
    date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
  };
  checkMarket(d);
  $('paper').textContent = usd(d.paperUsd);
  $('paperNote').textContent = 'What the screen adds up to (' + d.totalHoldings.toLocaleString('en-US') + ' tokens)';
  const n = ngn(d.cashOutUsd, d.ngnPerUsd);
  $('cashNote').textContent = (n ? n + ' · ' : '') + 'Estimate, if sold all at once on Solana';

  melt(d.paperUsd, d.cashOutUsd);
  const ex = $('excluded');
  if (d.excludedUsd > 0) {
    ex.hidden = false;
    ex.textContent = usd(d.excludedUsd) + ' of the paper number sits in tokens we cannot verify or price. We count it as $0.';
  } else ex.hidden = true;

  const list = $('list'); list.replaceChildren();
  for (const h of d.holdings) {
    const li = el('li', 'h');
    const top = el('div', 'top');
    const left = el('div');
    left.append(el('span', 'sym', h.symbol || '?'), el('span', 'nm', h.name || ''));
    top.append(left, el('span', 'chip ' + h.verdict, MARK[h.verdict] + h.verdict));
    li.append(top);
    li.append(el('p', 'amt', h.counted
      ? 'Paper ' + usd(h.valueUsd) + '  →  cash about ' + usd(h.proceedsUsd)
      : 'Paper ' + usd(h.valueUsd) + '  →  not counted'));
    for (const r of h.reasons) li.append(el('p', 'why', r));
    list.append(li);
  }
  $('listTitle').textContent = 'Your biggest holdings (top ' + d.holdings.length + ' of ' + d.scoredHoldings + ' checked)';
  $('rest').textContent = d.totalHoldings > d.scoredHoldings
    ? 'We checked your ' + d.scoredHoldings + ' largest holdings by listed value. ' + (d.totalHoldings - d.scoredHoldings).toLocaleString('en-US') + ' smaller ones are not included.'
    : '';
  $('source').textContent = d.source === 'dexscreener'
    ? 'Backup prices this time, not CoinGecko. Numbers can differ.'
    : ''; // the footer already says it
  out.hidden = false;
  out.classList.remove('rise'); void out.offsetWidth; out.classList.add('rise');
  hasWallet = true;
  layout();
  showTab('sum');
  $('detail').hidden = true;
  mapRows = [...(d.uncounted || []), ...d.holdings].sort((x, y) => y.valueUsd - x.valueUsd).slice(0, 14);
  setWallet(d);
}

// The big number falls from paper to cash while the bar drains.
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let meltRun = 0;
function melt(paper, cash) {
  const run = ++meltRun, fill = $('meltFill'), big = $('cash');
  const share = paper > 0 ? Math.min(cash / paper, 1) : 0;
  const per = share * 100;
  $('meltText').textContent = paper > 0
    ? 'Of every $100 on screen, about $' + (per >= 10 ? Math.round(per) : per.toFixed(2)) + ' is cash.'
    : 'We found nothing to sell here.';
  const width = Math.max(per, share > 0 ? 1.5 : 0) + '%';
  if (calm() || document.hidden) { fill.style.width = width; big.textContent = usd(cash); return; }
  fill.style.transition = 'none'; fill.style.width = '100%'; void fill.offsetWidth; fill.style.transition = '';
  fill.style.width = width;
  const start = performance.now();
  const step = t => {
    if (run !== meltRun) return;
    const k = Math.min(Math.max((t - start) / 1600, 0), 1), e = 1 - Math.pow(1 - k, 3);
    big.textContent = usd(paper + (cash - paper) * e);
    if (k < 1) requestAnimationFrame(step);
  };
  big.textContent = usd(paper);
  requestAnimationFrame(step);
}

// Pool age and the 24 hour buy and sell split, as two tiles.
function tiles(p) {
  const box = el('div', 'tiles');
  if (!p) return box;
  if (p.ageDays != null) {
    const age = el('div', 'tile');
    age.append(el('b', p.ageDays < 14 ? 'Check' : '', p.ageDays.toLocaleString('en-US')), el('span', '', 'days: oldest big pool'));
    box.append(age);
  }
  const total = p.buys + p.sells;
  if (total) {
    const t = el('div', 'tile'), bar = el('div', 'split'), b = el('i', 'b'), s = el('i', 's');
    const share = Math.round(p.buys / total * 100);
    bar.setAttribute('aria-hidden', 'true');
    b.style.width = s.style.width = '50%';
    bar.append(b, s);
    t.append(el('span', '', 'Trades, last 24 hours'), bar, el('span', '', share + '% buys, ' + (100 - share) + '% sells'));
    setTimeout(() => { b.style.width = share + '%'; s.style.width = (100 - share) + '%'; }, 30);
    box.append(t);
  }
  return box;
}

// Alerts: no server, no account. The browser remembers the last check per wallet and says what changed.
const RANK = { Fine: 0, Unknown: 1, Check: 1, Risky: 2 };
const keyOf = a => 'gidiup:last:' + a;
const ago = ms => { const m = Math.round(ms / 60000); return m < 60 ? m + ' min' : m < 2880 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' days'; };
function alertFor(a, d) {
  let prev = null;
  try { prev = JSON.parse(localStorage.getItem(keyOf(a))); } catch {}
  const now = { t: Date.now(), cash: d.cashOutUsd, source: d.source, v: Object.fromEntries(d.holdings.map(h => [h.symbol + '|' + h.name, h.verdict])) };
  try { localStorage.setItem(keyOf(a), JSON.stringify(now)); } catch {}
  const box = $('alert'); box.hidden = true;
  if (!prev || typeof prev.cash !== 'number') return;
  const lines = [];
  if (prev.source === now.source && prev.cash > 0) {
    const pct = (now.cash - prev.cash) / prev.cash * 100;
    if (Math.abs(pct) >= 10 && Math.abs(now.cash - prev.cash) >= 1)
      lines.push('Cash-out is ' + (pct < 0 ? 'down ' : 'up ') + Math.abs(pct).toFixed(0) + '% since your last check (' + usd(prev.cash) + ' → ' + usd(now.cash) + ', ' + ago(now.t - prev.t) + ' ago).');
  }
  const worse = d.holdings.filter(h => prev.v && h.symbol + '|' + h.name in prev.v && RANK[h.verdict] > RANK[prev.v[h.symbol + '|' + h.name]]).slice(0, 3).map(h => h.symbol);
  if (worse.length) lines.push('Riskier than last time: ' + worse.join(', ') + '.');
  if (lines.length) { box.textContent = lines.join(' '); box.hidden = false; }
}

async function run() {
  const a = addr.value.trim();
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)) { setStatus('That does not look like a Solana wallet address. It is 32 to 44 letters and numbers.', true); out.hidden = true; return; }
  go.disabled = true; hasWallet = false; layout(); setStatus('Reading the wallet and pool sizes…', false);
  try {
    const r = await fetch('/api/check?address=' + encodeURIComponent(a), { headers: { accept: 'application/json' } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setStatus(d.error || 'Something went wrong. Try again.', true); return; }
    if (!d.totalHoldings) { setStatus('We found no tokens at this address. One wrong letter gives a different address, so copy and paste it again.', true); return; }
    setStatus('', false); render(d); alertFor(a, d);
  } catch { setStatus('No connection. Check your network and try again.', true); }
  finally { go.disabled = false; }
}

go.addEventListener('click', run);
// The receipt is shown first; nothing is saved or sent until a button on it is pressed.
let receiptFile = null;
$('share').addEventListener('click', async () => {
  if (!shown) return;
  try {
    receiptFile = new File([await makeReceipt(shown)], 'gidiup-receipt.png', { type: 'image/png' });
    const picture = $('receiptImg');
    if (picture.src) URL.revokeObjectURL(picture.src);
    picture.src = URL.createObjectURL(receiptFile);
    $('receiptShare').hidden = !navigator.canShare?.({ files: [receiptFile] });
    $('receipt').showModal();
  } catch { setStatus('We could not make the receipt.', true); }
});
$('receiptSave').addEventListener('click', () => {
  const link = el('a');
  link.href = $('receiptImg').src;
  link.download = 'gidiup-receipt.png';
  link.click();
});
$('receiptShare').addEventListener('click', () => { navigator.share({ files: [receiptFile] }).catch(() => {}); });
$('receiptClose').addEventListener('click', () => $('receipt').close());
$('receipt').addEventListener('click', e => { if (e.target === $('receipt')) $('receipt').close(); });
// The sample link wakes up as the pointer gets close, so people know it is there to press.
globalThis.document.addEventListener?.('pointermove', e => {
  const r = $('sample').getBoundingClientRect();
  if (!r.width) return;
  const gap = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
  $('sample').style.setProperty('--near', Math.max(0, 1 - gap / 180).toFixed(2));
});
// For a first visit: a public wallet, so nobody needs an address of their own to try it.
$('sample').addEventListener('click', () => { addr.value = 'AVPKzX2QZ8E23SWR728yhMTnnqr9UjAZdgemfaE3qHg5'; if ($('walletRow').hidden) swapBar(); run(); });
addr.addEventListener('keydown', e => { if (e.key === 'Enter') run(); });

// Token details: safety facts and what a bag of a given size would sell for.
// A tapped token on the map opens a card. Close it with the cross, Escape or a tap anywhere else.
const closeDetail = () => { $('detail').hidden = true; };
function put(box, ...kids) {
  if (box === $('detail')) {
    const x = el('button', 'shut', '✕');
    x.type = 'button';
    x.setAttribute?.('aria-label', 'Close and go back to the map');
    x.addEventListener('click', closeDetail);
    kids.unshift(x);
  }
  box.replaceChildren(...kids);
}
globalThis.document.addEventListener?.('click', e => {
  // isConnected: the clicked thing may already have been swapped out of the card.
  if (e.target.isConnected && !e.target.closest('.bubble, #detail, #chat, #chatOpen')) closeDetail();
});
globalThis.document.addEventListener?.('keydown', e => { if (e.key === 'Escape') closeDetail(); });

async function showToken(box, address, amount, extra, estimate) {
  box.hidden = false;
  layout();
  put(box, el('p', 'why', 'Checking this token…'));
  try {
    const r = await fetch('/api/token?address=' + encodeURIComponent(address) + '&amount=' + encodeURIComponent(amount));
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { put(box, el('p', 'err', d.error || 'Something went wrong. Try again.')); return; }
    const title = el('p', 'sym');
    if (d.image) { const img = el('img'); img.src = d.image; img.alt = ''; img.width = img.height = 32; title.append(img); }
    title.append(d.symbol + ' ' + d.name);
    const ul = el('ul');
    for (const f of d.facts) ul.append(el('li', f.warn ? 'warn' : '', f.text));
    let line = 'We found no pool, so we cannot say what you could sell it for.';
    if (!d.verified) line = 'We cannot verify this token, so we would count a bag of it as $0.';
    else if (d.exit) line = 'A ' + usd(d.amount) + ' bag would sell for about ' + usd(d.exit.proceeds) + ' at today\'s pool size (estimate).';
    const warns = d.facts.filter(f => f.warn).length;
    const head = el('div', 'head');
    head.append(title, el('span', 'badge ' + (warns > 1 ? 'Risky' : warns ? 'Check' : 'Fine'), warns ? warns + (warns > 1 ? ' warnings' : ' warning') : 'No token warnings'));
    put(box, head, el('p', 'amt', extra || line), tiles(d.pools), ul, el('p', 'why', 'Data by CoinGecko API. A check, not a promise that a token is safe.'));
    box.classList.remove('rise'); void box.offsetWidth; box.classList.add('rise');
    if (d.verified) liveQuote(box, address, d.amount, estimate ?? d.exit?.proceeds ?? 0);
  } catch { put(box, el('p', 'err', 'No connection. Check your network and try again.')); }
}
// A second opinion from Jupiter: what the market would pay for the same bag right now.
async function liveQuote(box, address, amount, estimate) {
  const line = el('p', 'why jup', 'Asking Jupiter for a live quote…');
  box.querySelector?.('.amt')?.after(line);
  const paid = await jupiterQuote(fetch, address, amount);
  if (paid === null) line.remove();
  else line.textContent = quoteText(paid, estimate, usd);
}
function pick(h) {
  const line = h.counted ? 'Paper ' + usd(h.valueUsd) + ', cash about ' + usd(h.proceedsUsd) + '.' : 'Paper ' + usd(h.valueUsd) + ', not counted.';
  showToken($('detail'), h.address, Math.round(h.valueUsd), line, h.counted ? h.proceedsUsd : 0);
}
// The tiny up and down button swaps the search bar between wallet and token.
function swapBar() {
  const toToken = $('tokenRow').hidden;
  $('tokenRow').hidden = !toToken;
  $('walletRow').hidden = toToken;
  $('buyOut').hidden = true;
  setStatus('', false);
  layout();
  $(toToken ? 'mint' : 'addr').focus({ preventScroll: true });
}
for (const b of globalThis.document.querySelectorAll?.('.swap') || []) b.addEventListener('click', swapBar);
$('checkToken').addEventListener('click', () => {
  const m = $('mint').value.trim();
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(m)) { $('buyOut').hidden = false; $('buyOut').replaceChildren(el('p', 'err', 'That does not look like a token address.')); return; }
  showToken($('buyOut'), m, $('amount').value);
});

$('mint').addEventListener('keydown', e => { if (e.key === 'Enter') $('checkToken').click(); });

// Phantom: only reads the public address. Nothing is signed.
const phantom = window.phantom?.solana;
if (phantom?.isPhantom) {
  $('phantom').hidden = false;
  $('phantom').addEventListener('click', async () => {
    try { addr.value = (await phantom.connect()).publicKey.toString(); if ($('walletRow').hidden) swapBar(); run(); }
    catch { setStatus('Phantom did not share an address.', true); }
  });
}
