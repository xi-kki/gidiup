// Gidiup /api/token: token mint in, safety facts and a sell estimate out. Data by CoinGecko API.
import { tokenFacts, poolStats, poolFacts } from '../lib/token.mjs';
import { estimateExit } from '../lib/cashout.mjs';
import { isSolanaAddress } from './check.mjs';

const BASE = 'https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/';
const CACHE_MS = 300_000, LIMIT = 30, WINDOW_MS = 60_000;

export function createTokenHandler({ fetchFn = fetch, getKey = () => process.env.COINGECKO_API_KEY, now = Date.now } = {}) {
  const cache = new Map(), hits = new Map();
  const limited = ip => {
    const t = now(), arr = (hits.get(ip) || []).filter(x => t - x < WINDOW_MS);
    arr.push(t); hits.set(ip, arr);
    if (hits.size > 5000) hits.clear();
    return arr.length > LIMIT;
  };
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET') return res.status(405).json({ error: 'Use GET.' });
    const address = req.query?.address;
    if (!isSolanaAddress(address)) return res.status(400).json({ error: 'That does not look like a Solana token address.' });
    const ip = String(req.headers?.['x-forwarded-for'] || 'unknown').split(',')[0].trim();
    if (limited(ip)) return res.status(429).json({ error: 'Too many checks. Wait a minute and try again.' });
    const key = getKey();
    const down = () => res.status(502).json({ error: 'Token details are not available right now. Try again in a minute.' });
    if (!key) return down();

    let hit = cache.get(address);
    if (!hit || now() - hit.t >= CACHE_MS) {
      try {
        const get = async path => {
          const r = await fetchFn(BASE + path, { headers: { 'x-cg-pro-api-key': key, accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
          if (!r.ok) throw Object.assign(new Error('upstream'), { status: r.status });
          return (await r.json())?.data;
        };
        const attrs = async path => (await get(path))?.attributes || {};
        // Pools are extra detail: if that call fails, the rest of the check still answers.
        const [info, market, pools] = await Promise.all([attrs(address + '/info'), attrs(address), get(address + '/pools').catch(() => null)]);
        hit = { t: now(), info, reserve: market.total_reserve_in_usd, pools: poolStats(pools, address, now()) };
        if (cache.size > 500) cache.clear();
        cache.set(address, hit);
      } catch (e) {
        return e.status === 404 ? res.status(404).json({ error: 'No data found for this token.' }) : down();
      }
    }
    const { info, reserve, pools } = hit;
    const amount = Math.min(Math.max(Number(req.query.amount) || 100, 1), 1e9);
    return res.status(200).json({
      address,
      symbol: String(info.symbol || '?').slice(0, 20),
      name: String(info.name || '').slice(0, 40),
      image: /^https:\/\//.test(info.image_url || '') ? info.image_url : null,
      verified: !!info.coingecko_coin_id,
      facts: [...tokenFacts(info), ...poolFacts(pools)],
      pools,
      amount,
      exit: estimateExit(amount, reserve),
    });
  };
}
export default createTokenHandler();
