import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useAppData } from '../../src/data';
import {
  computeExerciseFreshnessSignals,
  getBaseSlotId,
  getSupersetGroupLabels,
  SUPERSET_COMPANION_SUFFIX,
  type Exercise,
  type Routine,
  type RoutineExercise,
  type ShuffleIntensity,
  type SlotChange,
} from '../../src/domain';
import {
  useHistoryStore,
  usePreferencesStore,
  useRoutineStore,
  useShuffleStore,
} from '../../src/store';
import { useTheme } from '../../src/theme';
import {
  ExerciseMediaFrame,
  PrimaryButton,
  ScreenHeader,
  SecondaryButton,
  ShuffleButton,
  SurfaceCard,
} from '../../src/ui';

interface IntensityOption {
  readonly value: ShuffleIntensity;
  readonly label: string;
}

const INTENSITY_OPTIONS: readonly IntensityOption[] = [
  { value: 'conservative', label: 'Conservative' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'adventurous', label: 'Adventurous' },
];

interface MuscleDeltaEntry {
  readonly muscle: string;
  readonly before: number;
  readonly after: number;
}

function formatMuscleLabel(raw: string): string {
  return raw.replace(/_/g, ' ').toUpperCase();
}

function formatFallbackExerciseName(exerciseId: string): string {
  return exerciseId.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatPrescription(item: RoutineExercise, exercise: Exercise | undefined): string {
  const unit = exercise?.equivalenceFactors.loggingUnit ?? 'reps';
  const suffix = unit === 'seconds' ? 's' : unit === 'meters' ? 'm' : '';
  const range =
    item.repRangeMin === item.repRangeMax
      ? `${item.repRangeMin}${suffix}`
      : `${item.repRangeMin}–${item.repRangeMax}${suffix}`;
  return `${item.targetSets} × ${range}`;
}

function buildMuscleDeltaEntries(
  beforeMap: Readonly<Record<string, number>>,
  afterMap: Readonly<Record<string, number>>,
): readonly MuscleDeltaEntry[] {
  const muscles = new Set<string>([...Object.keys(beforeMap), ...Object.keys(afterMap)]);
  const entries: MuscleDeltaEntry[] = [];
  for (const muscle of muscles) {
    const before = beforeMap[muscle] ?? 0;
    const after = afterMap[muscle] ?? 0;
    if (before > 0 || after > 0) {
      entries.push({ muscle, before, after });
    }
  }
  entries.sort(
    (a, b) =>
      Math.max(b.before, b.after) - Math.max(a.before, a.after) || a.muscle.localeCompare(b.muscle),
  );
  return entries;
}

function chunkIntoRows<T>(items: readonly T[], rowSize: number): readonly (readonly T[])[] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += rowSize) {
    rows.push(items.slice(i, i + rowSize));
  }
  return rows;
}

function LockIcon({
  locked,
  bodyColor,
  keyholeColor,
}: {
  readonly locked: boolean;
  readonly bodyColor: string;
  readonly keyholeColor: string;
}) {
  if (locked) {
    return (
      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" accessible={false}>
        <Path
          d="M7.5 10.5V7.5a4.5 4.5 0 0 1 9 0v3"
          stroke={bodyColor}
          strokeWidth={2.2}
          strokeLinecap="round"
        />
        <Rect x={4.5} y={10} width={15} height={11} rx={2.5} fill={bodyColor} />
        <Circle cx={12} cy={14.5} r={1.35} fill={keyholeColor} />
        <Path d="M12 15.5v2.2" stroke={keyholeColor} strokeWidth={1.6} strokeLinecap="round" />
      </Svg>
    );
  }
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d="M8.5 10.5V7.2a4.5 4.5 0 0 1 8.4-2.1"
        stroke={bodyColor}
        strokeWidth={1.85}
        strokeLinecap="round"
      />
      <Rect x={5} y={10.5} width={14} height={10} rx={2.2} stroke={bodyColor} strokeWidth={1.85} />
    </Svg>
  );
}

function ChevronRightIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d="M9 6L15 12L9 18"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

interface IntensitySegmentedControlProps {
  readonly value: ShuffleIntensity;
  readonly disabled: boolean;
  readonly onSelect: (intensity: ShuffleIntensity) => void;
}

function IntensitySegmentedControl({ value, disabled, onSelect }: IntensitySegmentedControlProps) {
  const { theme, mode } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;

  const trackBg = mode === 'dark' ? colors.bg.surface : colors.bg.surfaceElevated;
  const activeBg = mode === 'dark' ? colors.border.strong : colors.bg.canvas;

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Shuffle intensity"
      style={[
        styles.segmentedTrack,
        {
          backgroundColor: trackBg,
          borderColor: mode === 'dark' ? colors.border.strong : colors.border.hairline,
          borderWidth: borderWidth.hairline,
          borderRadius: radius.input,
          padding: 3,
          gap: 3,
        },
      ]}
      testID="shuffle-intensity-control"
    >
      {INTENSITY_OPTIONS.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessible
            accessibilityRole="radio"
            accessibilityLabel={`${option.label} shuffle intensity`}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onSelect(option.value)}
            testID={`shuffle-intensity-${option.value}`}
            style={({ pressed }) => [
              styles.segmentedOption,
              {
                backgroundColor: selected ? activeBg : 'transparent',
                borderColor: selected && mode === 'light' ? colors.border.strong : 'transparent',
                borderWidth: selected && mode === 'light' ? borderWidth.hairline : 0,
                borderRadius: radius.sm,
                minHeight: accessibility.minTouchTargetPt,
                paddingHorizontal: spacing.xs,
                paddingVertical: spacing.sm,
                opacity: disabled ? 0.55 : pressed && !selected ? 0.72 : 1,
              },
            ]}
          >
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: selected ? colors.text.primary : colors.text.secondary,
                fontSize: typography.scale.body.fontSize - 1,
                fontWeight: selected ? '600' : '500',
                lineHeight: 18,
                textAlign: 'center',
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

interface SummaryChipProps {
  readonly count: number;
  readonly label: string;
  readonly testID: string;
}

function SummaryChip({ count, label, testID }: SummaryChipProps) {
  const { theme } = useTheme();
  const { colors, spacing, radius, borderWidth, accessibility } = theme;

  return (
    <View
      accessible
      accessibilityLabel={`${count} ${label.toLowerCase()}`}
      style={[
        styles.summaryChip,
        {
          backgroundColor: colors.bg.surface,
          borderColor: colors.border.hairline,
          borderWidth: borderWidth.hairline,
          borderRadius: radius.pill,
          paddingHorizontal: spacing.sm,
          paddingVertical: 3,
          gap: spacing.xs,
        },
      ]}
      testID={testID}
    >
      <Text
        maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
        style={{
          color: colors.text.primary,
          fontSize: 12,
          fontWeight: '600',
          lineHeight: 16,
          fontVariant: ['tabular-nums'],
        }}
      >
        {count}
      </Text>
      <Text
        maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
        style={{
          color: colors.text.secondary,
          fontSize: 12,
          fontWeight: '500',
          lineHeight: 16,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

interface VolumeDeltaTrayProps {
  readonly entries: readonly MuscleDeltaEntry[];
  readonly changedCount: number;
  readonly lockedCount: number;
  readonly keptCount: number;
}

function VolumeDeltaTray({ entries, changedCount, lockedCount, keptCount }: VolumeDeltaTrayProps) {
  const { theme } = useTheme();
  const { colors, typography, spacing, borderWidth, accessibility } = theme;
  const rows = useMemo(() => chunkIntoRows(entries, 3), [entries]);

  return (
    <View style={{ gap: spacing.sm }} testID="shuffle-volume-delta-section">
      <View style={[styles.sectionHeaderRow, { gap: spacing.sm }]}>
        <Text
          maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
          style={{
            color: colors.text.muted,
            fontSize: typography.scale.microLabel.fontSize,
            fontWeight: typography.scale.microLabel.fontWeight,
            lineHeight: typography.scale.microLabel.lineHeight,
            letterSpacing: typography.scale.microLabel.letterSpacing,
            textTransform: typography.scale.microLabel.textTransform,
          }}
        >
          VOLUME DELTA
        </Text>

        <View style={[styles.chipsRow, { gap: spacing.xs }]}>
          <SummaryChip count={changedCount} label="Changed" testID="shuffle-count-changed" />
          <SummaryChip count={lockedCount} label="Locked" testID="shuffle-count-locked" />
          <SummaryChip count={keptCount} label="Kept" testID="shuffle-count-kept" />
        </View>
      </View>

      <SurfaceCard style={{ paddingHorizontal: spacing.sm, paddingVertical: spacing.md }}>
        {rows.length === 0 ? (
          <Text
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            style={{
              color: colors.text.muted,
              fontSize: typography.scale.body.fontSize,
              lineHeight: typography.scale.body.lineHeight,
              textAlign: 'center',
              paddingVertical: spacing.xs,
            }}
          >
            No planned sets to compare.
          </Text>
        ) : (
          <View style={{ gap: spacing.md }}>
            {rows.map((row, rowIndex) => (
              <React.Fragment key={`delta-row-${rowIndex}`}>
                {rowIndex > 0 ? (
                  <View
                    style={{
                      height: borderWidth.hairline,
                      backgroundColor: colors.border.hairline,
                      marginHorizontal: spacing.xs,
                    }}
                  />
                ) : null}
                <View style={styles.deltaRow}>
                  {row.map((entry, colIndex) => (
                    <View
                      key={entry.muscle}
                      accessible
                      accessibilityLabel={`${formatMuscleLabel(entry.muscle)} sets ${entry.before} to ${entry.after}`}
                      style={[
                        styles.deltaCell,
                        {
                          borderLeftWidth: colIndex > 0 ? borderWidth.hairline : 0,
                          borderLeftColor: colors.border.hairline,
                          paddingHorizontal: spacing.xs,
                          gap: spacing.xs,
                        },
                      ]}
                      testID={`shuffle-delta-${entry.muscle}`}
                    >
                      <Text
                        maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                        style={{
                          color: colors.text.primary,
                          fontSize: 20,
                          fontWeight: '700',
                          lineHeight: 24,
                          fontVariant: ['tabular-nums'],
                          textAlign: 'center',
                        }}
                      >
                        {entry.before}
                        <Text
                          style={{
                            color: colors.text.muted,
                            fontSize: 16,
                            fontWeight: '600',
                          }}
                        >
                          {' → '}
                        </Text>
                        {entry.after}
                      </Text>
                      <Text
                        maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                        style={{
                          color: colors.text.muted,
                          fontSize: typography.scale.microLabel.fontSize,
                          fontWeight: typography.scale.microLabel.fontWeight,
                          lineHeight: typography.scale.microLabel.lineHeight,
                          letterSpacing: typography.scale.microLabel.letterSpacing,
                          textTransform: typography.scale.microLabel.textTransform,
                          textAlign: 'center',
                        }}
                      >
                        {formatMuscleLabel(entry.muscle)}
                      </Text>
                    </View>
                  ))}
                </View>
              </React.Fragment>
            ))}
          </View>
        )}
      </SurfaceCard>
    </View>
  );
}

interface ShuffleDiffRowProps {
  readonly item: RoutineExercise;
  readonly index: number;
  readonly change: SlotChange | undefined;
  readonly isLocked: boolean;
  readonly supersetLabel?: string;
  readonly proposedExercise: Exercise | undefined;
  readonly originalExercise: Exercise | undefined;
  readonly onOpenDetail: (exerciseId: string) => void;
  readonly onToggleLock: (slotId: string) => void;
}

const ShuffleDiffRow = memo(function ShuffleDiffRow({
  item,
  index,
  change,
  isLocked,
  supersetLabel,
  proposedExercise,
  originalExercise,
  onOpenDetail,
  onToggleLock,
}: ShuffleDiffRowProps) {
  const { theme, mode } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const [mediaSize, setMediaSize] = useState(72);

  const isCompanion = item.slotId.endsWith(SUPERSET_COMPANION_SUFFIX);
  const baseSlotId = getBaseSlotId(item.slotId);
  const isSupersetSwap = change?.changeType === 'superset_swap';
  const showOldName =
    !isCompanion && change !== undefined && change.originalExerciseId !== change.proposedExerciseId;
  const isReplaced =
    (change !== undefined && change.originalExerciseId !== change.proposedExerciseId) ||
    isSupersetSwap;
  const isReordered = !isReplaced && change?.changeType === 'reordered';
  const showSupersetPill = Boolean(supersetLabel) || isCompanion;
  const resolvedSupersetLabel = supersetLabel ?? 'Superset';

  const proposedName = proposedExercise?.name ?? formatFallbackExerciseName(item.exerciseId);
  const originalName = change
    ? (originalExercise?.name ?? formatFallbackExerciseName(change.originalExerciseId))
    : proposedName;

  const prescription = formatPrescription(item, proposedExercise);
  const statusText = isLocked ? 'Locked' : isReordered ? 'Reordered' : 'Kept';

  const rowA11yLabel = isCompanion
    ? `${proposedName}, ${prescription}, ${resolvedSupersetLabel}${isLocked ? ', locked' : ''}`
    : showOldName
      ? `Swapped ${originalName} for ${proposedName}, ${prescription}${showSupersetPill ? `, ${resolvedSupersetLabel}` : ''}${isLocked ? ', locked' : ''}`
      : `${proposedName}, ${prescription}, ${statusText.toLowerCase()}${showSupersetPill ? `, ${resolvedSupersetLabel}` : ''}`;

  return (
    <View
      style={[
        styles.diffCard,
        {
          backgroundColor: colors.bg.surface,
          borderColor: colors.border.hairline,
          borderWidth: borderWidth.hairline,
          borderRadius: radius.card,
        },
      ]}
      testID={`shuffle-diff-row-${index}`}
    >
      {isReplaced ? (
        <View
          accessible={false}
          style={[styles.swappedStripe, { backgroundColor: colors.accent.primary }]}
          testID={`shuffle-diff-stripe-${index}`}
        />
      ) : null}

      <View
        style={[
          styles.diffContent,
          {
            paddingLeft: isReplaced ? spacing.md - 3 : spacing.md,
            paddingRight: isCompanion ? spacing.md : spacing.xs,
            paddingVertical: spacing.md,
            gap: spacing.md,
          },
        ]}
      >
        <Pressable
          accessible
          accessibilityRole="button"
          accessibilityLabel={`${rowA11yLabel}. View details and history`}
          onPress={() => onOpenDetail(item.exerciseId)}
          style={({ pressed }) => [
            styles.diffDetailButton,
            { gap: spacing.md, opacity: pressed ? 0.72 : 1 },
          ]}
          testID={`shuffle-diff-detail-${index}`}
        >
          <ExerciseMediaFrame
            autoPlay
            exerciseName={proposedName}
            frames={proposedExercise?.mediaFrames ?? []}
            highlightPrimaryMuscle
            interactive={false}
            showFrameDots={false}
            size={mediaSize}
            testID={`shuffle-diff-media-${index}`}
            themeMode={mode}
          />

          <View
            onLayout={(evt) => {
              const measured = Math.max(72, Math.min(96, Math.ceil(evt.nativeEvent.layout.height)));
              setMediaSize((prev) => (Math.abs(measured - prev) >= 2 ? measured : prev));
            }}
            style={[styles.diffTextColumn, { gap: 2 }]}
          >
            {showOldName ? (
              <Text
                maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                style={{
                  color: colors.status.destructive,
                  textDecorationLine: 'line-through',
                  textDecorationColor: colors.status.destructive,
                  fontSize: 14,
                  fontWeight: '500',
                  lineHeight: 19,
                }}
                testID={`shuffle-diff-old-name-${index}`}
              >
                {originalName}
              </Text>
            ) : null}

            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.primary,
                fontSize: typography.scale.cardTitle.fontSize,
                fontWeight: typography.scale.cardTitle.fontWeight,
                lineHeight: typography.scale.cardTitle.lineHeight,
                letterSpacing: typography.scale.cardTitle.letterSpacing,
              }}
              testID={`shuffle-diff-name-${index}`}
            >
              {proposedName}
            </Text>

            <View style={[styles.diffMetaRow, { gap: spacing.sm, marginTop: 2 }]}>
              <Text
                maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                style={{
                  color: colors.text.muted,
                  fontSize: 13,
                  fontWeight: '500',
                  lineHeight: 18,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {isReplaced ? prescription : `${prescription} · ${statusText}`}
              </Text>

              {isReplaced ? (
                <View
                  style={[
                    styles.swappedPill,
                    {
                      backgroundColor: colors.accent.subtleBg,
                      borderRadius: radius.pill,
                      paddingHorizontal: spacing.sm,
                      paddingVertical: 2,
                      gap: 5,
                    },
                  ]}
                  testID={`shuffle-diff-badge-${index}`}
                >
                  <View
                    style={[
                      styles.swappedDot,
                      {
                        backgroundColor: colors.accent.primary,
                        borderRadius: radius.pill,
                      },
                    ]}
                  />
                  <Text
                    maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                    style={{
                      color: colors.accent.primary,
                      fontSize: 12,
                      fontWeight: '600',
                      lineHeight: 16,
                    }}
                  >
                    Swapped
                  </Text>
                </View>
              ) : null}

              {showSupersetPill ? (
                <View
                  style={[
                    styles.supersetPill,
                    {
                      backgroundColor: colors.bg.surfaceElevated,
                      borderColor: colors.border.strong,
                      borderWidth: borderWidth.hairline,
                      borderRadius: radius.pill,
                      paddingHorizontal: spacing.sm,
                      paddingVertical: 2,
                    },
                  ]}
                  testID={`shuffle-diff-superset-${index}`}
                >
                  <Text
                    maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                    style={{
                      color: colors.text.secondary,
                      fontSize: typography.scale.microLabel.fontSize,
                      fontWeight: typography.scale.microLabel.fontWeight,
                      lineHeight: typography.scale.microLabel.lineHeight,
                      letterSpacing: typography.scale.microLabel.letterSpacing,
                      textTransform: typography.scale.microLabel.textTransform,
                    }}
                  >
                    {resolvedSupersetLabel.toUpperCase()}
                  </Text>
                </View>
              ) : null}

              {isReplaced && isLocked ? (
                <Text
                  maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                  style={{
                    color: colors.text.muted,
                    fontSize: 13,
                    fontWeight: '500',
                    lineHeight: 18,
                  }}
                >
                  · Locked
                </Text>
              ) : null}
            </View>
          </View>

          <ChevronRightIcon color={colors.icon.muted} />
        </Pressable>

        {isCompanion ? null : (
          <Pressable
            accessible
            accessibilityRole="switch"
            accessibilityLabel={
              isLocked
                ? `Unlock ${proposedName} for shuffle`
                : `Lock ${proposedName} during shuffle`
            }
            accessibilityState={{ checked: isLocked }}
            hitSlop={spacing.xs}
            onPress={() => onToggleLock(baseSlotId)}
            testID={`shuffle-diff-lock-${index}`}
            style={({ pressed }) => [
              styles.lockButton,
              {
                minWidth: accessibility.minTouchTargetDp,
                minHeight: accessibility.minTouchTargetDp,
                borderRadius: radius.pill,
                opacity: pressed ? 0.65 : 1,
              },
            ]}
          >
            <LockIcon
              locked={isLocked}
              bodyColor={isLocked ? colors.accent.primary : colors.icon.muted}
              keyholeColor={colors.accent.onPrimary}
            />
          </Pressable>
        )}
      </View>
    </View>
  );
});

export default function ShuffleDiffScreen() {
  const { routineId: rawRoutineId } = useLocalSearchParams<{ routineId?: string | string[] }>();
  const routineId = Array.isArray(rawRoutineId) ? rawRoutineId[0] : rawRoutineId;

  const router = useRouter();
  const insets = useSafeAreaInsets();
  const data = useAppData();
  const { theme } = useTheme();
  const { colors, typography, spacing, borderWidth, accessibility } = theme;

  const defaultIntensity = usePreferencesStore(
    (state) => state.preferences.defaultShuffleIntensity,
  );
  const referenceBodyweightKg = usePreferencesStore(
    (state) => state.preferences.referenceBodyweightKg,
  );

  const userRoutines = useRoutineStore((state) => state.userRoutines);
  const starterTemplates = useRoutineStore((state) => state.starterTemplates);
  const routinesHydrated = useRoutineStore((state) => state.hydrated);
  const routineRepo = useRoutineStore((state) => state.repo);
  const hydrateRoutines = useRoutineStore((state) => state.hydrate);
  const saveRoutine = useRoutineStore((state) => state.saveRoutine);

  const completedSessions = useHistoryStore((state) => state.completedSessions);
  const historyHydrated = useHistoryStore((state) => state.hydrated);
  const sessionRepo = useHistoryStore((state) => state.sessionRepo);
  const exerciseRepo = useHistoryStore((state) => state.exerciseRepo);
  const hydrateHistory = useHistoryStore((state) => state.hydrate);

  const intensity = useShuffleStore((state) => state.intensity);
  const previewLockedSlotIds = useShuffleStore((state) => state.previewLockedSlotIds);
  const proposal = useShuffleStore((state) => state.proposal);
  const isShuffling = useShuffleStore((state) => state.isShuffling);
  const startShuffleSession = useShuffleStore((state) => state.startShuffleSession);
  const shuffleAgain = useShuffleStore((state) => state.shuffleAgain);
  const setIntensity = useShuffleStore((state) => state.setIntensity);
  const togglePreviewLock = useShuffleStore((state) => state.togglePreviewLock);
  const acceptRoutineUpdate = useShuffleStore((state) => state.acceptRoutineUpdate);
  const cancelShuffle = useShuffleStore((state) => state.cancel);

  const [exercisesById, setExercisesById] = useState<Readonly<Record<string, Exercise>>>({});
  const [exercisesLoaded, setExercisesLoaded] = useState(false);
  const [deepLinkRoutine, setDeepLinkRoutine] = useState<Routine | null>(null);
  const [deepLinkCheckedId, setDeepLinkCheckedId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isAccepting, setIsAccepting] = useState(false);

  const mountedRef = useRef(true);
  const initiatedForRoutineIdRef = useRef<string | null>(null);
  const acceptedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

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

  const loadExercises = useCallback(async (): Promise<Readonly<
    Record<string, Exercise>
  > | null> => {
    try {
      const list = await data.exercises.listAll();
      if (!mountedRef.current) {
        return null;
      }
      const map: Record<string, Exercise> = {};
      for (const exercise of list) {
        map[exercise.id] = exercise;
      }
      setExercisesById(map);
      setExercisesLoaded(true);
      return map;
    } catch {
      if (!mountedRef.current) {
        return null;
      }
      setErrorMessage('Could not load exercise catalog. Please try again.');
      setExercisesLoaded(true);
      return null;
    }
  }, [data.exercises]);

  useEffect(() => {
    setExercisesLoaded(false);
    void loadExercises();
  }, [loadExercises]);

  const storeRoutine = useMemo(() => {
    if (!routineId) {
      return null;
    }
    return (
      userRoutines.find((r) => r.id === routineId) ??
      starterTemplates.find((r) => r.id === routineId) ??
      null
    );
  }, [routineId, starterTemplates, userRoutines]);

  useEffect(() => {
    if (!routinesHydrated || !routineId || storeRoutine !== null) {
      return;
    }
    if (deepLinkCheckedId === routineId) {
      return;
    }
    let active = true;
    data.routines
      .getById(routineId)
      .then((found) => {
        if (!active) {
          return;
        }
        setDeepLinkRoutine(found);
        setDeepLinkCheckedId(routineId);
      })
      .catch(() => {
        if (!active) {
          return;
        }
        setDeepLinkRoutine(null);
        setDeepLinkCheckedId(routineId);
      });
    return () => {
      active = false;
    };
  }, [data.routines, deepLinkCheckedId, routineId, routinesHydrated, storeRoutine]);

  const routine = storeRoutine ?? (deepLinkRoutine?.id === routineId ? deepLinkRoutine : null);
  const resolvingRoutine =
    Boolean(routineId) &&
    (!routinesHydrated || (storeRoutine === null && deepLinkCheckedId !== routineId));

  useEffect(() => {
    if (
      !routine ||
      routine.items.length === 0 ||
      !routinesHydrated ||
      !historyHydrated ||
      !exercisesLoaded
    ) {
      return;
    }
    if (initiatedForRoutineIdRef.current === routine.id) {
      return;
    }
    initiatedForRoutineIdRef.current = routine.id;
    acceptedRef.current = false;
    setErrorMessage(null);
    const signals =
      Object.keys(exercisesById).length > 0
        ? computeExerciseFreshnessSignals(
            routine,
            completedSessions,
            exercisesById,
            new Date().toISOString(),
            referenceBodyweightKg,
          )
        : [];
    void startShuffleSession(
      routine,
      defaultIntensity,
      completedSessions,
      data.shuffle,
      undefined,
      signals,
    ).catch(() => {
      setErrorMessage('Could not generate a shuffle preview. Please try again.');
    });
  }, [
    completedSessions,
    data.shuffle,
    defaultIntensity,
    exercisesById,
    exercisesLoaded,
    historyHydrated,
    referenceBodyweightKg,
    routine,
    routinesHydrated,
    startShuffleSession,
  ]);

  useEffect(() => {
    return () => {
      initiatedForRoutineIdRef.current = null;
      if (!acceptedRef.current) {
        cancelShuffle();
      }
    };
  }, [cancelShuffle]);

  const changeBySlotId = useMemo(() => {
    const map = new Map<string, SlotChange>();
    if (!proposal) {
      return map;
    }
    for (const change of proposal.changes) {
      map.set(change.slotId, change);
    }
    return map;
  }, [proposal]);

  const supersetLabels = useMemo(
    () =>
      proposal
        ? getSupersetGroupLabels(proposal.proposedItems)
        : ({} as Readonly<Record<string, string>>),
    [proposal],
  );

  const lockedSet = useMemo(() => new Set(previewLockedSlotIds), [previewLockedSlotIds]);

  const { changedCount, lockedCount, keptCount } = useMemo(() => {
    if (!proposal) {
      return { changedCount: 0, lockedCount: 0, keptCount: 0 };
    }
    let changed = 0;
    let locked = 0;
    let kept = 0;
    for (const item of proposal.proposedItems) {
      const isCompanion = item.slotId.endsWith(SUPERSET_COMPANION_SUFFIX);
      const change = changeBySlotId.get(item.slotId);
      const isReplaced =
        (change !== undefined && change.originalExerciseId !== change.proposedExerciseId) ||
        change?.changeType === 'superset_swap';
      const isLocked = lockedSet.has(getBaseSlotId(item.slotId));
      if (isReplaced) {
        changed += 1;
      }
      if (isLocked && !isCompanion) {
        locked += 1;
      }
      if (!isReplaced && !isLocked) {
        kept += 1;
      }
    }
    return { changedCount: changed, lockedCount: locked, keptCount: kept };
  }, [changeBySlotId, lockedSet, proposal]);

  const muscleDeltaEntries = useMemo(() => {
    if (!proposal) {
      return [];
    }
    return buildMuscleDeltaEntries(proposal.muscleVolumeBefore, proposal.muscleVolumeAfter);
  }, [proposal]);

  const handleSelectIntensity = useCallback(
    (nextIntensity: ShuffleIntensity) => {
      if (isShuffling || nextIntensity === intensity) {
        return;
      }
      setErrorMessage(null);
      void setIntensity(nextIntensity, completedSessions, data.shuffle).catch(() => {
        setErrorMessage('Could not update shuffle intensity. Please try again.');
      });
    },
    [completedSessions, data.shuffle, intensity, isShuffling, setIntensity],
  );

  const handleShuffleAgain = useCallback(() => {
    if (isShuffling || !routine) {
      return;
    }
    setErrorMessage(null);
    void shuffleAgain(completedSessions, data.shuffle).catch(() => {
      setErrorMessage('Could not generate another shuffle. Please try again.');
    });
  }, [completedSessions, data.shuffle, isShuffling, routine, shuffleAgain]);

  const handleRetryInitial = useCallback(() => {
    if (!routine || routine.items.length === 0) {
      return;
    }
    setErrorMessage(null);
    initiatedForRoutineIdRef.current = routine.id;
    const ensureExercises =
      Object.keys(exercisesById).length > 0 ? Promise.resolve(exercisesById) : loadExercises();
    void ensureExercises
      .then((catalogMap) => {
        if (!catalogMap || !mountedRef.current) {
          return undefined;
        }
        const signals =
          Object.keys(catalogMap).length > 0
            ? computeExerciseFreshnessSignals(
                routine,
                completedSessions,
                catalogMap,
                new Date().toISOString(),
                referenceBodyweightKg,
              )
            : [];
        return startShuffleSession(
          routine,
          intensity,
          completedSessions,
          data.shuffle,
          undefined,
          signals,
        );
      })
      .catch(() => {
        if (mountedRef.current) {
          setErrorMessage('Could not generate a shuffle preview. Please try again.');
        }
      });
  }, [
    completedSessions,
    data.shuffle,
    exercisesById,
    intensity,
    loadExercises,
    referenceBodyweightKg,
    routine,
    startShuffleSession,
  ]);

  const handleOpenExerciseDetail = useCallback(
    (exerciseId: string) => {
      router.push({ pathname: '/exercises/[id]', params: { id: exerciseId } });
    },
    [router],
  );

  const handleToggleLock = useCallback(
    (slotId: string) => {
      togglePreviewLock(slotId);
    },
    [togglePreviewLock],
  );

  const handleCancel = useCallback(() => {
    acceptedRef.current = false;
    cancelShuffle();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/routines' as Href);
    }
  }, [cancelShuffle, router]);

  const handleAccept = useCallback(async () => {
    if (!routine || !proposal || isShuffling || isAccepting) {
      return;
    }
    setIsAccepting(true);
    setErrorMessage(null);
    const updatedRoutine: Routine = {
      ...routine,
      items: proposal.proposedItems.map((item, idx) => ({ ...item, orderIndex: idx })),
      updatedAt: new Date().toISOString(),
    };
    try {
      await saveRoutine(updatedRoutine);
      acceptedRef.current = true;
      acceptRoutineUpdate();
      router.replace('/(tabs)/routines' as Href);
    } catch {
      if (mountedRef.current) {
        setErrorMessage('Could not save shuffled routine. Please try again.');
        setIsAccepting(false);
      }
    }
  }, [acceptRoutineUpdate, isAccepting, isShuffling, proposal, routine, router, saveRoutine]);

  if (resolvingRoutine || !historyHydrated || !exercisesLoaded) {
    return (
      <SafeAreaView
        edges={['top', 'left', 'right', 'bottom']}
        style={[styles.centeredScreen, { backgroundColor: colors.bg.canvas }]}
        testID="shuffle-loading-screen"
      >
        <ActivityIndicator color={colors.text.primary} size="large" />
        <Text
          maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
          style={{
            color: colors.text.secondary,
            fontSize: typography.scale.body.fontSize,
            marginTop: spacing.md,
          }}
        >
          Loading shuffle preview…
        </Text>
      </SafeAreaView>
    );
  }

  if (!routine) {
    return (
      <SafeAreaView
        edges={['top', 'left', 'right', 'bottom']}
        style={[styles.centeredScreen, { backgroundColor: colors.bg.canvas, padding: spacing.xl }]}
        testID="shuffle-not-found-screen"
      >
        <SurfaceCard style={{ width: '100%', gap: spacing.md, alignItems: 'center' }}>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            style={{
              color: colors.text.primary,
              fontSize: typography.scale.screenTitle.fontSize,
              fontWeight: typography.scale.screenTitle.fontWeight,
              textAlign: 'center',
            }}
          >
            Routine Not Found
          </Text>
          <Text
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            style={{
              color: colors.text.secondary,
              fontSize: typography.scale.body.fontSize,
              lineHeight: typography.scale.body.lineHeight,
              textAlign: 'center',
            }}
          >
            This routine may have been deleted before opening shuffle preview.
          </Text>
          <SecondaryButton label="Go Back" onPress={handleCancel} testID="shuffle-not-found-back" />
        </SurfaceCard>
      </SafeAreaView>
    );
  }

  if (routine.items.length === 0) {
    return (
      <SafeAreaView
        edges={['top', 'left', 'right', 'bottom']}
        style={[styles.centeredScreen, { backgroundColor: colors.bg.canvas, padding: spacing.xl }]}
        testID="shuffle-empty-routine-screen"
      >
        <SurfaceCard style={{ width: '100%', gap: spacing.md, alignItems: 'center' }}>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            style={{
              color: colors.text.primary,
              fontSize: typography.scale.screenTitle.fontSize,
              fontWeight: typography.scale.screenTitle.fontWeight,
              textAlign: 'center',
            }}
          >
            Nothing to Shuffle
          </Text>
          <Text
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            style={{
              color: colors.text.secondary,
              fontSize: typography.scale.body.fontSize,
              lineHeight: typography.scale.body.lineHeight,
              textAlign: 'center',
            }}
          >
            Add at least one exercise to {routine.name} before shuffling.
          </Text>
          <View style={[styles.emptyActionsRow, { gap: spacing.sm }]}>
            <SecondaryButton label="Cancel" onPress={handleCancel} testID="shuffle-empty-cancel" />
            <PrimaryButton
              label="Edit Routine"
              onPress={() => router.replace(`/routines/${encodeURIComponent(routine.id)}` as Href)}
              testID="shuffle-empty-edit"
            />
          </View>
        </SurfaceCard>
      </SafeAreaView>
    );
  }

  const actionsDisabled = isShuffling || isAccepting || !proposal;

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safeArea, { backgroundColor: colors.bg.canvas }]}
      testID="shuffle-diff-screen"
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
          title="Shuffle Preview"
          subtitle={routine.name}
          testID="shuffle-diff-header"
        />

        <IntensitySegmentedControl
          disabled={isShuffling || isAccepting}
          onSelect={handleSelectIntensity}
          value={intensity}
        />

        {errorMessage ? (
          <SurfaceCard
            style={{
              borderColor: colors.border.strong,
              gap: spacing.sm,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
            testID="shuffle-error-banner"
          >
            <Text
              accessibilityRole="alert"
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                flex: 1,
                color: colors.text.primary,
                fontSize: typography.scale.body.fontSize - 1,
                lineHeight: 20,
              }}
            >
              {errorMessage}
            </Text>
            {!proposal ? (
              <SecondaryButton
                label="Retry"
                onPress={handleRetryInitial}
                style={{ paddingHorizontal: spacing.md }}
                testID="shuffle-retry-button"
              />
            ) : null}
          </SurfaceCard>
        ) : null}

        {proposal ? (
          <>
            <VolumeDeltaTray
              changedCount={changedCount}
              entries={muscleDeltaEntries}
              keptCount={keptCount}
              lockedCount={lockedCount}
            />

            <View
              style={{
                gap: 0,
                opacity: isShuffling ? 0.65 : 1,
              }}
              testID="shuffle-diff-list"
            >
              {proposal.proposedItems.map((item, index) => {
                const change = changeBySlotId.get(item.slotId);
                const nextItem = proposal.proposedItems[index + 1];
                const sharesSupersetWithNext = Boolean(
                  item.supersetGroupId && item.supersetGroupId === nextItem?.supersetGroupId,
                );
                const supersetLabel = item.supersetGroupId
                  ? supersetLabels[item.supersetGroupId]
                  : undefined;
                return (
                  <React.Fragment key={item.slotId}>
                    <ShuffleDiffRow
                      change={change}
                      index={index}
                      isLocked={lockedSet.has(getBaseSlotId(item.slotId))}
                      item={item}
                      onOpenDetail={handleOpenExerciseDetail}
                      onToggleLock={handleToggleLock}
                      originalExercise={
                        change ? exercisesById[change.originalExerciseId] : undefined
                      }
                      proposedExercise={exercisesById[item.exerciseId]}
                      supersetLabel={supersetLabel}
                    />
                    {index < proposal.proposedItems.length - 1 ? (
                      sharesSupersetWithNext ? (
                        <View
                          accessible={false}
                          style={styles.supersetConnectorWrap}
                          testID={`shuffle-diff-connector-${index}`}
                        >
                          <View
                            style={[
                              styles.supersetConnectorBar,
                              {
                                height: spacing.md,
                                backgroundColor: colors.border.strong,
                              },
                            ]}
                          />
                        </View>
                      ) : (
                        <View accessible={false} style={{ height: spacing.md }} />
                      )
                    ) : null}
                  </React.Fragment>
                );
              })}
            </View>
          </>
        ) : isShuffling ? (
          <View
            style={[styles.inlineLoading, { paddingVertical: spacing['3xl'], gap: spacing.md }]}
            testID="shuffle-generating-indicator"
          >
            <ActivityIndicator color={colors.text.primary} size="large" />
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.body.fontSize,
              }}
            >
              Generating shuffle preview…
            </Text>
          </View>
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.bottomDock,
          {
            backgroundColor: colors.bg.surface,
            borderTopColor: colors.border.hairline,
            borderTopWidth: borderWidth.hairline,
            paddingHorizontal: spacing.layout.screenGutter,
            paddingTop: spacing.md,
            paddingBottom: Math.max(insets.bottom, spacing.md),
          },
        ]}
        testID="shuffle-bottom-dock"
      >
        <View style={[styles.bottomActionsRow, { gap: spacing.sm }]}>
          <SecondaryButton
            accessibilityLabel="Cancel shuffle preview"
            disabled={isAccepting}
            label="Cancel"
            onPress={handleCancel}
            style={[styles.cancelAction, { paddingHorizontal: spacing.md }]}
            testID="shuffle-cancel-button"
          />
          <ShuffleButton
            accessibilityLabel="Shuffle again keeping locked exercises"
            disabled={actionsDisabled}
            label="Shuffle Again"
            onPress={handleShuffleAgain}
            style={[styles.shuffleAgainAction, { paddingHorizontal: spacing.md }]}
            testID="shuffle-again-button"
          />
          <PrimaryButton
            accessibilityLabel="Accept shuffled exercises and update routine"
            disabled={actionsDisabled}
            label={isAccepting ? 'Saving…' : 'Accept'}
            onPress={() => {
              void handleAccept();
            }}
            style={[styles.acceptAction, { paddingHorizontal: spacing.md }]}
            testID="shuffle-accept-button"
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  centeredScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedTrack: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  segmentedOption: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  chipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  summaryChip: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deltaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deltaCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diffCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    overflow: 'hidden',
  },
  swappedStripe: {
    width: 3,
    alignSelf: 'stretch',
  },
  diffContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  diffDetailButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },
  diffTextColumn: {
    flex: 1,
    minWidth: 0,
  },
  diffMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  swappedPill: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  swappedDot: {
    width: 6,
    height: 6,
  },
  supersetPill: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  supersetConnectorWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  supersetConnectorBar: {
    width: 2,
  },
  lockButton: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  inlineLoading: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  bottomDock: {
    width: '100%',
  },
  bottomActionsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  cancelAction: {
    flex: 0.9,
  },
  shuffleAgainAction: {
    flex: 1.35,
  },
  acceptAction: {
    flex: 0.95,
  },
});
