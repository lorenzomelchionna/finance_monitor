/** How to reach a target allocation by buying only, never selling.
 *
 * Weights are shares of the target group, not of the whole portfolio:
 * an instrument without a target neither counts nor gets in the way.
 */

/** Whole shares cost up to a few hundred euros, so exact weights are out
 * of reach; within this distance the allocation counts as reached. */
export const TARGET_TOLERANCE = 0.02;

export interface TargetInput {
  id: number;
  value: number;
  quantity: number;
  target: number; // 0..1, the group sums to 1
}

export interface TargetRow extends TargetInput {
  weight: number;
  /** Money still to put in, at today's prices. */
  missing: number;
  /** Nearest whole number of shares; null when no price is known. */
  missingShares: number | null;
  /** Share of each payment that should go here to get there soonest. */
  paymentShare: number;
}

export interface TargetPlan {
  rows: TargetRow[];
  totalMissing: number;
  reached: boolean;
}

export function planToTarget(inputs: TargetInput[]): TargetPlan | null {
  if (inputs.length === 0) return null;
  if (Math.abs(inputs.reduce((s, i) => s + i.target, 0) - 1) > 1e-3) return null;
  const total = inputs.reduce((s, i) => s + i.value, 0);
  if (total <= 0) return null;

  // What is already held cannot shrink, so the most overweight position
  // sets how big the group must grow for its weight to be right.
  const finalTotal = Math.max(...inputs.map((i) => i.value / i.target));
  const totalMissing = finalTotal - total;

  const rows = inputs.map((i) => {
    const missing = Math.max(0, i.target * finalTotal - i.value);
    const price = i.quantity > 0 ? i.value / i.quantity : null;
    return {
      ...i,
      weight: i.value / total,
      missing,
      missingShares: price ? Math.round(missing / price) : null,
      paymentShare: totalMissing > 0 ? missing / totalMissing : 0,
    };
  });

  return {
    rows,
    totalMissing,
    reached: rows.every((r) => Math.abs(r.weight - r.target) <= TARGET_TOLERANCE + 1e-9),
  };
}

/** Whole months until every weight is within tolerance, paying in the
 * proportions of the plan at constant prices. Fewer than it takes to
 * cover `totalMissing`, because the target counts as reached earlier. */
export function monthsToTarget(plan: TargetPlan, monthly: number): number | null {
  if (!(monthly > 0) || !Number.isFinite(monthly)) return null;
  if (plan.reached) return 0;
  const total = plan.rows.reduce((s, r) => s + r.value, 0);
  const gap = Math.max(...plan.rows.map((r) => Math.abs(r.weight - r.target)));
  // After paying t, every gap has shrunk by (1 - t/missing) * total/(total + t).
  // Solve for the largest one equal to the tolerance.
  const needed =
    (total * (gap - TARGET_TOLERANCE)) / (TARGET_TOLERANCE + (gap * total) / plan.totalMissing);
  return Math.max(1, Math.ceil(needed / monthly - 1e-9));
}

interface Purchase {
  instrument_id: number;
  trade_date: string;
  sign: string;
  gross_amount: number;
}

/** Typical monthly payment: median of the last three months with
 * purchases, so a one-off lump sum doesn't pass for the usual amount. */
export function typicalMonthlyPayment(txns: Purchase[], ids: Set<number>): number | null {
  const byMonth = new Map<string, number>();
  for (const t of txns) {
    if (t.sign !== "A" || !ids.has(t.instrument_id)) continue;
    const month = t.trade_date.slice(0, 7);
    byMonth.set(month, (byMonth.get(month) ?? 0) + t.gross_amount);
  }
  const last = [...byMonth.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .slice(-3)
    .map(([, v]) => v)
    .sort((a, b) => a - b);
  if (last.length === 0) return null;
  const mid = last.length >> 1;
  return last.length % 2 ? last[mid] : (last[mid - 1] + last[mid]) / 2;
}
