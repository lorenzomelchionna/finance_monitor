import type { TsPoint } from "./timeseries";

/** Risk figures for the *visible* window of the history chart.
 *
 * Input must be a flow-neutral series (the backend's `index`, or a
 * per-unit close): on the raw € value every contribution would count as
 * a gain and hide the falls. Mirrors backend/app/domain/risk.py, but runs
 * here because it follows the horizon selector, which never refetches. */
export interface RiskStats {
  periodReturn: number;
  /** null when the window is too short to annualise honestly. */
  annualReturn: number | null;
  volatility: number | null;
  sharpe: number | null;
  maxDrawdown: Drawdown | null;
  /** Fall from the window's highest level to the last point, >= 0. */
  currentDrawdown: number;
}

export interface Drawdown {
  depth: number; // positive fraction: 0.2 = −20%
  peakDate: string;
  troughDate: string;
  /** First date back at the peak level; null if still under water. */
  recoveryDate: string | null;
}

const DAY_MS = 86_400_000;
/** A "1A" slice starting on a weekend spans a few days under 365. */
const MIN_ANNUAL_DAYS = 350;
const MIN_RETURNS = 20;

/** Fall from the running peak at each date, as a fraction <= 0. */
export function drawdownSeries(points: TsPoint[]): TsPoint[] {
  let peak = -Infinity;
  return points.map((p) => {
    peak = Math.max(peak, p.value);
    return { date: p.date, value: peak > 0 ? p.value / peak - 1 : 0 };
  });
}

export function maxDrawdown(points: TsPoint[]): Drawdown | null {
  let peak = points[0];
  let worst: { depth: number; peak: TsPoint; troughIdx: number } | null = null;
  points.forEach((p, i) => {
    if (p.value >= peak.value) peak = p;
    const depth = peak.value > 0 ? 1 - p.value / peak.value : 0;
    if (depth > (worst?.depth ?? 0)) worst = { depth, peak, troughIdx: i };
  });
  // TS can't see the assignment made inside the callback.
  const w = worst as { depth: number; peak: TsPoint; troughIdx: number } | null;
  if (!w) return null;
  const recovery = points.slice(w.troughIdx).find((p) => p.value >= w.peak.value);
  return {
    depth: w.depth,
    peakDate: w.peak.date,
    troughDate: points[w.troughIdx].date,
    recoveryDate: recovery?.date ?? null,
  };
}

export function riskStats(points: TsPoint[], riskFreeRate: number): RiskStats | null {
  if (points.length < 2 || points[0].value <= 0) return null;
  const first = points[0];
  const last = points[points.length - 1];

  const days = (new Date(last.date).getTime() - new Date(first.date).getTime()) / DAY_MS;
  const years = days / 365.25;
  const growth = last.value / first.value;

  const returns = points.slice(1).map((p, i) => p.value / points[i].value - 1);
  const n = returns.length;
  const perYear = n / years;
  const mean = returns.reduce((s, r) => s + r, 0) / n;

  const volatility =
    n >= MIN_RETURNS
      ? Math.sqrt((returns.reduce((s, r) => s + (r - mean) ** 2, 0) / (n - 1)) * perYear)
      : null;

  const annualisable = days >= MIN_ANNUAL_DAYS;
  // Sharpe uses the arithmetic mean, not the compound rate: volatility is
  // already in the denominator and must not also depress the numerator.
  const sharpe =
    annualisable && volatility ? (mean * perYear - riskFreeRate) / volatility : null;

  const underwater = drawdownSeries(points);
  return {
    periodReturn: growth - 1,
    annualReturn: annualisable ? growth ** (1 / years) - 1 : null,
    volatility,
    sharpe,
    maxDrawdown: maxDrawdown(points),
    currentDrawdown: -underwater[underwater.length - 1].value,
  };
}
