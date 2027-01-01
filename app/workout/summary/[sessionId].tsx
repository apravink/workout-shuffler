import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { useAppData } from '../../../src/data';
import {
  computeSessionEarnedPrs,
  formatClockSeconds,
  formatDashboardVolume,
  getElapsedSessionSeconds,
  kgToLb,
  roundDisplayWeight,
  type EarnedPr,
  type Exercise,
  type UnitSystem,
  type WorkoutSession,
} from '../../../src/domain';
import { useHistoryStore, usePreferencesStore, useRoutineStore } from '../../../src/store';
import { getDynamicismColor, useTheme } from '../../../src/theme';
import {
  ExerciseMediaFrame,
  LowDynamicismBadge,
  PrCelebration,
  PrimaryButton,
  ScreenHeader,
  SecondaryButton,
  SurfaceCard,
  cancelPendingHaptics,
  triggerSummaryPrHaptic,
} from '../../../src/ui';

const QUICK_SESSION_LABEL = 'Quick Session';
const DELETED_ROUTINE_LABEL = 'Deleted Routine';
const RECENT_HISTORY_LIMIT = 5;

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

function normalizeSessionId(param: string | readonly string[] | undefined): string {
  const raw = Array.isArray(param) ? param[0] : param;
  return typeof raw === 'string' ? raw.trim() : '';
}

function compareTimestampAsc(a: string | null, b: string | null): number {
  const aStr = a ?? '';
  const bStr = b ?? '';
  if (aStr === bStr) {
    return 0;
  }
  const aMs = Date.parse(aStr);
  const bMs = Date.parse(bStr);
  if (Number.isFinite(aMs) && Number.isFinite(bMs) && aMs !== bMs) {
    return aMs - bMs;
  }
  return aStr < bStr ? -1 : 1;
}

function compareSessionsChronologyAsc(a: WorkoutSession, b: WorkoutSession): number {
  const completedCmp = compareTimestampAsc(
    a.completedAt ?? a.startedAt,
    b.completedAt ?? b.startedAt,
  );
  if (completedCmp !== 0) {
    return completedCmp;
  }
  const startedCmp = compareTimestampAsc(a.startedAt, b.startedAt);
  if (startedCmp !== 0) {
    return startedCmp;
  }
  if (a.id === b.id) {
    return 0;
  }
  return a.id < b.id ? -1 : 1;
}

function resolveSessionTitle(
  session: WorkoutSession,
  routineNameById: Readonly<Record<string, string>>,
): string {
  if (session.sourceRoutineId === null) {
    return QUICK_SESSION_LABEL;
  }
  return Object.hasOwn(routineNameById, session.sourceRoutineId)
    ? routineNameById[session.sourceRoutineId]
    : DELETED_ROUTINE_LABEL;
}

function formatFallbackExerciseName(exerciseId: string): string {
  return exerciseId
    .split('_')
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatCompletionDateLabel(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) {
    return '—';
  }
  const date = new Date(ms);
  const month = MONTH_SHORT[date.getMonth()] ?? '';
  const day = date.getDate();
  const year = date.getFullYear();
  const now = new Date();
  const isToday =
    year === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (isToday) {
    return `Today · ${month} ${day}`;
  }
  return year === now.getFullYear() ? `${month} ${day}` : `${month} ${day}, ${year}`;
}

function formatHistoryDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) {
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

function formatCompactDuration(startedAt: string, completedAt: string | null): string {
  if (!completedAt) {
    return '—';
  }
  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(completedAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return '—';
  }
  const totalSeconds = getElapsedSessionSeconds(startedAt, 0, completedAt);
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const totalMinutes = Math.floor(totalSeconds / 60);
  if (totalMinutes < 60) {
    return `${totalMinutes}m`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const remainingMinutes = totalMinutes % 60;
  return remainingMinutes === 0 ? `${hours}h` : `${hours}h ${remainingMinutes}m`;
}

function splitFormattedVolume(formatted: string): { value: string; unit: string } {
  const spaceIndex = formatted.lastIndexOf(' ');
  if (spaceIndex <= 0) {
    return { value: formatted, unit: '' };
  }
  return {
    value: formatted.slice(0, spaceIndex),
    unit: formatted.slice(spaceIndex + 1),
  };
}

function formatPrWeightValue(weightKg: number, unitSystem: UnitSystem): string {
  const safeKg = Number.isFinite(weightKg) && weightKg >= 0 ? weightKg : 0;
  const converted = unitSystem === 'lb' ? kgToLb(safeKg) : safeKg;
  const rounded = roundDisplayWeight(converted, 0.1);
  return String(rounded);
}

function formatPrWinningSet(
  pr: EarnedPr,
  exercise: Exercise | undefined,
  unitSystem: UnitSystem,
): string {
  if (exercise?.loadType === 'bodyweight' && pr.weightKg === 0) {
    return `BW × ${pr.reps}`;
  }
  const weightText = formatPrWeightValue(pr.weightKg, unitSystem);
  return `${weightText} ${unitSystem} × ${pr.reps}`;
}

function formatPrDeltaBadge(pr: EarnedPr, unitSystem: UnitSystem): string {
  if (
    pr.kind === 'weight' &&
    pr.deltaKg !== null &&
    Number.isFinite(pr.deltaKg) &&
    pr.deltaKg > 0
  ) {
    const convertedDelta = unitSystem === 'lb' ? kgToLb(pr.deltaKg) : pr.deltaKg;
    const roundedDelta = roundDisplayWeight(convertedDelta, 0.1);
    if (roundedDelta > 0) {
      return `+${roundedDelta} ${unitSystem} PR`;
    }
    return 'New Best Weight';
  }
  if (pr.kind === 'reps') {
    return 'New Rep PR';
  }
  return 'New Best e1RM';
}

function ClockIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={1.75} />
      <Path
        d="M12 7v5l3.25 2"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function VolumeIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Rect x="2.5" y="9" width="2.5" height="6" rx="1" stroke={color} strokeWidth={1.75} />
      <Rect x="5.5" y="6.5" width="3" height="11" rx="1.2" stroke={color} strokeWidth={1.75} />
      <Line x1="8.5" y1="12" x2="15.5" y2="12" stroke={color} strokeWidth={1.75} />
      <Rect x="15.5" y="6.5" width="3" height="11" rx="1.2" stroke={color} strokeWidth={1.75} />
      <Rect x="19" y="9" width="2.5" height="6" rx="1" stroke={color} strokeWidth={1.75} />
    </Svg>
  );
}

function DynamicismIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d="M13 3L5 14H12L11 21L19 10H12L13 3Z"
        stroke={color}
        strokeWidth={1.75}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

interface RecentHistoryRowProps {
  readonly session: WorkoutSession;
  readonly routineName: string;
  readonly unitSystem: UnitSystem;
  readonly onPress: (sessionId: string) => void;
}

const RecentHistoryRow = memo(function RecentHistoryRow({
  session,
  routineName,
  unitSystem,
  onPress,
}: RecentHistoryRowProps) {
  const { theme, mode } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  const dateLabel = formatHistoryDate(session.completedAt ?? session.startedAt);
  const durationLabel = formatCompactDuration(session.startedAt, session.completedAt);
  const volumeLabel = formatDashboardVolume(session.totalVolumeKg, unitSystem);
  const metaText = `${dateLabel} · ${durationLabel} · ${volumeLabel}`;

  const hasScore =
    typeof session.dynamicismScore === 'number' && Number.isFinite(session.dynamicismScore);
  const scoreLabel = hasScore ? String(Math.round(session.dynamicismScore as number)) : '—';
  const scoreColor = hasScore
    ? getDynamicismColor(session.dynamicismScore as number, mode)
    : colors.text.muted;
  const wasShuffled = session.shuffleMetadata !== null;

  const accessibilityLabel = hasScore
    ? `${routineName}, ${dateLabel}, ${durationLabel}, ${volumeLabel}, Dynamicism ${scoreLabel}${wasShuffled ? ', shuffled' : ''}`
    : `${routineName}, ${dateLabel}, ${durationLabel}, ${volumeLabel}, Dynamicism unavailable${wasShuffled ? ', shuffled' : ''}`;

  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Opens workout session details"
      onPress={() => onPress(session.id)}
      testID={`summary-history-row-${session.id}`}
      style={({ pressed }) => [
        styles.historyCard,
        {
          backgroundColor: pressed ? colors.bg.surfaceElevated : colors.bg.surface,
          borderColor: colors.border.hairline,
          borderWidth: borderWidth.hairline,
          borderRadius: radius.card,
          padding: spacing.layout.cardPadding,
          minHeight: accessibility.minTouchTargetDp,
          gap: spacing.md,
        },
      ]}
    >
      <View style={[styles.historyMain, { gap: spacing.xs }]}>
        <View style={[styles.historyTitleRow, { gap: spacing.sm }]}>
          <Text
            maxFontSizeMultiplier={maxFontScale}
            style={{
              color: colors.text.primary,
              fontSize: typography.scale.cardTitle.fontSize,
              fontWeight: typography.scale.cardTitle.fontWeight,
              lineHeight: typography.scale.cardTitle.lineHeight,
              letterSpacing: typography.scale.cardTitle.letterSpacing,
              flexShrink: 1,
            }}
          >
            {routineName}
          </Text>
          {wasShuffled ? (
            <View
              style={[
                styles.shuffledPill,
                {
                  borderColor: colors.border.strong,
                  borderWidth: borderWidth.hairline,
                  borderRadius: radius.pill,
                  paddingHorizontal: spacing.sm,
                  paddingVertical: 2,
                },
              ]}
            >
              <Text
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  color: colors.text.secondary,
                  fontSize: typography.scale.microLabel.fontSize,
                  fontWeight: typography.scale.microLabel.fontWeight,
                  lineHeight: typography.scale.microLabel.lineHeight,
                  letterSpacing: 0.4,
                }}
              >
                Shuffled
              </Text>
            </View>
          ) : null}
        </View>
        <Text
          maxFontSizeMultiplier={maxFontScale}
          style={[
            styles.tabular,
            {
              color: colors.text.muted,
              fontSize: typography.scale.body.fontSize,
              fontWeight: '400',
              lineHeight: typography.scale.body.lineHeight,
            },
          ]}
        >
          {metaText}
        </Text>
      </View>

      <View accessible={false} style={[styles.scoreColumn, { gap: 2 }]}>
        <Text
          maxFontSizeMultiplier={maxFontScale}
          style={[
            styles.tabular,
            {
              color: scoreColor,
              fontSize: typography.scale.screenTitle.fontSize,
              fontWeight: typography.scale.screenTitle.fontWeight,
              lineHeight: typography.scale.screenTitle.lineHeight,
              letterSpacing: typography.scale.screenTitle.letterSpacing,
            },
          ]}
        >
          {scoreLabel}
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
    </Pressable>
  );
});

export default function WorkoutSummaryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const sessionId = normalizeSessionId(params.sessionId);

  const data = useAppData();
  const { theme, mode } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  const unitSystem = usePreferencesStore((state) => state.preferences.unitSystem);

  const completedSessions = useHistoryStore((state) => state.completedSessions);
  const historyHydrated = useHistoryStore((state) => state.hydrated);
  const sessionRepo = useHistoryStore((state) => state.sessionRepo);
  const exerciseRepo = useHistoryStore((state) => state.exerciseRepo);
  const hydrateHistory = useHistoryStore((state) => state.hydrate);

  const userRoutines = useRoutineStore((state) => state.userRoutines);
  const routinesHydrated = useRoutineStore((state) => state.hydrated);
  const routineRepo = useRoutineStore((state) => state.repo);
  const hydrateRoutines = useRoutineStore((state) => state.hydrate);

  const [exercisesById, setExercisesById] = useState<Readonly<Record<string, Exercise>>>({});
  const [exercisesLoaded, setExercisesLoaded] = useState(false);
  const [fallbackSession, setFallbackSession] = useState<WorkoutSession | null>(null);
  const [fallbackLookupDone, setFallbackLookupDone] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const hapticFiredSessionIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!historyHydrated || sessionRepo !== data.sessions || exerciseRepo !== data.exercises) {
      void hydrateHistory(data.sessions, data.exercises).catch(() => {
        setLoadError('Unable to load workout history right now.');
      });
    }
  }, [
    data.exercises,
    data.sessions,
    exerciseRepo,
    historyHydrated,
    hydrateHistory,
    retryNonce,
    sessionRepo,
  ]);

  useEffect(() => {
    if (!routinesHydrated || routineRepo !== data.routines) {
      void hydrateRoutines(data.routines).catch(() => {
        // Routine names gracefully fall back when unavailable.
      });
    }
  }, [data.routines, hydrateRoutines, retryNonce, routineRepo, routinesHydrated]);

  useEffect(() => {
    let active = true;
    setExercisesLoaded(false);

    data.exercises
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
        setExercisesLoaded(true);
      })
      .catch(() => {
        if (!active) {
          return;
        }
        setLoadError('Unable to load exercise catalog right now.');
      });

    return () => {
      active = false;
    };
  }, [data.exercises, retryNonce]);

  const storeSession = useMemo(
    () =>
      sessionId.length > 0
        ? (completedSessions.find((item) => item.id === sessionId) ?? null)
        : null,
    [completedSessions, sessionId],
  );

  useEffect(() => {
    if (sessionId.length === 0) {
      setFallbackSession(null);
      setFallbackLookupDone(true);
      return;
    }
    if (storeSession !== null) {
      setFallbackSession(null);
      setFallbackLookupDone(true);
      setLoadError(null);
      return;
    }

    let active = true;
    setFallbackLookupDone(false);

    data.sessions
      .getById(sessionId)
      .then((loaded) => {
        if (!active) {
          return;
        }
        setFallbackSession(loaded);
        setFallbackLookupDone(true);
        setLoadError(null);
      })
      .catch(() => {
        if (!active) {
          return;
        }
        setFallbackSession(null);
        setFallbackLookupDone(true);
        setLoadError('Unable to load this workout summary.');
      });

    return () => {
      active = false;
    };
  }, [data.sessions, retryNonce, sessionId, storeSession]);

  const session = storeSession ?? fallbackSession;
  const isCompletedSession = session !== null && session.status === 'completed';

  const routineNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const routine of userRoutines) {
      map[routine.id] = routine.name;
    }
    return map;
  }, [userRoutines]);

  const priorCompletedSessions = useMemo<readonly WorkoutSession[]>(() => {
    if (!session || !isCompletedSession) {
      return [];
    }
    return completedSessions.filter(
      (candidate) =>
        candidate.id !== session.id &&
        candidate.status === 'completed' &&
        compareSessionsChronologyAsc(candidate, session) < 0,
    );
  }, [completedSessions, isCompletedSession, session]);

  const earnedPrs = useMemo<readonly EarnedPr[]>(() => {
    if (!session || !isCompletedSession || !historyHydrated || !exercisesLoaded) {
      return [];
    }
    return computeSessionEarnedPrs(session, priorCompletedSessions, exercisesById);
  }, [
    exercisesById,
    exercisesLoaded,
    historyHydrated,
    isCompletedSession,
    priorCompletedSessions,
    session,
  ]);

  useEffect(() => {
    if (
      !session ||
      !isCompletedSession ||
      !historyHydrated ||
      !exercisesLoaded ||
      earnedPrs.length === 0
    ) {
      return;
    }
    if (hapticFiredSessionIdRef.current === session.id) {
      return;
    }
    hapticFiredSessionIdRef.current = session.id;
    triggerSummaryPrHaptic(earnedPrs.length);
  }, [earnedPrs.length, exercisesLoaded, historyHydrated, isCompletedSession, session]);

  useEffect(() => {
    return () => {
      cancelPendingHaptics();
    };
  }, []);

  const recentHistorySessions = useMemo(() => {
    if (!session) {
      return completedSessions.slice(0, RECENT_HISTORY_LIMIT);
    }
    return completedSessions
      .filter((item) => item.id !== session.id)
      .slice(0, RECENT_HISTORY_LIMIT);
  }, [completedSessions, session]);

  const handleDone = useCallback(() => {
    router.replace('/(tabs)' as Href);
  }, [router]);

  const handleOpenHistorySession = useCallback(
    (targetSessionId: string) => {
      router.push(`/history/${encodeURIComponent(targetSessionId)}` as Href);
    },
    [router],
  );

  const handleRetry = useCallback(() => {
    setLoadError(null);
    setRetryNonce((prev) => prev + 1);
  }, []);

  const isLoading = !storeSession && (!fallbackLookupDone || !historyHydrated);

  const renderDoneButton = () => (
    <PrimaryButton
      fullWidth
      label="Done"
      onPress={handleDone}
      accessibilityLabel="Done, return to Dashboard"
      testID="summary-done-button"
    />
  );

  if (isLoading && loadError === null) {
    return (
      <SafeAreaView
        edges={['top', 'left', 'right', 'bottom']}
        style={[styles.safeArea, { backgroundColor: colors.bg.canvas }]}
        testID="workout-summary-screen"
      >
        <View
          style={[
            styles.centeredContent,
            { padding: spacing.layout.screenGutter, gap: spacing.lg },
          ]}
        >
          <ActivityIndicator color={colors.text.primary} size="small" />
          <Text
            maxFontSizeMultiplier={maxFontScale}
            style={{
              color: colors.text.secondary,
              fontSize: typography.scale.body.fontSize,
              lineHeight: typography.scale.body.lineHeight,
            }}
          >
            Loading workout summary…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!isCompletedSession) {
    return (
      <SafeAreaView
        edges={['top', 'left', 'right', 'bottom']}
        style={[styles.safeArea, { backgroundColor: colors.bg.canvas }]}
        testID="workout-summary-screen"
      >
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: spacing.layout.screenGutter,
            paddingTop: spacing.sm,
            paddingBottom: spacing['2xl'],
            gap: spacing.layout.sectionGap,
          }}
        >
          <ScreenHeader title="Workout Complete" testID="summary-header" />
          <SurfaceCard testID="summary-not-found-card" style={{ gap: spacing.md }}>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              style={{
                color: colors.text.primary,
                fontSize: typography.scale.cardTitle.fontSize,
                fontWeight: typography.scale.cardTitle.fontWeight,
                lineHeight: typography.scale.cardTitle.lineHeight,
              }}
            >
              {loadError ? 'Could not load summary' : 'Workout summary unavailable'}
            </Text>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.body.fontSize,
                lineHeight: typography.scale.body.lineHeight,
              }}
            >
              {loadError ??
                'This completed workout could not be found. It may have been deleted or has not finished yet.'}
            </Text>
            <View style={{ gap: spacing.sm, marginTop: spacing.xs }}>
              {loadError ? (
                <SecondaryButton
                  fullWidth
                  label="Retry"
                  onPress={handleRetry}
                  testID="summary-retry-button"
                />
              ) : null}
              {renderDoneButton()}
            </View>
          </SurfaceCard>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const routineTitle = resolveSessionTitle(session, routineNameById);
  const completionIso = session.completedAt ?? session.startedAt;
  const completionDateLabel = formatCompletionDateLabel(completionIso);
  const headerSubtitle = `${routineTitle} · ${completionDateLabel}`;
  const wasShuffled = session.shuffleMetadata !== null;

  const durationSeconds = getElapsedSessionSeconds(
    session.startedAt,
    0,
    session.completedAt ?? session.startedAt,
  );
  const formattedDuration = formatClockSeconds(durationSeconds);
  const formattedVolumeFull = formatDashboardVolume(session.totalVolumeKg, unitSystem);
  const volumeParts = splitFormattedVolume(formattedVolumeFull);

  const hasDynamicism =
    typeof session.dynamicismScore === 'number' && Number.isFinite(session.dynamicismScore);
  const roundedDynamicism = hasDynamicism ? Math.round(session.dynamicismScore as number) : null;
  const formattedDynamicism = roundedDynamicism !== null ? String(roundedDynamicism) : '—';
  const dynamicismColor = hasDynamicism
    ? getDynamicismColor(session.dynamicismScore as number, mode)
    : colors.text.muted;
  const dynamicismIconColor = hasDynamicism
    ? getDynamicismColor(session.dynamicismScore as number, mode)
    : colors.icon.default;

  const prHeaderText =
    earnedPrs.length === 1 ? '1 NEW PERSONAL RECORD' : `${earnedPrs.length} NEW PERSONAL RECORDS`;
  const prAnnouncement =
    earnedPrs.length === 1
      ? 'Workout complete. 1 new personal record earned.'
      : `Workout complete. ${earnedPrs.length} new personal records earned.`;

  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      style={[styles.safeArea, { backgroundColor: colors.bg.canvas }]}
      testID="workout-summary-screen"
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
          title="Workout Complete"
          subtitle={headerSubtitle}
          testID="summary-header"
          right={
            wasShuffled ? (
              <View
                testID="summary-shuffled-badge"
                style={[
                  styles.shuffledPill,
                  {
                    borderColor: colors.border.strong,
                    borderWidth: borderWidth.hairline,
                    borderRadius: radius.pill,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.xs,
                  },
                ]}
              >
                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  style={{
                    color: colors.text.secondary,
                    fontSize: typography.scale.microLabel.fontSize,
                    fontWeight: typography.scale.microLabel.fontWeight,
                    lineHeight: typography.scale.microLabel.lineHeight,
                    letterSpacing: 0.4,
                  }}
                >
                  Shuffled
                </Text>
              </View>
            ) : undefined
          }
        />

        {/* 3-Column Summary Tray: DURATION | VOLUME | DYNAMICISM */}
        <SurfaceCard testID="summary-stats-tray" style={styles.statsCard}>
          <View
            accessible
            accessibilityRole="text"
            accessibilityLabel={`Duration: ${formattedDuration}`}
            testID="summary-metric-duration"
            style={[styles.statCell, { gap: spacing.xs, paddingRight: spacing.sm }]}
          >
            <View style={{ marginBottom: spacing.xs }}>
              <ClockIcon color={colors.icon.default} />
            </View>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="summary-metric-duration-value"
              style={[
                styles.statValue,
                styles.tabular,
                {
                  color: colors.text.primary,
                  fontSize: typography.scale.screenTitle.fontSize,
                  fontWeight: typography.scale.screenTitle.fontWeight,
                  lineHeight: typography.scale.screenTitle.lineHeight,
                  letterSpacing: typography.scale.screenTitle.letterSpacing,
                },
              ]}
            >
              {formattedDuration}
            </Text>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="summary-metric-duration-label"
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
              DURATION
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
            accessibilityLabel={`Volume: ${formattedVolumeFull}`}
            testID="summary-metric-volume"
            style={[styles.statCell, { gap: spacing.xs, paddingHorizontal: spacing.sm }]}
          >
            <View style={{ marginBottom: spacing.xs }}>
              <VolumeIcon color={colors.icon.default} />
            </View>
            <View style={styles.volumeValueRow}>
              <Text
                maxFontSizeMultiplier={maxFontScale}
                testID="summary-metric-volume-value"
                style={[
                  styles.statValue,
                  styles.tabular,
                  {
                    color: colors.text.primary,
                    fontSize: typography.scale.screenTitle.fontSize,
                    fontWeight: typography.scale.screenTitle.fontWeight,
                    lineHeight: typography.scale.screenTitle.lineHeight,
                    letterSpacing: typography.scale.screenTitle.letterSpacing,
                  },
                ]}
              >
                {volumeParts.value}
              </Text>
              {volumeParts.unit.length > 0 ? (
                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  style={[
                    styles.tabular,
                    {
                      color: colors.text.muted,
                      fontSize: typography.scale.body.fontSize,
                      fontWeight: '600',
                      lineHeight: typography.scale.body.lineHeight,
                      marginLeft: spacing.xs,
                    },
                  ]}
                >
                  {volumeParts.unit}
                </Text>
              ) : null}
            </View>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="summary-metric-volume-label"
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
              VOLUME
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
              hasDynamicism ? `Dynamicism: ${formattedDynamicism}` : 'Dynamicism unavailable'
            }
            testID="summary-metric-dynamicism"
            style={[styles.statCell, { gap: spacing.xs, paddingLeft: spacing.sm }]}
          >
            <View style={{ marginBottom: spacing.xs }}>
              <DynamicismIcon color={dynamicismIconColor} />
            </View>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="summary-metric-dynamicism-value"
              style={[
                styles.statValue,
                styles.tabular,
                {
                  color: dynamicismColor,
                  fontSize: typography.scale.screenTitle.fontSize,
                  fontWeight: typography.scale.screenTitle.fontWeight,
                  lineHeight: typography.scale.screenTitle.lineHeight,
                  letterSpacing: typography.scale.screenTitle.letterSpacing,
                },
              ]}
            >
              {formattedDynamicism}
            </Text>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="summary-metric-dynamicism-label"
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
              DYNAMICISM
            </Text>
          </View>
        </SurfaceCard>

        {/* Prominent PR Spotlight Card (FR-LOG-005, DES-002 Option B2 Skia Track B) */}
        {earnedPrs.length >= 1 ? (
          <View
            testID="summary-pr-spotlight"
            style={[
              styles.prSpotlightCard,
              {
                backgroundColor: colors.bg.surface,
                borderColor: colors.accent.primary,
                borderWidth: borderWidth.focus,
                borderRadius: radius.card,
              },
            ]}
          >
            <View
              style={[
                styles.prSpotlightHeader,
                {
                  backgroundColor: colors.accent.subtleBg,
                  borderBottomColor: colors.border.hairline,
                  borderBottomWidth: borderWidth.hairline,
                  borderTopLeftRadius: Math.max(0, radius.card - borderWidth.focus),
                  borderTopRightRadius: Math.max(0, radius.card - borderWidth.focus),
                  paddingHorizontal: spacing.layout.cardPadding,
                  paddingTop: spacing.xs,
                  paddingBottom: spacing.md,
                  gap: spacing.xs,
                },
              ]}
            >
              <PrCelebration
                track="summary"
                triggerKey={session.id}
                announcement={prAnnouncement}
                replayOnPress
                width={180}
                height={76}
                accessibilityLabel={prHeaderText}
                testID="summary-pr-celebration"
              />
              <Text
                accessibilityRole="header"
                maxFontSizeMultiplier={maxFontScale}
                style={[
                  styles.prSpotlightTitle,
                  {
                    color: colors.text.primary,
                    fontSize: typography.scale.body.fontSize,
                    fontWeight: typography.scale.screenTitle.fontWeight,
                    lineHeight: typography.scale.body.lineHeight,
                    letterSpacing: typography.scale.microLabel.letterSpacing,
                  },
                ]}
              >
                {prHeaderText}
              </Text>
            </View>

            <View>
              {earnedPrs.map((pr, index) => {
                const exercise = Object.hasOwn(exercisesById, pr.exerciseId)
                  ? exercisesById[pr.exerciseId]
                  : undefined;
                const exerciseName = exercise?.name ?? formatFallbackExerciseName(pr.exerciseId);
                const winningSetLabel = formatPrWinningSet(pr, exercise, unitSystem);
                const deltaLabel = formatPrDeltaBadge(pr, unitSystem);
                const isLast = index === earnedPrs.length - 1;

                return (
                  <Pressable
                    key={`${pr.sessionExerciseId}-${pr.setIndex}`}
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel={`${exerciseName}, ${winningSetLabel}, ${deltaLabel}. View details and history`}
                    onPress={() =>
                      router.push({ pathname: '/exercises/[id]', params: { id: pr.exerciseId } })
                    }
                    testID={`summary-pr-row-${index}`}
                    style={({ pressed }) => [
                      styles.prRow,
                      {
                        paddingHorizontal: spacing.layout.cardPadding,
                        paddingVertical: spacing.md,
                        gap: spacing.md,
                        borderBottomColor: colors.border.hairline,
                        borderBottomWidth: isLast ? 0 : borderWidth.hairline,
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <ExerciseMediaFrame
                      frames={exercise?.mediaFrames ?? []}
                      exerciseName={exerciseName}
                      size={64}
                      autoPlay={false}
                      showFrameDots={false}
                      highlightPrimaryMuscle={false}
                      interactive={false}
                      themeMode={mode}
                      testID={`summary-pr-media-${index}`}
                    />
                    <Text
                      maxFontSizeMultiplier={maxFontScale}
                      style={{
                        color: colors.text.primary,
                        fontSize: typography.scale.cardTitle.fontSize,
                        fontWeight: typography.scale.cardTitle.fontWeight,
                        lineHeight: typography.scale.cardTitle.lineHeight,
                        letterSpacing: typography.scale.cardTitle.letterSpacing,
                        flex: 1,
                        minWidth: 0,
                      }}
                    >
                      {exerciseName}
                    </Text>
                    <View style={[styles.prMetricColumn, { gap: 2 }]}>
                      <Text
                        maxFontSizeMultiplier={maxFontScale}
                        style={[
                          styles.tabular,
                          styles.prWinningValue,
                          {
                            color: colors.accent.primary,
                            fontSize: typography.scale.tableValue.fontSize,
                            fontWeight: typography.scale.cardTitle.fontWeight,
                            lineHeight: typography.scale.tableValue.lineHeight,
                          },
                        ]}
                      >
                        {winningSetLabel}
                      </Text>
                      <Text
                        maxFontSizeMultiplier={maxFontScale}
                        style={[
                          styles.tabular,
                          styles.prDeltaValue,
                          {
                            color: colors.accent.primary,
                            fontSize: typography.scale.microLabel.fontSize,
                            fontWeight: typography.scale.microLabel.fontWeight,
                            lineHeight: typography.scale.microLabel.lineHeight,
                            letterSpacing: 0.3,
                          },
                        ]}
                      >
                        {deltaLabel}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Low Dynamicism Hint Pill (FR-DYN-004) — neutral monochrome, never blocks Done */}
        {session.dynamicismBreakdown?.freshnessBand === 'low' &&
        session.dynamicismBreakdown.lowBandReason &&
        session.sourceRoutineId !== null ? (
          <LowDynamicismBadge
            reason={session.dynamicismBreakdown.lowBandReason}
            onPress={() => router.push(`/shuffle/${session.sourceRoutineId}` as Href)}
            testID="summary-low-dynamicism-badge"
          />
        ) : null}

        {/* Primary Done CTA — always immediately tappable, never gated behind animation */}
        {renderDoneButton()}

        {/* Compact Monochrome Recent History List */}
        <View style={{ gap: spacing.md }} testID="summary-recent-history-section">
          <Text
            accessibilityRole="header"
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
            RECENT HISTORY
          </Text>

          {recentHistorySessions.length === 0 ? (
            <SurfaceCard testID="summary-recent-history-empty">
              <Text
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  color: colors.text.muted,
                  fontSize: typography.scale.body.fontSize,
                  lineHeight: typography.scale.body.lineHeight,
                }}
              >
                Your previous completed workouts will appear here.
              </Text>
            </SurfaceCard>
          ) : (
            <View style={{ gap: spacing.sm }}>
              {recentHistorySessions.map((item) => (
                <RecentHistoryRow
                  key={item.id}
                  session={item}
                  routineName={resolveSessionTitle(item, routineNameById)}
                  unitSystem={unitSystem}
                  onPress={handleOpenHistorySession}
                />
              ))}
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
  centeredContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'space-between',
  },
  statCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statDivider: {
    alignSelf: 'stretch',
  },
  volumeValueRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'center',
  },
  statValue: {
    textAlign: 'center',
  },
  statLabel: {
    textAlign: 'center',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  shuffledPill: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  prSpotlightCard: {
    overflow: 'visible',
  },
  prSpotlightHeader: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  prSpotlightTitle: {
    textAlign: 'center',
  },
  prRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  prMetricColumn: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  prWinningValue: {
    textAlign: 'right',
  },
  prDeltaValue: {
    textAlign: 'right',
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  historyMain: {
    flex: 1,
    minWidth: 0,
  },
  historyTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  scoreColumn: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
