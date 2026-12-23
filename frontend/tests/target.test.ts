import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMoney } from "../src/lib/number.ts";
import { monthsToTarget, planToTarget, typicalMonthlyPayment } from "../src/lib/target.ts";

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} !~ ${b}`);

test("buying what is missing lands exactly on the target", () => {
  const plan = planToTarget([
    { id: 1, value: 4000, quantity: 40, target: 0.4 },
    { id: 2, value: 600, quantity: 2, target: 0.3 },
    { id: 3, value: 900, quantity: 18, target: 0.3 },
  ])!;
  close(plan.totalMissing, 4500);
  assert.deepEqual(plan.rows.map((r) => Math.round(r.missing)), [0, 2400, 2100]);
  assert.deepEqual(plan.rows.map((r) => r.missingShares), [0, 8, 42]);
  close(plan.rows.reduce((s, r) => s + r.paymentShare, 0), 1);
  const total = 5500 + plan.totalMissing;
  for (const r of plan.rows) close((r.value + r.missing) / total, r.target);
  assert.equal(plan.reached, false);
});

test("small deviations count as reached", () => {
  const at = (a: number, b: number) =>
    planToTarget([
      { id: 1, value: a, quantity: 1, target: 0.5 },
      { id: 2, value: b, quantity: 1, target: 0.5 },
    ])!;
  assert.equal(at(51, 49).reached, true);
  assert.equal(at(53, 47).reached, false);
  assert.equal(at(50, 50).totalMissing, 0);
});

test("an instrument not held yet has no share count", () => {
  const plan = planToTarget([
    { id: 1, value: 100, quantity: 1, target: 0.5 },
    { id: 2, value: 0, quantity: 0, target: 0.5 },
  ])!;
  close(plan.rows[1].missing, 100);
  assert.equal(plan.rows[1].missingShares, null);
});

test("no plan without a complete allocation or any value", () => {
  assert.equal(planToTarget([]), null);
  assert.equal(planToTarget([{ id: 1, value: 10, quantity: 1, target: 0.7 }]), null);
  assert.equal(planToTarget([{ id: 1, value: 0, quantity: 0, target: 1 }]), null);
});

test("typical payment ignores lump sums, sales and other instruments", () => {
  const t = (trade_date: string, gross_amount: number, sign = "A", instrument_id = 1) => ({
    trade_date, gross_amount, sign, instrument_id,
  });
  const txns = [
    t("2026-01-10", 50), t("2026-04-10", 5000), t("2026-06-10", 300), t("2026-06-10", 320),
    t("2026-07-10", 650), t("2026-07-11", 999, "V"), t("2026-08-10", 999, "A", 2),
  ];
  assert.equal(typicalMonthlyPayment(txns, new Set([1])), 650);
  assert.equal(typicalMonthlyPayment([], new Set([1])), null);
});

test("predicted months match paying month by month", () => {
  const cases: [number[], number[], number][] = [
    [[4400, 660, 630], [0.4, 0.3, 0.3], 629],
    [[5000, 1500], [0.9, 0.1], 500],
    [[4230, 2885, 2885], [0.4, 0.3, 0.3], 300],
    [[0, 100], [0.5, 0.5], 7],
  ];
  for (const [values, targets, monthly] of cases) {
    const at = (vs: number[]) =>
      planToTarget(vs.map((value, id) => ({ id, value, quantity: 1, target: targets[id] })))!;
    const start = at(values);
    let n = 0;
    let now = start;
    while (!now.reached) {
      n++;
      const paid = Math.min(n * monthly, start.totalMissing);
      now = at(values.map((v, i) => v + paid * start.rows[i].paymentShare));
    }
    assert.equal(monthsToTarget(start, monthly), n);
  }
  const plan = planToTarget([{ id: 1, value: 5, quantity: 1, target: 0.5 }, { id: 2, value: 0, quantity: 0, target: 0.5 }])!;
  assert.equal(monthsToTarget(plan, NaN), null);
  assert.equal(monthsToTarget(plan, 0), null);
});

test("money accepts Italian thousands separators", () => {
  const cases: [string, number][] = [
    ["1.000", 1000], ["1.234,5", 1234.5], ["12.345.678", 12345678],
    ["629", 629], ["629,50", 629.5], ["1000.5", 1000.5], ["500 €", 500],
  ];
  for (const [text, value] of cases) assert.equal(parseMoney(text), value);
  assert.ok(Number.isNaN(parseMoney("")));
  assert.ok(Number.isNaN(parseMoney("abc")));
});
