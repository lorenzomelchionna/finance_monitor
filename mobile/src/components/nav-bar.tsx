import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from './glass';
import { Icon, type IconName } from './icon';
import { T } from './text';
import { NAV_HEIGHT, navHidden, pageOffset, TITLE_HEIGHT, useNavBottom, useScreenReaderPin } from '@/lib/bars';
import { haptic } from '@/lib/haptics';
import { GUTTER, SPRING, useTheme } from '@/theme';

const TABS: { path: Href & string; title: string; icon: IconName }[] = [
  { path: '/', title: 'Dashboard', icon: 'space_dashboard' },
  { path: '/storico', title: 'Storico', icon: 'show_chart' },
  { path: '/composizione', title: 'Composizione', icon: 'pie_chart' },
  { path: '/simulazione', title: 'Simulazione', icon: 'query_stats' },
  { path: '/altro', title: 'Altro', icon: 'more_horiz' },
];

const PAD = 6;

/** The tab in front, or the one underneath a page opened on top of it. */
function useActiveTab(): number {
  const pathname = usePathname();
  const found = TABS.findIndex((t) => t.path === pathname);
  const [active, setActive] = useState(Math.max(0, found));
  if (found >= 0 && found !== active) setActive(found);
  return active;
}

/** Floats over the page, which shows through. Scrolling down sends it away,
 *  scrolling up calls it back. */
export function NavBar() {
  const { colors } = useTheme();
  const active = useActiveTab();
  const bottom = useNavBottom();
  const typing = useKeyboardOpen();
  const [width, setWidth] = useState(0);
  useScreenReaderPin();

  const slot = Math.max(0, (width - PAD * 2) / TABS.length);
  const position = useSharedValue(active);
  useEffect(() => {
    position.set(withSpring(active, SPRING));
  }, [active, position]);

  const move = useAnimatedStyle(() => ({
    transform: [{ translateY: navHidden.get() * (NAV_HEIGHT + bottom + 16) }],
  }));
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: position.get() * slot }] }));

  // It would cover the field being typed in.
  if (typing) return null;

  return (
    <Animated.View pointerEvents="box-none" style={[styles.place, { bottom }, move]}>
      <View style={styles.shadow}>
        <Glass style={[styles.bar, { borderColor: colors.glassEdge }]}>
          <View accessibilityRole="tablist" style={styles.tabs} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            {width > 0 && <Animated.View style={[styles.pill, { width: slot, backgroundColor: colors.glassPill }, pill]} />}
            {TABS.map((t, i) => {
              const on = i === active;
              return (
                <Pressable
                  key={t.path}
                  accessibilityRole="tab"
                  aria-selected={on}
                  accessibilityLabel={t.title}
                  onPress={() => {
                    if (on) return;
                    haptic();
                    router.navigate(t.path);
                  }}
                  style={styles.tab}>
                  <Icon name={t.icon} heavy={on} color={on ? colors.text : colors.muted} />
                  <T
                    numberOfLines={1}
                    // Five labels share the width: enlarged, the longest gets cut.
                    maxFontSizeMultiplier={1}
                    style={[styles.label, { color: on ? colors.text : colors.muted, fontWeight: on ? '700' : '500' }]}>
                    {t.title}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </Glass>
      </View>
    </Animated.View>
  );
}

/** The page's title, once the big one has scrolled away. */
export function TitleBar() {
  const { colors } = useTheme();
  const { top } = useSafeAreaInsets();
  const { title } = TABS[useActiveTab()];
  const back = useAnimatedStyle(() => ({ opacity: interpolate(pageOffset.get(), [4, 28], [0, 1], 'clamp') }));
  const text = useAnimatedStyle(() => {
    const shown = interpolate(pageOffset.get(), [34, 58], [0, 1], 'clamp');
    return { opacity: shown, transform: [{ translateY: (1 - shown) * 10 }] };
  });
  return (
    <Animated.View
      pointerEvents="none"
      // The big title says the same, and stays readable.
      importantForAccessibility="no-hide-descendants"
      style={[styles.top, { height: top + TITLE_HEIGHT }, back]}>
      <Glass style={[StyleSheet.absoluteFill, { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge }]} />
      <Animated.View style={[styles.title, { top }, text]}>
        <T v="heading">{title}</T>
      </Animated.View>
    </Animated.View>
  );
}

function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const subscriptions = [
      Keyboard.addListener('keyboardDidShow', () => setOpen(true)),
      Keyboard.addListener('keyboardDidHide', () => setOpen(false)),
    ];
    return () => subscriptions.forEach((s) => s.remove());
  }, []);
  return open;
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
  shadow: { width: '100%', maxWidth: 520, borderRadius: NAV_HEIGHT / 2, boxShadow: '0 6px 24px rgba(0, 0, 0, 0.18)' },
  bar: { height: NAV_HEIGHT, borderRadius: NAV_HEIGHT / 2, borderWidth: 1 },
  tabs: { flex: 1, flexDirection: 'row', padding: PAD - 1 },
  pill: { position: 'absolute', left: PAD - 1, top: PAD - 1, bottom: PAD - 1, borderRadius: NAV_HEIGHT / 2 },
  tab: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11, lineHeight: 14, letterSpacing: -0.1 },
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
  title: { position: 'absolute', left: GUTTER + 4, right: GUTTER, bottom: 0, justifyContent: 'center' },
});
