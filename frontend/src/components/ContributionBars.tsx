import type { PortfolioSummaryOut } from "../api/hooks";
import { percent, signedMoney, signedPercent, signedPoints, toneOf } from "../lib/format";

type Position = PortfolioSummaryOut["positions"][number];

/** Diverging bars from a shared zero: who built the return, who ate it. */
export function ContributionBars({
  positions,
  totalCost,
  currency,
}: {
  positions: Position[];
  totalCost: number;
  currency: string;
}) {
  const rows = positions
    .flatMap((p) =>
      p.contribution != null && p.cost_base != null && p.pnl_base != null
        ? [{ ...p, contribution: p.contribution, cost: p.cost_base, pnl: p.pnl_base }]
        : [],
    )
    .sort((a, b) => b.contribution - a.contribution);

  const min = Math.min(0, ...rows.map((r) => r.contribution));
  const max = Math.max(0, ...rows.map((r) => r.contribution));
  const span = max - min || 1;
  const zero = (-min / span) * 100;

  return (
    <div>
      {rows.map((r) => {
        const width = (Math.abs(r.contribution) / span) * 100;
        const negative = r.contribution < 0;
        return (
          <div key={r.instrument_id} className="contrib-row">
            <span className="cell-primary">{r.instrument_name}</span>
            <div className="contrib-track" aria-hidden="true">
              <div
                className="contrib-bar"
                style={{
                  left: `${negative ? zero - width : zero}%`,
                  width: `${width}%`,
                  background: negative ? "var(--neg)" : "var(--pos)",
                }}
              />
              <div className="contrib-zero" style={{ left: `${zero}%` }} />
            </div>
            <span className={`contrib-value ${toneOf(r.contribution)}`}>
              {signedPoints(r.contribution)}
            </span>
            <span className="contrib-detail">
              {percent(r.cost / totalCost, 0)} del capitale
              {r.cost > 0 && ` × ${signedPercent(r.pnl / r.cost)} di rendimento`} ·{" "}
              {signedMoney(r.pnl, currency)}
            </span>
          </div>
        );
      })}
    </div>
  );
}
