import assert from "node:assert/strict";
import { test } from "node:test";
import { drawdownSeries, maxDrawdown, riskStats } from "../src/lib/risk.ts";

const day = (i: number) => new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10);
const series = (values: number[]) => values.map((value, i) => ({ date: day(i), value }));
const close = (a: number | null, b: number, eps = 1e-9) =>
  assert.ok(a !== null && Math.abs(a - b) < eps, `${a} !~ ${b}`);

test("max drawdown reports peak, trough and recovery", () => {
  const dd = maxDrawdown(series([100, 80, 120, 60, 90, 130]))!;
  close(dd.depth, 0.5);
  assert.deepEqual([dd.peakDate, dd.troughDate, dd.recoveryDate], [day(2), day(3), day(5)]);
});

test("peak is the last day at the top, and recovery may be missing", () => {
  const dd = maxDrawdown(series([100, 100, 90, 95]))!;
  assert.deepEqual([dd.peakDate, dd.troughDate, dd.recoveryDate], [day(1), day(2), null]);
});

test("rising or empty series has no drawdown", () => {
  assert.equal(maxDrawdown(series([1, 2, 3])), null);
  assert.equal(maxDrawdown([]), null);
  assert.deepEqual(drawdownSeries(series([2, 1, 4])).map((p) => p.value), [0, -0.5, 0]);
});

test("short windows are not annualised", () => {
  const s = riskStats(series([100, 101, 99, 105]), 0.02)!;
  close(s.periodReturn, 0.05);
  assert.deepEqual([s.annualReturn, s.volatility, s.sharpe], [null, null, null]);
  assert.equal(riskStats(series([100]), 0.02), null);
});

test("sharpe is excess mean return over volatility", () => {
  const values = [100];
  for (let i = 0; i < 1460; i++) values.push(values[i] * (1 + (i % 2 ? 0.011 : -0.01)));
  const s = riskStats(series(values), 0.02)!;
  close(s.volatility, 0.0105 * Math.sqrt(365.25), 1e-3);
  close(s.sharpe, (0.0005 * 365.25 - 0.02) / s.volatility!, 5e-3);
});
