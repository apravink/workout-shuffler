import { useFocusEffect, useRouter, type Href } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { useAppData } from '../../src/data';
import {
  computeRoutineFreshnessSummary,
  computeWeeklyStreakDays,
  formatDashboardVolume,
  formatRelativeDaysAgo,
  type Exercise,
  type RoutineFreshnessSummary,
  type WorkoutSession,
} from '../../src/domain';
import {
  selectAverageDynamicism,
  selectTotalSessions,
  selectTotalVolumeKg,
  useHistoryStore,
  usePreferencesStore,
  useRoutineStore,
} from '../../src/store';
import { getDynamicismColor, useTheme } from '../../src/theme';
import {
  LowDynamicismBadge,
  PrimaryButton,
  ScreenHeader,
  ShuffleButton,
  SurfaceCard,
} from '../../src/ui';

const WEEK_DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
const WEEK_DAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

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

function CheckmarkIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
      <Path
        d="M3.5 8.5L6.5 11.5L12.5 4.75"
        stroke={color}
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function VolumeIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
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
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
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
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path
        d="M13 3L5 14H12L11 21L19 10H12L13 3Z"
        stroke={color}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function formatExerciseCount(count: number): string {
  return count === 1 ? '1 exercise' : `${count} exercises`;
}

function buildLastSessionByRoutineId(
  completedSessions: readonly WorkoutSession[],
): Readonly<Record<string, string>> {
  const latestMsById: Record<string, number> = {};
  const latestIsoById: Record<string, string> = {};

  for (const session of completedSessions) {
    if (session.status !== 'completed' || session.sourceRoutineId === null) {
      continue;
    }
    const iso = session.completedAt ?? session.startedAt;
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) {
      continue;
    }
    const routineId = session.sourceRoutineId;
    const prevMs = Object.hasOwn(latestMsById, routineId) ? latestMsById[routineId] : -Infinity;
    if (ms > prevMs) {
      latestMsById[routineId] = ms;
      latestIsoById[routineId] = iso;
    }
  }

  return latestIsoById;
}

export default function DashboardScreen() {
  const router = useRouter();
  const data = useAppData();
  const { theme, mode } = useTheme();
  const { colors, typography, spacing, borderWidth, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  const unitSystem = usePreferencesStore((state) => state.preferences.unitSystem);
  const referenceBodyweightKg = usePreferencesStore(
    (state) => state.preferences.referenceBodyweightKg,
  );

  const userRoutines = useRoutineStore((state) => state.userRoutines);
  const routinesHydrated = useRoutineStore((state) => state.hydrated);
  const routineRepo = useRoutineStore((state) => state.repo);
  const hydrateRoutines = useRoutineStore((state) => state.hydrate);

  const completedSessions = useHistoryStore((state) => state.completedSessions);
  const historyHydrated = useHistoryStore((state) => state.hydrated);
  const sessionRepo = useHistoryStore((state) => state.sessionRepo);
  const exerciseRepo = useHistoryStore((state) => state.exerciseRepo);
  const hydrateHistory = useHistoryStore((state) => state.hydrate);

  const totalVolumeKg = useHistoryStore(selectTotalVolumeKg);
  const totalSessions = useHistoryStore(selectTotalSessions);
  const avgDynamicism = useHistoryStore(selectAverageDynamicism);

  const [nowIso, setNowIso] = useState(() => new Date().toISOString());
  const [exercisesById, setExercisesById] = useState<Readonly<Record<string, Exercise>>>({});

  useFocusEffect(
    useCallback(() => {
      setNowIso(new Date().toISOString());
    }, []),
  );

  useEffect(() => {
    if (!routinesHydrated || routineRepo !== data.routines) {
      void hydrateRoutines(data.routines);
    }
  }, [data.routines, hydrateRoutines, routineRepo, routinesHydrated]);

  useEffect(() => {
    if (!historyHydrated || sessionRepo !== data.sessions || exerciseRepo !== data.exercises) {
      void hydrateHistory(data.sessions, data.exercises);
    }
  }, [data.exercises, data.sessions, exerciseRepo, historyHydrated, hydrateHistory, sessionRepo]);

  useEffect(() => {
    let active = true;
    void data.exercises
      .listAll()
      .then((list) => {
        if (!active) {
          return;
        }
        const map: Record<string, Exercise> = {};
        for (const exercise of list) {
          map[exercise.id] = exercise;
        }
        setExercisesById(map);
      })
      .catch(() => {
        // Freshness badge gracefully falls back to session-level data if catalog lookup fails.
      });

    return () => {
      active = false;
    };
  }, [data.exercises]);

  const weeklyStreak = useMemo(
    () => computeWeeklyStreakDays(completedSessions, nowIso),
    [completedSessions, nowIso],
  );

  const lastSessionByRoutineId = useMemo(
    () => buildLastSessionByRoutineId(completedSessions),
    [completedSessions],
  );

  const freshnessByRoutineId = useMemo<Readonly<Record<string, RoutineFreshnessSummary>>>(() => {
    const map: Record<string, RoutineFreshnessSummary> = {};
    for (const routine of userRoutines) {
      map[routine.id] = computeRoutineFreshnessSummary(
        routine,
        completedSessions,
        exercisesById,
        nowIso,
        referenceBodyweightKg,
      );
    }
    return map;
  }, [completedSessions, exercisesById, nowIso, referenceBodyweightKg, userRoutines]);

  const handleOpenShuffle = useCallback(
    (routineId: string) => {
      router.push(`/shuffle/${routineId}` as Href);
    },
    [router],
  );

  const formattedVolume = formatDashboardVolume(totalVolumeKg, unitSystem);
  const formattedSessions = String(totalSessions);
  const formattedDynamicism = avgDynamicism === null ? '—' : String(Math.round(avgDynamicism));
  const dynamicismColor =
    avgDynamicism === null ? colors.text.muted : getDynamicismColor(avgDynamicism, mode);
  const dynamicismIconColor =
    avgDynamicism === null ? colors.icon.default : getDynamicismColor(avgDynamicism, mode);
  const weeklyCountLabel =
    weeklyStreak.completedCount === 1 ? '1 workout' : `${weeklyStreak.completedCount} workouts`;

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
              onPress={() => router.push('/(tabs)/settings' as Href)}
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

        {/* Weekly Streak card (first card per 01-dashboard.png). */}
        <SurfaceCard testID="dashboard-weekly-streak-card" style={{ gap: spacing.lg }}>
          <View style={[styles.streakHeader, { gap: spacing.sm }]}>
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
              {weeklyCountLabel}
            </Text>
          </View>

          <View style={styles.weekRow}>
            {WEEK_DAYS.map((day, index) => {
              const completed = weeklyStreak.activeDays[index] ?? false;
              return (
                <View
                  key={`${day}-${index}`}
                  accessible
                  accessibilityRole="text"
                  accessibilityLabel={`${WEEK_DAY_NAMES[index]}, ${
                    completed ? 'completed' : 'not completed'
                  }`}
                  testID={`dashboard-streak-day-${index}`}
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
                      completed
                        ? { backgroundColor: colors.accent.primary }
                        : {
                            borderColor: colors.track.inactive,
                            borderWidth: borderWidth.focus,
                          },
                    ]}
                  >
                    {completed ? <CheckmarkIcon color={colors.accent.onPrimary} /> : null}
                  </View>
                </View>
              );
            })}
          </View>
        </SurfaceCard>

        {/* 3-Column Stats Tray: Total Volume | Sessions | Avg Dynamicism (numeric only). */}
        <SurfaceCard testID="dashboard-stats-tray" style={styles.statsCard}>
          <View
            accessible
            accessibilityRole="text"
            accessibilityLabel={`Total Volume: ${formattedVolume}`}
            testID="dashboard-metric-volume"
            style={[styles.statCell, { gap: spacing.xs, paddingRight: spacing.sm }]}
          >
            <View style={{ marginBottom: spacing.xs }}>
              <VolumeIcon color={colors.icon.default} />
            </View>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="dashboard-metric-volume-value"
              style={[
                styles.statValue,
                {
                  color: colors.text.primary,
                  fontSize: typography.scale.cardTitle.fontSize,
                  fontWeight: typography.scale.screenTitle.fontWeight,
                  lineHeight: typography.scale.cardTitle.lineHeight,
                },
              ]}
            >
              {formattedVolume}
            </Text>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="dashboard-metric-volume-label"
              style={[
                styles.statLabel,
                {
                  color: colors.text.muted,
                  fontSize: typography.scale.microLabel.fontSize,
                  fontWeight: typography.scale.microLabel.fontWeight,
                  lineHeight: typography.scale.microLabel.lineHeight,
                  letterSpacing: typography.scale.microLabel.letterSpacing,
                  textTransform: typography.scale.microLabel.textTransform,
                },
              ]}
            >
              Total Volume
            </Text>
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

          <View
            accessible
            accessibilityRole="text"
            accessibilityLabel={`Sessions: ${formattedSessions}`}
            testID="dashboard-metric-sessions"
            style={[styles.statCell, { gap: spacing.xs, paddingHorizontal: spacing.sm }]}
          >
            <View style={{ marginBottom: spacing.xs }}>
              <SessionsIcon color={colors.icon.default} />
            </View>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="dashboard-metric-sessions-value"
              style={[
                styles.statValue,
                {
                  color: colors.text.primary,
                  fontSize: typography.scale.screenTitle.fontSize,
                  fontWeight: typography.scale.screenTitle.fontWeight,
                  lineHeight: typography.scale.screenTitle.lineHeight,
                },
              ]}
            >
              {formattedSessions}
            </Text>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="dashboard-metric-sessions-label"
              style={[
                styles.statLabel,
                {
                  color: colors.text.muted,
                  fontSize: typography.scale.microLabel.fontSize,
                  fontWeight: typography.scale.microLabel.fontWeight,
                  lineHeight: typography.scale.microLabel.lineHeight,
                  letterSpacing: typography.scale.microLabel.letterSpacing,
                  textTransform: typography.scale.microLabel.textTransform,
                },
              ]}
            >
              Sessions
            </Text>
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

          <View
            accessible
            accessibilityRole="text"
            accessibilityLabel={
              avgDynamicism === null
                ? 'Average Dynamicism unavailable'
                : `Average Dynamicism: ${formattedDynamicism}`
            }
            testID="dashboard-metric-dynamicism"
            style={[styles.statCell, { gap: spacing.xs, paddingLeft: spacing.sm }]}
          >
            <View style={{ marginBottom: spacing.xs }}>
              <DynamicismIcon color={dynamicismIconColor} />
            </View>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="dashboard-metric-dynamicism-value"
              style={[
                styles.statValue,
                {
                  color: dynamicismColor,
                  fontSize: typography.scale.screenTitle.fontSize,
                  fontWeight: typography.scale.screenTitle.fontWeight,
                  lineHeight: typography.scale.screenTitle.lineHeight,
                },
              ]}
            >
              {formattedDynamicism}
            </Text>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="dashboard-metric-dynamicism-label"
              style={[
                styles.statLabel,
                {
                  color: colors.text.muted,
                  fontSize: typography.scale.microLabel.fontSize,
                  fontWeight: typography.scale.microLabel.fontWeight,
                  lineHeight: typography.scale.microLabel.lineHeight,
                  letterSpacing: typography.scale.microLabel.letterSpacing,
                  textTransform: typography.scale.microLabel.textTransform,
                },
              ]}
            >
              Avg Dynamicism
            </Text>
          </View>
        </SurfaceCard>

        {/* Routines section (replaces "Up Next" — lists all user routines). */}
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

          {!routinesHydrated && userRoutines.length === 0 ? (
            <SurfaceCard
              testID="dashboard-routines-loading-card"
              style={[styles.loadingCard, { gap: spacing.md }]}
            >
              <ActivityIndicator color={colors.text.muted} />
              <Text
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  color: colors.text.muted,
                  fontSize: typography.scale.body.fontSize,
                  fontWeight: typography.scale.body.fontWeight,
                  lineHeight: typography.scale.body.lineHeight,
                }}
              >
                Loading routines…
              </Text>
            </SurfaceCard>
          ) : userRoutines.length === 0 ? (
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
                Create your first routine from scratch or start from an offline template.
              </Text>
              <PrimaryButton
                label="+ New"
                accessibilityLabel="Create new routine"
                fullWidth
                onPress={() => router.push('/routines/new' as Href)}
                testID="dashboard-empty-new-button"
              />
            </SurfaceCard>
          ) : (
            <View style={{ gap: spacing.md }} testID="dashboard-routines-list">
              {userRoutines.map((routine) => {
                const lastSessionIso = Object.hasOwn(lastSessionByRoutineId, routine.id)
                  ? lastSessionByRoutineId[routine.id]
                  : null;
                const lastSessionLabel = formatRelativeDaysAgo(lastSessionIso, nowIso);
                const countLabel = formatExerciseCount(routine.items.length);
                const freshness = Object.hasOwn(freshnessByRoutineId, routine.id)
                  ? freshnessByRoutineId[routine.id]
                  : null;

                return (
                  <SurfaceCard
                    key={routine.id}
                    testID={`dashboard-routine-card-${routine.id}`}
                    style={[styles.routineCard, { gap: spacing.md }]}
                  >
                    <View style={[styles.routineInfo, { gap: spacing.xs }]}>
                      <Text
                        maxFontSizeMultiplier={maxFontScale}
                        testID={`dashboard-routine-name-${routine.id}`}
                        style={{
                          color: colors.text.primary,
                          fontSize: typography.scale.cardTitle.fontSize,
                          fontWeight: typography.scale.cardTitle.fontWeight,
                          lineHeight: typography.scale.cardTitle.lineHeight,
                          letterSpacing: typography.scale.cardTitle.letterSpacing,
                        }}
                      >
                        {routine.name}
                      </Text>
                      <Text
                        maxFontSizeMultiplier={maxFontScale}
                        testID={`dashboard-routine-meta-${routine.id}`}
                        style={{
                          color: colors.text.muted,
                          fontSize: typography.scale.body.fontSize,
                          fontWeight: '400',
                          lineHeight: typography.scale.body.lineHeight,
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {`${countLabel} · Last session ${lastSessionLabel}`}
                      </Text>
                    </View>

                    {freshness?.freshnessBand === 'low' && freshness.lowBandReason !== null ? (
                      <LowDynamicismBadge
                        reason={freshness.lowBandReason}
                        onPress={() => handleOpenShuffle(routine.id)}
                        testID={`dashboard-low-dynamicism-badge-${routine.id}`}
                      />
                    ) : null}

                    <View style={[styles.routineActions, { gap: spacing.sm }]}>
                      <ShuffleButton
                        label="Shuffle"
                        disabled={routine.items.length === 0}
                        accessibilityLabel={`Shuffle ${routine.name}`}
                        onPress={() => handleOpenShuffle(routine.id)}
                        testID={`dashboard-routine-shuffle-${routine.id}`}
                        style={{
                          paddingHorizontal: spacing.lg,
                          paddingVertical: spacing.sm,
                        }}
                      />
                      <PrimaryButton
                        label="Start"
                        accessibilityLabel={`Start workout for ${routine.name}`}
                        onPress={() =>
                          router.push(
                            `/workout/active?routineId=${encodeURIComponent(routine.id)}` as Href,
                          )
                        }
                        testID={`dashboard-routine-start-${routine.id}`}
                        style={{
                          paddingHorizontal: spacing.lg,
                          paddingVertical: spacing.sm,
                        }}
                      />
                    </View>
                  </SurfaceCard>
                );
              })}
            </View>
          )}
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  statCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  statLabel: {
    textAlign: 'center',
  },
  statDivider: {
    alignSelf: 'stretch',
  },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  routineCard: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  routineInfo: {
    width: '100%',
  },
  routineActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
  },
});
