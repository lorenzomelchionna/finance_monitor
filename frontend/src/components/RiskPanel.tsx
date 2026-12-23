import { useMemo, useState } from "react";
import { amount, percent, shortDate, signedPercent, toneOf } from "../lib/format";
import { parseLocaleNumber } from "../lib/number";
import { drawdownSeries, riskStats } from "../lib/risk";
import type { TsPoint } from "../lib/timeseries";
import { DrawdownChart } from "./DrawdownChart";
import { InfoTip } from "./InfoTip";

/** Return, volatility, Sharpe and drawdown of the visible window.
 * `points` must be flow-neutral and unsmoothed. */
export function RiskPanel({ points }: { points: TsPoint[] }) {
  const [riskFree, setRiskFree] = useState("2");
  const riskFreeRate = parseLocaleNumber(riskFree) / 100;

  const stats = useMemo(() => riskStats(points, riskFreeRate), [points, riskFreeRate]);
  const underwater = useMemo(() => drawdownSeries(points), [points]);
  if (!stats) return null;

  const dd = stats.maxDrawdown;
  const tooShort = "Serve almeno un anno";

  return (
    <section className="panel">
      <div className="panel-header">
        <div className="panel-title"><h2>Rischio e rendimento</h2></div>
        <label className="control-group">
          <span className="control-label">Tasso privo di rischio (%)</span>
          <input
            className="input"
            style={{ width: 72 }}
            type="text"
            inputMode="decimal"
            value={riskFree}
            onChange={(e) => setRiskFree(e.target.value)}
          />
        </label>
      </div>

      <div className="metric-grid">
        <div className="metric">
          <span className="metric-label">
            Rendimento nel periodo <InfoTip text="Andamento del mercato sulle quote che avevi, al netto dei versamenti (time-weighted) e senza commissioni. Per questo è diverso dal P/L sul capitale investito." />
          </span>
          <span className={`metric-value ${toneOf(stats.periodReturn)}`}>
            {signedPercent(stats.periodReturn)}
          </span>
          <span className="placeholder">
            {stats.annualReturn != null ? `${signedPercent(stats.annualReturn)} annuo` : tooShort}
          </span>
        </div>
        <div className="metric">
          <span className="metric-label">
            Volatilità annua <InfoTip text="Quanto oscillano i rendimenti giornalieri, riportato su base annua. Un ETF azionario globale sta di solito fra 12% e 18%." />
          </span>
          <span className="metric-value">
            {stats.volatility != null ? percent(stats.volatility) : "—"}
          </span>
        </div>
        <div className="metric">
          <span className="metric-label">
            Sharpe <InfoTip text="Rendimento annuo oltre il tasso privo di rischio, diviso per la volatilità: quanto sei stato pagato per il rischio preso. Su uno o due anni dipende molto dalla fortuna." />
          </span>
          <span className="metric-value">
            {stats.sharpe != null && Number.isFinite(stats.sharpe) ? amount(stats.sharpe) : "—"}
          </span>
          {stats.sharpe == null && <span className="placeholder">{tooShort}</span>}
        </div>
        <div className="metric">
          <span className="metric-label">
            Drawdown massimo <InfoTip text="La peggiore discesa da un massimo nel periodo visibile, al netto dei versamenti. È la fascia rossa nel grafico dello storico." />
          </span>
          <span className={`metric-value ${dd ? "neg" : ""}`}>
            {dd ? signedPercent(-dd.depth) : percent(0)}
          </span>
          {dd && (
            <span className="placeholder">
              {shortDate(dd.peakDate)} → {shortDate(dd.troughDate)},{" "}
              {dd.recoveryDate ? `recuperato il ${shortDate(dd.recoveryDate)}` : "non ancora recuperato"}
            </span>
          )}
        </div>
        <div className="metric">
          <span className="metric-label">Distanza dal massimo oggi</span>
          <span className={`metric-value ${stats.currentDrawdown > 0 ? "neg" : ""}`}>
            {signedPercent(-stats.currentDrawdown)}
          </span>
        </div>
      </div>

      <div style={{ marginTop: "var(--s4)" }}>
        <DrawdownChart points={underwater} />
      </div>
    </section>
  );
}
