import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jupiterQuote, quoteText, USDC } from '../web/quote.js';
import { cardLines } from '../web/share.js';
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

test('the share card carries the two numbers and no wallet address', () => {
  const text = cardLines('$27M', '$12M').join(' ');
  assert.match(text, /\$27M/);
  assert.match(text, /\$12M/);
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
