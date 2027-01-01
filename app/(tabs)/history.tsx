import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePreferencesStore } from '../../src/store';
import { useTheme } from '../../src/theme';
import { MetricReadout, PrimaryButton, ScreenHeader, SurfaceCard } from '../../src/ui';

export default function HistoryScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const unitSystem = usePreferencesStore((state) => state.preferences.unitSystem);
  const { colors, typography, spacing, borderWidth, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safeArea, { backgroundColor: colors.bg.canvas }]}
      testID="history-screen"
    >
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: spacing.layout.screenGutter,
          paddingTop: spacing.sm,
          paddingBottom: spacing['2xl'],
          gap: spacing.layout.sectionGap,
        }}
      >
        <ScreenHeader
          title="History"
          subtitle="Completed workouts & personal records"
          testID="history-header"
        />

        <SurfaceCard testID="history-summary-tray" style={styles.summaryRow}>
          <View style={[styles.summaryCell, { paddingRight: spacing.sm }]}>
            <MetricReadout
              label="Sessions"
              value="—"
              size="compact"
              testID="history-metric-sessions"
            />
          </View>
          <View
            style={[
              styles.divider,
              { backgroundColor: colors.border.hairline, width: borderWidth.hairline },
            ]}
          />
          <View style={[styles.summaryCell, { paddingHorizontal: spacing.sm }]}>
            <MetricReadout
              label={`Volume (${unitSystem.toUpperCase()})`}
              value="—"
              size="compact"
              testID="history-metric-volume"
            />
          </View>
          <View
            style={[
              styles.divider,
              { backgroundColor: colors.border.hairline, width: borderWidth.hairline },
            ]}
          />
          <View style={[styles.summaryCell, { paddingLeft: spacing.sm }]}>
            <MetricReadout
              label="Dynamicism"
              value="—"
              size="compact"
              testID="history-metric-dynamicism"
            />
          </View>
        </SurfaceCard>

        <SurfaceCard testID="history-empty-card" style={{ gap: spacing.md }}>
          <Text
            maxFontSizeMultiplier={maxFontScale}
            style={{
              color: colors.text.primary,
              fontSize: typography.scale.cardTitle.fontSize,
              fontWeight: typography.scale.cardTitle.fontWeight,
              lineHeight: typography.scale.cardTitle.lineHeight,
              letterSpacing: typography.scale.cardTitle.letterSpacing,
            }}
          >
            No completed workouts yet
          </Text>
          <Text
            maxFontSizeMultiplier={maxFontScale}
            style={{
              color: colors.text.secondary,
              fontSize: typography.scale.body.fontSize,
              fontWeight: typography.scale.body.fontWeight,
              lineHeight: typography.scale.body.lineHeight,
            }}
          >
            Session summaries, total volume trends, and personal records will appear here after you
            finish your first logged workout.
          </Text>
          <PrimaryButton
            label="Go to Dashboard"
            onPress={() => router.push('/(tabs)')}
            fullWidth
            testID="history-go-dashboard-button"
          />
        </SurfaceCard>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  summaryCell: {
    flex: 1,
    minWidth: 0,
  },
  divider: {
    alignSelf: 'stretch',
  },
});
