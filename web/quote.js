// A real sell quote from Jupiter, asked straight from the browser. Quote only: nothing is signed or sold.
// Only the token address and the amount are sent, never the wallet.
export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const JUP = 'https://api.jup.ag';

// When the market pays far less than our estimate, say so plainly.
export const quoteText = (paid, estimate, money) => (paid < estimate * 0.7
  ? `Live Jupiter quote: about ${money(paid)}, much lower than our estimate. Plan on the lower number.`
  : `Live Jupiter quote: about ${money(paid)} for the same bag. Nothing is sold.`);

export async function jupiterQuote(fetchFn, mint, usd) {
  try {
    const get = async path => {
      const r = await fetchFn(JUP + path, { signal: AbortSignal.timeout(15_000) });
      return r.ok ? r.json() : null;
    };
    const info = (await get('/price/v3?ids=' + mint))?.[mint];
    if (!(info?.usdPrice > 0) || !Number.isInteger(info.decimals) || !(usd > 0)) return null;
    const raw = BigInt(Math.floor((usd / info.usdPrice) * 1e4)) * 10n ** BigInt(info.decimals) / 10_000n;
    if (raw <= 0n) return null;
    const out = Number((await get(`/swap/v1/quote?inputMint=${mint}&outputMint=${USDC}&amount=${raw}&slippageBps=100`))?.outAmount);
    return out > 0 ? out / 1e6 : null;
  } catch { return null; }
}
