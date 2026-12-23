import { BlurTargetView } from 'expo-blur';
import { Tabs } from 'expo-router/js-tabs';
import { useRef } from 'react';
import { StyleSheet, View, type HostInstance } from 'react-native';

import { BlurTarget } from '@/components/glass';
import { NavBar, TitleBar } from '@/components/nav-bar';
import { useTheme } from '@/theme';

/** The bars stay outside the tabs and after them: a blur can only show
 *  what is drawn before it, and not itself. */
export default function TabsLayout() {
  const { colors } = useTheme();
  const page = useRef<HostInstance | null>(null);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <BlurTargetView ref={page} style={StyleSheet.absoluteFill}>
        <Tabs tabBar={() => null} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}>
          <Tabs.Screen name="index" />
          <Tabs.Screen name="storico" />
          <Tabs.Screen name="composizione" />
          <Tabs.Screen name="simulazione" />
          <Tabs.Screen name="altro" />
        </Tabs>
      </BlurTargetView>
      <BlurTarget value={page}>
        <TitleBar />
        <NavBar />
      </BlurTarget>
    </View>
  );
}
