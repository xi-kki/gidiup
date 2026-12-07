// Plain-language facts from CoinGecko Token Info. The wording and the 50% cutoff are ours.
const isNo = v => v === 'no' || v === false;
const known = v => v !== null && v !== undefined && v !== '' && v !== 'unknown';

export function tokenFacts(i) {
  const facts = [];
  const add = (warn, text) => facts.push({ warn, text });
  if (!i.coingecko_coin_id) add(true, 'CoinGecko has no ID for it. It may be new, or a copy.');
  if (i.is_honeypot === true || i.is_honeypot === 'yes') add(true, 'Flagged as a trap token: you may not be able to sell it.');
  if (!known(i.freeze_authority)) add(false, 'We could not check whether it can be frozen.');
  else if (isNo(i.freeze_authority)) add(false, 'No one can freeze it in your wallet.');
  else add(true, 'Someone can freeze it in your wallet.');
  if (!known(i.mint_authority)) add(false, 'We could not check whether more can be created.');
  else if (isNo(i.mint_authority)) add(false, 'No more of it can be created.');
  else add(true, 'More of it can be created, which can push the price down.');
  const top = Number(i.holders?.distribution_percentage?.top_10);
  if (Number.isFinite(top)) add(top >= 50, `The 10 biggest wallets hold ${Math.round(top)}% of it. Some may be exchanges.`);
  else add(false, 'We could not check who holds most of it.');
  return facts;
}

// Pool age and 24h trade counts from CoinGecko's top pools for a token. CoinGecko counts
// buys and sells for the pool's base token, so they flip when our token is the quote side.
export function poolStats(pools, mint, nowMs) {
  if (!Array.isArray(pools) || !pools.length) return null;
  let first = Infinity, buys = 0, sells = 0;
  for (const p of pools) {
    const made = Date.parse(p?.attributes?.pool_created_at);
    if (made < first) first = made;
    const t = p?.attributes?.transactions?.h24;
    const isBase = p?.relationships?.base_token?.data?.id === 'solana_' + mint;
    buys += Number(isBase ? t?.buys : t?.sells) || 0;
    sells += Number(isBase ? t?.sells : t?.buys) || 0;
  }
  return { ageDays: Number.isFinite(first) ? Math.max(0, Math.floor((nowMs - first) / 864e5)) : null, buys, sells };
}

// The 14 day, 20 trade and 1.5x cutoffs are our own rules of thumb.
export function poolFacts(s) {
  const age = s?.ageDays, total = s ? s.buys + s.sells : 0;
  const heavy = total >= 20 && s.sells > s.buys * 1.5;
  return [
    age == null ? { warn: false, text: 'We could not check how old its pools are.' }
      : { warn: age < 14, text: `Its oldest big pool is ${age.toLocaleString('en-US')} ${age === 1 ? 'day' : 'days'} old.` + (age < 14 ? ' That is very new.' : '') },
    !s ? { warn: false, text: 'We could not check recent buying and selling.' }
      : { warn: heavy, text: total ? `Last 24 hours: ${s.buys.toLocaleString('en-US')} buys, ${s.sells.toLocaleString('en-US')} sells.` + (heavy ? ' Many more people are selling.' : '') : 'No trades in the last 24 hours.' },
  ];
}
