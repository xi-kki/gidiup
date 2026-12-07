import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenFacts } from '../web/lib/token.mjs';
import { createTokenHandler } from '../web/api/token.mjs';
import { pack } from '../web/viz.js';
import { createHandler } from '../web/api/check.mjs';

const MINT = '7XJiwLDrjzxDYdZipnJXzpr1iDTmK55XixSFAa7JgNEL';
const info = { symbol: 'MLG', name: 'Mlg', coingecko_coin_id: 'mlg', image_url: 'https://x.test/a.png', mint_authority: 'no', freeze_authority: 'no', is_honeypot: false, holders: { distribution_percentage: { top_10: '12.5' } } };
const res = () => { const r = { code: 0, body: null }; r.status = c => (r.code = c, r); r.setHeader = () => {}; r.json = b => (r.body = b, r); return r; };
const req = q => ({ method: 'GET', query: q, headers: {} });

test('clean token has no warnings', () => {
  assert.equal(tokenFacts(info).filter(f => f.warn).length, 0);
});
test('warns on freeze, mint, honeypot, concentration and no ID', () => {
  const f = tokenFacts({ freeze_authority: 'yes', mint_authority: 'Abc123', is_honeypot: true, holders: { distribution_percentage: { top_10: '81' } } });
  assert.equal(f.filter(x => x.warn).length, 5);
});
test('missing data is said, never passed as safe', () => {
  const f = tokenFacts({ coingecko_coin_id: 'a' });
  assert.ok(f.every(x => !/No one can|No more/.test(x.text)));
  assert.ok(f.some(x => /could not check/i.test(x.text)));
});
test('token handler estimates the exit for an amount', async () => {
  const fetchFn = async url => ({ ok: true, json: async () => ({ data: { attributes: String(url).endsWith('/info') ? info : { total_reserve_in_usd: '2000' } } }) });
  const r = res();
  await createTokenHandler({ fetchFn, getKey: () => 'k' })(req({ address: MINT, amount: '1000' }), r);
  assert.equal(r.code, 200);
  assert.equal(r.body.exit.proceeds, 500);
  assert.equal(r.body.image, 'https://x.test/a.png');
});
test('token handler rejects bad input and hides upstream errors', async () => {
  const bad = res();
  await createTokenHandler({ getKey: () => 'k' })(req({ address: 'nope' }), bad);
  assert.equal(bad.code, 400);
  const down = res();
  await createTokenHandler({ fetchFn: async () => ({ ok: false, status: 500 }), getKey: () => 'k' })(req({ address: MINT }), down);
  assert.equal(down.code, 502);
});
test('a big uncounted token stays visible when the list is full', async () => {
  const good = { symbol: 'G', coingecko_coin_id: 'g', price_usd: '1', value_usd: '10', total_reserve_in_usd: '100000' };
  const balances = [...Array.from({ length: 30 }, () => good), { symbol: 'FAKE', price_usd: '1', value_usd: '999999' }];
  const fetchFn = async () => ({ ok: true, json: async () => ({ data: { attributes: { balances } } }) });
  const r = res();
  await createHandler({ fetchFn, getKey: () => 'k' })(req({ address: MINT }), r);
  assert.equal(r.body.uncounted[0].symbol, 'FAKE');
});
test('bubbles never overlap and fit the box', () => {
  const out = pack([188e6, 2e6, 131000, 30000, 4000, 100, 1, 1, 1, 1, 1, 1], 320);
  for (const a of out.nodes) {
    assert.ok(a.x - a.r >= -0.5 && a.x + a.r <= 320.5 && a.y - a.r >= -0.5 && a.y + a.r <= out.height + 0.5);
    for (const b of out.nodes) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r - 0.5);
  }
  assert.ok(out.nodes[0].r > out.nodes[1].r);
});
