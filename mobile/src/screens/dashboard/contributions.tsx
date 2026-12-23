import { StyleSheet, View } from 'react-native';

import type { Position } from '@/api/hooks';
import { T } from '@/components/text';
import { percent, signedMoney, signedPercent, signedPoints, toneOf } from '@/lib/format';
import { useTheme } from '@/theme';

/** Diverging bars from a shared zero: who built the return, who ate it. */
export function Contributions({ positions, totalCost, currency }: { positions: Position[]; totalCost: number; currency: string }) {
  const { colors } = useTheme();
  const rows = positions
    .flatMap((p) =>
      p.contribution !== null && p.cost_base !== null && p.pnl_base !== null
        ? [{ id: p.instrument_id, name: p.instrument_name, points: p.contribution, cost: p.cost_base, pnl: p.pnl_base }]
        : [],
    )
    .sort((a, b) => b.points - a.points);
  const min = Math.min(0, ...rows.map((r) => r.points));
  const span = Math.max(0, ...rows.map((r) => r.points)) - min || 1;
  const zero = (-min / span) * 100;

  return (
    <View style={{ gap: 18 }}>
      {rows.map((r) => {
        const width = (Math.abs(r.points) / span) * 100;
        return (
          <View key={r.id} style={{ gap: 5 }}>
            <View style={styles.head}>
              <T v="strong" style={{ flex: 1 }}>
                {r.name}
              </T>
              <T v="strong" tone={toneOf(r.points)}>
                {signedPoints(r.points)}
              </T>
            </View>
            <View style={{ height: 14 }}>
              <View
                style={[
                  styles.bar,
                  { left: `${r.points < 0 ? zero - width : zero}%`, width: `${width}%`, backgroundColor: r.points < 0 ? colors.neg : colors.pos },
                ]}
              />
              <View style={[styles.zero, { left: `${zero}%`, backgroundColor: colors.borderStrong }]} />
            </View>
            <T v="small" color="muted">
              {percent(r.cost / totalCost, 0)} del capitale
              {r.cost > 0 && `, che ha reso ${signedPercent(r.pnl / r.cost)}`} ({signedMoney(r.pnl, currency)})
            </T>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: 12 },
  bar: { position: 'absolute', top: 1, bottom: 1, minWidth: 2, borderRadius: 4 },
  zero: { position: 'absolute', top: -2, bottom: -2, width: 1.5 },
});
