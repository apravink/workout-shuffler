import { Stack, useRootNavigationState, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DataProvider, useAppData } from '../src/data';
import { usePreferencesStore } from '../src/store';
import { ThemeProvider, useTheme } from '../src/theme';

function RootNavigator({
  hydrated,
  onboardingCompleted,
}: {
  readonly hydrated: boolean;
  readonly onboardingCompleted: boolean;
}) {
  const { theme, mode } = useTheme();
  const router = useRouter();
  const segments = useSegments();
  const rootNavigationState = useRootNavigationState();

  useEffect(() => {
    if (!hydrated || !rootNavigationState?.key) {
      return;
    }
    const inOnboarding = (segments as string[])[0] === 'onboarding';
    if (!onboardingCompleted && !inOnboarding) {
      router.replace('/onboarding');
    }
  }, [hydrated, onboardingCompleted, rootNavigationState?.key, router, segments]);

  return (
    <>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.bg.canvas },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="onboarding"
          options={{ headerShown: false, gestureEnabled: onboardingCompleted }}
        />
      </Stack>
    </>
  );
}

function PreferencesBootstrapper() {
  const data = useAppData();
  const hydrate = usePreferencesStore((state) => state.hydrate);
  const hydrated = usePreferencesStore((state) => state.hydrated);
  const preferences = usePreferencesStore((state) => state.preferences);
  const setThemeMode = usePreferencesStore((state) => state.setThemeMode);

  useEffect(() => {
    void hydrate(data.preferences);
  }, [data.preferences, hydrate]);

  return (
    <ThemeProvider
      mode={preferences.themeMode}
      onModeChange={(nextMode) => {
        void setThemeMode(nextMode);
      }}
    >
      <RootNavigator hydrated={hydrated} onboardingCompleted={preferences.onboardingCompleted} />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <DataProvider>
        <PreferencesBootstrapper />
      </DataProvider>
    </SafeAreaProvider>
  );
}
