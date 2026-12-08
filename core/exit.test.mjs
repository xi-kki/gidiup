import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exitAt, mentioned } from '../web/chat.js';
import { estimateExit } from '../web/lib/cashout.mjs';

const holding = (value, reserve) => { const e = estimateExit(value, reserve); return { counted: true, valueUsd: value, impact: e.impact, proceedsUsd: e.proceeds }; };

test('selling a share matches the same pool estimate the result uses', () => {
  const h = holding(1000, 2000);
  for (const f of [0.1, 0.5, 1]) assert.ok(Math.abs(exitAt(h, f) - estimateExit(1000 * f, 2000).proceeds) < 1e-9);
});
test('not counted or nothing sold gives zero', () => {
  assert.equal(exitAt({ counted: false, valueUsd: 999, impact: null }, 1), 0);
  assert.equal(exitAt(holding(10, 1000), 0), 0);
});
test('a card is shown for tokens named in the question, whole words only', () => {
  const h = [{ symbol: 'USDC' }, { symbol: 'SOL' }, { symbol: '$WIF' }];
  assert.deepEqual(mentioned('is usdc or $wif risky? solana is nice', h).map(x => x.symbol), ['USDC', '$WIF']);
});
