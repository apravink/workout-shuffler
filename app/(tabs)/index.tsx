import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { usePreferencesStore } from '../../src/store';
import { useTheme } from '../../src/theme';
import {
  MetricReadout,
  PrimaryButton,
  ScreenHeader,
  SecondaryButton,
  SurfaceCard,
} from '../../src/ui';

const WEEK_DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

function SettingsGearIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="3" stroke={color} strokeWidth="1.75" />
      <Path
        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function VolumeIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Rect x="2.5" y="9" width="2.5" height="6" rx="1" stroke={color} strokeWidth="1.75" />
      <Rect x="5.5" y="6.5" width="3" height="11" rx="1.2" stroke={color} strokeWidth="1.75" />
      <Line x1="8.5" y1="12" x2="15.5" y2="12" stroke={color} strokeWidth="1.75" />
      <Rect x="15.5" y="6.5" width="3" height="11" rx="1.2" stroke={color} strokeWidth="1.75" />
      <Rect x="19" y="9" width="2.5" height="6" rx="1" stroke={color} strokeWidth="1.75" />
    </Svg>
  );
}

function SessionsIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 4L3 8.5L12 13L21 8.5L12 4Z"
        stroke={color}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <Path
        d="M3 12.5L12 17L21 12.5"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M3 16.5L12 21L21 16.5"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function DynamicismIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path
        d="M13 3L5 14H12L11 21L19 10H12L13 3Z"
        stroke={color}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export default function DashboardScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const unitSystem = usePreferencesStore((state) => state.preferences.unitSystem);
  const { colors, typography, spacing, borderWidth, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safeArea, { backgroundColor: colors.bg.canvas }]}
      testID="dashboard-screen"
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
          title="Dashboard"
          testID="dashboard-header"
          right={
            <Pressable
              accessibilityLabel="Open settings"
              accessibilityRole="button"
              hitSlop={spacing.xs}
              onPress={() => router.push('/(tabs)/settings')}
              testID="dashboard-settings-button"
              style={({ pressed }) => [
                styles.iconButton,
                {
                  minWidth: accessibility.minTouchTargetDp,
                  minHeight: accessibility.minTouchTargetDp,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <SettingsGearIcon color={colors.icon.default} />
            </Pressable>
          }
        />

        <SurfaceCard testID="dashboard-weekly-streak-card" style={{ gap: spacing.lg }}>
          <View style={styles.streakHeader}>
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
              Weekly Streak
            </Text>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="dashboard-weekly-streak-count"
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.body.fontSize,
                fontWeight: typography.scale.body.fontWeight,
                lineHeight: typography.scale.body.lineHeight,
                fontVariant: ['tabular-nums'],
              }}
            >
              0 workouts
            </Text>
          </View>

          <View style={styles.weekRow}>
            {WEEK_DAYS.map((day, index) => (
              <View
                key={`${day}-${index}`}
                accessible
                accessibilityLabel={`Day ${index + 1}, not completed`}
                style={[styles.dayColumn, { gap: spacing.sm }]}
              >
                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  style={{
                    color: colors.text.muted,
                    fontSize: typography.scale.microLabel.fontSize,
                    fontWeight: typography.scale.microLabel.fontWeight,
                    lineHeight: typography.scale.microLabel.lineHeight,
                  }}
                >
                  {day}
                </Text>
                <View
                  style={[
                    styles.dayCircle,
                    {
                      borderColor: colors.track.inactive,
                      borderWidth: borderWidth.focus,
                    },
                  ]}
                />
              </View>
            ))}
          </View>
        </SurfaceCard>

        <SurfaceCard testID="dashboard-stats-tray" style={styles.statsCard}>
          <View style={[styles.statCell, { gap: spacing.sm, paddingRight: spacing.sm }]}>
            <VolumeIcon color={colors.icon.default} />
            <MetricReadout
              label={`Total Volume (${unitSystem.toUpperCase()})`}
              value="—"
              size="compact"
              testID="dashboard-metric-volume"
            />
          </View>

          <View
            style={[
              styles.statDivider,
              {
                backgroundColor: colors.border.hairline,
                width: borderWidth.hairline,
              },
            ]}
          />

          <View style={[styles.statCell, { gap: spacing.sm, paddingHorizontal: spacing.sm }]}>
            <SessionsIcon color={colors.icon.default} />
            <MetricReadout
              label="Sessions"
              value="—"
              size="compact"
              testID="dashboard-metric-sessions"
            />
          </View>

          <View
            style={[
              styles.statDivider,
              {
                backgroundColor: colors.border.hairline,
                width: borderWidth.hairline,
              },
            ]}
          />

          <View style={[styles.statCell, { gap: spacing.sm, paddingLeft: spacing.sm }]}>
            <DynamicismIcon color={colors.icon.default} />
            <MetricReadout
              label="Dynamicism"
              value="—"
              size="compact"
              testID="dashboard-metric-dynamicism"
            />
          </View>
        </SurfaceCard>

        <View style={{ gap: spacing.md }}>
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
            Routines
          </Text>

          <SurfaceCard testID="dashboard-empty-routines-card" style={{ gap: spacing.md }}>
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
              Ready for your first session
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
              No workouts logged yet. Explore your routines to get started offline with{' '}
              {unitSystem.toUpperCase()} tracking.
            </Text>

            <View style={[styles.ctaRow, { gap: spacing.md }]}>
              <PrimaryButton
                label="Quick Start"
                onPress={() => router.push('/(tabs)/routines')}
                style={styles.ctaButton}
                testID="dashboard-quick-start-button"
              />
              <SecondaryButton
                label="View Routines"
                onPress={() => router.push('/(tabs)/routines')}
                style={styles.ctaButton}
                testID="dashboard-view-routines-button"
              />
            </View>
          </SurfaceCard>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  weekRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayColumn: {
    alignItems: 'center',
    flex: 1,
  },
  dayCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  statCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
  },
  statDivider: {
    alignSelf: 'stretch',
  },
  ctaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  ctaButton: {
    flexGrow: 1,
    minWidth: 132,
  },
});
