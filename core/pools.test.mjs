import { test } from 'node:test';
import assert from 'node:assert/strict';
import { poolStats, poolFacts } from '../web/lib/token.mjs';
import { createTokenHandler } from '../web/api/token.mjs';

const MINT = '7XJiwLDrjzxDYdZipnJXzpr1iDTmK55XixSFAa7JgNEL';
const NOW = Date.parse('2026-12-07T00:00:00Z');
const pool = (created, buys, sells, base = MINT) => ({
  attributes: { pool_created_at: created, transactions: { h24: { buys, sells } } },
  relationships: { base_token: { data: { id: 'solana_' + base } } },
});

test('age is from the oldest pool, trades are added up', () => {
  const s = poolStats([pool('2026-12-05T00:00:00Z', 10, 5), pool('2026-11-07T00:00:00Z', 1, 2)], MINT, NOW);
  assert.deepEqual(s, { ageDays: 30, buys: 11, sells: 7 });
});
test('buys and sells flip when our token is the quote side', () => {
  const s = poolStats([pool('2026-12-01T00:00:00Z', 100, 3, 'OtherMint')], MINT, NOW);
  assert.equal(s.buys, 3);
  assert.equal(s.sells, 100);
});
test('warns on a young pool and heavy selling', () => {
  assert.equal(poolFacts({ ageDays: 2, buys: 10, sells: 40 }).filter(f => f.warn).length, 2);
  assert.equal(poolFacts({ ageDays: 400, buys: 40, sells: 41 }).filter(f => f.warn).length, 0);
});
test('a few trades are not called selling pressure', () => {
  assert.equal(poolFacts({ ageDays: 400, buys: 1, sells: 5 }).filter(f => f.warn).length, 0);
});
test('no pool data is said, never passed as safe', () => {
  const f = poolFacts(poolStats(null, MINT, NOW));
  assert.ok(f.every(x => /could not check/i.test(x.text)));
});
test('handler returns pool stats, and still answers when the pools call fails', async () => {
  const run = async poolsOk => {
    const fetchFn = async url => String(url).endsWith('/pools')
      ? { ok: poolsOk, status: 500, json: async () => ({ data: [pool('2026-11-07T00:00:00Z', 30, 30)] }) }
      : { ok: true, json: async () => ({ data: { attributes: { symbol: 'A', total_reserve_in_usd: '2000' } } }) };
    const r = { status(c) { this.code = c; return this; }, setHeader() {}, json(b) { this.body = b; return this; } };
    await createTokenHandler({ fetchFn, getKey: () => 'k', now: () => NOW })({ method: 'GET', query: { address: MINT }, headers: {} }, r);
    return r;
  };
  assert.deepEqual((await run(true)).body.pools, { ageDays: 30, buys: 30, sells: 30 });
  const down = await run(false);
  assert.equal(down.code, 200);
  assert.equal(down.body.pools, null);
});
