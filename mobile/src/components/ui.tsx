import { Host } from '@expo/ui';
import { LoadingIndicator, Switch as ComposeSwitch } from '@expo/ui/jetpack-compose';
import { size } from '@expo/ui/jetpack-compose/modifiers';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Icon, type IconName } from './icon';
import { useSheet } from './sheet';
import { T } from './text';
import { messageOf } from '@/api/client';
import type { Tone } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { FONT, GUTTER, SPRING, TOUCH, useTheme } from '@/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Shapes that tighten under the finger, as in Material 3 Expressive. */
function usePressShape(rest: number, pressed: number) {
  const radius = useSharedValue(rest);
  useEffect(() => {
    radius.set(withSpring(rest, SPRING));
  }, [radius, rest]);
  return {
    shape: useAnimatedStyle(() => ({ borderRadius: radius.get() })),
    handlers: {
      onPressIn: () => radius.set(withSpring(pressed, SPRING)),
      onPressOut: () => radius.set(withSpring(rest, SPRING)),
    },
  };
}

export function Button({
  label,
  icon,
  onPress,
  primary = false,
  disabled = false,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const { shape, handlers } = usePressShape(TOUCH / 2, 14);
  const ink = primary ? colors.onAccent : colors.text;
  return (
    <AnimatedPressable
      accessibilityRole="button"
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      {...handlers}
      style={[
        styles.button,
        { backgroundColor: primary ? colors.accent : colors.accentBg, opacity: disabled ? 0.45 : 1 },
        shape,
      ]}>
      {icon && <Icon name={icon} size={20} color={ink} />}
      <T v="strong" style={{ color: ink, flexShrink: 1, textAlign: 'center' }}>
        {label}
      </T>
    </AnimatedPressable>
  );
}

export function IconButton({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  const { shape, handlers } = usePressShape(TOUCH / 2, 14);
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      {...handlers}
      style={[styles.iconButton, { backgroundColor: colors.accentBg, opacity: disabled ? 0.45 : 1 }, shape]}>
      <Icon name={icon} color={colors.text} />
    </AnimatedPressable>
  );
}

/** An "i" that explains the figure next to it. */
export function InfoTip({ label, text }: { label: string; text: string }) {
  const { colors } = useTheme();
  const sheet = useSheet();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Cos'è: ${label}`}
      hitSlop={14}
      onPress={() => sheet.open(label, text)}>
      <Icon name="info" size={17} color={colors.muted} />
    </Pressable>
  );
}

export function Panel({
  title,
  tip,
  aside,
  children,
  style,
}: {
  title?: string;
  tip?: string;
  aside?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.panel, { backgroundColor: colors.surface }, style]}>
      {title && (
        <View style={styles.panelHead}>
          <View style={styles.inline}>
            <T v="heading" accessibilityRole="header" style={{ flexShrink: 1 }}>
              {title}
            </T>
            {tip && <InfoTip label={title} text={tip} />}
          </View>
          {aside}
        </View>
      )}
      {children}
    </View>
  );
}

export function Metric({ label, value, tip, tone, note }: { label: string; value: string; tip?: string; tone?: Tone; note?: string }) {
  return (
    <View style={styles.metric}>
      <View style={styles.inline}>
        <T v="small" color="muted" style={{ flexShrink: 1 }}>
          {label}
        </T>
        {tip && <InfoTip label={label} text={tip} />}
      </View>
      <T v="figure" tone={tone}>
        {value}
      </T>
      {note && (
        <T v="small" color="muted">
          {note}
        </T>
      )}
    </View>
  );
}

export function Metrics({ children }: { children: ReactNode }) {
  return <View style={styles.metrics}>{children}</View>;
}

const NOTICE = { warn: ['warnBg', 'warn', 'warning'], error: ['negBg', 'neg', 'error'], ok: ['posBg', 'pos', 'check_circle'] } as const;

export function Notice({ tone = 'warn', children, action }: { tone?: keyof typeof NOTICE; children: string; action?: ReactNode }) {
  const { colors } = useTheme();
  const [bg, ink, icon] = NOTICE[tone];
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.notice, { backgroundColor: colors[bg] }]}>
      <Icon name={icon} size={20} color={colors[ink]} />
      <View style={{ flex: 1, gap: 10 }}>
        <T v="small">{children}</T>
        {action}
      </View>
    </View>
  );
}

export function EmptyState({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <Panel style={{ alignItems: 'center', paddingVertical: 36 }}>
      <T v="heading" style={{ textAlign: 'center' }}>
        {title}
      </T>
      <T color="muted" style={{ textAlign: 'center' }}>
        {text}
      </T>
      {children}
    </Panel>
  );
}

/** The shape-shifting indicator of Material 3. After a while it says why:
 *  the server sleeps when nobody uses it. */
export function Loading({ label, height = 260 }: { label: string; height?: number }) {
  const { colors, isDark } = useTheme();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 3500);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View accessibilityLiveRegion="polite" style={[styles.loading, { height }]}>
      <Host matchContents colorScheme={isDark ? 'dark' : 'light'}>
        <LoadingIndicator color={colors.accent} modifiers={[size(56, 56)]} />
      </Host>
      <T v="small" color="muted" style={{ textAlign: 'center' }}>
        {slow ? `${label}. Ci vuole ancora qualche secondo.` : label}
      </T>
    </View>
  );
}

/** The figures on screen are from before: the last attempt went wrong. */
export function Stale({ error }: { error: Error | null }) {
  return error && <Notice tone="error">{`Dati non aggiornati: ${messageOf(error)}`}</Notice>;
}

/** Nothing to show: why, and a way to try again. */
export function Failed({ text, error, onRetry }: { text: string; error: string; onRetry: () => void }) {
  return (
    <EmptyState title={text} text={error}>
      <Button label="Riprova" icon="refresh" onPress={onRetry} />
    </EmptyState>
  );
}

interface Option<V> {
  value: V;
  label: string;
}

function Segment({ label, on, first, last, onPress }: { label: string; on: boolean; first: boolean; last: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const round = TOUCH / 2;
  const left = useSharedValue(on || first ? round : 8);
  const right = useSharedValue(on || last ? round : 8);
  useEffect(() => {
    left.set(withSpring(on || first ? round : 8, SPRING));
    right.set(withSpring(on || last ? round : 8, SPRING));
  }, [on, first, last, left, right, round]);
  const shape = useAnimatedStyle(() => ({
    borderTopLeftRadius: left.get(),
    borderBottomLeftRadius: left.get(),
    borderTopRightRadius: right.get(),
    borderBottomRightRadius: right.get(),
  }));
  return (
    <AnimatedPressable
      accessibilityRole="radio"
      aria-checked={on}
      onPress={onPress}
      style={[styles.segment, { backgroundColor: on ? colors.accent : colors.accentBg }, shape]}>
      <T v="small" numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ color: on ? colors.onAccent : colors.text, fontWeight: '600' }}>
        {label}
      </T>
    </AnimatedPressable>
  );
}

/** Connected button group: the chosen one rounds off. */
export function Segmented<V extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V;
  options: Option<V>[];
  onChange: (value: V) => void;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.segmented}>
      {options.map((o, i) => (
        <Segment
          key={o.value}
          label={o.label}
          on={o.value === value}
          first={i === 0}
          last={i === options.length - 1}
          onPress={() => {
            if (o.value === value) return;
            haptic();
            onChange(o.value);
          }}
        />
      ))}
    </View>
  );
}

/** One instrument or all of them. Scrolls sideways, edge to edge. */
export function InstrumentPicker({
  allLabel,
  items,
  value,
  onChange,
}: {
  allLabel: string;
  items: { id: number; name: string; color: string }[];
  value: number | null;
  onChange: (id: number | null) => void;
}) {
  const { colors } = useTheme();
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const starts = useRef(new Map<number | null, number>());
  // Chosen from another page, its chip may be out of view.
  const reveal = useCallback(() => {
    list.current?.scrollTo({ x: Math.max(0, (starts.current.get(value) ?? 0) - GUTTER * 3) });
  }, [value]);
  useEffect(reveal, [reveal]);
  return (
    <ScrollView
      ref={list}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      style={{ marginHorizontal: -GUTTER, flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 8 }}>
      {[{ id: null, name: allLabel, color: null }, ...items].map((o) => {
        const on = o.id === value;
        return (
          <Pressable
            key={o.id ?? 'all'}
            onLayout={(e) => {
              starts.current.set(o.id, e.nativeEvent.layout.x);
              if (on) reveal();
            }}
            accessibilityRole="radio"
            aria-checked={on}
            onPress={() => {
              if (on) return;
              haptic();
              onChange(o.id);
            }}
            style={[styles.chip, { backgroundColor: on ? colors.accent : colors.surface, borderRadius: on ? 22 : 14 }]}>
            {o.color && <Dot color={o.color} />}
            <T v="small" style={{ color: on ? colors.onAccent : colors.text, fontWeight: '600' }}>
              {o.name}
            </T>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export const Dot = ({ color }: { color: string }) => <View style={[styles.dot, { backgroundColor: color }]} />;

/** The switch of Android itself. */
export function Switch({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  const { colors, isDark } = useTheme();
  const flip = () => {
    haptic();
    onChange(!value);
  };
  return (
    // The whole thing is the control: the inner switch only draws it.
    <Pressable accessibilityRole="switch" accessibilityLabel={label} aria-checked={value} onPress={flip} hitSlop={8}>
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <Host matchContents colorScheme={isDark ? 'dark' : 'light'}>
          <ComposeSwitch
            value={value}
            colors={{
              checkedThumbColor: colors.onAccent,
              checkedTrackColor: colors.accent,
              checkedBorderColor: colors.accent,
              uncheckedThumbColor: colors.borderStrong,
              uncheckedTrackColor: colors.surface2,
              uncheckedBorderColor: colors.borderStrong,
            }}
          />
        </Host>
      </View>
    </Pressable>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  suffix,
  tip,
  invalid = false,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  suffix: string;
  tip?: string;
  invalid?: boolean;
  placeholder?: string;
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <View style={styles.inline}>
        <T v="small" color="muted" numberOfLines={1} style={{ flexShrink: 1 }}>
          {label}
        </T>
        {tip && <InfoTip label={label} text={tip} />}
      </View>
      <View
        style={[
          styles.input,
          { backgroundColor: colors.surface2, borderColor: invalid ? colors.neg : focused ? colors.accent : 'transparent' },
        ]}>
        <TextInput
          accessibilityLabel={`${label}, ${suffix}${invalid ? ', da correggere' : ''}`}
          inputMode="decimal"
          value={value}
          onChangeText={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          selectTextOnFocus
          cursorColor={colors.accent}
          selectionColor={colors.borderStrong}
          style={[styles.inputText, { color: colors.text }]}
        />
        <T color="muted">{suffix}</T>
      </View>
    </View>
  );
}

/** A title that opens on more. */
export function Disclosure({ title, summary, open: initial = false, children }: { title: string; summary?: string; open?: boolean; children: ReactNode }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(initial);
  return (
    <View style={{ gap: 12 }}>
      <Pressable accessibilityRole="button" aria-expanded={open} onPress={() => setOpen(!open)} style={styles.disclosure}>
        <View style={{ flex: 1 }}>
          <T v="strong">{title}</T>
          {summary && !open && (
            <T v="small" color="muted">
              {summary}
            </T>
          )}
        </View>
        <Icon name={open ? 'expand_less' : 'expand_more'} color={colors.muted} />
      </Pressable>
      {open && children}
    </View>
  );
}

export const styles = StyleSheet.create({
  button: { minHeight: TOUCH, paddingHorizontal: 20, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, flexShrink: 1 },
  iconButton: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  panel: { borderRadius: 28, padding: 20, gap: 16 },
  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 28, flexWrap: 'wrap' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18, columnGap: 16 },
  metric: { flexBasis: '45%', flexGrow: 1, gap: 2 },
  notice: { flexDirection: 'row', gap: 12, borderRadius: 20, padding: 16 },
  loading: { alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 32 },
  segmented: { flexDirection: 'row', gap: 3 },
  segment: { flex: 1, minHeight: 42, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 16 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  field: { flexBasis: '45%', flexGrow: 1, gap: 6 },
  input: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, borderWidth: 2, paddingHorizontal: 14, minHeight: 52 },
  inputText: { flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 17, fontWeight: '500', paddingVertical: 10, paddingHorizontal: 0 },
  disclosure: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: TOUCH },
});
