import { useFocusEffect, useRouter, type Href } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppData } from '../../src/data';
import { formatRelativeDaysAgo, type Routine, type WorkoutSession } from '../../src/domain';
import { useHistoryStore, useRoutineStore } from '../../src/store';
import { getDynamicismColor, useTheme } from '../../src/theme';
import {
  PrimaryButton,
  ScreenHeader,
  SecondaryButton,
  ShuffleButton,
  SurfaceCard,
} from '../../src/ui';

const MAX_MUSCLE_SUMMARY_COUNT = 3;

function formatMuscleLabel(slug: string): string {
  return slug
    .split('_')
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function getRoutineMuscleSummary(
  routine: Routine,
  musclesByExerciseId: Readonly<Record<string, readonly string[]>>,
): string {
  const seen = new Set<string>();
  const labels: string[] = [];

  for (const item of routine.items) {
    const primaryMuscles = musclesByExerciseId[item.exerciseId];
    if (!primaryMuscles) {
      continue;
    }
    for (const muscle of primaryMuscles) {
      const formatted = formatMuscleLabel(muscle);
      if (formatted.length > 0 && !seen.has(formatted)) {
        seen.add(formatted);
        labels.push(formatted);
        if (labels.length >= MAX_MUSCLE_SUMMARY_COUNT) {
          return labels.join(', ');
        }
      }
    }
  }

  return labels.join(', ');
}

function formatExerciseCount(count: number): string {
  return count === 1 ? '1 exercise' : `${count} exercises`;
}

interface RoutineHistoryMeta {
  readonly lastSessionIso: string | null;
  readonly lastSessionMs: number;
  readonly lastShuffleIso: string | null;
  readonly lastShuffleMs: number;
  readonly latestDynamicismScore: number | null;
  readonly latestDynamicismMs: number;
}

function buildRoutineHistoryMetaById(
  completedSessions: readonly WorkoutSession[],
): Readonly<Record<string, RoutineHistoryMeta>> {
  const metaById: Record<string, RoutineHistoryMeta> = {};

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
    const existing = Object.hasOwn(metaById, routineId)
      ? metaById[routineId]
      : {
          lastSessionIso: null,
          lastSessionMs: -Infinity,
          lastShuffleIso: null,
          lastShuffleMs: -Infinity,
          latestDynamicismScore: null,
          latestDynamicismMs: -Infinity,
        };

    const hasSwap =
      session.shuffleMetadata?.changes.some(
        (change) => change.changeType === 'swapped' || change.changeType === 'superset_swap',
      ) ?? false;

    const nextLastSessionIso = ms > existing.lastSessionMs ? iso : existing.lastSessionIso;
    const nextLastSessionMs = ms > existing.lastSessionMs ? ms : existing.lastSessionMs;
    const nextLastShuffleIso =
      hasSwap && ms > existing.lastShuffleMs ? iso : existing.lastShuffleIso;
    const nextLastShuffleMs = hasSwap && ms > existing.lastShuffleMs ? ms : existing.lastShuffleMs;
    const nextLatestDynamicismScore =
      session.dynamicismScore !== null && ms > existing.latestDynamicismMs
        ? session.dynamicismScore
        : existing.latestDynamicismScore;
    const nextLatestDynamicismMs =
      session.dynamicismScore !== null && ms > existing.latestDynamicismMs
        ? ms
        : existing.latestDynamicismMs;

    metaById[routineId] = {
      lastSessionIso: nextLastSessionIso,
      lastSessionMs: nextLastSessionMs,
      lastShuffleIso: nextLastShuffleIso,
      lastShuffleMs: nextLastShuffleMs,
      latestDynamicismScore: nextLatestDynamicismScore,
      latestDynamicismMs: nextLatestDynamicismMs,
    };
  }

  return metaById;
}

export default function RoutinesScreen() {
  const router = useRouter();
  const data = useAppData();
  const { theme, mode } = useTheme();
  const { colors, typography, spacing, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  const userRoutines = useRoutineStore((state) => state.userRoutines);
  const hydrated = useRoutineStore((state) => state.hydrated);
  const repo = useRoutineStore((state) => state.repo);
  const hydrate = useRoutineStore((state) => state.hydrate);

  const completedSessions = useHistoryStore((state) => state.completedSessions);
  const historyHydrated = useHistoryStore((state) => state.hydrated);
  const sessionRepo = useHistoryStore((state) => state.sessionRepo);
  const exerciseRepo = useHistoryStore((state) => state.exerciseRepo);
  const hydrateHistory = useHistoryStore((state) => state.hydrate);

  const [nowIso, setNowIso] = useState(() => new Date().toISOString());

  useFocusEffect(
    useCallback(() => {
      setNowIso(new Date().toISOString());
    }, []),
  );

  const [musclesByExerciseId, setMusclesByExerciseId] = useState<
    Readonly<Record<string, readonly string[]>>
  >({});

  useEffect(() => {
    if (!hydrated || repo !== data.routines) {
      void hydrate(data.routines);
    }
  }, [data.routines, hydrate, hydrated, repo]);

  useEffect(() => {
    if (!historyHydrated || sessionRepo !== data.sessions || exerciseRepo !== data.exercises) {
      void hydrateHistory(data.sessions, data.exercises);
    }
  }, [data.exercises, data.sessions, exerciseRepo, historyHydrated, hydrateHistory, sessionRepo]);

  const routineHistoryMetaById = useMemo(
    () => buildRoutineHistoryMetaById(completedSessions),
    [completedSessions],
  );

  useEffect(() => {
    const uniqueIds = Array.from(
      new Set(userRoutines.flatMap((routine) => routine.items.map((item) => item.exerciseId))),
    );
    if (uniqueIds.length === 0) {
      return;
    }

    let active = true;
    void data.exercises
      .getManyByIds(uniqueIds)
      .then((exercises) => {
        if (!active) {
          return;
        }
        const nextMap: Record<string, readonly string[]> = {};
        for (const exercise of exercises) {
          nextMap[exercise.id] = exercise.primaryMuscles;
        }
        setMusclesByExerciseId(nextMap);
      })
      .catch(() => {
        // Muscle summary is decorative metadata; silently omit if lookup fails.
      });

    return () => {
      active = false;
    };
  }, [data.exercises, userRoutines]);

  const handleNewRoutine = () => {
    router.push('/routines/new' as Href);
  };

  const handleOpenEditor = (routineId: string) => {
    router.push(`/routines/${routineId}` as Href);
  };

  const handleOpenShuffle = (routineId: string) => {
    router.push(`/shuffle/${routineId}` as Href);
  };

  // Routes to the routine editor until Spec 04 wires the active workout logger route.
  const handleStartRoutine = (routineId: string) => {
    router.push(`/routines/${routineId}` as Href);
  };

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
          testID="routines-header"
          right={
            <PrimaryButton
              label="+ New"
              onPress={handleNewRoutine}
              accessibilityLabel="Create new routine"
              testID="routines-new-button"
              style={{
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
              }}
            />
          }
        />

        {!hydrated && userRoutines.length === 0 ? (
          <SurfaceCard testID="routines-loading-card" style={styles.loadingCard}>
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
              Tap + New to build a routine from scratch or start from an offline template.
            </Text>
            <PrimaryButton
              label="+ New Routine"
              onPress={handleNewRoutine}
              accessibilityLabel="Create a new routine"
              fullWidth
              testID="routines-empty-new-button"
            />
          </SurfaceCard>
        ) : (
          <View style={{ gap: spacing.layout.sectionGap }} testID="routines-list">
            {userRoutines.map((routine) => {
              const countLabel = formatExerciseCount(routine.items.length);
              const muscleSummary = getRoutineMuscleSummary(routine, musclesByExerciseId);
              const subtitle =
                muscleSummary.length > 0 ? `${countLabel} · ${muscleSummary}` : countLabel;
              const historyMeta = Object.hasOwn(routineHistoryMetaById, routine.id)
                ? routineHistoryMetaById[routine.id]
                : null;
              const lastSessionText = historyMeta?.lastSessionIso
                ? formatRelativeDaysAgo(historyMeta.lastSessionIso, nowIso)
                : '—';
              const lastShuffleText = historyMeta?.lastShuffleIso
                ? formatRelativeDaysAgo(historyMeta.lastShuffleIso, nowIso)
                : '—';
              const dynamicismScore = historyMeta?.latestDynamicismScore ?? null;
              const dynamicismLabel =
                dynamicismScore === null ? '—' : String(Math.round(dynamicismScore));
              const dynamicismColor =
                dynamicismScore === null
                  ? colors.text.muted
                  : getDynamicismColor(dynamicismScore, mode);
              const dynamicismA11yLabel =
                dynamicismScore === null
                  ? `Dynamicism score unavailable for ${routine.name}`
                  : `Dynamicism score ${dynamicismLabel} for ${routine.name}`;

              return (
                <SurfaceCard
                  key={routine.id}
                  testID={`routine-card-${routine.id}`}
                  style={{ gap: spacing.md }}
                >
                  <View style={[styles.cardHeader, { gap: spacing.md }]}>
                    <View style={[styles.cardTitleBlock, { gap: spacing.xs }]}>
                      <Text
                        maxFontSizeMultiplier={maxFontScale}
                        testID={`routine-name-${routine.id}`}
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
                        testID={`routine-summary-${routine.id}`}
                        style={{
                          color: colors.text.secondary,
                          fontSize: typography.scale.body.fontSize,
                          fontWeight: typography.scale.body.fontWeight,
                          lineHeight: typography.scale.body.lineHeight,
                        }}
                      >
                        {subtitle}
                      </Text>
                      <Text
                        maxFontSizeMultiplier={maxFontScale}
                        testID={`routine-meta-${routine.id}`}
                        style={{
                          color: colors.text.muted,
                          fontSize: typography.scale.body.fontSize,
                          fontWeight: '400',
                          lineHeight: typography.scale.body.lineHeight,
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {`Last session: ${lastSessionText} · Last shuffle: ${lastShuffleText}`}
                      </Text>
                    </View>

                    <View
                      accessible
                      accessibilityRole="text"
                      accessibilityLabel={dynamicismA11yLabel}
                      testID={`routine-dynamicism-${routine.id}`}
                      style={[styles.dynamicismBadge, { gap: spacing.xs }]}
                    >
                      <Text
                        maxFontSizeMultiplier={maxFontScale}
                        testID={`routine-dynamicism-value-${routine.id}`}
                        style={{
                          color: dynamicismColor,
                          fontSize: typography.scale.screenTitle.fontSize,
                          fontWeight: typography.scale.screenTitle.fontWeight,
                          lineHeight: typography.scale.screenTitle.lineHeight,
                          letterSpacing: typography.scale.screenTitle.letterSpacing,
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {dynamicismLabel}
                      </Text>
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
                        DYN
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.actionsRow, { gap: spacing.sm }]}>
                    <SecondaryButton
                      label="Edit"
                      onPress={() => handleOpenEditor(routine.id)}
                      accessibilityLabel={`Edit ${routine.name}`}
                      testID={`routine-edit-button-${routine.id}`}
                      style={{
                        marginRight: 'auto',
                        paddingHorizontal: spacing.lg,
                        paddingVertical: spacing.sm,
                      }}
                    />
                    <ShuffleButton
                      label="Shuffle"
                      onPress={() => handleOpenShuffle(routine.id)}
                      disabled={routine.items.length === 0}
                      accessibilityLabel={`Shuffle ${routine.name}`}
                      testID={`routine-shuffle-button-${routine.id}`}
                      style={{
                        paddingHorizontal: spacing.lg,
                        paddingVertical: spacing.sm,
                      }}
                    />
                    <PrimaryButton
                      label="Start"
                      onPress={() => handleStartRoutine(routine.id)}
                      accessibilityLabel={`Start ${routine.name}`}
                      testID={`routine-start-button-${routine.id}`}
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
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  loadingCard: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'center',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  cardTitleBlock: {
    flex: 1,
    minWidth: 0,
  },
  dynamicismBadge: {
    alignItems: 'center',
    flexShrink: 0,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
});
