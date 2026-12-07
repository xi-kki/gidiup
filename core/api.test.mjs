import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHandler, isSolanaAddress } from '../web/api/check.mjs';

const fixture = JSON.parse(readFileSync(new URL('../fixture-wallet-sample.json', import.meta.url), 'utf8'));
const ADDR = '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9';

const mkRes = () => {
  const r = { code: 0, headers: {}, body: null };
  r.status = c => { r.code = c; return r; };
  r.setHeader = (k, v) => { r.headers[k.toLowerCase()] = v; };
  r.json = b => { r.body = b; return r; };
  return r;
};
const req = (q = {}, method = 'GET', ip = '1.1.1.1') => ({ method, query: q, headers: { 'x-forwarded-for': ip } });
const okFetch = calls => async (url, opts) => {
  calls.push({ url: String(url), opts });
  if (String(url).includes('/simple/price')) return { ok: true, status: 200, json: async () => ({ tether: { ngn: 1500 } }) };
  return { ok: true, status: 200, json: async () => fixture };
};

test('isSolanaAddress', () => {
  assert.equal(isSolanaAddress(ADDR), true);
  assert.equal(isSolanaAddress('0x9642b23ed1e01df1092b92641051881a322f5d4e'), false);
  assert.equal(isSolanaAddress('short'), false);
  assert.equal(isSolanaAddress(''), false);
  assert.equal(isSolanaAddress(undefined), false);
  assert.equal(isSolanaAddress('a'.repeat(33) + '0'), false); // 0 not in base58
});

test('rejects non-GET', async () => {
  const h = createHandler({ fetchFn: okFetch([]), getKey: () => 'k' });
  const res = mkRes(); await h(req({ address: ADDR }, 'POST'), res);
  assert.equal(res.code, 405);
});
test('rejects bad address with 400 and no upstream call', async () => {
  const calls = []; const h = createHandler({ fetchFn: okFetch(calls), getKey: () => 'k' });
  const res = mkRes(); await h(req({ address: 'nope' }), res);
  assert.equal(res.code, 400);
  assert.equal(calls.length, 0);
});
test('success: pro host, header key, solana, per_page, result shape', async () => {
  const calls = []; const h = createHandler({ fetchFn: okFetch(calls), getKey: () => 'SECRET' });
  const res = mkRes(); await h(req({ address: ADDR }), res);
  assert.equal(res.code, 200);
  const c = calls[0];
  assert.match(c.url, /^https:\/\/pro-api\.coingecko\.com\/api\/v3\/onchain\/wallets\//);
  assert.match(c.url, /networks=solana/);
  assert.match(c.url, /per_page=100/);
  assert.equal(c.opts.headers['x-cg-pro-api-key'], 'SECRET');
  const b = res.body;
  assert.equal(b.totalHoldings, 4243);
  assert.ok(b.holdings.length > 0 && b.holdings.length <= 25);
  assert.ok(b.cashOutUsd > 0 && b.cashOutUsd < b.countedPaperUsd);
  assert.equal(b.ngnPerUsd, 1500);
  assert.doesNotMatch(JSON.stringify(b), /SECRET/);
});
test('NGN failure does not fail the check', async () => {
  const f = async url => String(url).includes('/simple/price')
    ? { ok: false, status: 500, json: async () => ({}) }
    : { ok: true, status: 200, json: async () => fixture };
  const h = createHandler({ fetchFn: f, getKey: () => 'k' });
  const res = mkRes(); await h(req({ address: ADDR }), res);
  assert.equal(res.code, 200);
  assert.equal(res.body.ngnPerUsd, null);
});
test('upstream 429 -> 429 friendly, upstream 500 -> 502, body not leaked', async () => {
  for (const [up, want] of [[429, 429], [500, 502], [404, 404]]) {
    const f = async () => ({ ok: false, status: up, json: async () => ({ secret: 'LEAK' }) });
    const h = createHandler({ fetchFn: f, getKey: () => 'k' });
    const res = mkRes(); await h(req({ address: ADDR }), res);
    assert.equal(res.code, want);
    assert.doesNotMatch(JSON.stringify(res.body), /LEAK/);
  }
});
test('fetch throws -> 502', async () => {
  const h = createHandler({ fetchFn: async () => { throw new Error('boom'); }, getKey: () => 'k' });
  const res = mkRes(); await h(req({ address: ADDR }), res);
  assert.equal(res.code, 502);
});
test('cache: second call same address makes no new upstream call', async () => {
  const calls = []; const h = createHandler({ fetchFn: okFetch(calls), getKey: () => 'k' });
  await h(req({ address: ADDR }), mkRes());
  const n = calls.length;
  await h(req({ address: ADDR }), mkRes());
  assert.equal(calls.length, n);
});
test('per-IP rate limit: 21st request in a minute -> 429', async () => {
  const h = createHandler({ fetchFn: okFetch([]), getKey: () => 'k', now: () => 1000 });
  let last;
  for (let i = 0; i < 21; i++) { last = mkRes(); await h(req({ address: ADDR }, 'GET', '9.9.9.9'), last); }
  assert.equal(last.code, 429);
});
test('strings are length-capped', async () => {
  const big = structuredClone(fixture);
  big.data.attributes.balances[1].name = 'x'.repeat(500);
  const f = async url => String(url).includes('/simple/price')
    ? { ok: true, status: 200, json: async () => ({ tether: { ngn: 1500 } }) }
    : { ok: true, status: 200, json: async () => big };
  const h = createHandler({ fetchFn: f, getKey: () => 'k' });
  const res = mkRes(); await h(req({ address: ADDR }), res);
  for (const x of res.body.holdings) assert.ok(x.name.length <= 40);
});

// ---- free fallback + paging ----
const MINT = 'FhMxWnZts95ViF8hgzwvomydAiLP9qfgZHyGRnvkNia5', DAY = 86_400_000;
const freeFetch = (calls, { liq = 2_000_000, age = 400 * DAY, price = '2' } = {}) => async (url, opts) => {
  const u = String(url); calls.push(u);
  if (u.includes('er-api')) return { ok: true, status: 200, json: async () => ({ rates: { NGN: 1400 } }) };
  if (u.includes('dexscreener')) return { ok: true, status: 200, json: async () => [{ baseToken: { address: MINT, symbol: 'AAA', name: 'Aaa' }, priceUsd: price, liquidity: { usd: liq }, pairCreatedAt: Date.now() - age, priceChange: { h24: 1 } }] };
  const m = JSON.parse(opts.body).method;
  if (m === 'getBalance') return { ok: true, status: 200, json: async () => ({ result: { value: 0 } }) };
  const val = u && opts.body.includes('TokenkegQ') ? [{ account: { data: { parsed: { info: { mint: MINT, tokenAmount: { uiAmount: 100 } } } } } }] : [];
  return { ok: true, status: 200, json: async () => ({ result: { value: val } }) };
};
test('no CoinGecko key: free path answers, no key needed', async () => {
  const calls = []; const h = createHandler({ fetchFn: freeFetch(calls), getKey: () => undefined });
  const res = mkRes(); await h(req({ address: ADDR }), res);
  assert.equal(res.code, 200);
  assert.equal(res.body.source, 'dexscreener');
  assert.equal(res.body.paperUsd, 200);
  assert.equal(res.body.holdings[0].counted, true);
  assert.equal(res.body.ngnPerUsd, 1400);
  assert.ok(!calls.some(u => u.includes('coingecko')));
});
test('CoinGecko 429 -> falls back to free path', async () => {
  const f = freeFetch([]);
  const h = createHandler({ getKey: () => 'k', fetchFn: async (u, o) => String(u).includes('coingecko') ? { ok: false, status: 429, json: async () => ({}) } : f(u, o) });
  const res = mkRes(); await h(req({ address: ADDR }), res);
  assert.equal(res.code, 200); assert.equal(res.body.source, 'dexscreener');
});
test('CoinGecko 404 stays 404 (no fallback)', async () => {
  const h = createHandler({ getKey: () => 'k', fetchFn: async () => ({ ok: false, status: 404, json: async () => ({}) }) });
  const res = mkRes(); await h(req({ address: ADDR }), res);
  assert.equal(res.code, 404);
});
test('free path: small or new pool is not counted', async () => {
  for (const o of [{ liq: 1000 }, { age: 2 * DAY }]) {
    const h = createHandler({ fetchFn: freeFetch([], o), getKey: () => undefined });
    const res = mkRes(); await h(req({ address: ADDR }), res);
    assert.equal(res.body.holdings[0].counted, false);
    assert.equal(res.body.cashOutUsd, 0);
  }
});
test('free path: all upstreams fail -> 502', async () => {
  const h = createHandler({ fetchFn: async () => { throw new Error('x'); }, getKey: () => undefined });
  const res = mkRes(); await h(req({ address: ADDR }), res);
  assert.equal(res.code, 502);
});
test('paging: wallet over 100 holdings reads page 2 and 3, stops when done', async () => {
  const calls = [];
  const mk = n => Array.from({ length: n }, (_, i) => ({ ...fixture.data.attributes.balances[0], address: 'a' + i }));
  const f = async url => {
    const u = String(url); calls.push(u);
    if (u.includes('/simple/price')) return { ok: true, status: 200, json: async () => ({ tether: { ngn: 1500 } }) };
    const page = Number(/&page=(\d+)/.exec(u)[1]);
    return { ok: true, status: 200, json: async () => ({ data: { attributes: { total_holdings: 230, balances: mk(page < 3 ? 100 : 30) } } }) };
  };
  const h = createHandler({ fetchFn: f, getKey: () => 'k' });
  const res = mkRes(); await h(req({ address: ADDR }), res);
  assert.equal(res.body.scoredHoldings, 230);
  assert.equal(calls.filter(u => u.includes('/balances')).length, 3);
});
test('cache lasts 5 minutes', async () => {
  let t = 0; const calls = []; const h = createHandler({ fetchFn: okFetch(calls), getKey: () => 'k', now: () => t });
  await h(req({ address: ADDR }), mkRes()); const n = calls.length;
  t = 299_000; await h(req({ address: ADDR }), mkRes()); assert.equal(calls.length, n);
  t = 301_000; await h(req({ address: ADDR }), mkRes()); assert.ok(calls.length > n);
});
