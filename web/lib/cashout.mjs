// Gidiup cash-out scoring. Pure functions. All thresholds are OURS (not CoinGecko fields).
// Exit value is an ESTIMATE: constant-product pool, half of total reserve on the token side.
export const T = { checkImpact: 0.02, riskyImpact: 0.10, swing24h: 30 };

const num = v => (v === null || v === undefined || v === '' ? NaN : Number(v));

export function estimateExit(valueUsd, reserveUsd) {
  const S = num(valueUsd), L = num(reserveUsd);
  if (!(S >= 0) || !(L > 0)) return null;
  const side = L / 2;
  return { proceeds: (side * S) / (side + S), impact: S / (side + S) };
}

export function scoreHolding(b) {
  const value = num(b.value_usd), price = num(b.price_usd);
  const base = {
    symbol: b.symbol, name: b.name, address: b.address,
    valueUsd: Number.isFinite(value) ? value : 0,
    swing24h: Number.isFinite(num(b.h24_price_change_percentage)) ? num(b.h24_price_change_percentage) : null,
    proceedsUsd: 0, impact: null, counted: false, verdict: 'Unknown', reasons: [],
  };
  const verified = b.verified !== undefined ? b.verified : !!b.coingecko_coin_id;
  if (!verified) {
    const why = b.verified !== undefined ? 'its pool is small or new' : 'CoinGecko has no ID for it';
    return { ...base, verdict: 'Risky', reasons: [`Not verified: ${why}, so it is not counted. It may be new, or a copy.`] };
  }
  if (!Number.isFinite(price) || !Number.isFinite(value)) {
    return { ...base, reasons: ['No price found, so no value is counted.'] };
  }
  const exit = estimateExit(value, b.total_reserve_in_usd);
  if (!exit) {
    return { ...base, reasons: ['No pool depth found, so we cannot estimate what you could sell for.'] };
  }
  const reasons = [`Selling all of it would move the price about ${(exit.impact * 100).toFixed(1)}% (estimate).`];
  let verdict = exit.impact > T.riskyImpact ? 'Risky' : exit.impact > T.checkImpact ? 'Check' : 'Fine';
  const swing = num(b.h24_price_change_percentage);
  if (Number.isFinite(swing) && Math.abs(swing) >= T.swing24h) {
    reasons.push(`Price moved ${swing.toFixed(0)}% in 24h.`);
    if (verdict === 'Fine') verdict = 'Check';
  }
  return { ...base, proceedsUsd: exit.proceeds, impact: exit.impact, counted: true, verdict, reasons };
}

export function scoreWallet(balances) {
  const holdings = balances.map(scoreHolding);
  holdings.sort((a, b) => {
    if (a.counted !== b.counted) return a.counted ? -1 : 1;
    if (a.counted) return b.proceedsUsd - a.proceedsUsd;
    return b.valueUsd - a.valueUsd;
  });
  const sum = (f, k) => holdings.filter(f).reduce((s, h) => s + h[k], 0);
  return {
    holdings,
    paperUsd: sum(() => true, 'valueUsd'),
    countedPaperUsd: sum(h => h.counted, 'valueUsd'),
    cashOutUsd: sum(h => h.counted, 'proceedsUsd'),
    excludedUsd: sum(h => !h.counted, 'valueUsd'),
  };
}
