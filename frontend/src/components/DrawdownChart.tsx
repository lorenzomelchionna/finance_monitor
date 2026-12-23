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
      {/* Right margin matches HistoryChart's second axis so dates line up. */}
      <AreaChart data={points} margin={{ top: 8, right: 60, bottom: 0, left: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="date" ticks={pickTicks(points)} tickFormatter={monthLabel} {...axisProps} />
        <YAxis
          tickFormatter={(v) => percent(Number(v), 0)}
          width={52}
          domain={["auto", 0]}
          {...axisProps}
        />
        <Tooltip
          cursor={{ stroke: chart.grid, strokeWidth: 1 }}
          content={({ active, payload, label }) =>
            active && payload?.length ? (
              <div className="chart-tooltip">
                <div className="chart-tooltip-date">{shortDate(String(label))}</div>
                <div style={{ color: chart.neg }}>
                  Dal massimo {signedPercent(Number(payload[0].value))}
                </div>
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
