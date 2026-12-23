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
    <ul className="bar-list">
      {rows.map((r) => {
        const width = (Math.abs(r.contribution) / span) * 100;
        const negative = r.contribution < 0;
        return (
          <li key={r.instrument_id}>
            <span className="bar-name">{r.instrument_name}</span>
            <span className={`bar-value ${toneOf(r.contribution)}`}>{signedPoints(r.contribution)}</span>
            <div className="bar-track bare" aria-hidden="true">
              <span
                className="bar-fill"
                style={{
                  left: `${negative ? zero - width : zero}%`,
                  width: `${width}%`,
                  background: negative ? "var(--neg)" : "var(--pos)",
                }}
              />
              <span className="bar-zero" style={{ left: `${zero}%` }} />
            </div>
            <p className="bar-note">
              {percent(r.cost / totalCost, 0)} del capitale
              {r.cost > 0 && `, che ha reso ${signedPercent(r.pnl / r.cost)}`} ({signedMoney(r.pnl, currency)})
            </p>
          </li>
        );
      })}
    </ul>
  );
}
