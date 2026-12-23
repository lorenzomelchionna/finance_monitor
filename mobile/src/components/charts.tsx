import { monthLabel, pickTicks } from '@shared/timeAxis';
import { movingAverage, type SnappedMarker, type TsPoint } from '@shared/timeseries';
import { useCallback, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { Plot, type Frame } from './plot';
import { T } from './text';
import { axisPercent, compact, money, quantity, shortDate, signedMoney, signedPercent, toneOf, type Tone } from '@/lib/format';
import { bandPath, linePath, splitAtCrossings } from '@/lib/plot';
import { FONT, useTheme } from '@/theme';

function dateTicks(points: TsPoint[]) {
  const index = new Map(points.map((p, i) => [p.date, i]));
  const ticks = pickTicks(points, 5).map((date) => ({ index: index.get(date) ?? 0, label: monthLabel(date) }));
  // The first one is wherever the period starts, maybe days before the next.
  if (ticks.length > 1 && ticks[1].index - ticks[0].index < points.length * 0.18) ticks.shift();
  return ticks;
}

function Reading({ title, rows }: { title: string; rows: { label: string; value: string; tone?: Tone }[] }) {
  return (
    <>
      <T v="small" style={{ fontWeight: '600' }}>
        {title}
      </T>
      {rows.map((r) => (
        <View key={r.label} style={styles.reading}>
          <T v="small" color="muted">
            {r.label}
          </T>
          <T v="small" tone={r.tone} style={{ fontWeight: '600' }}>
            {r.value}
          </T>
        </View>
      ))}
    </>
  );
}

export type HistoryMetric = 'value' | 'return';

interface HistoryProps {
  points: TsPoint[];
  invested: TsPoint[];
  metric?: HistoryMetric;
  /** Days of moving average on the drawn line. Figures stay exact. */
  smoothing?: number;
  markers?: SnappedMarker[];
  drawdown?: { from: string; to: string };
  currency: string;
  color: string;
  height: number;
  /** From zero, with the paid-in part filled: the whole picture rather
   *  than the detail of the moves. */
  whole?: boolean;
}

const NO_MARKERS: SnappedMarker[] = [];

export function HistoryChart({
  points,
  invested,
  metric = 'value',
  smoothing = 1,
  markers = NO_MARKERS,
  drawdown,
  currency,
  color,
  height,
  whole = false,
}: HistoryProps) {
  const { colors } = useTheme();
  const showsReturn = metric === 'return';

  const { rows, min, max } = useMemo(() => {
    const paidOn = new Map(invested.map((p) => [p.date, p.value]));
    const plain = points.map((p, index) => {
      // Absent (not 0) before the first contribution, so no spike is drawn.
      const paid = paidOn.get(p.date) || undefined;
      return { index, date: p.date, value: p.value, paid, gain: paid ? (p.value - paid) / paid : undefined };
    });
    const plotted = showsReturn
      ? plain.flatMap((r) => (r.gain !== undefined ? [{ date: r.date, value: r.gain }] : []))
      : points;
    const lineOn = new Map(movingAverage(plotted, smoothing).map((p) => [p.date, p.value]));
    const rows = plain.map((r) => ({ ...r, line: lineOn.get(r.date) }));
    let min = whole || showsReturn ? 0 : Infinity;
    let max = showsReturn ? 0 : -Infinity;
    for (const r of rows) {
      for (const v of showsReturn ? [r.line] : [r.line, r.paid]) {
        if (v === undefined) continue;
        min = Math.min(min, v);
        max = Math.max(max, v);
      }
    }
    return { rows, min, max };
  }, [invested, points, showsReturn, smoothing, whole]);

  const ticks = useMemo(() => dateTicks(points), [points]);

  const draw = useCallback(
    (f: Frame) => {
      const line = rows.flatMap((r) => (r.line !== undefined ? [{ x: f.x(r.index), y: f.y(r.line) }] : []));
      const paidRows = rows.flatMap((r) => (r.paid !== undefined ? [{ index: r.index, paid: r.paid, value: r.value }] : []));
      const paid = paidRows.flatMap((r, i) => {
        const point = { x: f.x(r.index), y: f.y(r.paid) };
        // A step: what you have paid in changes all at once.
        return i > 0 ? [{ x: point.x, y: f.y(paidRows[i - 1].paid) }, point] : [point];
      });
      const split = splitAtCrossings(paidRows.map((r) => ({ x: f.x(r.index), value: r.value, base: r.paid })));
      const base = split.map((r) => ({ x: r.x, y: f.y(r.base) }));
      const markerAt = new Map(rows.map((r) => [r.date, r]));
      const from = drawdown && markerAt.get(drawdown.from);
      const to = drawdown && markerAt.get(drawdown.to);
      const fallLate = from ? from.index > rows.length / 2 : false;
      return (
        <G>
          {from && to && (
            <>
              <Rect x={f.x(from.index)} y={f.top} width={Math.max(2, f.x(to.index) - f.x(from.index))} height={f.bottom - f.top} fill={colors.muted} fillOpacity={0.14} />
              <SvgText x={f.x(fallLate ? to.index : from.index)} y={f.top - 8} fontSize={12} fontFamily={FONT} fill={colors.muted} textAnchor={fallLate ? 'end' : 'start'}>
                Calo massimo
              </SvgText>
            </>
          )}
          {showsReturn ? (
            <Line x1={f.left} x2={f.right} y1={f.y(0)} y2={f.y(0)} stroke={colors.muted} strokeWidth={1} />
          ) : (
            <>
              {whole && paid.length > 0 && (
                <Path d={bandPath(paid, paid.map((p) => ({ x: p.x, y: f.bottom })))} fill={colors.paid} fillOpacity={0.32} />
              )}
              {/* An averaged line lags behind every purchase: a band drawn
                  against it would show losses that never happened. */}
              {smoothing <= 1 && (
                <>
                  <Path d={bandPath(split.map((r) => ({ x: r.x, y: f.y(Math.max(r.value, r.base)) })), base)} fill={colors.pos} fillOpacity={0.3} />
                  <Path d={bandPath(split.map((r) => ({ x: r.x, y: f.y(Math.min(r.value, r.base)) })), base)} fill={colors.neg} fillOpacity={0.3} />
                </>
              )}
              <Path d={linePath(paid)} stroke={colors.paid} strokeWidth={2} fill="none" />
            </>
          )}
          <Path d={linePath(line)} stroke={color} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" fill="none" />
          {markers.map((m) => {
            const r = markerAt.get(m.date);
            return r?.line === undefined ? null : (
              <Circle key={m.date} cx={f.x(r.index)} cy={f.y(r.line)} r={4.5} fill={colors.text} stroke={colors.surface} strokeWidth={2} />
            );
          })}
        </G>
      );
    },
    [color, colors, drawdown, markers, rows, showsReturn, smoothing, whole],
  );

  if (points.length === 1) {
    return <T color="muted">C&apos;è un solo giorno di prezzi: il grafico parte dal secondo.</T>;
  }
  if (points.length === 0) {
    return <T color="muted">Nessun dato nel periodo scelto. Prova un orizzonte più lungo.</T>;
  }
  const last = rows[rows.length - 1];
  return (
    <Plot
      count={rows.length}
      min={min}
      max={max}
      height={height}
      formatY={showsReturn ? axisPercent : compact}
      xTicks={ticks}
      summary={`Grafico dal ${shortDate(points[0].date)} al ${shortDate(last.date)}. Alla fine vale ${money(last.value, currency)}${
        last.gain !== undefined ? `, ${signedPercent(last.gain)} sul versato` : ''
      }.`}
      draw={draw}
      reading={(i) => {
        const r = rows[i];
        const buy = markers.find((m) => m.date === r.date);
        return (
          <Reading
            title={shortDate(r.date)}
            rows={[
              { label: 'Valore', value: money(r.value, currency) },
              ...(r.paid !== undefined
                ? [
                    { label: 'Versato', value: money(r.paid, currency) },
                    { label: 'Guadagno', value: signedMoney(r.value - r.paid, currency), tone: toneOf(r.value - r.paid) },
                    { label: 'In percentuale', value: signedPercent(r.gain ?? 0), tone: toneOf(r.gain) },
                  ]
                : []),
              ...(buy ? [{ label: 'Acquisto', value: `${quantity(buy.quantity)} a ${money(buy.price, currency)}` }] : []),
            ]}
          />
        );
      }}
    />
  );
}

/** Distance from the running peak at each date. */
export function DrawdownChart({ points }: { points: TsPoint[] }) {
  const { colors } = useTheme();
  const ticks = useMemo(() => dateTicks(points), [points]);
  const lowest = useMemo(() => Math.min(0, ...points.map((p) => p.value)), [points]);
  const draw = useCallback(
    (f: Frame) => {
      const line = points.map((p, i) => ({ x: f.x(i), y: f.y(p.value) }));
      return (
        <G>
          <Path d={bandPath(line, line.map((p) => ({ x: p.x, y: f.y(0) })))} fill={colors.neg} fillOpacity={0.2} />
          <Path d={linePath(line)} stroke={colors.neg} strokeWidth={1.75} strokeLinejoin="round" fill="none" />
        </G>
      );
    },
    [colors, points],
  );
  return (
    <Plot
      count={points.length}
      min={Math.min(-0.01, lowest)}
      max={0}
      height={180}
      formatY={axisPercent}
      xTicks={ticks}
      summary={`Grafico della distanza dal massimo. Il punto più basso è ${signedPercent(lowest)}.`}
      draw={draw}
      reading={(i) => (
        <Reading
          title={shortDate(points[i].date)}
          rows={[{ label: 'Dal massimo', value: signedPercent(points[i].value), tone: toneOf(points[i].value) }]}
        />
      )}
    />
  );
}

function horizon(month: number): string {
  if (month === 0) return 'Oggi';
  const years = Math.floor(month / 12);
  const months = month % 12;
  const parts = [
    years > 0 && (years === 1 ? '1 anno' : `${years} anni`),
    months > 0 && (months === 1 ? '1 mese' : `${months} mesi`),
  ];
  return `Fra ${parts.filter(Boolean).join(' e ')}`;
}

export interface Fan {
  p5: number[];
  p25: number[];
  p50: number[];
  p75: number[];
  p95: number[];
}

export function FanChart({ fan, height }: { fan: Fan; height: number }) {
  const { colors } = useTheme();
  const count = fan.p50.length;
  const { min, max, ticks } = useMemo(() => {
    const years = (count - 1) / 12;
    const step = Math.max(1, Math.ceil(years / 4.2));
    const ticks = [];
    for (let y = 0; y <= years; y += step) ticks.push({ index: y * 12, label: y === 0 ? 'Oggi' : `${y} anni` });
    return { min: Math.min(...fan.p5), max: Math.max(...fan.p95), ticks };
  }, [count, fan]);
  const draw = useCallback(
    (f: Frame) => {
      const line = (values: number[]) => values.map((v, i) => ({ x: f.x(i), y: f.y(v) }));
      return (
        <G>
          <Path d={bandPath(line(fan.p95), line(fan.p5))} fill={colors.accent} fillOpacity={0.13} />
          <Path d={bandPath(line(fan.p75), line(fan.p25))} fill={colors.accent} fillOpacity={0.2} />
          <Path d={linePath(line(fan.p50))} stroke={colors.accent} strokeWidth={2.25} fill="none" />
        </G>
      );
    },
    [colors, fan],
  );
  const euro = (v: number) => money(v, 'EUR', 0);
  return (
    <Plot
      count={count}
      min={Math.min(0, min)}
      max={max}
      height={height}
      formatY={compact}
      xTicks={ticks}
      summary="Ventaglio degli scenari simulati nel tempo"
      draw={draw}
      reading={(i) => (
        <Reading
          title={horizon(i)}
          rows={[
            { label: 'Molto bene', value: euro(fan.p95[i]) },
            { label: 'Bene', value: euro(fan.p75[i]) },
            { label: 'Mediana', value: euro(fan.p50[i]) },
            { label: 'Male', value: euro(fan.p25[i]) },
            { label: 'Molto male', value: euro(fan.p5[i]) },
          ]}
        />
      )}
    />
  );
}

export function Legend({ items }: { items: { label: string; color: string; kind?: 'line' | 'area' | 'dot'; opacity?: number }[] }) {
  return (
    <View style={styles.legend}>
      {items.map(({ label, color, kind = 'line', opacity = 1 }) => (
        <View key={label} style={styles.legendItem}>
          <View style={[styles[kind], { backgroundColor: color, opacity }]} />
          <T v="small" color="muted">
            {label}
          </T>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  reading: { flexDirection: 'row', justifyContent: 'space-between', gap: 14 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  line: { width: 14, height: 3, borderRadius: 2 },
  area: { width: 13, height: 13, borderRadius: 4 },
  dot: { width: 9, height: 9, borderRadius: 5 },
});
