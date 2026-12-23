import { useMemo, useState } from "react";
import { usePortfolioHistory, useTransactions } from "../api/hooks";
import { HistoryChart } from "../components/HistoryChart";
import { ImportTransactions } from "../components/ImportTransactions";
import { RiskPanel } from "../components/RiskPanel";
import { maxDrawdown } from "../lib/risk";
import {
  buildMarkers,
  HORIZONS,
  movingAverage,
  sliceByHorizon,
  type BuyEvent,
  type Horizon,
  type TsPoint,
} from "../lib/timeseries";

// "portfolio" = aggregate; a number = a single instrument_id.
type Selection = "portfolio" | number;

const SMOOTHING_OPTIONS = [
  { label: "Nessuno", value: 1 },
  { label: "7 giorni", value: 7 },
  { label: "30 giorni", value: 30 },
  { label: "90 giorni", value: 90 },
];

export function HistoryView() {
  const { data, isLoading, error } = usePortfolioHistory();
  const { data: transactions } = useTransactions();

  const [selection, setSelection] = useState<Selection>("portfolio");
  const [horizon, setHorizon] = useState<Horizon>("MAX");
  const [smoothing, setSmoothing] = useState<number>(1);
  const [showBuys, setShowBuys] = useState<boolean>(true);

  const baseCurrency = data?.base_currency ?? "EUR";

  // Raw series for the current selection, before horizon slicing /
  // smoothing. Both views plot the € value actually held (qty * price),
  // not a per-unit price — so a single instrument's line starts at its
  // first purchase, same as the aggregate.
  const rawPoints: TsPoint[] = useMemo(() => {
    if (!data) return [];
    if (selection === "portfolio") {
      return data.portfolio.map((p) => ({ date: p.date, value: p.value }));
    }
    const series = data.series.find((s) => s.instrument_id === selection);
    if (!series) return [];
    return series.points
      .filter((p) => p.position_value != null)
      .map((p) => ({ date: p.date, value: p.position_value as number }));
  }, [data, selection]);

  const points = useMemo(
    () => movingAverage(sliceByHorizon(rawPoints, horizon), smoothing),
    [rawPoints, horizon, smoothing],
  );

  // Flow-neutral counterpart of rawPoints, for the risk figures: on the €
  // value, each contribution would pass for a gain. Never smoothed — that would shave the
  // very peaks and troughs being measured.
  const indexPoints: TsPoint[] = useMemo(() => {
    if (!data) return [];
    const source: { date: string; index?: number | null }[] =
      selection === "portfolio"
        ? data.portfolio
        : (data.series.find((s) => s.instrument_id === selection)?.points ?? []);
    const raw = source
      .filter((p) => p.index != null)
      .map((p) => ({ date: p.date, value: p.index as number }));
    return sliceByHorizon(raw, horizon);
  }, [data, selection, horizon]);

  const drawdown = useMemo(() => {
    const dd = maxDrawdown(indexPoints);
    return dd ? { from: dd.peakDate, to: dd.troughDate } : undefined;
  }, [indexPoints]);

  // Cumulative-invested overlay, for both the portfolio aggregate and a
  // single-instrument drill-down. Sliced to the horizon but never
  // smoothed — it's a capital step function, not a price to be averaged.
  const investedPoints: TsPoint[] | undefined = useMemo(() => {
    if (!data) return undefined;
    if (selection === "portfolio") {
      const raw = data.portfolio.map((p) => ({ date: p.date, value: p.invested }));
      return sliceByHorizon(raw, horizon);
    }
    const series = data.series.find((s) => s.instrument_id === selection);
    if (!series) return undefined;
    const raw = series.points
      .filter((p) => p.invested != null)
      .map((p) => ({ date: p.date, value: p.invested as number }));
    return sliceByHorizon(raw, horizon);
  }, [data, selection, horizon]);

  // Buy events relevant to the current selection: all buys for the
  // aggregate view, only this instrument's for a single-product view.
  const buys: BuyEvent[] = useMemo(() => {
    if (!transactions) return [];
    const relevant =
      selection === "portfolio"
        ? transactions
        : transactions.filter((t) => t.instrument_id === selection);
    return relevant
      .filter((t) => t.sign === "A")
      .map((t) => ({ date: t.trade_date, quantity: t.quantity, price: t.price }));
  }, [transactions, selection]);

  const markers = useMemo(
    () => (showBuys ? buildMarkers(points, buys) : []),
    [showBuys, points, buys],
  );

  const selectedName =
    selection === "portfolio"
      ? "Portafoglio"
      : data?.series.find((s) => s.instrument_id === selection)?.name ?? "";

  if (isLoading) {
    return <p className="placeholder">Caricamento storico… (può richiedere qualche secondo)</p>;
  }
  if (error || !data) {
    return <p className="error-banner">Errore nel caricamento dello storico.</p>;
  }

  return (
    <div>
      <section className="panel">
        <div className="panel-header">
          <div className="panel-title"><h2>Storico — {selectedName}</h2></div>
          <span className="placeholder">
            {points.length > 0
              ? `${new Date(points[0].date).toLocaleDateString("it-IT")} → ${new Date(
                  points[points.length - 1].date,
                ).toLocaleDateString("it-IT")}`
              : ""}
          </span>
        </div>

        <div className="controls-row">
          <div className="control-group">
            <span className="control-label">Orizzonte</span>
            <div className="segmented">
              {HORIZONS.map((h) => (
                <button
                  key={h}
                  type="button"
                  className={horizon === h ? "active" : ""}
                  onClick={() => setHorizon(h)}
                >
                  {h}
                </button>
              ))}
            </div>
          </div>

          <div className="control-group">
            <span className="control-label">Smoothing (media mobile)</span>
            <div className="segmented">
              {SMOOTHING_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  className={smoothing === o.value ? "active" : ""}
                  onClick={() => setSmoothing(o.value)}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          <div className="control-group">
            <span className="control-label">Acquisti</span>
            <div className="segmented">
              <button
                type="button"
                className={showBuys ? "active" : ""}
                onClick={() => setShowBuys(true)}
              >
                Mostra
              </button>
              <button
                type="button"
                className={!showBuys ? "active" : ""}
                onClick={() => setShowBuys(false)}
              >
                Nascondi
              </button>
            </div>
          </div>
        </div>

        <HistoryChart
          points={points}
          markers={markers}
          investedPoints={investedPoints}
          drawdown={drawdown}
          unit={
            selection === "portfolio"
              ? baseCurrency
              : data?.series.find((s) => s.instrument_id === selection)?.currency
          }
        />
        {showBuys && markers.length > 0 && (
          <p className="placeholder" style={{ marginTop: "var(--s2)" }}>
            {markers.length} acquisti nell’orizzonte selezionato.
          </p>
        )}
      </section>

      <RiskPanel points={indexPoints} />

      <section className="panel">
        <h2>Vista</h2>
        <ImportTransactions />
        <div className="chip-row">
          <button
            type="button"
            className={selection === "portfolio" ? "chip active" : "chip"}
            onClick={() => setSelection("portfolio")}
          >
            Portafoglio (aggregato)
          </button>
          {data.series.map((s) => (
            <button
              key={s.instrument_id}
              type="button"
              className={selection === s.instrument_id ? "chip active" : "chip"}
              onClick={() => setSelection(s.instrument_id)}
            >
              {s.name}
              {s.ticker ? ` (${s.ticker})` : ""}
            </button>
          ))}
        </div>

        {data.warnings.length > 0 && (
          <ul className="stack">
            {data.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        )}
        <p className="placeholder">
          Sia l'aggregato sia le viste per singolo prodotto mostrano il valore effettivamente
          detenuto (quote × prezzo), a partire dal primo acquisto.
        </p>
      </section>
    </div>
  );
}
