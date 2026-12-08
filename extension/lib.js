// What the popup says, kept apart from the page so it can be tested.
const API = 'https://gidiup.vercel.app';

export const findAddress = text => String(text || '').match(/(?<![1-9A-HJ-NP-Za-km-z])[1-9A-HJ-NP-Za-km-z]{32,44}(?![1-9A-HJ-NP-Za-km-z])/)?.[0] ?? null;

const usd = n => {
  if (!Number.isFinite(n)) return '$0';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e4) return '$' + Math.round(n / 1e3) + 'K';
  return '$' + (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(2));
};

// A token answers first. An address that is not a token is read as a wallet.
export async function check(fetchFn, address) {
  const get = async path => {
    const r = await fetchFn(API + path);
    return { status: r.status, ok: r.ok, body: await r.json().catch(() => ({})) };
  };
  try {
    const t = await get('/api/token?address=' + address + '&amount=100');
    if (t.ok) {
      const d = t.body, warns = d.facts.filter(f => f.warn);
      const sale = !d.verified ? 'We cannot verify this token, so we would count it as $0.'
        : d.exit ? `A ${usd(d.amount)} bag would sell for about ${usd(d.exit.proceeds)} (estimate).`
        : 'We found no pool, so we cannot say what it would sell for.';
      return {
        title: `${d.symbol} ${d.name}`,
        badge: warns.length ? `${warns.length} token warning${warns.length > 1 ? 's' : ''}` : 'No token warnings',
        level: warns.length > 1 ? 'Risky' : warns.length ? 'Check' : 'Fine',
        lines: [sale, ...warns.map(f => f.text), ...d.facts.filter(f => !f.warn).map(f => f.text)],
      };
    }
    if (t.status !== 404) return { error: t.body.error || 'Something went wrong. Try again.' };
    const w = await get('/api/check?address=' + address);
    if (!w.ok) return { error: w.body.error || 'Something went wrong. Try again.' };
    if (!w.body.totalHoldings) return { error: 'We found no tokens at this address.' };
    const d = w.body;
    return {
      title: 'This wallet',
      lines: [`On screen: ${usd(d.paperUsd)}`, `You could cash out about ${usd(d.cashOutUsd)}`, 'Estimate, if sold all at once on Solana.',
        ...(d.excludedUsd >= 1 ? [`${usd(d.excludedUsd)} sits in tokens we cannot verify. We count it as $0.`] : [])],
    };
  } catch { return { error: 'No connection. Check your network and try again.' }; }
}
