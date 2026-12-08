// A real sell quote from Jupiter, asked straight from the browser. Quote only: nothing is signed or sold.
// Only the token address and the amount are sent, never the wallet.
export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const JUP = 'https://api.jup.ag';

// When the market pays far less than our estimate, say so plainly.
export const quoteText = (paid, estimate, money) => (paid < estimate * 0.7
  ? `Live Jupiter quote: about ${money(paid)}, much lower than our estimate. Plan on the lower number.`
  : `Live Jupiter quote: about ${money(paid)} for the same bag. Nothing is sold.`);

const get = async (fetchFn, path) => {
  try {
    const r = await fetchFn(JUP + path, { signal: AbortSignal.timeout(15_000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
};

// What Jupiter would pay in USDC for a bag worth `usd` dollars, or null.
async function sell(fetchFn, mint, usd, info) {
  if (!(info?.usdPrice > 0) || !Number.isInteger(info.decimals) || !(usd > 0)) return null;
  const raw = BigInt(Math.floor((usd / info.usdPrice) * 1e4)) * 10n ** BigInt(info.decimals) / 10_000n;
  if (raw <= 0n) return null;
  const out = Number((await get(fetchFn, `/swap/v1/quote?inputMint=${mint}&outputMint=${USDC}&amount=${raw}&slippageBps=100`))?.outAmount);
  return out > 0 ? out / 1e6 : null;
}

export async function jupiterQuote(fetchFn, mint, usd) {
  return sell(fetchFn, mint, usd, (await get(fetchFn, '/price/v3?ids=' + mint))?.[mint]);
}

// A second opinion on the total: live quotes for the biggest tokens, our estimate for the rest.
// One at a time with a pause, to stay inside Jupiter's free limit.
export async function marketCheck(fetchFn, holdings, cash, { limit = 5, pause = 2100 } = {}) {
  const top = holdings.filter(h => h.counted && h.address !== USDC).sort((a, b) => b.valueUsd - a.valueUsd).slice(0, limit);
  if (!top.length) return null;
  const prices = await get(fetchFn, '/price/v3?ids=' + top.map(h => h.address).join(','));
  let total = cash, count = 0;
  for (const h of top) {
    if (!prices?.[h.address]) continue;
    if (pause) await new Promise(done => setTimeout(done, pause));
    const paid = await sell(fetchFn, h.address, h.valueUsd, prices[h.address]);
    if (paid === null) continue;
    total += paid - h.proceedsUsd;
    count++;
  }
  return count ? { total, count } : null;
}

export function marketText({ total, count }, cash, money) {
  const which = count === 1 ? 'your 1 biggest token' : `your ${count} biggest tokens`;
  if (total < cash * 0.9) return `Live Jupiter quotes on ${which} put it nearer ${money(total)}. Plan on the lower number.`;
  if (total > cash * 1.1) return `Live Jupiter quotes on ${which} come out higher, near ${money(total)}. Plan on the lower number.`;
  return `Live Jupiter check on ${which} agrees: about ${money(total)}.`;
}
