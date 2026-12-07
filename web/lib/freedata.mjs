// Free fallback data: wallet balances from a Solana RPC, price and pool depth from DexScreener.
// Output matches the shape scoreHolding() reads, so scoring stays one code path. No API key needed.
export const RPC_URL = 'https://api.mainnet-beta.solana.com';
export const DEX = 'https://api.dexscreener.com/tokens/v1/solana/';
const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', TOKEN22 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
export const SOL_MINT = 'So11111111111111111111111111111111111111112';
// Our guess, not a fact: a token counts as verified when its best pool holds this much and is this old.
export const V = { minLiquidityUsd: 50_000, minAgeDays: 14 };
const MAX_MINTS = 150, BATCH = 30;

const rpc = async (fetchFn, method, params) => {
  const r = await fetchFn(RPC_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw Object.assign(new Error('rpc'), { status: r.status });
  const j = await r.json();
  if (j.error) throw new Error('rpc error');
  return j.result;
};

export async function readHoldings(fetchFn, address) {
  const [sol, a, b] = await Promise.all([
    rpc(fetchFn, 'getBalance', [address]),
    ...[TOKEN, TOKEN22].map(p => rpc(fetchFn, 'getTokenAccountsByOwner', [address, { programId: p }, { encoding: 'jsonParsed' }])),
  ]);
  const by = new Map();
  const add = (mint, amt) => { if (amt > 0) by.set(mint, (by.get(mint) || 0) + amt); };
  add(SOL_MINT, (Number(sol?.value) || 0) / 1e9);
  for (const acc of [...(a?.value || []), ...(b?.value || [])]) {
    const i = acc?.account?.data?.parsed?.info;
    if (i?.mint) add(i.mint, Number(i.tokenAmount?.uiAmount) || 0);
  }
  return [...by.entries()].map(([mint, amount]) => ({ mint, amount }));
}

// Best pool per token = the one with the most liquidity.
export async function priceTokens(fetchFn, mints, now = Date.now) {
  const best = new Map();
  for (let i = 0; i < mints.length; i += BATCH) {
    const r = await fetchFn(DEX + mints.slice(i, i + BATCH).join(','), { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw Object.assign(new Error('dex'), { status: r.status });
    for (const p of (await r.json()) || []) {
      const m = p?.baseToken?.address, liq = Number(p?.liquidity?.usd) || 0;
      if (m && (!best.has(m) || liq > best.get(m).liq)) best.set(m, { p, liq });
    }
  }
  return best;
}

export async function freeBalances(fetchFn, address, now = Date.now) {
  const held = (await readHoldings(fetchFn, address)).slice(0, MAX_MINTS);
  const priced = await priceTokens(fetchFn, held.map(h => h.mint));
  const out = held.map(({ mint, amount }) => {
    const hit = priced.get(mint), p = hit?.p;
    const price = Number(p?.priceUsd);
    const ageDays = p?.pairCreatedAt ? (now() - p.pairCreatedAt) / 86_400_000 : 0;
    return {
      symbol: p?.baseToken?.symbol || mint.slice(0, 4), name: p?.baseToken?.name || 'Unknown token', address: mint,
      price_usd: Number.isFinite(price) ? price : null,
      value_usd: Number.isFinite(price) ? amount * price : null,
      h24_price_change_percentage: p?.priceChange?.h24 ?? null,
      total_reserve_in_usd: hit ? hit.liq : null,
      verified: !!hit && hit.liq >= V.minLiquidityUsd && ageDays >= V.minAgeDays,
    };
  });
  out.sort((a, b) => (b.value_usd || 0) - (a.value_usd || 0));
  return out;
}
