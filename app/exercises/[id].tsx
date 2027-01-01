import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '../../src/theme';
import { ExerciseDetailView } from '../../src/ui';

function normalizeRouteId(raw: string | string[] | undefined): string {
  if (typeof raw === 'string') {
    return raw.trim();
  }
  if (Array.isArray(raw)) {
    const first = raw[0];
    return typeof first === 'string' ? first.trim() : '';
  }
  return '';
}

export default function ExerciseDetailScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const normalizedId = normalizeRouteId(params.id);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/routines');
    }
  }, [router]);

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[styles.safeArea, { backgroundColor: theme.colors.bg.canvas }]}
    >
      <ExerciseDetailView exerciseId={normalizedId} onBack={handleBack} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
});
