import { useFocusEffect, useRouter, type Href } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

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

type RoutineModalMode = 'none' | 'options' | 'rename' | 'delete';

function MoreDotsIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Circle cx={5} cy={12} r={2} fill={color} />
      <Circle cx={12} cy={12} r={2} fill={color} />
      <Circle cx={19} cy={12} r={2} fill={color} />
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

  const [nowIso, setNowIso] = useState(() => new Date().toISOString());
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

  const handleStartRoutine = (routineId: string) => {
    router.push(`/workout/active?routineId=${encodeURIComponent(routineId)}` as Href);
  };

  const openOptions = (routine: Routine) => {
    setActiveRoutine(routine);
    setModalError(null);
    setModalMode('options');
  };

  const closeModals = () => {
    if (busyAction) {
      return;
    }
    setModalMode('none');
    setActiveRoutine(null);
    setModalError(null);
  };

  const openRename = () => {
    if (!activeRoutine) {
      return;
    }
    setRenameDraft(activeRoutine.name);
    setModalError(null);
    setModalMode('rename');
  };

  const openDelete = () => {
    if (!activeRoutine) {
      return;
    }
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

                      <Pressable
                        accessible
                        accessibilityRole="button"
                        accessibilityLabel={`Options for ${routine.name}`}
                        onPress={() => openOptions(routine)}
                        testID={`routine-menu-button-${routine.id}`}
                        style={({ pressed }) => [
                          styles.menuIconButton,
                          {
                            minWidth: accessibility.minTouchTargetDp,
                            minHeight: accessibility.minTouchTargetDp,
                            borderRadius: radius.pill,
                            marginRight: -spacing.sm,
                            opacity: pressed ? 0.65 : 1,
                          },
                        ]}
                      >
                        <MoreDotsIcon color={colors.icon.default} />
                      </Pressable>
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
                      accessibilityLabel={`Start workout for ${routine.name}`}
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

      {/* Routine Options Menu Modal */}
      <Modal
        animationType="fade"
        onRequestClose={closeModals}
        transparent
        visible={modalMode === 'options' && activeRoutine !== null}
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
            testID="routines-options-modal"
          >
            <View style={{ gap: spacing.xs }}>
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
                Routine Options
              </Text>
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
                {activeRoutine?.name ?? ''}
              </Text>
            </View>
            <SecondaryButton
              disabled={busyAction}
              fullWidth
              label="Rename Routine"
              onPress={openRename}
              testID="routines-menu-rename-button"
            />
            <SecondaryButton
              disabled={busyAction}
              fullWidth
              label="Delete Routine"
              onPress={openDelete}
              testID="routines-menu-delete-button"
              variant="destructive"
            />
            <SecondaryButton
              disabled={busyAction}
              fullWidth
              label="Cancel"
              onPress={closeModals}
              testID="routines-menu-cancel-button"
            />
          </SurfaceCard>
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
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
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
