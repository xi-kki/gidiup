import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pack } from '../web/viz.js';

test('many similar tokens still make a wide map, not a thin column', () => {
  for (const width of [680, 343]) {
    const { nodes, height } = pack([35, 34, 29, 26, 24, 23, 20, 15, 12, 11, 9, 8, 7, 6], width);
    assert.ok(height <= width * 0.85, `${width}: height ${Math.round(height)}`);
    const left = Math.min(...nodes.map(n => n.x - n.r)), right = Math.max(...nodes.map(n => n.x + n.r));
    assert.ok(right - left >= width * 0.55, `${width}: spread ${Math.round(right - left)}`);
  }
});
