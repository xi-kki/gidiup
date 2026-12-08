import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jupiterQuote, quoteText, marketCheck, marketText, USDC } from '../web/quote.js';
import { receiptLines } from '../web/share.js';
import { walletFacts } from '../web/api/chat.mjs';
import { findAddress, check } from '../extension/lib.js';

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const reply = (status, body) => ({ ok: status < 300, status, json: async () => body });

test('quote turns dollars into token units and returns the USDC paid', async () => {
  const urls = [];
  const got = await jupiterQuote(async u => {
    urls.push(u);
    return u.includes('/price/') ? reply(200, { [BONK]: { usdPrice: 0.5, decimals: 5 } }) : reply(200, { outAmount: '95000000' });
  }, BONK, 100);
  assert.equal(got, 95);
  assert.match(urls[1], new RegExp(`amount=20000000&|amount=20000000$`));
  assert.ok(urls[1].includes(USDC));
  assert.ok(urls.every(u => u.startsWith('https://api.jup.ag/')));
});

test('no quote gives null, never a made up number', async () => {
  assert.equal(await jupiterQuote(async () => reply(429, {}), BONK, 100), null);
  assert.equal(await jupiterQuote(async () => reply(200, {}), BONK, 100), null);
  assert.equal(await jupiterQuote(async () => { throw new Error('offline'); }, BONK, 100), null);
});

test('the receipt carries the numbers and the honesty lines, and no wallet address', () => {
  const r = receiptLines({ paper: '$27M', cash: '$12M', per100: 43, tokens: 104, date: '8 Dec 2026' });
  const text = Object.values(r).join(' ');
  assert.match(text, /\$27M.*\$12M/);
  assert.match(text, /about \$43 is cash/);
  assert.match(text, /estimate/i);
  assert.match(text, /CoinGecko/);
  assert.doesNotMatch(text, /[1-9A-HJ-NP-Za-km-z]{32,44}/);
});

test('the extension finds an address inside selected text', () => {
  assert.equal(findAddress(`buy now: ${BONK}, quick`), BONK);
  assert.equal(findAddress('nothing here'), null);
});

test('the extension reads a token, and falls back to a wallet', async () => {
  const token = await check(async () => reply(200, { symbol: 'Bonk', name: 'Bonk', verified: true, amount: 100, exit: { proceeds: 99.5 }, facts: [{ text: 'Someone can freeze it.', warn: true }] }), BONK);
  assert.equal(token.badge, '1 token warning');
  assert.match(token.lines.join(' '), /\$100.*\$99\.50/);
  const wallet = await check(async u => (u.includes('/api/token') ? reply(404, { error: 'No data found for this token.' }) : reply(200, { totalHoldings: 4, paperUsd: 2_000_000, cashOutUsd: 500_000, excludedUsd: 0 })), BONK);
  assert.match(wallet.lines.join(' '), /\$2\.0M.*\$500K/);
  const bad = await check(async () => reply(502, { error: 'Token details are not available right now.' }), BONK);
  assert.match(bad.error, /not available/);
});

test('the local server serves every script the page imports', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const server = readFileSync(new URL('../dev-server.mjs', import.meta.url), 'utf8');
  for (const f of readdirSync(new URL('../web/', import.meta.url)).filter(f => f.endsWith('.js'))) assert.ok(server.includes(`'/${f}'`), f);
});

test('a much lower quote tells people to plan on the lower number', () => {
  const money = n => '$' + n;
  assert.match(quoteText(88, 547, money), /\$88, much lower.*lower number/);
  assert.doesNotMatch(quoteText(95, 100, money), /lower/);
});

test('the market check swaps our estimate for live quotes on the biggest tokens only', async () => {
  const holding = (address, valueUsd, proceedsUsd, counted = true) => ({ address, valueUsd, proceedsUsd, counted });
  const holdings = [holding('A', 1000, 800), holding(USDC, 5000, 5000), holding('B', 500, 400), holding('C', 100, 90), holding('X', 9000, 0, false)];
  const asked = [];
  const got = await marketCheck(async u => {
    asked.push(u);
    if (u.includes('/price/')) return reply(200, { A: { usdPrice: 1, decimals: 6 }, B: { usdPrice: 1, decimals: 6 } });
    return u.includes('inputMint=A') ? reply(200, { outAmount: '300000000' }) : reply(429, {});
  }, holdings, 6290, { limit: 2, pause: 0 });
  assert.deepEqual(got, { total: 5790, count: 1 });
  assert.equal(asked.filter(u => u.includes('/price/')).length, 1);
  assert.ok(!asked.some(u => u.includes('inputMint=' + USDC) || u.includes('inputMint=X') || u.includes('inputMint=C')));
});

test('the market check says nothing when no quote comes back', async () => {
  assert.equal(await marketCheck(async () => reply(429, {}), [{ address: 'A', valueUsd: 10, proceedsUsd: 9, counted: true }], 9, { pause: 0 }), null);
});

test('the market line says which way the live quotes point', () => {
  const money = n => '$' + n;
  assert.match(marketText({ total: 50, count: 5 }, 100, money), /nearer \$50.*lower number/);
  assert.match(marketText({ total: 150, count: 5 }, 100, money), /higher.*\$150.*lower number/);
  assert.match(marketText({ total: 98, count: 1 }, 100, money), /1 biggest token agrees.*\$98/);
});

test('the reason for a low cash out is worked out in code, not guessed by the model', () => {
  const small = walletFacts({ paperUsd: 27_400_000, cashOutUsd: 11_800_000, excludedUsd: 124 }).mainReason;
  assert.match(small, /selling this much at once would push prices down/i);
  assert.doesNotMatch(small, /most of the money/i);
  assert.match(walletFacts({ paperUsd: 1000, cashOutUsd: 100, excludedUsd: 800 }).mainReason, /most of the money.*\$0.*\$800/i);
  assert.match(walletFacts({ paperUsd: 1000, cashOutUsd: 990, excludedUsd: 0 }).mainReason, /close to the paper value/i);
});
