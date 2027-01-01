import { useFocusEffect, useRouter, type Href } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { useAppData } from '../../src/data';
import {
  computeRoutineFreshnessSummary,
  formatRelativeDaysAgo,
  type Exercise,
  type Routine,
  type RoutineFreshnessSummary,
  type WorkoutSession,
} from '../../src/domain';
import { useHistoryStore, usePreferencesStore, useRoutineStore } from '../../src/store';
import { getDynamicismColor, useTheme } from '../../src/theme';
import {
  LowDynamicismBadge,
  PrimaryButton,
  ScreenHeader,
  SecondaryButton,
  ShuffleButton,
  SurfaceCard,
} from '../../src/ui';

const MAX_MUSCLE_SUMMARY_COUNT = 3;
const DROPDOWN_MENU_WIDTH = 188;
const DROPDOWN_ESTIMATED_HEIGHT = 160;
const DROPDOWN_GAP = 4;
const DROPDOWN_VIEWPORT_MARGIN = 16;
const DROPDOWN_CARET_WIDTH = 12;
const DROPDOWN_CARET_HEIGHT = 7;
const DROPDOWN_CARET_MIN_OFFSET = 14;
const DROPDOWN_CARET_MAX_INSET = 26;

type RoutineModalMode = 'none' | 'rename' | 'delete';

interface DropdownAnchor {
  readonly routine: Routine;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

function MoreDotsIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Circle cx={5} cy={12} r={2} fill={color} />
      <Circle cx={12} cy={12} r={2} fill={color} />
      <Circle cx={19} cy={12} r={2} fill={color} />
    </Svg>
  );
}

function PencilIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function RenameIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d="M12 4v16M9 4h6M9 20h6M7 8H4a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h3M17 8h3a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-3"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function TrashIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function TooltipCaret({
  direction,
  fillColor,
  borderColor,
  strokeWidth,
}: {
  readonly direction: 'up' | 'down';
  readonly fillColor: string;
  readonly borderColor: string;
  readonly strokeWidth: number;
}) {
  const pathData = direction === 'up' ? 'M0.5 7 L6 1.2 L11.5 7' : 'M0.5 0 L6 5.8 L11.5 0';
  return (
    <Svg
      width={DROPDOWN_CARET_WIDTH}
      height={DROPDOWN_CARET_HEIGHT}
      viewBox={`0 0 ${DROPDOWN_CARET_WIDTH} ${DROPDOWN_CARET_HEIGHT}`}
      fill="none"
      accessible={false}
    >
      <Path d={`${pathData} Z`} fill={fillColor} />
      <Path
        d={pathData}
        fill="none"
        stroke={borderColor}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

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
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  const referenceBodyweightKg = usePreferencesStore(
    (state) => state.preferences.referenceBodyweightKg,
  );

  const userRoutines = useRoutineStore((state) => state.userRoutines);
  const hydrated = useRoutineStore((state) => state.hydrated);
  const repo = useRoutineStore((state) => state.repo);
  const hydrate = useRoutineStore((state) => state.hydrate);
  const saveRoutine = useRoutineStore((state) => state.saveRoutine);
  const deleteRoutineById = useRoutineStore((state) => state.deleteRoutineById);

  const completedSessions = useHistoryStore((state) => state.completedSessions);
  const historyHydrated = useHistoryStore((state) => state.hydrated);
  const sessionRepo = useHistoryStore((state) => state.sessionRepo);
  const exerciseRepo = useHistoryStore((state) => state.exerciseRepo);
  const hydrateHistory = useHistoryStore((state) => state.hydrate);

  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const menuButtonRefs = useRef<Record<string, ComponentRef<typeof View> | null>>({});

  const [nowIso, setNowIso] = useState(() => new Date().toISOString());
  const [dropdownAnchor, setDropdownAnchor] = useState<DropdownAnchor | null>(null);
  const [activeRoutine, setActiveRoutine] = useState<Routine | null>(null);
  const [modalMode, setModalMode] = useState<RoutineModalMode>('none');
  const [renameDraft, setRenameDraft] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      setNowIso(new Date().toISOString());
    }, []),
  );

  const [exercisesById, setExercisesById] = useState<Readonly<Record<string, Exercise>>>({});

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

  const musclesByExerciseId = useMemo<Readonly<Record<string, readonly string[]>>>(() => {
    const nextMap: Record<string, readonly string[]> = {};
    for (const [id, exercise] of Object.entries(exercisesById)) {
      nextMap[id] = exercise.primaryMuscles;
    }
    return nextMap;
  }, [exercisesById]);

  const freshnessByRoutineId = useMemo<Readonly<Record<string, RoutineFreshnessSummary>>>(() => {
    const nextMap: Record<string, RoutineFreshnessSummary> = {};
    for (const routine of userRoutines) {
      nextMap[routine.id] = computeRoutineFreshnessSummary(
        routine,
        completedSessions,
        exercisesById,
        nowIso,
        referenceBodyweightKg,
      );
    }
    return nextMap;
  }, [completedSessions, exercisesById, nowIso, referenceBodyweightKg, userRoutines]);

  const dropdownPosition = useMemo(() => {
    if (dropdownAnchor === null) {
      return null;
    }
    const gutter = spacing.layout.screenGutter;
    const left = Math.max(
      gutter,
      Math.min(
        windowWidth - gutter - DROPDOWN_MENU_WIDTH,
        dropdownAnchor.x + dropdownAnchor.width - DROPDOWN_MENU_WIDTH,
      ),
    );
    const flipUpward =
      dropdownAnchor.y +
        dropdownAnchor.height +
        DROPDOWN_ESTIMATED_HEIGHT +
        DROPDOWN_VIEWPORT_MARGIN >
      windowHeight;
    const top = flipUpward
      ? Math.max(
          DROPDOWN_VIEWPORT_MARGIN,
          dropdownAnchor.y - DROPDOWN_ESTIMATED_HEIGHT - DROPDOWN_GAP,
        )
      : dropdownAnchor.y + dropdownAnchor.height + DROPDOWN_GAP;
    const caretOffset = Math.max(
      DROPDOWN_CARET_MIN_OFFSET,
      Math.min(
        DROPDOWN_MENU_WIDTH - DROPDOWN_CARET_MAX_INSET,
        dropdownAnchor.x + dropdownAnchor.width / 2 - left - DROPDOWN_CARET_WIDTH / 2,
      ),
    );
    return { left, top, flipUpward, caretOffset };
  }, [dropdownAnchor, spacing.layout.screenGutter, windowHeight, windowWidth]);

  useEffect(() => {
    let active = true;
    void data.exercises
      .listAll()
      .then((exercises) => {
        if (!active) {
          return;
        }
        const nextMap: Record<string, Exercise> = {};
        for (const exercise of exercises) {
          nextMap[exercise.id] = exercise;
        }
        setExercisesById(nextMap);
      })
      .catch(() => {
        // Muscle summary and freshness signals gracefully fall back if catalog lookup fails.
      });

    return () => {
      active = false;
    };
  }, [data.exercises]);

  const handleNewRoutine = () => {
    router.push('/routines/new' as Href);
  };

  const handleOpenEditor = (routineId: string) => {
    router.push(`/routines/${routineId}` as Href);
  };

  const handleOpenShuffle = (routineId: string) => {
    router.push(`/shuffle/${routineId}` as Href);
  };

  const handleStartRoutine = (routineId: string) => {
    router.push(`/workout/active?routineId=${encodeURIComponent(routineId)}` as Href);
  };

  const openOptions = (routine: Routine, event: GestureResponderEvent) => {
    const fallbackX = event.nativeEvent.pageX;
    const fallbackY = event.nativeEvent.pageY;
    const setFallbackAnchor = () => {
      const size = accessibility.minTouchTargetDp;
      setDropdownAnchor({
        routine,
        x: fallbackX - size / 2,
        y: fallbackY - size / 2,
        width: size,
        height: size,
      });
    };

    const node = menuButtonRefs.current[routine.id];
    if (node && typeof node.measureInWindow === 'function') {
      node.measureInWindow((x, y, width, height) => {
        if (width > 0 && height > 0) {
          setDropdownAnchor({ routine, x, y, width, height });
        } else {
          setFallbackAnchor();
        }
      });
      return;
    }

    setFallbackAnchor();
  };

  const closeDropdown = () => {
    setDropdownAnchor(null);
  };

  const closeModals = () => {
    if (busyAction) {
      return;
    }
    setModalMode('none');
    setActiveRoutine(null);
    setModalError(null);
  };

  const handleEditFromMenu = () => {
    if (!dropdownAnchor) {
      return;
    }
    const routineId = dropdownAnchor.routine.id;
    closeDropdown();
    handleOpenEditor(routineId);
  };

  const openRename = () => {
    if (!dropdownAnchor) {
      return;
    }
    const routine = dropdownAnchor.routine;
    closeDropdown();
    setActiveRoutine(routine);
    setRenameDraft(routine.name);
    setModalError(null);
    setModalMode('rename');
  };

  const openDelete = () => {
    if (!dropdownAnchor) {
      return;
    }
    const routine = dropdownAnchor.routine;
    closeDropdown();
    setActiveRoutine(routine);
    setModalError(null);
    setModalMode('delete');
  };

  const handleConfirmRename = async () => {
    if (!activeRoutine || busyAction) {
      return;
    }
    const trimmed = renameDraft.trim();
    if (trimmed.length === 0) {
      setModalError('Routine name cannot be empty.');
      return;
    }
    if (trimmed === activeRoutine.name) {
      closeModals();
      return;
    }
    setBusyAction(true);
    setModalError(null);
    try {
      await saveRoutine({
        ...activeRoutine,
        name: trimmed,
        updatedAt: new Date().toISOString(),
      });
      setModalMode('none');
      setActiveRoutine(null);
    } catch {
      setModalError('Could not rename routine. Please try again.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!activeRoutine || busyAction) {
      return;
    }
    setBusyAction(true);
    setModalError(null);
    try {
      await deleteRoutineById(activeRoutine.id);
      setModalMode('none');
      setActiveRoutine(null);
    } catch {
      setModalError('Could not delete routine. Please try again.');
    } finally {
      setBusyAction(false);
    }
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
              const freshness = Object.hasOwn(freshnessByRoutineId, routine.id)
                ? freshnessByRoutineId[routine.id]
                : null;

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

                    <View style={[styles.cardHeaderRight, { gap: spacing.xs }]}>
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

                      <View
                        collapsable={false}
                        ref={(node) => {
                          menuButtonRefs.current[routine.id] = node;
                        }}
                        style={{ marginRight: -spacing.sm }}
                      >
                        <Pressable
                          accessible
                          accessibilityRole="button"
                          accessibilityLabel={`Options for ${routine.name}`}
                          onPress={(event) => openOptions(routine, event)}
                          testID={`routine-menu-button-${routine.id}`}
                          style={({ pressed }) => [
                            styles.menuIconButton,
                            {
                              minWidth: accessibility.minTouchTargetDp,
                              minHeight: accessibility.minTouchTargetDp,
                              borderRadius: radius.pill,
                              opacity: pressed ? 0.65 : 1,
                            },
                          ]}
                        >
                          <MoreDotsIcon color={colors.icon.default} />
                        </Pressable>
                      </View>
                    </View>
                  </View>

                  {freshness?.freshnessBand === 'low' && freshness.lowBandReason !== null ? (
                    <LowDynamicismBadge
                      reason={freshness.lowBandReason}
                      onPress={() => handleOpenShuffle(routine.id)}
                      testID={`routine-low-dynamicism-badge-${routine.id}`}
                    />
                  ) : null}

                  <View style={[styles.actionsRow, { gap: spacing.sm }]}>
                    <ShuffleButton
                      label="Shuffle"
                      onPress={() => handleOpenShuffle(routine.id)}
                      disabled={routine.items.length === 0}
                      accessibilityLabel={`Shuffle ${routine.name}`}
                      testID={`routine-shuffle-button-${routine.id}`}
                      style={{
                        flex: 1,
                        paddingHorizontal: spacing.lg,
                        paddingVertical: spacing.sm,
                      }}
                    />
                    <PrimaryButton
                      label="Start"
                      onPress={() => handleStartRoutine(routine.id)}
                      accessibilityLabel={`Start workout for ${routine.name}`}
                      testID={`routine-start-button-${routine.id}`}
                      style={{
                        flex: 1,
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

      {/* Routine Options Tooltip Dropdown */}
      <Modal
        animationType="none"
        onRequestClose={closeDropdown}
        transparent
        visible={dropdownAnchor !== null}
      >
        <View style={styles.dropdownOverlay}>
          <Pressable
            accessible={false}
            onPress={closeDropdown}
            style={StyleSheet.absoluteFill}
            testID="routines-dropdown-backdrop"
          />
          {dropdownAnchor !== null && dropdownPosition !== null ? (
            <View
              style={[
                styles.dropdownPositioner,
                {
                  left: dropdownPosition.left,
                  top: dropdownPosition.top,
                  width: DROPDOWN_MENU_WIDTH,
                },
              ]}
            >
              {!dropdownPosition.flipUpward ? (
                <View
                  pointerEvents="none"
                  style={[
                    styles.dropdownCaret,
                    {
                      marginLeft: dropdownPosition.caretOffset,
                      marginBottom: -borderWidth.hairline,
                    },
                  ]}
                >
                  <TooltipCaret
                    borderColor={colors.border.strong}
                    direction="up"
                    fillColor={colors.bg.surfaceElevated}
                    strokeWidth={borderWidth.hairline}
                  />
                </View>
              ) : null}

              <View
                style={[
                  styles.dropdownCard,
                  {
                    width: DROPDOWN_MENU_WIDTH,
                    backgroundColor: colors.bg.surfaceElevated,
                    borderColor: colors.border.strong,
                    borderWidth: borderWidth.hairline,
                    borderRadius: radius.input,
                  },
                ]}
                testID="routines-options-dropdown"
              >
                <Pressable
                  accessible
                  accessibilityLabel={`Edit ${dropdownAnchor.routine.name}`}
                  accessibilityRole="button"
                  onPress={handleEditFromMenu}
                  testID="routines-menu-edit-button"
                  style={({ pressed }) => [
                    styles.dropdownRow,
                    {
                      minHeight: accessibility.minTouchTargetDp,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.xs,
                      gap: spacing.sm,
                      backgroundColor: pressed ? colors.bg.surface : colors.bg.surfaceElevated,
                    },
                  ]}
                >
                  <PencilIcon color={colors.icon.default} />
                  <Text
                    maxFontSizeMultiplier={maxFontScale}
                    style={{
                      color: colors.text.primary,
                      fontSize: typography.scale.body.fontSize,
                      fontWeight: typography.scale.body.fontWeight,
                      lineHeight: typography.scale.body.lineHeight,
                      flexShrink: 1,
                    }}
                  >
                    Edit
                  </Text>
                </Pressable>

                <View
                  style={{
                    height: borderWidth.hairline,
                    backgroundColor: colors.border.hairline,
                  }}
                />

                <Pressable
                  accessible
                  accessibilityLabel={`Rename ${dropdownAnchor.routine.name}`}
                  accessibilityRole="button"
                  onPress={openRename}
                  testID="routines-menu-rename-button"
                  style={({ pressed }) => [
                    styles.dropdownRow,
                    {
                      minHeight: accessibility.minTouchTargetDp,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.xs,
                      gap: spacing.sm,
                      backgroundColor: pressed ? colors.bg.surface : colors.bg.surfaceElevated,
                    },
                  ]}
                >
                  <RenameIcon color={colors.icon.default} />
                  <Text
                    maxFontSizeMultiplier={maxFontScale}
                    style={{
                      color: colors.text.primary,
                      fontSize: typography.scale.body.fontSize,
                      fontWeight: typography.scale.body.fontWeight,
                      lineHeight: typography.scale.body.lineHeight,
                      flexShrink: 1,
                    }}
                  >
                    Rename
                  </Text>
                </Pressable>

                <View
                  style={{
                    height: borderWidth.hairline,
                    backgroundColor: colors.border.hairline,
                  }}
                />

                <Pressable
                  accessible
                  accessibilityLabel={`Delete ${dropdownAnchor.routine.name}`}
                  accessibilityRole="button"
                  onPress={openDelete}
                  testID="routines-menu-delete-button"
                  style={({ pressed }) => [
                    styles.dropdownRow,
                    {
                      minHeight: accessibility.minTouchTargetDp,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.xs,
                      gap: spacing.sm,
                      backgroundColor: pressed ? colors.bg.surface : colors.bg.surfaceElevated,
                    },
                  ]}
                >
                  <TrashIcon color={colors.status.destructive} />
                  <Text
                    maxFontSizeMultiplier={maxFontScale}
                    style={{
                      color: colors.status.destructive,
                      fontSize: typography.scale.body.fontSize,
                      fontWeight: typography.scale.body.fontWeight,
                      lineHeight: typography.scale.body.lineHeight,
                      flexShrink: 1,
                    }}
                  >
                    Delete
                  </Text>
                </Pressable>
              </View>

              {dropdownPosition.flipUpward ? (
                <View
                  pointerEvents="none"
                  style={[
                    styles.dropdownCaret,
                    {
                      marginLeft: dropdownPosition.caretOffset,
                      marginTop: -borderWidth.hairline,
                    },
                  ]}
                >
                  <TooltipCaret
                    borderColor={colors.border.strong}
                    direction="down"
                    fillColor={colors.bg.surfaceElevated}
                    strokeWidth={borderWidth.hairline}
                  />
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </Modal>

      {/* Rename Routine Modal */}
      <Modal
        animationType="fade"
        onRequestClose={closeModals}
        transparent
        visible={modalMode === 'rename' && activeRoutine !== null}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <Pressable
            accessible={false}
            onPress={closeModals}
            style={[styles.modalBackdrop, { backgroundColor: colors.bg.canvas }]}
          />
          <SurfaceCard
            elevated
            style={[
              styles.sheetCard,
              {
                borderColor: colors.border.strong,
                gap: spacing.md,
                marginHorizontal: spacing.layout.screenGutter,
              },
            ]}
            testID="routines-rename-modal"
          >
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={maxFontScale}
              style={{
                color: colors.text.primary,
                fontSize: typography.scale.cardTitle.fontSize,
                fontWeight: typography.scale.cardTitle.fontWeight,
                lineHeight: typography.scale.cardTitle.lineHeight,
              }}
            >
              Rename Routine
            </Text>
            <TextInput
              accessibilityLabel="Routine name"
              autoFocus
              editable={!busyAction}
              maxFontSizeMultiplier={maxFontScale}
              onChangeText={(text) => {
                setRenameDraft(text);
                if (modalError !== null) {
                  setModalError(null);
                }
              }}
              onSubmitEditing={() => {
                void handleConfirmRename();
              }}
              placeholder="Routine name"
              placeholderTextColor={colors.text.muted}
              returnKeyType="done"
              selectTextOnFocus
              testID="routines-rename-input"
              value={renameDraft}
              style={[
                styles.renameInput,
                {
                  backgroundColor: colors.bg.surfaceElevated,
                  borderColor: colors.border.strong,
                  borderWidth: borderWidth.focus,
                  borderRadius: radius.input,
                  color: colors.text.primary,
                  fontSize: typography.scale.body.fontSize,
                  fontWeight: typography.scale.body.fontWeight,
                  lineHeight: typography.scale.body.lineHeight,
                  minHeight: accessibility.minTouchTargetDp,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                },
              ]}
            />
            {modalError !== null ? (
              <Text
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  color: colors.text.secondary,
                  fontSize: typography.scale.body.fontSize,
                  lineHeight: typography.scale.body.lineHeight,
                }}
              >
                {modalError}
              </Text>
            ) : null}
            <View style={[styles.confirmRow, { gap: spacing.md }]}>
              <View style={styles.modalActionSlot}>
                <SecondaryButton
                  disabled={busyAction}
                  fullWidth
                  label="Cancel"
                  onPress={closeModals}
                  testID="routines-rename-cancel"
                />
              </View>
              <View style={styles.modalActionSlot}>
                <PrimaryButton
                  disabled={busyAction || renameDraft.trim().length === 0}
                  fullWidth
                  label={busyAction ? 'Saving…' : 'Save'}
                  onPress={() => {
                    void handleConfirmRename();
                  }}
                  testID="routines-rename-save"
                />
              </View>
            </View>
          </SurfaceCard>
        </KeyboardAvoidingView>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        animationType="fade"
        onRequestClose={closeModals}
        transparent
        visible={modalMode === 'delete' && activeRoutine !== null}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            accessible={false}
            onPress={closeModals}
            style={[styles.modalBackdrop, { backgroundColor: colors.bg.canvas }]}
          />
          <SurfaceCard
            elevated
            style={[
              styles.sheetCard,
              {
                borderColor: colors.border.strong,
                gap: spacing.md,
                marginHorizontal: spacing.layout.screenGutter,
              },
            ]}
            testID="routines-delete-modal"
          >
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={maxFontScale}
              style={{
                color: colors.text.primary,
                fontSize: typography.scale.cardTitle.fontSize,
                fontWeight: typography.scale.cardTitle.fontWeight,
                lineHeight: typography.scale.cardTitle.lineHeight,
              }}
            >
              Delete Routine?
            </Text>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.body.fontSize,
                lineHeight: typography.scale.body.lineHeight,
              }}
            >
              Delete “{activeRoutine?.name.trim() || 'Untitled Routine'}”? Past workout sessions and
              history will remain intact.
            </Text>
            {modalError !== null ? (
              <Text
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  color: colors.text.secondary,
                  fontSize: typography.scale.body.fontSize,
                  lineHeight: typography.scale.body.lineHeight,
                }}
              >
                {modalError}
              </Text>
            ) : null}
            <View style={[styles.confirmRow, { gap: spacing.md }]}>
              <View style={styles.modalActionSlot}>
                <SecondaryButton
                  disabled={busyAction}
                  fullWidth
                  label="Cancel"
                  onPress={closeModals}
                  testID="routines-delete-cancel"
                />
              </View>
              <View style={styles.modalActionSlot}>
                <SecondaryButton
                  disabled={busyAction}
                  fullWidth
                  label={busyAction ? 'Deleting…' : 'Delete'}
                  onPress={() => {
                    void handleConfirmDelete();
                  }}
                  testID="routines-delete-confirm"
                  variant="destructive"
                />
              </View>
            </View>
          </SurfaceCard>
        </View>
      </Modal>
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
  cardHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  dynamicismBadge: {
    alignItems: 'center',
    flexShrink: 0,
  },
  menuIconButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dropdownOverlay: {
    flex: 1,
  },
  dropdownPositioner: {
    position: 'absolute',
  },
  dropdownCaret: {
    zIndex: 2,
    elevation: 8,
  },
  dropdownCard: {
    overflow: 'hidden',
    elevation: 8,
  },
  dropdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0.72,
  },
  sheetCard: {
    zIndex: 1,
  },
  renameInput: {
    width: '100%',
  },
  confirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalActionSlot: {
    flex: 1,
  },
});
