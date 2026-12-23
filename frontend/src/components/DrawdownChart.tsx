import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { axisProps, chart, gridProps, noAnimation } from "../lib/chartTheme";
import { percent, shortDate, signedPercent } from "../lib/format";
import { monthLabel, pickTicks } from "../lib/timeAxis";
import type { TsPoint } from "../lib/timeseries";

/** "Underwater" chart: distance from the running peak at each date. */
export function DrawdownChart({ points }: { points: TsPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={160}>
      <AreaChart aria-label="Grafico della distanza dal massimo" data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="date" ticks={pickTicks(points)} tickFormatter={monthLabel} minTickGap={16} {...axisProps} />
        <YAxis
          tickFormatter={(v) => percent(Number(v), 0)}
          width={44}
          domain={["auto", 0]}
          {...axisProps}
        />
        <Tooltip
          cursor={{ stroke: chart.muted, strokeWidth: 1 }}
          content={({ active, payload, label }) =>
            active && payload?.length ? (
              <div className="chart-tooltip">
                <strong>{shortDate(String(label))}</strong>
                <dl>
                  <dt>Dal massimo</dt>
                  <dd className="neg">{signedPercent(Number(payload[0].value))}</dd>
                </dl>
              </div>
            ) : null
          }
        />
        <Area
          dataKey="value"
          stroke={chart.neg}
          strokeWidth={1.5}
          fill={chart.neg}
          fillOpacity={0.18}
          {...noAnimation}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
