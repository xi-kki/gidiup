import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createChatHandler } from '../web/api/chat.mjs';

const call = async (req) => {
  const out = {};
  const res = { setHeader() {}, status(c) { out.code = c; return this; }, json(b) { out.body = b; return this; } };
  let asked = 0;
  const handler = createChatHandler({ getKey: () => 'k', fetchFn: async () => { asked++; return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'ok' } }] }) }; } });
  await handler(Object.defineProperties({ method: 'POST', headers: { 'content-type': 'application/json' } }, Object.getOwnPropertyDescriptors(req)), res);
  return { ...out, asked };
};

test('a form post from another site is refused before it costs anything', async () => {
  const r = await call({ headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: { question: 'hello' } });
  assert.equal(r.code, 415);
  assert.equal(r.asked, 0);
});

test('hostile wallet values do not crash the function', async () => {
  const bad = { toString: 1, valueOf: 1 };
  const r = await call({ body: { question: 'hi', wallet: { paperUsd: bad, holdings: [{ symbol: bad, valueUsd: bad }] } } });
  assert.equal(r.code, 200);
});

test('a body that is not JSON gets a plain 400', async () => {
  const r = await call({ get body() { throw new Error('Invalid JSON'); } });
  assert.equal(r.code, 400);
});
