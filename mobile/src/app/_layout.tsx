import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router/react-navigation';
import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { queryClient } from '@/api/hooks';
import { useSignedIn } from '@/api/session';
import { SheetProvider } from '@/components/sheet';
import { applyThemeChoice, readThemeChoice, useTheme } from '@/theme';

applyThemeChoice(readThemeChoice());

export default function Layout() {
  const { colors, isDark } = useTheme();
  const signedIn = useSignedIn();

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.bg);
  }, [colors.bg]);

  useEffect(() => {
    // Nothing of the account may stay in memory after signing out.
    if (!signedIn) queryClient.clear();
  }, [signedIn]);

  const base = isDark ? DarkTheme : DefaultTheme;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={{ ...base, colors: { ...base.colors, background: colors.bg } }}>
          <StatusBar style={isDark ? 'light' : 'dark'} />
          <SheetProvider>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
              <Stack.Protected guard={signedIn}>
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="transazioni" />
                <Stack.Screen name="strumenti" />
              </Stack.Protected>
              <Stack.Protected guard={!signedIn}>
                <Stack.Screen name="accesso" />
              </Stack.Protected>
            </Stack>
          </SheetProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
