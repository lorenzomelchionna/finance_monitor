import assert from 'node:assert/strict';
import { test } from 'node:test';

import { niceTicks, splitAtCrossings } from './plot.ts';

test('ticks are round and cover the range', () => {
  assert.deepEqual(niceTicks(0, 6744), [0, 2000, 4000, 6000, 8000]);
  assert.deepEqual(niceTicks(-0.12, 0.05), [-0.15, -0.1, -0.05, 0, 0.05]);
  assert.deepEqual(niceTicks(5, 5), [5]);
});

test('a crossing adds the point where gain turns into loss', () => {
  const rows = splitAtCrossings([
    { x: 0, value: 110, base: 100 },
    { x: 10, value: 90, base: 100 },
  ]);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[1], { x: 5, value: 100, base: 100 });
});
