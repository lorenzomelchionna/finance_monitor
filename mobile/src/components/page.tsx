import { router } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { KeyboardAvoidingView, RefreshControl, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedRef } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T } from './text';
import { IconButton } from './ui';
import { NAV_HEIGHT, useBarsScroll, useNavBottom } from '@/lib/bars';
import { GUTTER, useTheme } from '@/theme';

interface Props {
  title: string;
  lead?: string;
  action?: ReactNode;
  /** Pages opened from another one, without the navigation bar. */
  back?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** When this changes the page is about something else: back to the top. */
  subject?: string;
  children: ReactNode;
}

export function Page({ title, lead, action, back = false, refreshing = false, onRefresh, subject, children }: Props) {
  const { colors } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  const navBottom = useNavBottom();
  const onScroll = useBarsScroll();
  const scroller = useAnimatedRef<Animated.ScrollView>();
  useEffect(() => {
    scroller.current?.scrollTo({ y: 0, animated: false });
  }, [scroller, subject]);
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.bg }}>
      <Animated.ScrollView
        ref={scroller}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh && (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              progressViewOffset={top}
              colors={[colors.accent]}
              progressBackgroundColor={colors.surface}
            />
          )
        }
        contentContainerStyle={[
          styles.content,
          { paddingTop: top + 12, paddingBottom: back ? bottom + 24 : navBottom + NAV_HEIGHT + 24 },
        ]}>
        {back && (
          <View style={{ alignSelf: 'flex-start' }}>
            <IconButton icon="arrow_back" label="Indietro" onPress={() => router.back()} />
          </View>
        )}
        <View style={styles.head}>
          <T v="title" accessibilityRole="header" style={{ flex: 1 }}>
            {title}
          </T>
          {action}
        </View>
        {lead && (
          <T color="muted" style={{ paddingHorizontal: 4 }}>
            {lead}
          </T>
        )}
        {children}
      </Animated.ScrollView>
      {/* The tabs have their own bar up there. */}
      {back && <View pointerEvents="none" style={[styles.clock, { height: top, backgroundColor: colors.bg }]} />}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  clock: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0.92 },
  content: { paddingHorizontal: GUTTER, gap: 14, width: '100%', maxWidth: 680, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4, minHeight: 48 },
});
