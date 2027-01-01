import { useRouter, useSegments, type Href } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppData } from '../data';
import {
  formatClockSeconds,
  getRemainingRestSeconds,
  REF_BODYWEIGHT_KG,
  type Exercise,
} from '../domain';
import {
  useActiveWorkoutStore,
  useHistoryStore,
  usePreferencesStore,
  useRoutineStore,
} from '../store';
import { computeActiveElapsedSeconds } from '../store/useActiveWorkoutStore';
import { useTheme } from '../theme';
import { PrimaryButton } from './PrimaryButton';
import { SecondaryButton } from './SecondaryButton';
import { SurfaceCard } from './SurfaceCard';

const REST_DECREASE_SECONDS = 15;
const REST_INCREASE_SECONDS = 30;

export interface GlobalActiveWorkoutBarProps {
  readonly testID?: string;
}

/**
 * Persistent full-width bottom bar docked below the stack navigator while an
 * `in_progress` workout exists (hidden on `/workout/active` and `/onboarding`).
 * Uses sibling hit-targets rather than nested Pressables so blank-area taps
 * return to the active session consistently on both native and web.
 */
export function GlobalActiveWorkoutBar({
  testID = 'global-active-workout-bar',
}: GlobalActiveWorkoutBarProps) {
  const { theme } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const segments = useSegments() as readonly string[];
  const data = useAppData();

  const activeSession = useActiveWorkoutStore((state) => state.activeSession);
  const restTimer = useActiveWorkoutStore((state) => state.restTimer);
  const isSessionPaused = useActiveWorkoutStore((state) => state.isSessionPaused);
  const pauseStartedAtMs = useActiveWorkoutStore((state) => state.pauseStartedAtMs);
  const pausedTotalMs = useActiveWorkoutStore((state) => state.pausedTotalMs);
  const toggleSessionPause = useActiveWorkoutStore((state) => state.toggleSessionPause);
  const startRest = useActiveWorkoutStore((state) => state.startRest);
  const pauseRest = useActiveWorkoutStore((state) => state.pauseRest);
  const clearRest = useActiveWorkoutStore((state) => state.clearRest);
  const finishWorkout = useActiveWorkoutStore((state) => state.finishWorkout);

  const userRoutines = useRoutineStore((state) => state.userRoutines);
  const referenceBodyweightKg = usePreferencesStore(
    (state) => state.preferences.referenceBodyweightKg ?? REF_BODYWEIGHT_KG,
  );

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [finishModalVisible, setFinishModalVisible] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const finishingRef = useRef(false);

  const isHiddenRoute =
    (segments[0] === 'workout' && segments[1] === 'active') || segments[0] === 'onboarding';
  const isVisible =
    activeSession !== null && activeSession.status === 'in_progress' && !isHiddenRoute;

  useEffect(() => {
    if (!isVisible) {
      setFinishModalVisible(false);
      setActionError(null);
      return;
    }

    setNowMs(Date.now());
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        setNowMs(Date.now());
      }
    });

    return () => {
      clearInterval(interval);
      appStateSub.remove();
    };
  }, [isVisible]);

  const routineLabel = useMemo(() => {
    if (!activeSession?.sourceRoutineId) {
      return 'Workout';
    }
    const matched = userRoutines.find((routine) => routine.id === activeSession.sourceRoutineId);
    const trimmed = matched?.name.trim() ?? '';
    return trimmed.length > 0 ? trimmed : 'Workout';
  }, [activeSession?.sourceRoutineId, userRoutines]);

  const { completedSets, uncheckedSets } = useMemo(() => {
    if (!activeSession) {
      return { completedSets: 0, uncheckedSets: 0 };
    }
    let done = 0;
    let remaining = 0;
    for (const exercise of activeSession.exercises) {
      for (const setItem of exercise.sets) {
        if (setItem.completed) {
          done += 1;
        } else {
          remaining += 1;
        }
      }
    }
    return { completedSets: done, uncheckedSets: remaining };
  }, [activeSession]);

  const handleReturn = useCallback(() => {
    setFinishModalVisible(false);
    setActionError(null);
    router.push('/workout/active' as Href);
  }, [router]);

  const handleTogglePause = useCallback(() => {
    const now = Date.now();
    toggleSessionPause(now);
    setNowMs(now);
  }, [toggleSessionPause]);

  const handleAdjustRest = useCallback(
    (deltaSeconds: number) => {
      const currentNow = Date.now();
      const remaining = getRemainingRestSeconds(restTimer, currentNow);
      const nextSeconds = Math.max(0, remaining + deltaSeconds);
      if (nextSeconds <= 0) {
        clearRest();
      } else {
        const shouldStayPaused = !restTimer.isRunning && remaining > 0;
        startRest(nextSeconds);
        if (shouldStayPaused) {
          pauseRest();
        }
      }
      setNowMs(currentNow);
    },
    [clearRest, pauseRest, restTimer, startRest],
  );

  const handleSkipRest = useCallback(() => {
    clearRest();
    setNowMs(Date.now());
  }, [clearRest]);

  const executeFinish = useCallback(async () => {
    if (finishingRef.current || !activeSession) {
      return;
    }
    finishingRef.current = true;
    setIsFinishing(true);
    setActionError(null);
    try {
      const allExercises = await data.exercises.listAll();
      const exercisesById: Record<string, Exercise> = {};
      for (const exercise of allExercises) {
        exercisesById[exercise.id] = exercise;
      }
      const completedSessions = useHistoryStore.getState().completedSessions;
      const finished = await finishWorkout({
        exercisesById,
        priorCompletedSessions: completedSessions,
        referenceBodyweightKg,
      });
      if (finished) {
        setFinishModalVisible(false);
        router.replace(`/workout/summary/${encodeURIComponent(finished.id)}` as Href);
      }
    } catch {
      setActionError('Could not finish workout. Your logged sets are still saved.');
    } finally {
      finishingRef.current = false;
      setIsFinishing(false);
    }
  }, [activeSession, data.exercises, finishWorkout, referenceBodyweightKg, router]);

  const handleFinishPress = useCallback(() => {
    if (finishingRef.current || !activeSession) {
      return;
    }
    setActionError(null);
    if (completedSets >= 1 && uncheckedSets === 0) {
      void executeFinish();
      return;
    }
    setFinishModalVisible(true);
  }, [activeSession, completedSets, executeFinish, uncheckedSets]);

  if (!isVisible) {
    return null;
  }

  const minTouchSize =
    Platform.OS === 'android' ? accessibility.minTouchTargetDp : accessibility.minTouchTargetPt;
  const elapsedSeconds = computeActiveElapsedSeconds(
    { activeSession, isSessionPaused, pauseStartedAtMs, pausedTotalMs },
    nowMs,
  );
  const remainingRestSeconds = getRemainingRestSeconds(restTimer, nowMs);
  const showRestControls = remainingRestSeconds > 0 || restTimer.pausedRemainingMs !== null;
  const restDisplay = showRestControls ? formatClockSeconds(remainingRestSeconds) : '--:--';
  const elapsedDisplay = formatClockSeconds(elapsedSeconds);
  const statusLabel = isSessionPaused ? 'Paused' : routineLabel;
  const isEmptySession = completedSets === 0;

  return (
    <>
      <View
        style={[
          styles.container,
          {
            backgroundColor: colors.bg.surfaceElevated,
            borderTopColor: colors.border.strong,
            borderTopWidth: borderWidth.hairline,
            paddingTop: spacing.sm,
            paddingBottom: Math.max(insets.bottom, spacing.sm),
            paddingHorizontal: spacing.layout.screenGutter,
            gap: spacing.sm,
          },
        ]}
        testID={testID}
      >
        {/* Sibling backdrop hit target so taps on blank bar padding or gaps return to the session. */}
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          onPress={handleReturn}
          style={StyleSheet.absoluteFill}
        />

        {/* Row 1: Return-to-workout status bar */}
        <Pressable
          accessible
          accessibilityLabel={`Return to active workout, ${statusLabel}, elapsed ${elapsedDisplay}, rest ${restDisplay}`}
          accessibilityRole="button"
          onPress={handleReturn}
          style={({ pressed }) => [
            styles.topRow,
            {
              minHeight: minTouchSize,
              borderRadius: radius.sm,
              opacity: pressed ? 0.78 : 1,
              gap: spacing.md,
            },
          ]}
          testID="global-workout-bar-return"
        >
          <View style={[styles.leftCluster, { gap: spacing.sm }]}>
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: isSessionPaused
                    ? colors.status.destructive
                    : colors.accent.primary,
                  borderRadius: radius.pill,
                },
              ]}
              testID="global-workout-status-dot"
            />
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={[
                styles.tabularText,
                {
                  color: colors.text.primary,
                  fontSize: typography.scale.tableValue.fontSize,
                  fontWeight: '700',
                  lineHeight: typography.scale.tableValue.lineHeight,
                },
              ]}
              testID="global-workout-elapsed"
            >
              {elapsedDisplay}
            </Text>
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              numberOfLines={1}
              style={[
                styles.routineLabel,
                {
                  color: colors.text.muted,
                  fontSize: typography.scale.body.fontSize - 2,
                  fontWeight: '500',
                  lineHeight: typography.scale.body.lineHeight - 2,
                },
              ]}
            >
              {statusLabel}
            </Text>
          </View>

          <Text
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            style={[
              styles.tabularText,
              {
                color: colors.text.secondary,
                fontSize: typography.scale.microLabel.fontSize + 1,
                fontWeight: '600',
                lineHeight: typography.scale.microLabel.lineHeight + 2,
                letterSpacing: typography.scale.microLabel.letterSpacing,
              },
            ]}
            testID="global-workout-rest-timer"
          >
            {`REST ${restDisplay}`}
          </Text>
        </Pressable>

        {actionError && !finishModalVisible ? (
          <Text
            accessibilityRole="alert"
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            style={{
              color: colors.text.secondary,
              fontSize: typography.scale.microLabel.fontSize + 1,
              fontWeight: '500',
              lineHeight: typography.scale.microLabel.lineHeight + 2,
            }}
          >
            {actionError}
          </Text>
        ) : null}

        {/* Row 2: Compact controls; box-none lets blank gaps fall through to the sibling backdrop. */}
        <View pointerEvents="box-none" style={[styles.actionRow, { gap: spacing.xs }]}>
          {showRestControls ? (
            <View pointerEvents="box-none" style={[styles.restControls, { gap: spacing.xs }]}>
              <Pressable
                accessible
                accessibilityLabel="Decrease rest timer by 15 seconds"
                accessibilityRole="button"
                onPress={() => handleAdjustRest(-REST_DECREASE_SECONDS)}
                style={({ pressed }) => [
                  styles.restPill,
                  {
                    minHeight: minTouchSize,
                    minWidth: minTouchSize,
                    borderRadius: radius.pill,
                    borderWidth: borderWidth.hairline,
                    borderColor: colors.border.hairline,
                    backgroundColor: pressed ? colors.bg.canvas : colors.bg.surface,
                    paddingHorizontal: spacing.sm,
                  },
                ]}
                testID="global-workout-rest-minus"
              >
                <Text
                  maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                  style={[
                    styles.tabularText,
                    {
                      color: colors.text.primary,
                      fontSize: typography.scale.microLabel.fontSize + 2,
                      fontWeight: '600',
                    },
                  ]}
                >
                  -15s
                </Text>
              </Pressable>

              <Pressable
                accessible
                accessibilityLabel="Increase rest timer by 30 seconds"
                accessibilityRole="button"
                onPress={() => handleAdjustRest(REST_INCREASE_SECONDS)}
                style={({ pressed }) => [
                  styles.restPill,
                  {
                    minHeight: minTouchSize,
                    minWidth: minTouchSize,
                    borderRadius: radius.pill,
                    borderWidth: borderWidth.hairline,
                    borderColor: colors.border.hairline,
                    backgroundColor: pressed ? colors.bg.canvas : colors.bg.surface,
                    paddingHorizontal: spacing.sm,
                  },
                ]}
                testID="global-workout-rest-plus"
              >
                <Text
                  maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                  style={[
                    styles.tabularText,
                    {
                      color: colors.text.primary,
                      fontSize: typography.scale.microLabel.fontSize + 2,
                      fontWeight: '600',
                    },
                  ]}
                >
                  +30s
                </Text>
              </Pressable>

              <Pressable
                accessible
                accessibilityLabel="Skip rest timer"
                accessibilityRole="button"
                onPress={handleSkipRest}
                style={({ pressed }) => [
                  styles.restPill,
                  {
                    minHeight: minTouchSize,
                    minWidth: minTouchSize,
                    borderRadius: radius.pill,
                    borderWidth: borderWidth.hairline,
                    borderColor: colors.border.hairline,
                    backgroundColor: pressed ? colors.bg.canvas : colors.bg.surface,
                    paddingHorizontal: spacing.sm,
                  },
                ]}
                testID="global-workout-rest-skip"
              >
                <Text
                  maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                  style={{
                    color: colors.text.secondary,
                    fontSize: typography.scale.microLabel.fontSize + 2,
                    fontWeight: '600',
                  }}
                >
                  Skip
                </Text>
              </Pressable>
            </View>
          ) : null}

          <View pointerEvents="none" style={styles.flexSpacer} />

          <View pointerEvents="box-none" style={[styles.primaryActions, { gap: spacing.xs }]}>
            <PrimaryButton
              accessibilityLabel={isSessionPaused ? 'Resume workout' : 'Pause workout'}
              label={isSessionPaused ? 'RESUME' : 'PAUSE'}
              onPress={handleTogglePause}
              style={{
                minHeight: minTouchSize,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.xs,
              }}
              testID="global-workout-pause-button"
            />
            <SecondaryButton
              accessibilityLabel="Finish workout"
              disabled={isFinishing}
              label="FINISH"
              onPress={handleFinishPress}
              style={{
                minHeight: minTouchSize,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.xs,
              }}
              testID="global-workout-finish-button"
            />
          </View>
        </View>
      </View>

      <Modal
        animationType="fade"
        onRequestClose={() => {
          if (!isFinishing) {
            setFinishModalVisible(false);
          }
        }}
        transparent
        visible={finishModalVisible}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            accessible={false}
            importantForAccessibility="no"
            onPress={() => {
              if (!isFinishing) {
                setFinishModalVisible(false);
              }
            }}
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg.canvas, opacity: 0.78 }]}
          />
          <SurfaceCard
            elevated
            style={[
              styles.modalCard,
              {
                borderColor: colors.border.strong,
                gap: spacing.md,
                marginHorizontal: spacing.layout.screenGutter,
              },
            ]}
            testID="global-workout-finish-modal"
          >
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.primary,
                fontSize: typography.scale.screenTitle.fontSize,
                fontWeight: typography.scale.screenTitle.fontWeight,
              }}
            >
              {isEmptySession ? 'Finish Empty Workout?' : 'Finish Workout?'}
            </Text>
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.body.fontSize,
                lineHeight: typography.scale.body.lineHeight,
              }}
            >
              {isEmptySession
                ? 'No sets have been completed yet. Finish this empty session or return to keep logging.'
                : `You have ${uncheckedSets} unchecked ${uncheckedSets === 1 ? 'set' : 'sets'}. Finish now or return to your session.`}
            </Text>

            {actionError ? (
              <Text
                accessibilityRole="alert"
                maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                style={{
                  color: colors.text.primary,
                  fontSize: typography.scale.body.fontSize - 1,
                  lineHeight: typography.scale.body.lineHeight,
                }}
              >
                {actionError}
              </Text>
            ) : null}

            <View style={[styles.modalActions, { gap: spacing.sm, marginTop: spacing.xs }]}>
              <PrimaryButton
                disabled={isFinishing}
                fullWidth
                label={
                  isFinishing ? 'Finishing…' : isEmptySession ? 'Finish Empty' : 'Finish Workout'
                }
                onPress={() => {
                  void executeFinish();
                }}
                testID="global-workout-finish-confirm"
              />
              <SecondaryButton
                disabled={isFinishing}
                fullWidth
                label="Return to Session"
                onPress={handleReturn}
                testID="global-workout-finish-return"
              />
              <SecondaryButton
                disabled={isFinishing}
                fullWidth
                label="Cancel"
                onPress={() => {
                  setActionError(null);
                  setFinishModalVisible(false);
                }}
                testID="global-workout-finish-cancel"
              />
            </View>
          </SurfaceCard>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  actionRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  container: {
    position: 'relative',
    width: '100%',
  },
  flexSpacer: {
    flex: 1,
    minWidth: 0,
  },
  leftCluster: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    minWidth: 0,
  },
  modalActions: {
    width: '100%',
  },
  modalBackdrop: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  modalCard: {
    maxWidth: 420,
    width: '100%',
  },
  primaryActions: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 0,
  },
  restControls: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 0,
  },
  restPill: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  routineLabel: {
    flexShrink: 1,
  },
  statusDot: {
    height: 8,
    width: 8,
  },
  tabularText: {
    fontVariant: ['tabular-nums'],
  },
  topRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
  },
});
