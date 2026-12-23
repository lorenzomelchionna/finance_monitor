import assert from 'node:assert/strict';
import { test } from 'node:test';

import { axisPercent, compact, money, monthName, percent, quantity, shortDate, signedMoney, signedPercent } from './format.ts';

test('money groups thousands even on four digits', () => {
  assert.equal(money(6744.41), '6.744,41\u00a0€');
  assert.equal(money(1234567.5), '1.234.567,50\u00a0€');
  assert.equal(money(-16.8), '−16,80\u00a0€');
  assert.equal(money(76178.4, 'EUR', 0), '76.178\u00a0€');
  assert.equal(money(12, 'CHF'), '12,00\u00a0CHF');
});

test('a value that rounds to zero carries no sign', () => {
  assert.equal(signedMoney(0.001), '0,00\u00a0€');
  assert.equal(signedPercent(-0.0001), '0,0%');
  assert.equal(signedMoney(801.99), '+801,99\u00a0€');
  assert.equal(signedPercent(-0.119), '−11,9%');
});

test('percentages, quantities and axis ticks', () => {
  assert.equal(percent(0.681), '68,1%');
  assert.equal(percent(-0.05, 0), '−5%');
  assert.equal(quantity(27), '27');
  assert.equal(quantity(12.5), '12,5');
  assert.equal(quantity(1500), '1.500');
  assert.equal(compact(0), '0');
  assert.equal(compact(6600), '6,6K');
  assert.equal(compact(6550), '6,55K');
  assert.equal(axisPercent(-0.015), '−1,5%');
  assert.equal(axisPercent(0.2), '20%');
  assert.equal(compact(45000), '45K');
  assert.equal(compact(1200000), '1,2M');
});

test('dates do not go through the time zone', () => {
  assert.equal(shortDate('2026-01-01'), '01/01/2026');
  assert.equal(monthName('2026-07-01'), 'luglio 2026');
});
