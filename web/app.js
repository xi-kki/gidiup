// Gidiup front end. All API text goes in with textContent, never innerHTML.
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

function render(d) {
  $('paper').textContent = usd(d.paperUsd);
  $('paperNote').textContent = 'What the screen adds up to (' + d.totalHoldings.toLocaleString('en-US') + ' tokens)';
  $('cash').textContent = usd(d.cashOutUsd);
  const n = ngn(d.cashOutUsd, d.ngnPerUsd);
  $('cashNote').textContent = (n ? n + ' · ' : '') + 'Estimate, from pool size';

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
    ? 'Backup source this time: wallet read from Solana, prices and pools from DexScreener. A token counts when its pool holds $50K or more and is 14 days old or older (our rule), so numbers can differ from CoinGecko.'
    : 'Data by CoinGecko API.';
  out.hidden = false;
  $('stage').hidden = true; // real result replaces the sample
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
  go.disabled = true; out.hidden = true; setStatus('Reading the wallet and pool sizes…', false);
  try {
    const r = await fetch('/api/check?address=' + encodeURIComponent(a), { headers: { accept: 'application/json' } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setStatus(d.error || 'Something went wrong. Try again.', true); return; }
    setStatus('', false); render(d); alertFor(a, d);
  } catch { setStatus('No connection. Check your network and try again.', true); }
  finally { go.disabled = false; }
}

go.addEventListener('click', run);
addr.addEventListener('keydown', e => { if (e.key === 'Enter') run(); });
