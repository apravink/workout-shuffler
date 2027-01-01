import { useRouter, type Href } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppData } from '../../src/data';
import type { Routine } from '../../src/domain';
import { useRoutineStore } from '../../src/store';
import { useTheme } from '../../src/theme';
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

export default function RoutinesScreen() {
  const router = useRouter();
  const data = useAppData();
  const { theme } = useTheme();
  const { colors, typography, spacing, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  const userRoutines = useRoutineStore((state) => state.userRoutines);
  const hydrated = useRoutineStore((state) => state.hydrated);
  const repo = useRoutineStore((state) => state.repo);
  const hydrate = useRoutineStore((state) => state.hydrate);

  const [musclesByExerciseId, setMusclesByExerciseId] = useState<
    Readonly<Record<string, readonly string[]>>
  >({});

  useEffect(() => {
    if (!hydrated || repo !== data.routines) {
      void hydrate(data.routines);
    }
  }, [data.routines, hydrate, hydrated, repo]);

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
                        Last session: — · Last shuffle: —
                      </Text>
                    </View>

                    {/* Dynamicism score slot is neutral '—' in Spec 03; wired live in Spec 05. */}
                    <View
                      accessible
                      accessibilityRole="text"
                      accessibilityLabel={`Dynamicism score unavailable for ${routine.name}`}
                      testID={`routine-dynamicism-${routine.id}`}
                      style={[styles.dynamicismBadge, { gap: spacing.xs }]}
                    >
                      <Text
                        maxFontSizeMultiplier={maxFontScale}
                        style={{
                          color: colors.text.muted,
                          fontSize: typography.scale.screenTitle.fontSize,
                          fontWeight: typography.scale.screenTitle.fontWeight,
                          lineHeight: typography.scale.screenTitle.lineHeight,
                          letterSpacing: typography.scale.screenTitle.letterSpacing,
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        —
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
