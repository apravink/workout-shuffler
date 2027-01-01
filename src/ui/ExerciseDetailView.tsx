import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Path, Rect, Svg, SvgXml } from 'react-native-svg';

import { getSvgFrameXml, resolveSvgFrameColors, useAppData } from '../data';
import {
  REF_BODYWEIGHT_KG,
  buildExerciseTrendSeries,
  computeExercisePersonalBest,
  kgToLb,
  roundDisplayWeight,
  type Exercise,
  type ExerciseTrendPoint,
  type UnitSystem,
  type WorkoutSession,
} from '../domain';
import { useHistoryStore, usePreferencesStore } from '../store';
import { useTheme } from '../theme';
import { ProgressTrendChart, type TrendMetricPoint } from './ProgressTrendChart';
import { SurfaceCard } from './SurfaceCard';

const FRAME_INTERVAL_MS = 900;
const SWIPE_CAPTURE_THRESHOLD_PX = 10;
const SWIPE_CAPTURE_AXIS_RATIO = 1.2;
const SWIPE_MIN_DISTANCE_PX = 24;
const SWIPE_AXIS_RATIO = 1.5;
const MIN_STAGE_SIZE = 200;
const MAX_STAGE_SIZE = 280;
const STAGE_HORIZONTAL_INSET = 64;

export interface ExerciseDetailViewProps {
  readonly exerciseId: string;
  readonly onBack: () => void;
}

interface ExerciseLoadState {
  readonly exerciseId: string;
  readonly exercise: Exercise | null;
  readonly loading: boolean;
}

interface SessionsLoadState {
  readonly exerciseId: string;
  readonly sessions: readonly WorkoutSession[];
  readonly loading: boolean;
}

interface FrameCursor {
  readonly key: string;
  readonly index: number;
}

function formatDisplayWeightValue(kg: number, unitSystem: UnitSystem): string {
  const converted = unitSystem === 'lb' ? kgToLb(kg) : kg;
  const rounded =
    unitSystem === 'lb' ? roundDisplayWeight(converted, 1) : roundDisplayWeight(converted, 0.1);
  return `${rounded} ${unitSystem}`;
}

function BackChevronIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d="M15 5L8 12L15 19"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function DumbbellFallback({ color, size }: { readonly color: string; readonly size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      <Rect x={2} y={7} width={3} height={10} rx={1} fill={color} />
      <Rect x={5.5} y={5} width={3} height={14} rx={1} fill={color} />
      <Rect x={8.5} y={10.75} width={7} height={2.5} rx={1} fill={color} />
      <Rect x={15.5} y={5} width={3} height={14} rx={1} fill={color} />
      <Rect x={19} y={7} width={3} height={10} rx={1} fill={color} />
    </Svg>
  );
}

export function ExerciseDetailView({ exerciseId, onBack }: ExerciseDetailViewProps) {
  const data = useAppData();
  const { theme } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;
  const touchTargetSize = Math.max(accessibility.minTouchTargetPt, accessibility.minTouchTargetDp);

  const { width: windowWidth } = useWindowDimensions();
  const stageSize = Math.min(
    Math.max(MIN_STAGE_SIZE, windowWidth - STAGE_HORIZONTAL_INSET),
    MAX_STAGE_SIZE,
  );

  const unitSystem = usePreferencesStore((state) => state.preferences.unitSystem);
  const referenceBodyweightKg = usePreferencesStore(
    (state) => state.preferences.referenceBodyweightKg ?? REF_BODYWEIGHT_KG,
  );
  const completedSessions = useHistoryStore((state) => state.completedSessions);

  const [exercisesById, setExercisesById] = useState<Readonly<Record<string, Exercise>>>({});
  const [exerciseState, setExerciseState] = useState<ExerciseLoadState>({
    exerciseId,
    exercise: null,
    loading: exerciseId.length > 0,
  });
  const [sessionsState, setSessionsState] = useState<SessionsLoadState>({
    exerciseId,
    sessions: [],
    loading: exerciseId.length > 0,
  });
  const [osReduceMotion, setOsReduceMotion] = useState(false);

  useEffect(() => {
    let isMounted = true;

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (!isMounted) {
          return;
        }
        setOsReduceMotion(enabled);
      })
      .catch(() => {
        // Ignore unavailable native accessibility query in non-native environments.
      });

    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      if (!isMounted) {
        return;
      }
      setOsReduceMotion(enabled);
    });

    return () => {
      isMounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    data.exercises
      .listAll()
      .then((catalog) => {
        if (!isMounted) {
          return;
        }
        const map: Record<string, Exercise> = {};
        for (const item of catalog) {
          map[item.id] = item;
        }
        setExercisesById(map);
      })
      .catch(() => {
        if (isMounted) {
          setExercisesById({});
        }
      });

    return () => {
      isMounted = false;
    };
  }, [data.exercises]);

  useEffect(() => {
    if (!exerciseId) {
      return undefined;
    }

    let isMounted = true;
    data.exercises
      .getById(exerciseId)
      .then((found) => {
        if (isMounted) {
          setExerciseState({ exerciseId, exercise: found, loading: false });
        }
      })
      .catch(() => {
        if (isMounted) {
          setExerciseState({ exerciseId, exercise: null, loading: false });
        }
      });

    return () => {
      isMounted = false;
    };
  }, [data.exercises, exerciseId]);

  useEffect(() => {
    if (!exerciseId) {
      return undefined;
    }

    let isMounted = true;
    data.sessions
      .listCompleted({ exerciseId })
      .then((loaded) => {
        if (isMounted) {
          setSessionsState({ exerciseId, sessions: loaded, loading: false });
        }
      })
      .catch(() => {
        if (isMounted) {
          setSessionsState((prev) => ({
            exerciseId,
            sessions: prev.exerciseId === exerciseId ? prev.sessions : [],
            loading: false,
          }));
        }
      });

    return () => {
      isMounted = false;
    };
  }, [completedSessions, data.sessions, exerciseId]);

  const exerciseLoading =
    exerciseId.length > 0 && (exerciseState.exerciseId !== exerciseId || exerciseState.loading);
  const exercise =
    exerciseId.length > 0 && exerciseState.exerciseId === exerciseId
      ? exerciseState.exercise
      : null;

  const sessionsLoading =
    exerciseId.length > 0 && (sessionsState.exerciseId !== exerciseId || sessionsState.loading);
  const sessions = useMemo(
    () =>
      exerciseId.length > 0 && sessionsState.exerciseId === exerciseId
        ? sessionsState.sessions
        : [],
    [exerciseId, sessionsState.exerciseId, sessionsState.sessions],
  );

  const resolvedExercisesById = useMemo<Readonly<Record<string, Exercise>>>(() => {
    if (!exercise || Object.hasOwn(exercisesById, exercise.id)) {
      return exercisesById;
    }
    return { ...exercisesById, [exercise.id]: exercise };
  }, [exercise, exercisesById]);

  const e1rmPoints = useMemo<readonly TrendMetricPoint[]>(() => {
    if (!exercise) {
      return [];
    }
    const trendPoints = buildExerciseTrendSeries(
      exercise.id,
      sessions,
      resolvedExercisesById,
      referenceBodyweightKg,
    );
    return trendPoints
      .filter(
        (point): point is ExerciseTrendPoint & { readonly bestE1rmKg: number } =>
          point.bestE1rmKg !== null && Number.isFinite(point.bestE1rmKg),
      )
      .map((point) => ({
        id: point.sessionId,
        performedAt: point.performedAt,
        value: point.bestE1rmKg,
        isShuffleTransition: point.isShuffleTransition,
      }));
  }, [exercise, referenceBodyweightKg, resolvedExercisesById, sessions]);

  const personalBest = useMemo(() => {
    if (!exercise) {
      return null;
    }
    return computeExercisePersonalBest(
      exercise.id,
      sessions,
      new Date().toISOString(),
      exercise,
      referenceBodyweightKg,
    );
  }, [exercise, referenceBodyweightKg, sessions]);

  const trendMetrics = useMemo(
    () => [
      {
        key: 'e1rm',
        label: '1RM',
        points: e1rmPoints,
        formatValue: (value: number) => formatDisplayWeightValue(value, unitSystem),
      },
    ],
    [e1rmPoints, unitSystem],
  );

  const sortedFrames = useMemo(
    () => (exercise ? [...exercise.mediaFrames].sort((a, b) => a.frameIndex - b.frameIndex) : []),
    [exercise],
  );
  const frameCount = sortedFrames.length;
  const framesKey = useMemo(
    () =>
      `${exerciseId}::${sortedFrames.map((frame) => `${frame.frameIndex}:${frame.uri}`).join('|')}`,
    [exerciseId, sortedFrames],
  );

  const [cursor, setCursor] = useState<FrameCursor>({ key: framesKey, index: 0 });
  const activeIndex = cursor.key === framesKey && frameCount > 0 ? cursor.index % frameCount : 0;
  const currentFrame = frameCount > 0 ? sortedFrames[activeIndex] : undefined;
  const canCycle = frameCount > 1;
  const shouldAutoCycle = !osReduceMotion && canCycle;

  useEffect(() => {
    if (!shouldAutoCycle) {
      return undefined;
    }

    const timer = setInterval(() => {
      setCursor((prev) => {
        const baseIndex = prev.key === framesKey ? prev.index : 0;
        return {
          key: framesKey,
          index: (baseIndex + 1) % frameCount,
        };
      });
    }, FRAME_INTERVAL_MS);

    return () => {
      clearInterval(timer);
    };
  }, [activeIndex, frameCount, framesKey, shouldAutoCycle]);

  const stepFrame = useCallback(
    (delta: 1 | -1) => {
      if (frameCount <= 1) {
        return;
      }
      setCursor((prev) => {
        const baseIndex = prev.key === framesKey ? prev.index : 0;
        return {
          key: framesKey,
          index: (baseIndex + delta + frameCount) % frameCount,
        };
      });
    },
    [frameCount, framesKey],
  );

  const stepFrameRef = useRef(stepFrame);
  const frameCountRef = useRef(frameCount);
  useEffect(() => {
    stepFrameRef.current = stepFrame;
    frameCountRef.current = frameCount;
  }, [frameCount, stepFrame]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          frameCountRef.current > 1 &&
          Math.abs(gesture.dx) > SWIPE_CAPTURE_THRESHOLD_PX &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy) * SWIPE_CAPTURE_AXIS_RATIO,
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_evt, gesture) => {
          if (
            frameCountRef.current > 1 &&
            Math.abs(gesture.dx) > SWIPE_MIN_DISTANCE_PX &&
            Math.abs(gesture.dx) > Math.abs(gesture.dy) * SWIPE_AXIS_RATIO
          ) {
            stepFrameRef.current(gesture.dx < 0 ? 1 : -1);
          }
        },
      }),
    [],
  );

  const silhouetteColor = colors.text.primary;
  // DES-004: Surgical Emerald is strictly scoped to the SVG primary-muscle highlight layer.
  const muscleAccentColor = colors.accent.primary;

  const activeThemedXml = useMemo(() => {
    if (!currentFrame) {
      return null;
    }
    const rawXml = getSvgFrameXml(currentFrame.uri);
    if (!rawXml) {
      return null;
    }
    return resolveSvgFrameColors(rawXml, silhouetteColor, muscleAccentColor);
  }, [currentFrame, muscleAccentColor, silhouetteColor]);

  const stageSvgSize = Math.max(0, stageSize - borderWidth.hairline * 2 - spacing.md * 2);
  const fallbackSize = Math.max(48, Math.round(stageSvgSize * 0.45));

  const renderBackButton = () => (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel="Go back"
      onPress={onBack}
      testID="exercise-detail-back"
      style={({ pressed }) => [
        styles.backButton,
        {
          minWidth: touchTargetSize,
          minHeight: touchTargetSize,
          borderRadius: radius.pill,
          backgroundColor: pressed ? colors.bg.surfaceElevated : undefined,
        },
      ]}
    >
      <BackChevronIcon color={colors.text.primary} />
    </Pressable>
  );

  if (exerciseLoading) {
    return (
      <View
        style={[
          styles.screen,
          {
            paddingHorizontal: spacing.layout.screenGutter,
            paddingTop: spacing.sm,
            gap: spacing.layout.sectionGap,
          },
        ]}
        testID="exercise-detail-loading"
      >
        <View style={[styles.header, { gap: spacing.sm }]}>{renderBackButton()}</View>
        <View style={styles.centeredState}>
          <ActivityIndicator color={colors.text.primary} />
        </View>
      </View>
    );
  }

  if (!exercise) {
    return (
      <View
        style={[
          styles.screen,
          {
            paddingHorizontal: spacing.layout.screenGutter,
            paddingTop: spacing.sm,
            gap: spacing.layout.sectionGap,
          },
        ]}
        testID="exercise-detail-not-found"
      >
        <View style={[styles.header, { gap: spacing.sm }]}>{renderBackButton()}</View>
        <SurfaceCard style={styles.emptyCard}>
          <Text
            maxFontSizeMultiplier={maxFontScale}
            style={{
              color: colors.text.secondary,
              fontSize: typography.scale.body.fontSize,
              fontWeight: typography.scale.body.fontWeight,
              lineHeight: typography.scale.body.lineHeight,
              textAlign: 'center',
            }}
          >
            Exercise not found
          </Text>
        </SurfaceCard>
      </View>
    );
  }

  const stageA11yLabel =
    activeThemedXml === null
      ? `${exercise.name}, illustration unavailable`
      : `${exercise.name}, frame ${activeIndex + 1} of ${frameCount}`;

  return (
    <ScrollView
      contentContainerStyle={{
        paddingHorizontal: spacing.layout.screenGutter,
        paddingTop: spacing.sm,
        paddingBottom: spacing['2xl'],
        gap: spacing.layout.sectionGap,
      }}
      showsVerticalScrollIndicator={false}
      testID="exercise-detail-view"
    >
      <View style={[styles.header, { gap: spacing.sm }]}>
        {renderBackButton()}
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={maxFontScale}
          testID="exercise-detail-name"
          style={[
            styles.headerTitle,
            {
              color: colors.text.primary,
              fontSize: typography.scale.screenTitle.fontSize,
              fontWeight: typography.scale.screenTitle.fontWeight,
              lineHeight: typography.scale.screenTitle.lineHeight,
              letterSpacing: typography.scale.screenTitle.letterSpacing,
            },
          ]}
        >
          {exercise.name}
        </Text>
      </View>

      <SurfaceCard testID="exercise-detail-media-card" style={styles.mediaCard}>
        <View
          {...panResponder.panHandlers}
          style={[
            styles.stage,
            {
              width: stageSize,
              height: stageSize,
              backgroundColor: colors.bg.surfaceElevated,
              borderColor: colors.border.hairline,
              borderWidth: borderWidth.hairline,
              borderRadius: radius.card,
            },
          ]}
        >
          {canCycle ? (
            <Pressable
              accessible
              accessibilityRole="button"
              accessibilityLabel={stageA11yLabel}
              accessibilityHint="Tap or swipe to step through movement frames"
              onPress={() => stepFrame(1)}
              style={styles.stagePressable}
              testID="exercise-detail-stage"
            >
              {activeThemedXml !== null ? (
                <SvgXml
                  xml={activeThemedXml}
                  width={stageSvgSize}
                  height={stageSvgSize}
                  color={silhouetteColor}
                  accessible={false}
                />
              ) : (
                <DumbbellFallback color={colors.icon.muted} size={fallbackSize} />
              )}
            </Pressable>
          ) : (
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel={stageA11yLabel}
              style={styles.stagePressable}
              testID="exercise-detail-stage"
            >
              {activeThemedXml !== null ? (
                <SvgXml
                  xml={activeThemedXml}
                  width={stageSvgSize}
                  height={stageSvgSize}
                  color={silhouetteColor}
                  accessible={false}
                />
              ) : (
                <DumbbellFallback color={colors.icon.muted} size={fallbackSize} />
              )}
            </View>
          )}
        </View>
      </SurfaceCard>

      {!sessionsLoading && e1rmPoints.length >= 1 ? (
        <ProgressTrendChart
          testID="exercise-detail-1rm-chart"
          title="1RM OVER TIME"
          metrics={trendMetrics}
        />
      ) : null}

      <View style={{ gap: spacing.sm }} testID="exercise-detail-history-section">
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
          PERSONAL BEST
        </Text>

        {sessionsLoading ? (
          <View style={[styles.centeredState, { paddingVertical: spacing.lg }]}>
            <ActivityIndicator color={colors.text.primary} />
          </View>
        ) : personalBest === null ? (
          <SurfaceCard testID="exercise-detail-empty-history" style={styles.emptyCard}>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.body.fontSize,
                fontWeight: typography.scale.body.fontWeight,
                lineHeight: typography.scale.body.lineHeight,
                textAlign: 'center',
              }}
            >
              No workouts logged yet
            </Text>
          </SurfaceCard>
        ) : (
          <SurfaceCard testID="exercise-detail-pr-card">
            <View style={styles.prRow}>
              <View style={[styles.prColumn, { gap: spacing.xs, paddingRight: spacing.md }]}>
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
                  EST. 1RM
                </Text>
                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  testID="exercise-detail-pr-1rm"
                  style={{
                    color: colors.text.primary,
                    fontSize: typography.scale.screenTitle.fontSize,
                    fontWeight: typography.scale.screenTitle.fontWeight,
                    lineHeight: typography.scale.screenTitle.lineHeight,
                    letterSpacing: typography.scale.screenTitle.letterSpacing,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {formatDisplayWeightValue(personalBest.bestE1rmKg, unitSystem)}
                </Text>
                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  style={[styles.prCaption, { color: colors.text.muted }]}
                >
                  {personalBest.isBodyweightOnly
                    ? `from BW × ${personalBest.sourceReps}`
                    : `from ${formatDisplayWeightValue(personalBest.sourceWeightKg, unitSystem)} × ${personalBest.sourceReps}`}
                </Text>
              </View>

              <View
                style={{
                  width: borderWidth.hairline,
                  backgroundColor: colors.border.hairline,
                }}
              />

              <View style={[styles.prColumn, { gap: spacing.xs, paddingLeft: spacing.md }]}>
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
                  DAYS SINCE
                </Text>
                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  testID="exercise-detail-pr-days"
                  style={{
                    color: colors.text.primary,
                    fontSize: typography.scale.screenTitle.fontSize,
                    fontWeight: typography.scale.screenTitle.fontWeight,
                    lineHeight: typography.scale.screenTitle.lineHeight,
                    letterSpacing: typography.scale.screenTitle.letterSpacing,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {`${personalBest.daysSince} ${personalBest.daysSince === 1 ? 'day' : 'days'}`}
                </Text>
              </View>
            </View>
          </SurfaceCard>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerTitle: {
    flex: 1,
    minWidth: 0,
  },
  centeredState: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaCard: {
    alignItems: 'center',
  },
  stage: {
    alignSelf: 'center',
    aspectRatio: 1,
    overflow: 'hidden',
  },
  stagePressable: {
    flex: 1,
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  prRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  prColumn: {
    flex: 1,
    minWidth: 0,
  },
  prCaption: {
    fontSize: 13,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
});
