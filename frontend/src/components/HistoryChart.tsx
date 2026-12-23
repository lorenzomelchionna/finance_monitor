import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { axisProps, chart, gridProps, noAnimation } from "../lib/chartTheme";
import { compact, money, percent, quantity, shortDate, signedMoney, signedPercent, toneOf } from "../lib/format";
import { monthLabel, pickTicks } from "../lib/timeAxis";
import { movingAverage, type SnappedMarker, type TsPoint } from "../lib/timeseries";

export type HistoryMetric = "value" | "return";

interface Row {
  date: string;
  value: number;
  /** What the line shows: value or gain, averaged when asked to. */
  line?: number;
  invested?: number;
  gain?: number;
  up?: [number, number];
  down?: [number, number];
  buy?: number;
  marker?: SnappedMarker;
}

interface Props {
  points: TsPoint[];
  /** Cumulative-invested step line. */
  investedPoints: TsPoint[];
  metric?: HistoryMetric;
  /** Days of moving average on the drawn line. Figures stay exact. */
  smoothing?: number;
  markers?: SnappedMarker[];
  currency: string;
  color?: string;
  height: number;
  /** Peak-to-trough span of the worst fall. Dates must exist in `points`. */
  drawdown?: { from: string; to: string };
  /** Start the axis at zero and fill the paid-in part: the whole picture
   * rather than the detail of the moves. */
  whole?: boolean;
}

function ChartTooltip({
  active,
  payload,
  currency,
}: {
  active?: boolean;
  payload?: { payload?: Row }[];
  currency: string;
}) {
  const row = active ? payload?.[0]?.payload : null;
  if (!row) return null;
  const gainEur = row.invested != null ? row.value - row.invested : null;
  return (
    <div className="chart-tooltip">
      <strong>{shortDate(row.date)}</strong>
      <dl>
        <dt>Valore</dt>
        <dd>{money(row.value, currency)}</dd>
        {row.invested != null && (
          <>
            <dt>Versato</dt>
            <dd>{money(row.invested, currency)}</dd>
          </>
        )}
        {gainEur != null && (
          <>
            <dt>Guadagno</dt>
            <dd className={toneOf(gainEur)}>
              {signedMoney(gainEur, currency)}
              {row.gain != null && ` (${signedPercent(row.gain)})`}
            </dd>
          </>
        )}
        {row.marker && (
          <>
            <dt>Acquisto</dt>
            <dd>
              {quantity(row.marker.quantity)} a {money(row.marker.price, currency)}
            </dd>
          </>
        )}
      </dl>
    </div>
  );
}

/** Sits above the band and grows towards the middle of the chart, so a
 * narrow band near an edge doesn't push it out of view. */
function DrawdownLabel({
  viewBox,
  alignEnd,
}: {
  viewBox?: { x: number; y: number; width: number };
  alignEnd: boolean;
}) {
  if (!viewBox) return null;
  return (
    <text
      x={alignEnd ? viewBox.x + viewBox.width : viewBox.x}
      y={viewBox.y - 7}
      textAnchor={alignEnd ? "end" : "start"}
      fill={chart.muted}
      fontSize={12}
    >
      Calo massimo
    </text>
  );
}

export function HistoryChart({
  points,
  investedPoints,
  metric = "value",
  smoothing = 1,
  markers = [],
  currency,
  color = chart.accent,
  height,
  drawdown,
  whole = false,
}: Props) {
  if (points.length === 0) {
    return <p className="muted">Nessun dato nel periodo scelto. Prova un orizzonte più lungo.</p>;
  }

  const showsReturn = metric === "return";
  const label = showsReturn
    ? "Grafico del guadagno in percentuale sul versato"
    : "Grafico del valore e di quanto hai versato";
  const markerByDate = new Map(markers.map((m) => [m.date, m]));
  const investedByDate = new Map(investedPoints.map((p) => [p.date, p.value]));

  // Absent (not 0) before the first contribution, so no spike is drawn.
  const investedAt = (date: string) => investedByDate.get(date) || undefined;
  const plotted = showsReturn
    ? points.flatMap((p) => {
        const invested = investedAt(p.date);
        return invested ? [{ date: p.date, value: (p.value - invested) / invested }] : [];
      })
    : points;
  const lineByDate = new Map(movingAverage(plotted, smoothing).map((p) => [p.date, p.value]));

  const data: Row[] = points.map((p) => {
    const invested = investedAt(p.date);
    const line = lineByDate.get(p.date);
    const marker = markerByDate.get(p.date);
    const gain = invested != null ? (p.value - invested) / invested : undefined;
    return {
      date: p.date,
      value: p.value,
      invested,
      gain,
      line,
      up: invested != null ? [invested, Math.max(p.value, invested)] : undefined,
      down: invested != null ? [Math.min(p.value, invested), invested] : undefined,
      marker,
      buy: marker ? line : undefined,
    };
  });

  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 24, right: 8, bottom: 0, left: 0 }} accessibilityLayer aria-label={label}>
        <CartesianGrid {...gridProps} />
        {drawdown && (
          <ReferenceArea
            x1={drawdown.from}
            x2={drawdown.to}
            // Neutral: red here means "below what you paid", which a fall
            // from a peak isn't necessarily.
            fill={chart.muted}
            fillOpacity={0.13}
            stroke="none"
            label={<DrawdownLabel alignEnd={points.findIndex((p) => p.date >= drawdown.from) > points.length / 2} />}
          />
        )}
        <XAxis dataKey="date" ticks={pickTicks(points)} tickFormatter={monthLabel} minTickGap={16} {...axisProps} />
        <YAxis
          tickFormatter={(v) => (showsReturn ? percent(Number(v), 0) : compact(Number(v)))}
          width={44}
          domain={whole ? [0, "auto"] : ["auto", "auto"]}
          {...axisProps}
        />
        <Tooltip content={<ChartTooltip currency={currency} />} cursor={{ stroke: chart.muted, strokeWidth: 1 }} />

        {showsReturn ? (
          <>
            <ReferenceLine y={0} stroke={chart.muted} />
            <Line dataKey="line" stroke={color} strokeWidth={2} dot={false} connectNulls {...noAnimation} />
          </>
        ) : (
          <>
            {whole && (
              <Area dataKey="invested" type="stepAfter" stroke="none" fill={chart.paid} fillOpacity={0.35} {...noAnimation} />
            )}
            {/* An averaged line lags behind every purchase: a band drawn
                against it would show losses that never happened. */}
            {smoothing <= 1 && (
              <>
                <Area dataKey="up" stroke="none" fill={chart.pos} fillOpacity={0.28} activeDot={false} {...noAnimation} />
                <Area dataKey="down" stroke="none" fill={chart.neg} fillOpacity={0.28} activeDot={false} {...noAnimation} />
              </>
            )}
            <Line
              dataKey="invested"
              type="stepAfter"
              stroke={chart.paid}
              strokeWidth={2}
              dot={false}
              activeDot={false}
              {...noAnimation}
            />
            <Line dataKey="line" stroke={color} strokeWidth={2} dot={false} {...noAnimation} />
          </>
        )}
        <Scatter dataKey="buy" fill={chart.text} stroke={chart.surface} strokeWidth={2} {...noAnimation} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** Key for the value chart. Plain HTML so it wraps and scales with text. */
export function HistoryLegend({
  color,
  buys,
  metric,
  smoothing,
}: {
  color: string;
  buys: boolean;
  metric: HistoryMetric;
  smoothing: number;
}) {
  const average = smoothing > 1 ? `, media a ${smoothing} giorni` : "";
  return (
    <ul className="legend">
      {metric === "value" ? (
        <>
          <li><span className="line-key" style={{ background: color }} />Valore{average}</li>
          <li><span className="line-key" style={{ background: "var(--paid)" }} />Versato</li>
          {smoothing <= 1 && (
            <>
              <li><span className="area-key" style={{ background: "var(--pos)" }} />Guadagno</li>
              <li><span className="area-key" style={{ background: "var(--neg)" }} />Perdita</li>
            </>
          )}
        </>
      ) : (
        <li><span className="line-key" style={{ background: color }} />Guadagno in % sul versato{average}</li>
      )}
      {buys && <li><span className="dot" style={{ background: "var(--text)" }} />Acquisto</li>}
    </ul>
  );
}
