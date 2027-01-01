import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ShuffleIntensity } from '../../src/domain';
import { usePreferencesStore } from '../../src/store';
import { useTheme } from '../../src/theme';
import { ScreenHeader, SecondaryButton, SurfaceCard } from '../../src/ui';

const INTENSITY_LABEL: Record<ShuffleIntensity, string> = {
  conservative: 'Conservative',
  balanced: 'Balanced',
  adventurous: 'Adventurous',
};

export default function RoutinesScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const preferences = usePreferencesStore((state) => state.preferences);
  const { colors, typography, spacing, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safeArea, { backgroundColor: colors.bg.canvas }]}
      testID="routines-screen"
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
          title="Routines"
          subtitle="Your saved training routines"
          testID="routines-header"
        />

        <SurfaceCard testID="routines-empty-card" style={{ gap: spacing.md }}>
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
            No routines yet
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
            Custom routines and offline starter templates will appear here. Your saved defaults are
            ready to apply to new workouts.
          </Text>

          <View
            style={[
              styles.defaultsRow,
              {
                borderTopColor: colors.border.hairline,
                borderTopWidth: theme.borderWidth.hairline,
                paddingTop: spacing.md,
                gap: spacing.sm,
              },
            ]}
          >
            <Text
              maxFontSizeMultiplier={maxFontScale}
              style={{
                color: colors.text.muted,
                fontSize: typography.scale.microLabel.fontSize,
                fontWeight: typography.scale.microLabel.fontWeight,
                lineHeight: typography.scale.microLabel.lineHeight,
                letterSpacing: typography.scale.microLabel.letterSpacing,
                textTransform: typography.scale.microLabel.textTransform,
              }}
            >
              Active Defaults
            </Text>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="routines-active-defaults"
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.tableValue.fontSize,
                fontWeight: typography.scale.tableValue.fontWeight,
                lineHeight: typography.scale.tableValue.lineHeight,
                fontVariant: ['tabular-nums'],
              }}
            >
              {preferences.unitSystem.toUpperCase()} · {preferences.defaultRestSeconds}s rest ·{' '}
              {INTENSITY_LABEL[preferences.defaultShuffleIntensity]}
            </Text>
          </View>

          <SecondaryButton
            label="Adjust Defaults"
            onPress={() => router.push('/(tabs)/settings')}
            fullWidth
            testID="routines-open-settings-button"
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
  defaultsRow: {
    flexDirection: 'column',
  },
});
