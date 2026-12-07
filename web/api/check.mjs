// Gidiup /api/check: wallet address in, cash-out estimate out. Key stays server-side.
// Data by CoinGecko API. Scores are ours, not CoinGecko fields.
import { scoreWallet } from '../lib/cashout.mjs';
import { freeBalances } from '../lib/freedata.mjs';

const BASE = 'https://pro-api.coingecko.com/api/v3';
const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SHOW = 25;
const CACHE_MS = 300_000, PAGES = 3, NGN_MS = 600_000, LIMIT = 20, WINDOW_MS = 60_000;

export const isSolanaAddress = a => typeof a === 'string' && B58.test(a);
const cap = (s, n = 40) => String(s ?? '').slice(0, n);

export function createHandler({ fetchFn = fetch, getKey = () => process.env.COINGECKO_API_KEY, now = Date.now } = {}) {
  const cache = new Map();   // address -> { t, data }
  const hits = new Map();    // ip -> [timestamps]
  let ngn = { t: -Infinity, v: null };

  const get = (path, key) =>
    fetchFn(BASE + path, { headers: { 'x-cg-pro-api-key': key, accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });

  async function ngnRate(key) {
    if (now() - ngn.t < NGN_MS) return ngn.v;
    try {
      if (!key) {   // free source, no key
        const r = await fetchFn('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(10_000) });
        const v = Number((await r.json())?.rates?.NGN);
        ngn = { t: now(), v: Number.isFinite(v) && v > 0 ? v : null };
        return ngn.v;
      }
      const r = await get('/simple/price?ids=tether&vs_currencies=ngn', key);
      if (!r.ok) return null;
      const v = Number((await r.json())?.tether?.ngn);
      ngn = { t: now(), v: Number.isFinite(v) && v > 0 ? v : null };
      return ngn.v;
    } catch { return null; }
  }

  // One extra call for the token logos. A missing logo is never an error.
  async function logoMap(addresses, key) {
    if (!addresses.length) return {};
    try {
      const r = await get(`/onchain/networks/solana/tokens/multi/${addresses.join(',')}`, key);
      if (!r.ok) return {};
      const list = (await r.json())?.data;
      return Object.fromEntries((Array.isArray(list) ? list : [])
        .map(t => [t.attributes?.address, t.attributes?.image_url])
        .filter(([, url]) => /^https:\/\//.test(url || '')));
    } catch { return {}; }
  }

  const limited = ip => {
    const t = now();
    const arr = (hits.get(ip) || []).filter(x => t - x < WINDOW_MS);
    arr.push(t); hits.set(ip, arr);
    if (hits.size > 5000) hits.clear();
    return arr.length > LIMIT;
  };

  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET') return res.status(405).json({ error: 'Use GET.' });
    const address = req.query?.address;
    if (!isSolanaAddress(address)) return res.status(400).json({ error: 'That does not look like a Solana wallet address.' });
    const ip = String(req.headers?.['x-forwarded-for'] || 'unknown').split(',')[0].trim();
    if (limited(ip)) return res.status(429).json({ error: 'Too many checks. Wait a minute and try again.' });
    const key = getKey();

    const hit = cache.get(address);
    if (hit && now() - hit.t < CACHE_MS) return res.status(200).json(hit.data);

    // Main source: CoinGecko (paged, so wallets past 100 holdings are covered). Fallback: free RPC + DexScreener.
    let balances = null, meta = {}, source = 'coingecko', upstream = 0;
    if (key) {
      try {
        balances = [];
        for (let page = 1; page <= PAGES; page++) {
          const r = await get(`/onchain/wallets/${address}/balances?networks=solana&sort=value_usd_desc&per_page=100&page=${page}`, key);
          if (!r.ok) { upstream = r.status; if (page === 1) balances = null; break; }
          const a = (await r.json())?.data?.attributes;
          if (!a || !Array.isArray(a.balances)) { if (page === 1) balances = null; break; }
          if (page === 1) meta = a;
          balances.push(...a.balances);
          if (a.balances.length < 100 || balances.length >= (Number(a.total_holdings) || 0)) break;
        }
      } catch { balances = null; }
    }
    if (!balances || upstream === 404) {
      if (upstream === 404) return res.status(404).json({ error: 'No data found for this wallet.' });
      try {
        balances = await freeBalances(fetchFn, address, now);
        source = 'dexscreener'; meta = {};
      } catch {
        return res.status(upstream === 429 ? 429 : 502).json({ error: 'Could not read this wallet right now. Try again in a minute.' });
      }
    }
    const a = meta;

    const w = scoreWallet(balances);
    const shown = w.holdings.slice(0, SHOW);
    // The map must show the biggest uncounted tokens even when the list is full of counted ones.
    const left = w.holdings.slice(SHOW).filter(h => !h.counted).sort((x, y) => y.valueUsd - x.valueUsd).slice(0, 3);
    const logos = key ? await logoMap([...shown, ...left].map(h => h.address).filter(isSolanaAddress), key) : {};
    const view = h => ({
        address: h.address, image: logos[h.address] || null,
        symbol: cap(h.symbol, 20), name: cap(h.name), valueUsd: h.valueUsd, proceedsUsd: h.proceedsUsd,
        impact: h.impact, swing24h: h.swing24h, counted: h.counted, verdict: h.verdict, reasons: h.reasons.map(x => cap(x, 160)),
      });
    const data = {
      address,
      source,
      totalHoldings: Number(a.total_holdings) || balances.length,
      scoredHoldings: balances.length,
      walletTotalUsd: Number(a.total_value_usd) || w.paperUsd,
      paperUsd: w.paperUsd,
      countedPaperUsd: w.countedPaperUsd,
      cashOutUsd: w.cashOutUsd,
      excludedUsd: w.excludedUsd,
      ngnPerUsd: await ngnRate(source === 'coingecko' ? key : null),
      updatedAt: a.networks?.[0]?.last_updated_at ?? null,
      holdings: shown.map(view),
      uncounted: left.map(view),
      restCount: Math.max(0, w.holdings.length - SHOW),
    };
    if (cache.size > 200) cache.clear();
    cache.set(address, { t: now(), data });
    return res.status(200).json(data);
  };
}

export default createHandler();
