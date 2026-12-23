import { BlurView } from 'expo-blur';
import { createContext, use, useEffect, useState, type ReactNode, type RefObject } from 'react';
import { Platform, StyleSheet, View, type HostInstance, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

/** What the bars blur: the page underneath. */
export const BlurTarget = createContext<RefObject<HostInstance | null> | undefined>(undefined);

/** Real blur needs Android 12. Before that, almost opaque: text showing
 *  through without a blur can't be read. */
const CAN_BLUR = Number(Platform.Version) >= 31;

/** Also sets how much of the tint is laid over. */
const INTENSITY = 50;

export function Glass({ style, children }: { style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const { colors, isDark } = useTheme();
  const target = use(BlurTarget);
  const blurs = CAN_BLUR && target !== undefined;
  // expo-blur 58 finds its target after it has been given the intensity, and
  // starts over with next to no blur: only a later change gets through.
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setConnected(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <View style={[{ overflow: 'hidden' }, style]}>
      {blurs && (
        <BlurView
          blurTarget={target}
          blurMethod="dimezisBlurViewSdk31Plus"
          intensity={connected ? INTENSITY : INTENSITY - 1}
          // Android divides by 4 by default, and text would stay legible.
          blurReductionFactor={2}
          tint={isDark ? 'dark' : 'light'}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: blurs ? colors.glass : colors.glassSolid }]} />
      {children}
    </View>
  );
}
