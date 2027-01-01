import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  buildExerciseHistory,
  formatExerciseHistorySet,
  type Exercise,
  type ExerciseHistoryEntry,
  type MediaFrame,
  type Routine,
  type WorkoutSession,
} from '../domain';
import { useHistoryStore, usePreferencesStore, useRoutineStore } from '../store';
import { useTheme } from '../theme';
import { SurfaceCard } from './SurfaceCard';

const FRAME_INTERVAL_MS = 900;
const SWIPE_CAPTURE_THRESHOLD_PX = 10;
const SWIPE_CAPTURE_AXIS_RATIO = 1.2;
const SWIPE_MIN_DISTANCE_PX = 24;
const SWIPE_AXIS_RATIO = 1.5;
const MIN_STAGE_SIZE = 200;
const MAX_STAGE_SIZE = 280;
const STAGE_HORIZONTAL_INSET = 64;
const THUMBNAIL_SIZE = 52;

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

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

interface PlaybackState {
  readonly key: string;
  readonly playing: boolean;
}

function formatHistoryDate(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    return '—';
  }
  const date = new Date(ms);
  const month = MONTH_SHORT[date.getMonth()] ?? '';
  const day = date.getDate();
  const currentYear = new Date().getFullYear();
  if (date.getFullYear() === currentYear) {
    return `${month} ${day}`;
  }
  return `${month} ${day}, ${date.getFullYear()}`;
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

function PlayIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d="M7 5L19 12L7 19V5Z" fill={color} />
    </Svg>
  );
}

function PauseIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Rect x={6} y={5} width={4} height={14} rx={1} fill={color} />
      <Rect x={14} y={5} width={4} height={14} rx={1} fill={color} />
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

interface ThumbnailItemProps {
  readonly frame: MediaFrame;
  readonly index: number;
  readonly total: number;
  readonly isActive: boolean;
  readonly silhouetteColor: string;
  readonly muscleAccentColor: string;
  readonly fallbackColor: string;
  readonly onSelect: (index: number) => void;
}

const ThumbnailItem = memo(function ThumbnailItem({
  frame,
  index,
  total,
  isActive,
  silhouetteColor,
  muscleAccentColor,
  fallbackColor,
  onSelect,
}: ThumbnailItemProps) {
  const { theme } = useTheme();
  const { colors, radius, borderWidth } = theme;

  const themedXml = useMemo(() => {
    const rawXml = getSvgFrameXml(frame.uri);
    if (!rawXml) {
      return null;
    }
    return resolveSvgFrameColors(rawXml, silhouetteColor, muscleAccentColor);
  }, [frame.uri, muscleAccentColor, silhouetteColor]);

  const innerSize = THUMBNAIL_SIZE - borderWidth.focus * 2 - 6;

  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={`View frame ${index + 1} of ${total}`}
      accessibilityState={{ selected: isActive }}
      onPress={() => onSelect(index)}
      testID={`exercise-detail-thumb-${index}`}
      style={({ pressed }) => [
        styles.thumbnail,
        {
          width: THUMBNAIL_SIZE,
          height: THUMBNAIL_SIZE,
          borderRadius: radius.sm,
          backgroundColor: colors.bg.surfaceElevated,
          borderColor: isActive ? colors.text.primary : colors.border.hairline,
          borderWidth: isActive ? borderWidth.focus : borderWidth.hairline,
          opacity: pressed ? 0.78 : 1,
        },
      ]}
    >
      {themedXml !== null ? (
        <SvgXml
          xml={themedXml}
          width={innerSize}
          height={innerSize}
          color={silhouetteColor}
          accessible={false}
        />
      ) : (
        <DumbbellFallback color={fallbackColor} size={Math.round(innerSize * 0.65)} />
      )}
    </Pressable>
  );
});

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
  const completedSessions = useHistoryStore((state) => state.completedSessions);
  const userRoutines = useRoutineStore((state) => state.userRoutines);
  const routinesHydrated = useRoutineStore((state) => state.hydrated);

  const [fallbackRoutines, setFallbackRoutines] = useState<readonly Routine[]>([]);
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
    if (userRoutines.length > 0 || routinesHydrated) {
      return undefined;
    }

    let isMounted = true;
    data.routines
      .listUserRoutines()
      .then((loaded) => {
        if (isMounted) {
          setFallbackRoutines(loaded);
        }
      })
      .catch(() => {
        if (isMounted) {
          setFallbackRoutines([]);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [data.routines, routinesHydrated, userRoutines.length]);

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

  const routinesById = useMemo<Readonly<Record<string, Routine>>>(() => {
    const source = userRoutines.length > 0 || routinesHydrated ? userRoutines : fallbackRoutines;
    const map: Record<string, Routine> = {};
    for (const routine of source) {
      map[routine.id] = routine;
    }
    return map;
  }, [fallbackRoutines, routinesHydrated, userRoutines]);

  const historyEntries = useMemo<readonly ExerciseHistoryEntry[]>(() => {
    if (!exercise) {
      return [];
    }
    return buildExerciseHistory(exercise.id, sessions, routinesById);
  }, [exercise, routinesById, sessions]);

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
  const [playbackState, setPlaybackState] = useState<PlaybackState>({
    key: framesKey,
    playing: true,
  });

  const activeIndex = cursor.key === framesKey && frameCount > 0 ? cursor.index % frameCount : 0;
  const currentFrame = frameCount > 0 ? sortedFrames[activeIndex] : undefined;
  const isPlaying = playbackState.key === framesKey ? playbackState.playing : true;
  const canCycle = frameCount > 1;
  const shouldAutoCycle = isPlaying && !osReduceMotion && canCycle;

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
  }, [frameCount, framesKey, shouldAutoCycle]);

  const stepAndPause = useCallback(
    (delta: 1 | -1) => {
      if (frameCount <= 1) {
        return;
      }
      setPlaybackState({ key: framesKey, playing: false });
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

  const handleSelectFrame = useCallback(
    (index: number) => {
      if (frameCount === 0) {
        return;
      }
      setPlaybackState({ key: framesKey, playing: false });
      setCursor({ key: framesKey, index: index % frameCount });
    },
    [frameCount, framesKey],
  );

  const handleTogglePlay = useCallback(() => {
    setPlaybackState((prev) => {
      const currentlyPlaying = prev.key === framesKey ? prev.playing : true;
      return { key: framesKey, playing: !currentlyPlaying };
    });
  }, [framesKey]);

  const stepAndPauseRef = useRef(stepAndPause);
  const frameCountRef = useRef(frameCount);
  useEffect(() => {
    stepAndPauseRef.current = stepAndPause;
    frameCountRef.current = frameCount;
  }, [frameCount, stepAndPause]);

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
            stepAndPauseRef.current(gesture.dx < 0 ? 1 : -1);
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

  const loggingUnit = exercise.equivalenceFactors.loggingUnit;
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

      <SurfaceCard testID="exercise-detail-media-card" style={{ gap: spacing.md }}>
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
              onPress={() => stepAndPause(1)}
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

        {canCycle ? (
          <>
            <View style={[styles.controlsRow, { gap: spacing.md }]}>
              <Text
                maxFontSizeMultiplier={maxFontScale}
                testID="exercise-detail-frame-counter"
                style={{
                  color: colors.text.muted,
                  fontSize: typography.scale.microLabel.fontSize,
                  fontWeight: typography.scale.microLabel.fontWeight,
                  lineHeight: typography.scale.microLabel.lineHeight,
                  letterSpacing: typography.scale.microLabel.letterSpacing,
                  textTransform: typography.scale.microLabel.textTransform,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {`FRAME ${activeIndex + 1} / ${frameCount}`}
              </Text>

              <Pressable
                accessible
                accessibilityRole="button"
                accessibilityLabel={isPlaying ? 'Pause frame playback' : 'Play frame playback'}
                onPress={handleTogglePlay}
                testID="exercise-detail-play-toggle"
                style={({ pressed }) => [
                  styles.playToggle,
                  {
                    minHeight: touchTargetSize,
                    minWidth: touchTargetSize,
                    paddingHorizontal: spacing.md,
                    gap: spacing.xs,
                    backgroundColor: colors.bg.surfaceElevated,
                    borderColor: colors.border.strong,
                    borderWidth: borderWidth.hairline,
                    borderRadius: radius.pill,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                {isPlaying ? (
                  <PauseIcon color={colors.text.primary} />
                ) : (
                  <PlayIcon color={colors.text.primary} />
                )}
                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  style={{
                    color: colors.text.primary,
                    fontSize: typography.scale.body.fontSize,
                    fontWeight: typography.scale.body.fontWeight,
                    lineHeight: typography.scale.body.lineHeight,
                  }}
                >
                  {isPlaying ? 'Pause' : 'Play'}
                </Text>
              </Pressable>
            </View>

            <View style={[styles.thumbnailStrip, { gap: spacing.sm }]}>
              {sortedFrames.map((frame, idx) => (
                <ThumbnailItem
                  key={`${frame.frameIndex}:${frame.uri}`}
                  frame={frame}
                  index={idx}
                  total={frameCount}
                  isActive={idx === activeIndex}
                  silhouetteColor={silhouetteColor}
                  muscleAccentColor={muscleAccentColor}
                  fallbackColor={colors.icon.muted}
                  onSelect={handleSelectFrame}
                />
              ))}
            </View>
          </>
        ) : null}
      </SurfaceCard>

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
          PERSONAL HISTORY
        </Text>

        {sessionsLoading ? (
          <View style={[styles.centeredState, { paddingVertical: spacing.lg }]}>
            <ActivityIndicator color={colors.text.primary} />
          </View>
        ) : historyEntries.length === 0 ? (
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
          <View style={{ gap: spacing.sm }}>
            {historyEntries.map((entry, index) => (
              <SurfaceCard
                key={entry.sessionId}
                testID={`exercise-history-session-${index}`}
                style={{ gap: spacing.sm }}
              >
                <View style={[styles.sessionHeader, { gap: spacing.sm }]}>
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
                    {formatHistoryDate(entry.performedAt)}
                  </Text>
                  <Text
                    maxFontSizeMultiplier={maxFontScale}
                    style={{
                      color: colors.text.muted,
                      fontSize: typography.scale.body.fontSize,
                      fontWeight: typography.scale.body.fontWeight,
                      lineHeight: typography.scale.body.lineHeight,
                      flexShrink: 1,
                    }}
                  >
                    {entry.routineName ?? 'Workout'}
                  </Text>
                </View>

                <View
                  style={{
                    height: borderWidth.hairline,
                    backgroundColor: colors.border.hairline,
                  }}
                />

                <View style={{ gap: spacing.xs }}>
                  {entry.sets.map((set, setIdx) => (
                    <View
                      key={set.id}
                      testID={`exercise-history-session-${index}-set-${setIdx}`}
                      style={[styles.setRow, { gap: spacing.sm, paddingVertical: spacing.xs }]}
                    >
                      <Text
                        maxFontSizeMultiplier={maxFontScale}
                        style={{
                          color: colors.text.muted,
                          fontSize: typography.scale.body.fontSize,
                          fontWeight: typography.scale.body.fontWeight,
                          lineHeight: typography.scale.body.lineHeight,
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {`Set ${set.displayIndex}`}
                      </Text>
                      <Text
                        maxFontSizeMultiplier={maxFontScale}
                        style={{
                          color: colors.text.primary,
                          fontSize: typography.scale.tableValue.fontSize,
                          fontWeight: typography.scale.tableValue.fontWeight,
                          lineHeight: typography.scale.tableValue.lineHeight,
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {formatExerciseHistorySet(set, unitSystem, loggingUnit)}
                      </Text>
                    </View>
                  ))}
                </View>
              </SurfaceCard>
            ))}
          </View>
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
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  playToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbnailStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
  thumbnail: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sessionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
});
