import { StyleSheet, Text, type TextProps } from 'react-native';

import type { Tone } from '@/lib/format';
import { FONT, useTheme, type Colors } from '@/theme';

type Variant = 'hero' | 'title' | 'heading' | 'strong' | 'body' | 'small' | 'figure';

interface Props extends TextProps {
  v?: Variant;
  color?: keyof Colors;
  tone?: Tone;
}

export function T({ v = 'body', color, tone, style, ...rest }: Props) {
  const { colors } = useTheme();
  const ink = tone ? colors[tone] : colors[color ?? 'text'];
  return <Text {...rest} style={[styles.base, styles[v], { color: ink }, style]} />;
}

const styles = StyleSheet.create({
  base: { fontFamily: FONT, fontVariant: ['tabular-nums'] },
  hero: { fontSize: 46, lineHeight: 52, fontWeight: '700', letterSpacing: -1.4 },
  title: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.8 },
  heading: { fontSize: 19, lineHeight: 25, fontWeight: '600', letterSpacing: -0.2 },
  figure: { fontSize: 22, lineHeight: 28, fontWeight: '600', letterSpacing: -0.4 },
  strong: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 23, fontWeight: '400' },
  small: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
});
