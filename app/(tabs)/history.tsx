import { useRouter, type Href } from 'expo-router';
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppData } from '../../src/data';
import {
  buildRoutineTrendSeries,
  kgToLb,
  roundDisplayWeight,
  type UnitSystem,
  type WorkoutSession,
} from '../../src/domain';
import { useHistoryStore, usePreferencesStore, useRoutineStore } from '../../src/store';
import { getDynamicismColor, useTheme } from '../../src/theme';
import {
  PrimaryButton,
  ProgressTrendChart,
  ScreenHeader,
  SecondaryButton,
  SurfaceCard,
  type TrendMetricConfig,
} from '../../src/ui';

const ALL_FILTER_KEY = '__all__';
const QUICK_SESSION_FILTER_KEY = '__quick__';
const DELETED_ROUTINE_FILTER_KEY = '__deleted__';

const QUICK_SESSION_LABEL = 'Quick Session';
const DELETED_ROUTINE_LABEL = 'Deleted Routine';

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

interface RoutineFilterChip {
  readonly key: string;
  readonly label: string;
}

function formatIntegerWithCommas(value: number): string {
  const rounded = Math.max(0, Math.round(value));
  return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function formatSessionDate(iso: string): string {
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

function formatCompactDuration(startedAt: string, completedAt: string | null): string {
  if (!completedAt) {
    return '—';
  }
  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(completedAt);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return '—';
  }
  const totalSeconds = Math.max(0, Math.round((endMs - startMs) / 1000));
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

function formatSessionVolume(totalVolumeKg: number, unitSystem: UnitSystem): string {
  const safeKg = Number.isFinite(totalVolumeKg) && totalVolumeKg >= 0 ? totalVolumeKg : 0;
  const displayValue = unitSystem === 'lb' ? kgToLb(safeKg) : safeKg;
  return `${formatIntegerWithCommas(displayValue)} ${unitSystem}`;
}

function resolveSessionFilterKey(
  session: WorkoutSession,
  routineNameById: Readonly<Record<string, string>>,
): string {
  if (session.sourceRoutineId === null) {
    return QUICK_SESSION_FILTER_KEY;
  }
  if (Object.prototype.hasOwnProperty.call(routineNameById, session.sourceRoutineId)) {
    return session.sourceRoutineId;
  }
  return DELETED_ROUTINE_FILTER_KEY;
}

function resolveSessionTitle(
  session: WorkoutSession,
  routineNameById: Readonly<Record<string, string>>,
): string {
  if (session.sourceRoutineId === null) {
    return QUICK_SESSION_LABEL;
  }
  return routineNameById[session.sourceRoutineId] ?? DELETED_ROUTINE_LABEL;
}

interface HistorySessionRowProps {
  readonly session: WorkoutSession;
  readonly routineName: string;
  readonly unitSystem: UnitSystem;
  readonly onPress: (sessionId: string) => void;
}

const HistorySessionRow = memo(function HistorySessionRow({
  session,
  routineName,
  unitSystem,
  onPress,
}: HistorySessionRowProps) {
  const { theme, mode } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  const dateLabel = formatSessionDate(session.completedAt ?? session.startedAt);
  const durationLabel = formatCompactDuration(session.startedAt, session.completedAt);
  const volumeLabel = formatSessionVolume(session.totalVolumeKg, unitSystem);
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
      accessibilityHint="Opens session details to view, edit, or delete this workout"
      onPress={() => onPress(session.id)}
      testID={`history-session-row-${session.id}`}
      style={({ pressed }) => [
        styles.sessionCard,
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
      <View style={[styles.sessionMain, { gap: spacing.xs }]}>
        <View style={[styles.sessionTitleRow, { gap: spacing.sm }]}>
          <Text
            maxFontSizeMultiplier={maxFontScale}
            testID={`history-session-title-${session.id}`}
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
                styles.shuffledBadge,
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
          testID={`history-session-meta-${session.id}`}
          style={{
            color: colors.text.muted,
            fontSize: typography.scale.body.fontSize,
            fontWeight: '400',
            lineHeight: typography.scale.body.lineHeight,
            fontVariant: ['tabular-nums'],
          }}
        >
          {metaText}
        </Text>
      </View>

      <View
        accessible={false}
        style={[styles.scoreColumn, { gap: 2 }]}
        testID={`history-session-score-${session.id}`}
      >
        <Text
          maxFontSizeMultiplier={maxFontScale}
          style={{
            color: scoreColor,
            fontSize: typography.scale.screenTitle.fontSize,
            fontWeight: typography.scale.screenTitle.fontWeight,
            lineHeight: typography.scale.screenTitle.lineHeight,
            letterSpacing: typography.scale.screenTitle.letterSpacing,
            fontVariant: ['tabular-nums'],
          }}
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

export default function HistoryScreen() {
  const router = useRouter();
  const data = useAppData();
  const { theme } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  const unitSystem = usePreferencesStore((state) => state.preferences.unitSystem);

  const completedSessions = useHistoryStore((state) => state.completedSessions);
  const historyHydrated = useHistoryStore((state) => state.hydrated);
  const sessionRepo = useHistoryStore((state) => state.sessionRepo);
  const exerciseRepo = useHistoryStore((state) => state.exerciseRepo);
  const hydrateHistory = useHistoryStore((state) => state.hydrate);
  const refreshHistory = useHistoryStore((state) => state.refresh);

  const userRoutines = useRoutineStore((state) => state.userRoutines);
  const routinesHydrated = useRoutineStore((state) => state.hydrated);
  const routineRepo = useRoutineStore((state) => state.repo);
  const hydrateRoutines = useRoutineStore((state) => state.hydrate);

  const [selectedFilter, setSelectedFilter] = useState<string>(ALL_FILTER_KEY);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!historyHydrated || sessionRepo !== data.sessions || exerciseRepo !== data.exercises) {
      void hydrateHistory(data.sessions, data.exercises);
    }
  }, [data.exercises, data.sessions, exerciseRepo, historyHydrated, hydrateHistory, sessionRepo]);

  useEffect(() => {
    if (!routinesHydrated || routineRepo !== data.routines) {
      void hydrateRoutines(data.routines);
    }
  }, [data.routines, hydrateRoutines, routineRepo, routinesHydrated]);

  const routineNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const routine of userRoutines) {
      map[routine.id] = routine.name;
    }
    return map;
  }, [userRoutines]);

  const filterChips = useMemo<readonly RoutineFilterChip[]>(() => {
    if (completedSessions.length === 0) {
      return [];
    }
    const activeChips = new Map<string, string>();
    let hasQuickSession = false;
    let hasDeletedRoutine = false;

    for (const session of completedSessions) {
      const key = resolveSessionFilterKey(session, routineNameById);
      if (key === QUICK_SESSION_FILTER_KEY) {
        hasQuickSession = true;
      } else if (key === DELETED_ROUTINE_FILTER_KEY) {
        hasDeletedRoutine = true;
      } else if (!activeChips.has(key)) {
        activeChips.set(key, routineNameById[key] ?? DELETED_ROUTINE_LABEL);
      }
    }

    const sortedActive: RoutineFilterChip[] = Array.from(activeChips.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label));

    const chips: RoutineFilterChip[] = [{ key: ALL_FILTER_KEY, label: 'All' }, ...sortedActive];
    if (hasQuickSession) {
      chips.push({ key: QUICK_SESSION_FILTER_KEY, label: QUICK_SESSION_LABEL });
    }
    if (hasDeletedRoutine) {
      chips.push({ key: DELETED_ROUTINE_FILTER_KEY, label: DELETED_ROUTINE_LABEL });
    }
    return chips;
  }, [completedSessions, routineNameById]);

  const effectiveFilter = useMemo(() => {
    if (selectedFilter === ALL_FILTER_KEY) {
      return ALL_FILTER_KEY;
    }
    const exists = filterChips.some((chip) => chip.key === selectedFilter);
    return exists ? selectedFilter : ALL_FILTER_KEY;
  }, [filterChips, selectedFilter]);

  const filteredSessions = useMemo(() => {
    if (effectiveFilter === ALL_FILTER_KEY) {
      return completedSessions;
    }
    return completedSessions.filter(
      (session) => resolveSessionFilterKey(session, routineNameById) === effectiveFilter,
    );
  }, [completedSessions, effectiveFilter, routineNameById]);

  const trendPoints = useMemo(
    () => (filteredSessions.length >= 2 ? buildRoutineTrendSeries(filteredSessions, null) : []),
    [filteredSessions],
  );

  const trendMetrics = useMemo<readonly TrendMetricConfig[]>(() => {
    if (trendPoints.length < 2) {
      return [];
    }
    return [
      {
        key: 'dynamicism',
        label: 'Dynamicism',
        points: trendPoints.map((p) => ({
          id: p.sessionId,
          performedAt: p.performedAt,
          value: p.dynamicismScore,
          isShuffleTransition: p.isShuffleTransition,
        })),
        formatValue: (v) => String(Math.round(v)),
      },
      {
        key: 'volume',
        label: 'Volume',
        points: trendPoints.map((p) => {
          const safeKg =
            Number.isFinite(p.totalVolumeKg) && p.totalVolumeKg >= 0 ? p.totalVolumeKg : 0;
          return {
            id: p.sessionId,
            performedAt: p.performedAt,
            value: roundDisplayWeight(unitSystem === 'lb' ? kgToLb(safeKg) : safeKg, 1),
            isShuffleTransition: p.isShuffleTransition,
          };
        }),
        formatValue: (v) => `${Math.round(v).toLocaleString()} ${unitSystem}`,
      },
    ];
  }, [trendPoints, unitSystem]);

  const handleOpenSession = useCallback(
    (sessionId: string) => {
      router.push(`/history/${sessionId}` as Href);
    },
    [router],
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshHistory();
    } finally {
      setRefreshing(false);
    }
  }, [refreshHistory]);

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<WorkoutSession>) => (
      <HistorySessionRow
        onPress={handleOpenSession}
        routineName={resolveSessionTitle(item, routineNameById)}
        session={item}
        unitSystem={unitSystem}
      />
    ),
    [handleOpenSession, routineNameById, unitSystem],
  );

  const renderSeparator = useCallback(() => <View style={{ height: spacing.md }} />, [spacing.md]);

  const headerSubtitle =
    completedSessions.length === 0
      ? 'Completed workouts'
      : completedSessions.length === 1
        ? '1 completed workout'
        : `${formatIntegerWithCommas(completedSessions.length)} completed workouts`;

  const listHeader = useMemo(
    () => (
      <View style={{ gap: spacing.layout.sectionGap, marginBottom: spacing.md }}>
        <ScreenHeader title="History" subtitle={headerSubtitle} testID="history-header" />

        {filterChips.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.sm }}
            accessibilityLabel="Filter sessions by routine"
            testID="history-filter-strip"
          >
            {filterChips.map((chip) => {
              const isActive = chip.key === effectiveFilter;
              return (
                <Pressable
                  key={chip.key}
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel={`Filter by ${chip.label}`}
                  accessibilityState={{ selected: isActive }}
                  onPress={() => setSelectedFilter(chip.key)}
                  testID={`history-filter-chip-${chip.key}`}
                  style={({ pressed }) => [
                    styles.filterChip,
                    {
                      backgroundColor: isActive ? colors.cta.primaryBg : colors.bg.surface,
                      borderColor: isActive ? colors.cta.primaryBg : colors.border.hairline,
                      borderWidth: borderWidth.hairline,
                      borderRadius: radius.pill,
                      minHeight: accessibility.minTouchTargetDp,
                      paddingHorizontal: spacing.lg,
                      paddingVertical: spacing.sm,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}
                >
                  <Text
                    maxFontSizeMultiplier={maxFontScale}
                    style={{
                      color: isActive ? colors.cta.primaryText : colors.text.secondary,
                      fontSize: typography.scale.body.fontSize,
                      fontWeight: isActive ? '600' : '500',
                      lineHeight: typography.scale.body.lineHeight,
                    }}
                  >
                    {chip.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {trendMetrics.length > 0 ? (
          <ProgressTrendChart
            testID="history-trends-card"
            title="PROGRESS TRENDS"
            initialMetricKey="dynamicism"
            metrics={trendMetrics}
          />
        ) : null}

        {filteredSessions.length > 0 ? (
          <Text
            maxFontSizeMultiplier={maxFontScale}
            testID="history-section-label"
            style={{
              color: colors.text.muted,
              fontSize: typography.scale.microLabel.fontSize,
              fontWeight: typography.scale.microLabel.fontWeight,
              lineHeight: typography.scale.microLabel.lineHeight,
              letterSpacing: typography.scale.microLabel.letterSpacing,
              textTransform: typography.scale.microLabel.textTransform,
            }}
          >
            {effectiveFilter === ALL_FILTER_KEY
              ? 'COMPLETED SESSIONS'
              : `MATCHING SESSIONS · ${formatIntegerWithCommas(filteredSessions.length)}`}
          </Text>
        ) : null}
      </View>
    ),
    [
      accessibility.minTouchTargetDp,
      borderWidth.hairline,
      colors.bg.surface,
      colors.border.hairline,
      colors.cta.primaryBg,
      colors.cta.primaryText,
      colors.text.muted,
      colors.text.secondary,
      effectiveFilter,
      filterChips,
      filteredSessions.length,
      headerSubtitle,
      maxFontScale,
      radius.pill,
      spacing.layout.sectionGap,
      spacing.lg,
      spacing.md,
      spacing.sm,
      trendMetrics,
      typography.scale.body.fontSize,
      typography.scale.body.lineHeight,
      typography.scale.microLabel.fontSize,
      typography.scale.microLabel.fontWeight,
      typography.scale.microLabel.letterSpacing,
      typography.scale.microLabel.lineHeight,
      typography.scale.microLabel.textTransform,
    ],
  );

  const listEmpty = useMemo(() => {
    if (!historyHydrated && completedSessions.length === 0) {
      return (
        <SurfaceCard
          testID="history-loading-card"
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
            Loading history…
          </Text>
        </SurfaceCard>
      );
    }

    if (effectiveFilter !== ALL_FILTER_KEY) {
      return (
        <SurfaceCard testID="history-filtered-empty-card" style={{ gap: spacing.md }}>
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
            No matching sessions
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
            No completed workouts match this filter.
          </Text>
          <SecondaryButton
            label="Show All"
            onPress={() => setSelectedFilter(ALL_FILTER_KEY)}
            fullWidth
            testID="history-clear-filter-button"
          />
        </SurfaceCard>
      );
    }

    return (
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
          Finish your first logged session to unlock workout history, total volume trends, and
          Dynamicism scores.
        </Text>
        <PrimaryButton
          label="Go to Dashboard"
          onPress={() => router.push('/(tabs)')}
          fullWidth
          testID="history-go-dashboard-button"
        />
      </SurfaceCard>
    );
  }, [
    colors.text.muted,
    colors.text.primary,
    colors.text.secondary,
    completedSessions.length,
    effectiveFilter,
    historyHydrated,
    maxFontScale,
    router,
    spacing.md,
    typography.scale.body.fontSize,
    typography.scale.body.fontWeight,
    typography.scale.body.lineHeight,
    typography.scale.cardTitle.fontSize,
    typography.scale.cardTitle.letterSpacing,
    typography.scale.cardTitle.lineHeight,
    typography.scale.cardTitle.fontWeight,
  ]);

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safeArea, { backgroundColor: colors.bg.canvas }]}
      testID="history-screen"
    >
      <FlatList
        data={filteredSessions}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ItemSeparatorComponent={renderSeparator}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        contentContainerStyle={{
          paddingHorizontal: spacing.layout.screenGutter,
          paddingTop: spacing.sm,
          paddingBottom: spacing['2xl'],
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void handleRefresh();
            }}
            tintColor={colors.text.muted}
            colors={[colors.text.primary]}
          />
        }
        testID="history-list"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  filterChip: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingCard: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  sessionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sessionMain: {
    flex: 1,
    minWidth: 0,
  },
  sessionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  shuffledBadge: {
    flexShrink: 0,
  },
  scoreColumn: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
