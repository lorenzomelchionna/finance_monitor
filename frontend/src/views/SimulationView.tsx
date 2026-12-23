import { useEffect, useMemo, useState } from "react";
import {
  usePortfolioHistory,
  usePortfolioSummary,
  useRunMontecarlo,
  type MonteCarloResponse,
} from "../api/hooks";
import { CalibrationNote } from "../components/CalibrationNote";
import { FanChart } from "../components/FanChart";
import { Loading, Metric, Notice, NumberField, PageHeader, Panel, Segmented } from "../components/ui";
import { extractErrorMessage } from "../lib/apiError";
import { amount, money, percent } from "../lib/format";
import { parseLocaleNumber, parseMoney } from "../lib/number";
import { useCompact } from "../lib/useMediaQuery";

const DELAY_MS = 450;

const euro = (v: number) => money(v, "EUR", 0);

export function SimulationView() {
  const { data: summary, isError: summaryFailed } = usePortfolioSummary();
  const { data: history, isLoading: historyLoading } = usePortfolioHistory();
  const { mutate, isPending } = useRunMontecarlo();
  const compact = useCompact();

  // null = untouched: follows the current portfolio value.
  const [seedText, setSeedText] = useState<string | null>(null);
  const [monthly, setMonthly] = useState("200");
  const [years, setYears] = useState("20");
  const [expectedReturn, setExpectedReturn] = useState("7");
  const [volatility, setVolatility] = useState("15");
  const [inflation, setInflation] = useState("2");
  const [fatTails, setFatTails] = useState(true);
  // Real by default: over 20 years nominal figures flatter the plan.
  const [showReal, setShowReal] = useState(true);

  const [result, setResult] = useState<MonteCarloResponse | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const seed = seedText ?? (summary ? amount(summary.total_value_base) : summaryFailed ? "0" : null);

  // Checked field by field, so the message can name the wrong one.
  const { body, invalid } = useMemo(() => {
    const number = (text: string) => (text.trim() ? parseLocaleNumber(text) : NaN);
    const fields = {
      "Capitale iniziale": parseMoney(seed ?? ""),
      "Versamento mensile": parseMoney(monthly),
      Durata: number(years),
      Rendimento: number(expectedReturn),
      Volatilità: number(volatility),
      Inflazione: number(inflation),
    };
    const ok: Record<keyof typeof fields, (v: number) => boolean> = {
      "Capitale iniziale": (v) => v >= 0,
      "Versamento mensile": (v) => v >= 0,
      Durata: (v) => Number.isInteger(v) && v >= 1 && v <= 60,
      Rendimento: Number.isFinite,
      Volatilità: (v) => v >= 0,
      Inflazione: (v) => v >= -10 && v <= 100,
    };
    const names = Object.keys(fields) as (keyof typeof fields)[];
    // Still waiting for the portfolio value: not an error, just not yet.
    const invalid = names.filter(
      (n) => !(n === "Capitale iniziale" && seed === null) && !(Number.isFinite(fields[n]) && ok[n](fields[n])),
    );
    if (seed === null || invalid.length > 0) return { body: null, invalid };
    return {
      invalid,
      body: {
        seed_capital: fields["Capitale iniziale"],
        monthly_contribution: fields["Versamento mensile"],
        years: fields.Durata,
        expected_annual_return: fields.Rendimento / 100,
        annual_volatility: fields.Volatilità / 100,
        annual_inflation: fields.Inflazione / 100,
        n_paths: 10000,
        distribution: fatTails ? ("student_t" as const) : ("normal" as const),
        // ~5 df matches monthly equity returns empirically.
        degrees_of_freedom: 5,
        // Same draws every time, so a figure only moves when an input does.
        random_seed: 1,
      },
    };
  }, [seed, monthly, years, expectedReturn, volatility, inflation, fatTails]);

  // Runs by itself shortly after the last change. The previous result
  // stays on screen meanwhile, which makes comparing two plans easy.
  useEffect(() => {
    if (body === null) return;
    const timer = setTimeout(() => {
      mutate(body, {
        onSuccess: (r) => {
          setResult(r);
          setServerError(null);
        },
        onError: (err) => setServerError(extractErrorMessage(err)),
      });
    }, DELAY_MS);
    return () => clearTimeout(timer);
  }, [body, mutate]);

  // Everything shown below comes from here, so the real/nominal switch is
  // instant and no figure can be left in the other unit.
  const view = useMemo(() => {
    if (!result) return null;
    const deflate = (v: number, month: number) => (showReal ? v / result.price_index[month] : v);
    const last = result.price_index.length - 1;
    return {
      p5: result.p5.map(deflate),
      p25: result.p25.map(deflate),
      p50: result.p50.map(deflate),
      p75: result.p75.map(deflate),
      p95: result.p95.map(deflate),
      median: deflate(result.final_median, last),
      low: deflate(result.final_p5, last),
      high: deflate(result.final_p95, last),
      mean: deflate(result.final_mean, last),
      contributed: showReal ? result.total_contributed_real : result.total_contributed,
      probBelow: showReal ? result.prob_below_contributed_real : result.prob_below_contributed,
      years: last / 12,
      priceLevel: result.price_index[last],
    };
  }, [result, showReal]);

  const problem =
    invalid.length > 0
      ? `Da correggere: ${invalid.map((n) => (n === "Durata" ? "Durata (anni interi, da 1 a 60)" : n)).join(", ")}.`
      : serverError;

  return (
    <>
      <PageHeader title="Simulazione" lead="10.000 futuri possibili del tuo PAC. Un ventaglio di esiti, non una previsione." />

      <div className="simulation">
        <Panel title="Il piano" className="plan">
          <div className="form-grid">
            <NumberField label="Capitale iniziale"
              invalid={invalid.includes("Capitale iniziale")} suffix="€" value={seed ?? ""} onChange={setSeedText} />
            <NumberField label="Versamento mensile"
              invalid={invalid.includes("Versamento mensile")} suffix="€" value={monthly} onChange={setMonthly} />
            <NumberField label="Durata"
              invalid={invalid.includes("Durata")} suffix="anni" value={years} onChange={setYears} />
          </div>
          {/* Closed on phones, so the result sits right under the plan. */}
          <details className="assumptions" open={!compact}>
            <summary>
              Ipotesi sul mercato
              {body && (
                <span className="muted">
                  {percent(body.expected_annual_return)} l'anno, inflazione {percent(body.annual_inflation)}
                </span>
              )}
            </summary>
          <div className="form-grid">
            <NumberField
              label="Rendimento"
              invalid={invalid.includes("Rendimento")}
              tip="Media annua nominale, cioè senza togliere l'inflazione: a quella pensa il campo accanto."
              suffix="%"
              value={expectedReturn}
              onChange={setExpectedReturn}
            />
            <NumberField
              label="Volatilità"
              invalid={invalid.includes("Volatilità")}
              tip="Quanto oscilla il mercato. Un ETF azionario globale sta di solito fra 12% e 18%."
              suffix="%"
              value={volatility}
              onChange={setVolatility}
            />
            <NumberField
              label="Inflazione"
              invalid={invalid.includes("Inflazione")}
              tip="Costante per tutta la durata. 2% è l'obiettivo della BCE."
              suffix="%"
              value={inflation}
              onChange={setInflation}
            />
          </div>
          {historyLoading && <p className="muted">Calcolo le cifre del tuo storico…</p>}
          {history?.calibration && (
            <CalibrationNote
              calibration={history.calibration}
              onApply={({ volatility: v, expectedReturn: r }) => {
                setVolatility(amount(v * 100, 1));
                if (r !== undefined) setExpectedReturn(amount(r * 100, 1));
              }}
            />
          )}
          </details>
          <details className="more">
            <summary>Modello statistico</summary>
            <Segmented
              label="Distribuzione degli shock"
              value={fatTails ? "t" : "normal"}
              onChange={(v) => setFatTails(v === "t")}
              options={[
                { value: "t", label: "Code grasse" },
                { value: "normal", label: "Normale" },
              ]}
            />
            <p>
              Le code grasse (t di Student) rendono più probabili i crolli, come succede davvero. Gli
              shock mensili sono indipendenti: il modello non riproduce i periodi in cui i cali si
              susseguono.
            </p>
          </details>
        </Panel>

        <div className={`results ${isPending || problem ? "stale" : ""}`} aria-busy={isPending}>
          {problem && <Notice tone="error">{problem}</Notice>}
          {!view && !problem && <Loading label="Simulo 10.000 scenari" height={480} />}
          {result && view && (
            <>
              <Panel
                title={`Fra ${view.years.toLocaleString("it-IT")} anni`}
                aside={
                  <Segmented
                    label="Unità"
                    value={showReal ? "real" : "nominal"}
                    onChange={(v) => setShowReal(v === "real")}
                    options={[
                      { value: "real", label: "Euro di oggi" },
                      { value: "nominal", label: "Nominali" },
                    ]}
                  />
                }
              >
                <p className="muted">In metà degli scenari hai più di</p>
                <p className="hero-value">{euro(view.median)}</p>
                <p>
                  Avrai versato {euro(view.contributed)}. In 9 scenari su 10 finisci fra {euro(view.low)} e{" "}
                  {euro(view.high)}.
                </p>
                <FanChart
                  months={result.months}
                  p5={view.p5}
                  p25={view.p25}
                  p50={view.p50}
                  p75={view.p75}
                  p95={view.p95}
                  height={compact ? 260 : 360}
                />
                <ul className="legend">
                  <li><span className="line-key" style={{ background: "var(--accent)" }} />Mediana</li>
                  <li><span className="area-key strong" style={{ background: "var(--accent)" }} />Metà degli scenari</li>
                  <li><span className="area-key" style={{ background: "var(--accent)" }} />9 scenari su 10</li>
                </ul>
                <p className="muted footnote">
                  {showReal
                    ? `Cifre in potere d'acquisto di oggi: quello che ora costa 100 € ne costerà ${euro(100 * view.priceLevel)}. Anche i versamenti sono riportati a oggi, perché l'importo mensile resta fisso e col tempo vale meno.`
                    : "Gli euro che vedrai sul conto, senza contare quanto saranno aumentati i prezzi."}
                </p>
              </Panel>

              <Panel title="Quanto può andare male">
                <dl className="metrics">
                  <Metric
                    label="Calo tipico"
                    tip="Massima discesa da un picco, nello scenario mediano. È il calo che con ogni probabilità dovrai sopportare almeno una volta."
                    value={`−${percent(result.median_max_drawdown)}`}
                    tone="neg"
                  />
                  <Metric
                    label="Calo pesante"
                    tip="Massima discesa da un picco nel 5% di scenari peggiori. Serve per capire se reggeresti il piano."
                    value={`−${percent(result.worst_max_drawdown)}`}
                    tone="neg"
                  />
                  <Metric
                    label="Rischio di finire sotto il versato"
                    tip="Quota di scenari che finiscono sotto il totale versato. In euro di oggi vuol dire aver perso potere d'acquisto; in valori nominali, che avresti fatto meglio a tenere i soldi fermi."
                    value={percent(view.probBelow)}
                  />
                  <Metric
                    label="Media degli scenari"
                    tip="Più alta della mediana perché pochi scenari molto fortunati la tirano su. La mediana descrive meglio cosa aspettarsi."
                    value={euro(view.mean)}
                  />
                </dl>
              </Panel>
            </>
          )}
        </div>
      </div>
    </>
  );
}
