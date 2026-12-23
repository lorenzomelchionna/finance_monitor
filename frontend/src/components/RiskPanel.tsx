import { useMemo, useState } from "react";
import { amount, percent, shortDate, signedPercent, toneOf } from "../lib/format";
import { parseLocaleNumber } from "../lib/number";
import { drawdownSeries, riskStats } from "../lib/risk";
import type { TsPoint } from "../lib/timeseries";
import { DrawdownChart } from "./DrawdownChart";
import { Metric, NumberField, Panel } from "./ui";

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
    <Panel title="Rischio e rendimento" tip="Tutto calcolato sul periodo scelto nel grafico qui sopra, al netto dei versamenti.">
      <dl className="metrics">
        <Metric
          label="Rendimento"
          tip="Andamento del mercato sulle quote che avevi, al netto dei versamenti (time-weighted) e senza commissioni. Per questo è diverso dal guadagno sul versato."
          value={signedPercent(stats.periodReturn)}
          tone={toneOf(stats.periodReturn)}
          note={stats.annualReturn != null ? `${signedPercent(stats.annualReturn)} annuo` : "Meno di un anno: nessun tasso annuo"}
        />
        <Metric
          label="Volatilità annua"
          tip="Quanto oscillano i rendimenti giornalieri, riportato su base annua. Un ETF azionario globale sta di solito fra 12% e 18%."
          value={stats.volatility != null ? percent(stats.volatility) : "–"}
        />
        <Metric
          label="Sharpe"
          tip="Rendimento annuo oltre il tasso privo di rischio, diviso per la volatilità: quanto sei stato pagato per il rischio preso. Su uno o due anni dipende molto dalla fortuna."
          value={stats.sharpe != null && Number.isFinite(stats.sharpe) ? amount(stats.sharpe) : "–"}
          note={stats.sharpe == null ? tooShort : undefined}
        />
        <Metric
          label="Calo massimo"
          tip="La peggiore discesa da un massimo (drawdown) nel periodo visibile. È la fascia grigia nel grafico qui sopra."
          value={dd ? signedPercent(-dd.depth) : percent(0)}
          tone={dd ? "neg" : ""}
          note={
            dd &&
            `Dal ${shortDate(dd.peakDate)} al ${shortDate(dd.troughDate)}, ${
              dd.recoveryDate ? `recuperato il ${shortDate(dd.recoveryDate)}` : "non ancora recuperato"
            }`
          }
        />
      </dl>

      <h3 className="sub-title">
        Distanza dal massimo{" "}
        <span className="muted">
          {stats.currentDrawdown > 0 ? `oggi ${signedPercent(-stats.currentDrawdown)}` : "oggi al massimo"}
        </span>
      </h3>
      <DrawdownChart points={underwater} />

      <div className="narrow-field">
        <NumberField
          label="Tasso privo di rischio"
          tip="Quanto rende un investimento senza rischio, come un BOT o un conto deposito. Serve solo per lo Sharpe."
          suffix="%"
          value={riskFree}
          onChange={setRiskFree}
        />
      </div>
    </Panel>
  );
}
