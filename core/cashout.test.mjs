import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { estimateExit, scoreHolding, scoreWallet } from '../web/lib/cashout.mjs';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const row = (o = {}) => ({
  symbol: 'TKN', name: 'Token', address: 'Mint1', coingecko_coin_id: 'tkn',
  value_usd: '1000', total_reserve_in_usd: '1000000', h24_price_change_percentage: '1', price_usd: '1', ...o,
});

test('estimateExit: constant product, half of reserve per side', () => {
  const r = estimateExit(1000, 1_000_000); // L/2 = 500000
  near(r.impact, 1000 / 501000);
  near(r.proceeds, 500000 * 1000 / 501000);
});
test('estimateExit: holding bigger than whole pool keeps proceeds below pool side', () => {
  const r = estimateExit(185_458_731, 101_262_360);
  assert.ok(r.proceeds < 101_262_360 / 2);
  assert.ok(r.impact > 0.7);
});
test('estimateExit: missing/zero reserve -> null', () => {
  assert.equal(estimateExit(1000, null), null);
  assert.equal(estimateExit(1000, 0), null);
  assert.equal(estimateExit(NaN, 100), null);
});

test('scoreHolding: tiny holding in deep pool is Fine', () => {
  const h = scoreHolding(row());
  assert.equal(h.verdict, 'Fine');
  assert.equal(h.counted, true);
});
test('scoreHolding: no coingecko id = lookalike, Risky, not counted', () => {
  const h = scoreHolding(row({ coingecko_coin_id: null }));
  assert.equal(h.verdict, 'Risky');
  assert.equal(h.counted, false);
  assert.match(h.reasons.join(' '), /not verified/i);
});
test('scoreHolding: no price -> unpriced, not counted', () => {
  const h = scoreHolding(row({ price_usd: null, value_usd: null }));
  assert.equal(h.verdict, 'Unknown');
  assert.equal(h.counted, false);
});
test('scoreHolding: verified but no reserve -> Unknown exit, not counted', () => {
  const h = scoreHolding(row({ total_reserve_in_usd: null }));
  assert.equal(h.verdict, 'Unknown');
  assert.equal(h.counted, false);
});
test('scoreHolding: impact 5% -> Check', () => {
  // S/(L/2+S)=0.05 -> S = L/2*0.05/0.95
  const S = (500000 * 0.05) / 0.95;
  assert.equal(scoreHolding(row({ value_usd: String(S) })).verdict, 'Check');
});
test('scoreHolding: impact 30% -> Risky', () => {
  const S = (500000 * 0.3) / 0.7;
  assert.equal(scoreHolding(row({ value_usd: String(S) })).verdict, 'Risky');
});
test('scoreHolding: big 24h swing bumps Fine to Check', () => {
  assert.equal(scoreHolding(row({ h24_price_change_percentage: '-45' })).verdict, 'Check');
});
test('scoreHolding: null 24h does not crash', () => {
  assert.equal(scoreHolding(row({ h24_price_change_percentage: null })).verdict, 'Fine');
});

test('scoreWallet: empty wallet', () => {
  const w = scoreWallet([]);
  assert.equal(w.paperUsd, 0);
  assert.equal(w.cashOutUsd, 0);
  assert.deepEqual(w.holdings, []);
});
test('scoreWallet: unverified excluded from cash-out, still shown', () => {
  const w = scoreWallet([row(), row({ symbol: 'FAKE', coingecko_coin_id: null, value_usd: '5000000' })]);
  assert.equal(w.holdings.length, 2);
  assert.ok(w.cashOutUsd < 1000);
  assert.equal(w.excludedUsd, 5_000_000);
});
test('scoreWallet: sorted by cash you could get (largest first), uncounted last', () => {
  const w = scoreWallet([
    row({ symbol: 'THIN', value_usd: '50000', total_reserve_in_usd: '100000' }),
    row({ symbol: 'DEEP' }),
    row({ symbol: 'FAKE', coingecko_coin_id: null }),
  ]);
  assert.deepEqual(w.holdings.map(h => h.symbol), ['THIN', 'DEEP', 'FAKE']);
});
test('scoreWallet: real fixture - spoof ETH excluded, cash-out < paper', () => {
  const j = JSON.parse(readFileSync(new URL('../fixture-wallet-sample.json', import.meta.url), 'utf8'));
  const w = scoreWallet(j.data.attributes.balances);
  const eth = w.holdings.find(h => h.symbol === 'ETH');
  assert.equal(eth.counted, false);
  assert.equal(eth.verdict, 'Risky');
  assert.ok(w.cashOutUsd > 0 && w.cashOutUsd < w.countedPaperUsd);
});
