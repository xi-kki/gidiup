import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Runs the real app.js alert code against stubs for the page and localStorage.
const src = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8').replace(/^import .*$/gm, '');
function load() {
  const els = {}, store = {};
  const mk = () => ({ hidden: true, textContent: '', className: '', addEventListener() {}, append() {}, replaceChildren() {}, value: '' });
  const ctx = {
    document: { getElementById: id => (els[id] ||= mk()), createElement: mk },
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
    window: {}, drawMap() {}, setWallet() {}, fetch: async () => { throw new Error('no'); }, Date, JSON, Object, Number, Math, console,
  };
  vm.createContext(ctx);
  vm.runInContext(src + '\n;this.alertFor = alertFor;', ctx);
  return { alertFor: ctx.alertFor, box: els.alert || (els.alert = mk()), els };
}
const d = (cash, verdict = 'Fine', source = 'coingecko') => ({ cashOutUsd: cash, source, holdings: [{ symbol: 'AAA', name: 'Aaa', verdict }] });

test('first check saves, shows no alert', () => {
  const { alertFor, els } = load(); alertFor('W', d(1000));
  assert.equal(els.alert.hidden, true);
});
test('cash-out drop of 20% raises an alert', () => {
  const { alertFor, els } = load(); alertFor('W', d(1000)); alertFor('W', d(800));
  assert.equal(els.alert.hidden, false);
  assert.match(els.alert.textContent, /down 20%/);
});
test('small change (5%) stays quiet', () => {
  const { alertFor, els } = load(); alertFor('W', d(1000)); alertFor('W', d(950));
  assert.equal(els.alert.hidden, true);
});
test('verdict getting worse is flagged', () => {
  const { alertFor, els } = load(); alertFor('W', d(1000, 'Fine')); alertFor('W', d(1000, 'Risky'));
  assert.match(els.alert.textContent, /Riskier than last time: AAA/);
});
test('different source: no percent comparison', () => {
  const { alertFor, els } = load(); alertFor('W', d(1000, 'Fine', 'coingecko')); alertFor('W', d(100, 'Fine', 'dexscreener'));
  assert.equal(els.alert.hidden, true);
});
test('wallets are tracked separately', () => {
  const { alertFor, els } = load(); alertFor('A', d(1000)); alertFor('B', d(100));
  assert.equal(els.alert.hidden, true);
});
test('an address with no tokens says so instead of showing $0', async () => {
  const els = {};
  const mk = () => ({ hidden: true, textContent: '', className: '', addEventListener() {}, append() {}, replaceChildren() {}, value: '' });
  const ctx = {
    document: { getElementById: id => (els[id] ||= mk()), createElement: mk }, localStorage: { getItem: () => null, setItem() {} },
    window: {}, drawMap() {}, setWallet() {}, fetch: async () => ({ ok: true, json: async () => ({ totalHoldings: 0, holdings: [] }) }),
    encodeURIComponent, Date, JSON, Object, Number, Math, console,
  };
  vm.createContext(ctx);
  vm.runInContext(src + '\n;this.run = run;', ctx);
  els.addr.value = '5tzFk1KscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9';
  await ctx.run();
  assert.match(els.status.textContent, /no tokens/i);
  assert.equal(els.out.hidden, true);
});
