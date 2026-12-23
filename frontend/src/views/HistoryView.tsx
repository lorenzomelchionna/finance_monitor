import { useMemo, useState } from "react";
import { usePortfolioHistory, useTransactions } from "../api/hooks";
import { HistoryChart, HistoryLegend, type HistoryMetric } from "../components/HistoryChart";
import { useOpenImport } from "../components/ImportContext";
import { RiskPanel } from "../components/RiskPanel";
import { EmptyState, InstrumentPicker, Loading, Notice, PageHeader, Panel, Segmented, Switch } from "../components/ui";
import { money, shortDate, signedMoney, signedPercent, toneOf } from "../lib/format";
import { maxDrawdown } from "../lib/risk";
import { href, replaceEtf } from "../lib/router";
import {
  buildMarkers,
  HORIZONS,
  sliceByHorizon,
  type BuyEvent,
  type Horizon,
  type TsPoint,
} from "../lib/timeseries";
import { lineColor, useInstrumentColor } from "../lib/useInstrumentColor";
import { useCompact } from "../lib/useMediaQuery";

// "portfolio" = aggregate; a number = a single instrument_id.
type Selection = "portfolio" | number;

const SMOOTHING_OPTIONS = [
  { label: "No", value: 1 },
  { label: "7 giorni", value: 7 },
  { label: "30 giorni", value: 30 },
  { label: "90 giorni", value: 90 },
];

export function HistoryView({ etf }: { etf: number | null }) {
  const { data, isLoading, error } = usePortfolioHistory();
  const { data: transactions } = useTransactions();

  const colorOf = useInstrumentColor();
  const compact = useCompact();
  const openImport = useOpenImport();

  // The instrument lives in the URL, so other pages can link to it. One
  // that isn't in the data (sold, excluded) falls back to the portfolio.
  const selection: Selection =
    etf !== null && data?.series.some((s) => s.instrument_id === etf) ? etf : "portfolio";
  const [metric, setMetric] = useState<HistoryMetric>("value");
  const [horizon, setHorizon] = useState<Horizon>("MAX");
  const [smoothing, setSmoothing] = useState<number>(1);
  const [showBuys, setShowBuys] = useState<boolean>(true);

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

  // Never smoothed: every figure on the page comes from here. The moving
  // average is only a different way to draw the line, inside the chart.
  const points = useMemo(() => sliceByHorizon(rawPoints, horizon), [rawPoints, horizon]);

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
  const investedPoints: TsPoint[] = useMemo(() => {
    if (!data) return [];
    if (selection === "portfolio") {
      const raw = data.portfolio.map((p) => ({ date: p.date, value: p.invested }));
      return sliceByHorizon(raw, horizon);
    }
    const series = data.series.find((s) => s.instrument_id === selection);
    if (!series) return [];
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

  const color = selection === "portfolio" ? "var(--accent)" : lineColor(colorOf(selection));
  const pick = (id: number | null) => replaceEtf("storico", id);

  if (isLoading) {
    return (
      <>
        <PageHeader title="Storico" />
        <Loading label="Scarico i prezzi storici, può servire qualche secondo" height={480} />
      </>
    );
  }
  if (error || !data) {
    return (
      <>
        <PageHeader title="Storico" />
        <Notice tone="error">Lo storico non si è caricato. Ricarica la pagina per riprovare.</Notice>
      </>
    );
  }
  if (data.series.length === 0) {
    return (
      <>
        <PageHeader title="Storico" />
        {data.warnings.length > 0 ? (
          <EmptyState title="Storico non disponibile">
            {data.warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
            <a className="btn" href={href("strumenti")}>
              Controlla i ticker
            </a>
          </EmptyState>
        ) : (
          <EmptyState title="Ancora nessuno storico">
            <p>Serve almeno un acquisto importato, con il ticker impostato in Strumenti.</p>
            <button type="button" className="btn btn-primary" onClick={openImport}>
              Importa movimenti
            </button>
          </EmptyState>
        )}
      </>
    );
  }

  const last = points.at(-1);
  const lastInvested = investedPoints.at(-1)?.value ?? 0;
  const gain = last ? last.value - lastInvested : 0;
  const currency =
    selection === "portfolio"
      ? data.base_currency
      : (data.series.find((s) => s.instrument_id === selection)?.currency ?? data.base_currency);

  return (
    <>
      <PageHeader title="Storico" />
      <InstrumentPicker
        allLabel="Portafoglio"
        items={data.series.map((s) => ({ id: s.instrument_id, name: s.name, color: colorOf(s.instrument_id) }))}
        value={selection === "portfolio" ? null : selection}
        onChange={pick}
      />

      {data.warnings.length > 0 && (
        <Notice>
          {data.warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
        </Notice>
      )}

      <Panel
        title="Andamento"
        aside={
          <Segmented
            label="Cosa mostrare"
            value={metric}
            onChange={setMetric}
            options={[
              { value: "value", label: "Euro" },
              { value: "return", label: "Percentuale" },
            ]}
          />
        }
      >
        {last && (
          <p className="chart-reading">
            <strong>{money(last.value, currency)}</strong>
            {lastInvested > 0 && (
              <span className={toneOf(gain)}>
                {signedMoney(gain, currency)} ({signedPercent(gain / lastInvested)})
              </span>
            )}
            <span className="muted">al {shortDate(last.date)}</span>
          </p>
        )}
        <HistoryChart
          points={points}
          markers={markers}
          investedPoints={investedPoints}
          drawdown={drawdown}
          metric={metric}
          smoothing={smoothing}
          currency={currency}
          color={color}
          height={compact ? 280 : 400}
        />
        <HistoryLegend color={color} buys={markers.length > 0} metric={metric} smoothing={smoothing} />
        <div className="chart-controls">
          <Segmented
            label="Periodo"
            value={horizon}
            onChange={setHorizon}
            options={HORIZONS.map((h) => ({ value: h, label: h === "MAX" ? "Tutto" : h }))}
          />
          <div className="row">
            <Switch checked={showBuys} onChange={setShowBuys} label="Acquisti" />
            <label className="select">
              <span>Media mobile</span>
              <select value={smoothing} onChange={(e) => setSmoothing(Number(e.target.value))}>
                {SMOOTHING_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </Panel>

      <RiskPanel points={indexPoints} />
    </>
  );
}
