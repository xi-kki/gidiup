import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextState } from '../web/chat.js';

test('each window button does its own thing', () => {
  assert.equal(nextState('open', 'min'), 'min');
  assert.equal(nextState('min', 'min'), 'open');
  assert.equal(nextState('open', 'max'), 'max');
  assert.equal(nextState('max', 'max'), 'open');
  assert.equal(nextState('min', 'max'), 'max');
  for (const s of ['open', 'min', 'max']) assert.equal(nextState(s, 'close'), 'closed');
});
test('the knight button and Escape', () => {
  assert.equal(nextState('closed', 'knight'), 'open');
  assert.equal(nextState('min', 'knight'), 'open');
  assert.equal(nextState('open', 'knight'), 'min');
  assert.equal(nextState('max', 'escape'), 'open');
  assert.equal(nextState('open', 'escape'), 'min');
});
