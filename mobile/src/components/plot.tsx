import { useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Svg, { Line, Text as SvgText } from 'react-native-svg';

import { haptic } from '@/lib/haptics';
import { niceTicks } from '@/lib/plot';
import { FONT, useTheme } from '@/theme';

export interface Frame {
  x: (index: number) => number;
  y: (value: number) => number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface Props {
  /** How many points there are along x. */
  count: number;
  min: number;
  max: number;
  height: number;
  formatY: (value: number) => string;
  xTicks: { index: number; label: string }[];
  /** For the screen reader, which can't follow a line. */
  summary: string;
  draw: (frame: Frame) => ReactNode;
  /** The card with the figures under the finger. */
  reading: (index: number) => ReactNode;
}

const AXIS = 46;
const BASE = 24;
const TOP = 22;
const RIGHT = 8;

/** Axes, grid and the finger. What is drawn inside comes from `draw`.
 *  Drag sideways to read a point; up and down still scrolls the page. */
export function Plot({ count, min, max, height, formatY, xTicks, summary, draw, reading }: Props) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);

  const ticks = useMemo(() => niceTicks(min, max), [min, max]);
  const frame = useMemo<Frame>(() => {
    const low = Math.min(min, ticks[0]);
    const high = Math.max(max, ticks[ticks.length - 1]);
    const left = AXIS;
    const right = width - RIGHT;
    const bottom = height - BASE;
    return {
      left,
      right,
      top: TOP,
      bottom,
      x: (i) => left + (count > 1 ? i / (count - 1) : 0) * (right - left),
      y: (v) => bottom - ((v - low) / (high - low || 1)) * (bottom - TOP),
    };
  }, [count, height, max, min, ticks, width]);

  const pick = (x: number) => {
    const i = Math.round(((x - frame.left) / (frame.right - frame.left)) * (count - 1));
    setPicked(Math.min(Math.max(i, 0), count - 1));
  };
  const pan = usePanGesture({
    runOnJS: true,
    activeOffsetX: [-6, 6],
    failOffsetY: [-12, 12],
    onActivate: (e) => {
      haptic();
      pick(e.x);
    },
    onUpdate: (e) => pick(e.x),
    onFinalize: () => setPicked(null),
  });

  // Hundreds of points: drawn once, not at every move of the finger.
  const still = useMemo(
    () =>
      width > 0 && (
        <Svg width={width} height={height}>
          {ticks.map((t) => (
            <Line key={t} x1={frame.left} x2={frame.right} y1={frame.y(t)} y2={frame.y(t)} stroke={colors.border} strokeWidth={1} />
          ))}
          {draw(frame)}
          {ticks.map((t) => (
            <SvgText key={t} x={frame.left - 8} y={frame.y(t) + 4} fontSize={12} fontFamily={FONT} fill={colors.muted} textAnchor="end">
              {formatY(t)}
            </SvgText>
          ))}
          {xTicks.map((t) => {
            const x = frame.x(t.index);
            const edge = x > frame.right - 18 ? 'end' : x < frame.left + 18 ? 'start' : 'middle';
            return (
              <SvgText key={t.index} x={x} y={height - 5} fontSize={12} fontFamily={FONT} fill={colors.muted} textAnchor={edge}>
                {t.label}
              </SvgText>
            );
          })}
        </Svg>
      ),
    [colors, draw, formatY, frame, height, ticks, width, xTicks],
  );

  const shown = picked !== null && picked < count ? picked : null;
  const cursor = shown !== null ? frame.x(shown) : 0;
  return (
    <GestureDetector gesture={pan}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={summary}
        collapsable={false}
        style={{ height }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {still}
        {shown !== null && (
          <>
            <View pointerEvents="none" style={[styles.cursor, { left: cursor - 0.75, top: TOP, height: height - BASE - TOP, backgroundColor: colors.text }]} />
            <View
              pointerEvents="none"
              style={[
                styles.card,
                { backgroundColor: colors.surface2, borderColor: colors.border },
                // Always on the side the finger is not covering.
                cursor > width / 2 ? { left: AXIS + 4 } : { right: RIGHT },
              ]}>
              {reading(shown)}
            </View>
          </>
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  cursor: { position: 'absolute', width: 1.5, borderRadius: 1, opacity: 0.6 },
  card: { position: 'absolute', top: 0, borderRadius: 16, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, gap: 2, boxShadow: '0 4px 16px rgba(0, 0, 0, 0.16)' },
});
