import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { useAppData } from '../../src/data';
import {
  computeExerciseBaselineBest,
  computeSessionTotalVolumeKg,
  formatClockSeconds,
  getRemainingRestSeconds,
  getSupersetGroupLabels,
  kgToGrams,
  kgToLb,
  lbToKg,
  REF_BODYWEIGHT_KG,
  roundDisplayWeight,
  scoreSessionDynamicism,
  type EarnedPr,
  type Exercise,
  type ExerciseBaselineBest,
  type LoggedSet,
  type LoggingUnit,
  type Routine,
  type SessionExercise,
  type UnitSystem,
  type WorkoutSession,
} from '../../src/domain';
import {
  useActiveWorkoutStore,
  useHistoryStore,
  usePreferencesStore,
  useRoutineStore,
  useShuffleStore,
} from '../../src/store';
import { computeActiveElapsedSeconds } from '../../src/store/useActiveWorkoutStore';
import { getDynamicismColor, useTheme } from '../../src/theme';
import {
  cancelPendingHaptics,
  ExerciseDetailView,
  ExerciseMediaFrame,
  PrCelebration,
  PrimaryButton,
  SecondaryButton,
  SurfaceCard,
  triggerPrHitHaptic,
  triggerSetCheckHaptic,
} from '../../src/ui';

const MAX_PROGRESS_SEGMENTS = 12;
const REST_DECREASE_SECONDS = 15;
const REST_INCREASE_SECONDS = 30;
const DECIMAL_INPUT_RE = /^\d*\.?\d{0,2}$/;
const INTEGER_INPUT_RE = /^\d*$/;

interface PrBadgeState {
  readonly key: string;
  readonly pr: EarnedPr;
  readonly announcement: string;
}

function formatParam(value: string | string[] | undefined): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (Array.isArray(value) && typeof value[0] === 'string') {
    const trimmed = value[0].trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

function formatFallbackExerciseName(exerciseId: string): string {
  return exerciseId.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatCleanNumber(value: number, step: number = 0.1): string {
  if (!Number.isFinite(value) || value <= 0) {
    return '0';
  }
  const rounded = roundDisplayWeight(value, step);
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function formatIntegerWithCommas(value: number): string {
  const digits = String(Math.max(0, Math.round(value)));
  let result = '';
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) {
      result += ',';
    }
    result += digits[i];
  }
  return result;
}

function formatVolumeValue(volumeKg: number, unitSystem: UnitSystem): string {
  if (!Number.isFinite(volumeKg) || volumeKg <= 0) {
    return '0';
  }
  const converted = unitSystem === 'lb' ? kgToLb(volumeKg) : volumeKg;
  return formatIntegerWithCommas(converted);
}

function formatWeightDraft(weightKg: number, unitSystem: UnitSystem): string {
  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    return '';
  }
  const display = unitSystem === 'lb' ? kgToLb(weightKg) : weightKg;
  return formatCleanNumber(display, 0.1);
}

function formatRepsDraft(reps: number): string {
  if (!Number.isFinite(reps) || reps <= 0) {
    return '';
  }
  return String(Math.round(reps));
}

function formatBestReference(
  baseline: ExerciseBaselineBest,
  unitSystem: UnitSystem,
  loggingUnit: LoggingUnit,
): string {
  if (loggingUnit !== 'reps' || !baseline.hasPriorHistory) {
    return '—';
  }
  if (baseline.maxWeightKg <= 0) {
    return baseline.bestRepsOverall > 0 ? `BW×${baseline.bestRepsOverall}` : '—';
  }
  const displayWeight = unitSystem === 'lb' ? kgToLb(baseline.maxWeightKg) : baseline.maxWeightKg;
  return `${formatCleanNumber(displayWeight, 0.1)}×${baseline.maxRepsAtMaxWeight}`;
}

function formatMuscleSubtitle(
  routine: Routine | null,
  session: WorkoutSession,
  exercisesById: Readonly<Record<string, Exercise>>,
): string {
  if (routine && routine.description.trim().length > 0) {
    return routine.description.trim();
  }
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const item of session.exercises) {
    const exercise = exercisesById[item.exerciseId];
    if (!exercise) {
      continue;
    }
    for (const muscle of exercise.primaryMuscles) {
      const normalized = muscle.toLowerCase();
      if (!seen.has(normalized)) {
        seen.add(normalized);
        labels.push(muscle.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()));
      }
      if (labels.length >= 2) {
        return labels.join(' · ');
      }
    }
  }
  return labels.length > 0 ? labels.join(' · ') : 'Active Session';
}

function formatPrAnnouncement(exerciseName: string, pr: EarnedPr, unitSystem: UnitSystem): string {
  const repWord = pr.reps === 1 ? 'rep' : 'reps';
  if (pr.weightKg <= 0) {
    return `New personal record on ${exerciseName}, ${pr.reps} ${repWord}.`;
  }
  const displayWeight = formatCleanNumber(
    unitSystem === 'lb' ? kgToLb(pr.weightKg) : pr.weightKg,
    0.1,
  );
  const unitWord = unitSystem === 'lb' ? 'pounds' : 'kilograms';
  return `New personal record on ${exerciseName}, ${displayWeight} ${unitWord} for ${pr.reps} ${repWord}.`;
}

function formatExerciseMeta(exercise: Exercise): string {
  const primary = exercise.primaryMuscles
    .map((muscle) => muscle.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()))
    .join(', ');
  const equipment = exercise.equipment
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
  return [primary, equipment].filter((part) => part.length > 0).join(' · ');
}

function getRepHeaderLabel(loggingUnit: LoggingUnit): string {
  if (loggingUnit === 'seconds') {
    return 'SEC';
  }
  if (loggingUnit === 'meters') {
    return 'M';
  }
  return 'REPS';
}

function DumbbellIcon({ color, size = 22 }: { readonly color: string; readonly size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Rect x="2.5" y="9" width="2.5" height="6" rx="1" stroke={color} strokeWidth="1.75" />
      <Rect x="5.5" y="6.5" width="3" height="11" rx="1.2" stroke={color} strokeWidth="1.75" />
      <Line x1="8.5" y1="12" x2="15.5" y2="12" stroke={color} strokeWidth="1.75" />
      <Rect x="15.5" y="6.5" width="3" height="11" rx="1.2" stroke={color} strokeWidth="1.75" />
      <Rect x="19" y="9" width="2.5" height="6" rx="1" stroke={color} strokeWidth="1.75" />
    </Svg>
  );
}

function LayersIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d="M12 4L3 8.5L12 13L21 8.5L12 4Z"
        stroke={color}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <Path
        d="M3 12.5L12 17L21 12.5"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M3 16.5L12 21L21 16.5"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function DynamicismIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d="M13 3L5 14H12L11 21L19 10H12L13 3Z"
        stroke={color}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function CheckmarkIcon({ color, size = 16 }: { readonly color: string; readonly size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" fill="none" accessible={false}>
      <Path
        d="M3.5 8.5L6.5 11.5L12.5 4.75"
        stroke={color}
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function CloseIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d="M6 6L18 18M18 6L6 18" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}

function PlusIcon({ color, size = 16 }: { readonly color: string; readonly size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" fill="none" accessible={false}>
      <Path d="M8 3V13M3 8H13" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}

function SearchIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Circle cx="11" cy="11" r="7" stroke={color} strokeWidth="2" />
      <Path d="M20 20L16.2 16.2" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}

function BackChevronIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d="M15 6L9 12L15 18"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function ChevronRightIcon({
  color,
  size = 16,
}: {
  readonly color: string;
  readonly size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d="M9 6L15 12L9 18"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function InfoCircleIcon({ color, size = 20 }: { readonly color: string; readonly size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth="1.75" />
      <Circle cx="12" cy="8" r="1" fill={color} />
      <Path d="M12 11.5V16.5" stroke={color} strokeWidth="1.75" strokeLinecap="round" />
    </Svg>
  );
}

interface ActiveSetRowProps {
  readonly sessionExerciseId: string;
  readonly exerciseName: string;
  readonly setItem: LoggedSet;
  readonly showTopDivider: boolean;
  readonly bestLabel: string;
  readonly unitSystem: UnitSystem;
  readonly loggingUnit: LoggingUnit;
  readonly prBadge: PrBadgeState | undefined;
  readonly isRemoveRevealed: boolean;
  readonly weightDraft: string | undefined;
  readonly repsDraft: string | undefined;
  readonly onWeightChange: (sessionExerciseId: string, setId: string, text: string) => void;
  readonly onWeightBlur: (setId: string) => void;
  readonly onRepsChange: (sessionExerciseId: string, setId: string, text: string) => void;
  readonly onRepsBlur: (setId: string) => void;
  readonly onToggleComplete: (sessionExerciseId: string, setId: string) => void;
  readonly onToggleRemoveRow: (setId: string) => void;
  readonly onRevealRemoveRow: (setId: string) => void;
  readonly onDeleteSet: (sessionExerciseId: string, setId: string) => void;
}

const ActiveSetRow = memo(function ActiveSetRow({
  sessionExerciseId,
  exerciseName,
  setItem,
  showTopDivider,
  bestLabel,
  unitSystem,
  loggingUnit,
  prBadge,
  isRemoveRevealed,
  weightDraft,
  repsDraft,
  onWeightChange,
  onWeightBlur,
  onRepsChange,
  onRepsBlur,
  onToggleComplete,
  onToggleRemoveRow,
  onRevealRemoveRow,
  onDeleteSet,
}: ActiveSetRowProps) {
  const { theme } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const { fontScale } = useWindowDimensions();
  const isLargeText = fontScale >= 1.25;

  const [weightFocused, setWeightFocused] = useState(false);
  const [repsFocused, setRepsFocused] = useState(false);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          Math.abs(gesture.dx) > 16 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 2.2,
        onPanResponderRelease: (_evt, gesture) => {
          if (gesture.dx < -36) {
            onRevealRemoveRow(setItem.id);
          } else if (gesture.dx > 36 && isRemoveRevealed) {
            onToggleRemoveRow(setItem.id);
          }
        },
      }),
    [isRemoveRevealed, onRevealRemoveRow, onToggleRemoveRow, setItem.id],
  );

  const displayWeight = weightDraft ?? formatWeightDraft(setItem.weightKg, unitSystem);
  const displayReps = repsDraft ?? formatRepsDraft(setItem.reps);
  const unitLabel = unitSystem === 'lb' ? 'pounds' : 'kilograms';
  const repLabel =
    loggingUnit === 'seconds' ? 'seconds' : loggingUnit === 'meters' ? 'meters' : 'reps';
  const weightPlaceholder = '0';
  const repsPlaceholder = '0';

  return (
    <View
      style={[
        styles.setRowWrapper,
        showTopDivider && {
          borderTopWidth: borderWidth.hairline,
          borderTopColor: colors.border.hairline,
        },
      ]}
      testID={`set-row-${sessionExerciseId}-${setItem.setIndex}`}
      {...panResponder.panHandlers}
    >
      <View
        style={[
          styles.setRow,
          isLargeText && styles.setRowLargeText,
          { minHeight: accessibility.minTouchTargetDp },
        ]}
      >
        <Pressable
          accessible
          accessibilityRole="button"
          accessibilityLabel={`Set ${setItem.setIndex + 1} options for ${exerciseName}`}
          accessibilityHint="Tap to toggle remove set option"
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          onPress={() => onToggleRemoveRow(setItem.id)}
          style={[styles.colSet, isLargeText && styles.colSetLarge]}
          testID={`set-number-${sessionExerciseId}-${setItem.setIndex}`}
        >
          <Text
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            style={[
              styles.tabularText,
              {
                color: colors.text.secondary,
                fontSize: typography.scale.tableValue.fontSize,
                fontWeight: typography.scale.tableValue.fontWeight,
                lineHeight: typography.scale.tableValue.lineHeight,
              },
            ]}
          >
            {setItem.setIndex + 1}
          </Text>
        </Pressable>

        <View style={[styles.colBest, isLargeText && styles.colBestLarge]}>
          <Text
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            numberOfLines={1}
            style={[
              styles.tabularText,
              {
                color: colors.text.muted,
                fontSize: typography.scale.tableValue.fontSize - 1,
                fontWeight: '500',
                lineHeight: typography.scale.tableValue.lineHeight,
              },
            ]}
            testID={`set-best-${sessionExerciseId}-${setItem.setIndex}`}
          >
            {bestLabel}
          </Text>
        </View>

        <View style={[styles.colWeight, isLargeText && styles.colWeightLarge]}>
          <TextInput
            accessibilityLabel={`Weight in ${unitLabel} for ${exerciseName}, set ${setItem.setIndex + 1}`}
            keyboardType="decimal-pad"
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            onBlur={() => {
              setWeightFocused(false);
              onWeightBlur(setItem.id);
            }}
            onChangeText={(text) => onWeightChange(sessionExerciseId, setItem.id, text)}
            onFocus={() => setWeightFocused(true)}
            placeholder={weightPlaceholder}
            placeholderTextColor={colors.text.muted}
            returnKeyType="done"
            selectTextOnFocus
            style={[
              styles.setInput,
              styles.tabularText,
              {
                color: colors.text.primary,
                fontSize: typography.scale.tableValue.fontSize,
                fontWeight: setItem.completed ? '700' : '600',
                lineHeight: typography.scale.tableValue.lineHeight,
                borderRadius: radius.sm,
                borderWidth: weightFocused ? borderWidth.focus : 0,
                borderColor: weightFocused ? colors.border.strong : 'transparent',
                backgroundColor: weightFocused ? colors.bg.surfaceElevated : 'transparent',
                paddingHorizontal: spacing.xs,
                paddingVertical: spacing.xs,
                minHeight: 40,
              },
            ]}
            testID={`set-weight-input-${sessionExerciseId}-${setItem.setIndex}`}
            value={displayWeight}
          />
        </View>

        <View style={[styles.colReps, isLargeText && styles.colRepsLarge]}>
          <TextInput
            accessibilityLabel={`${repLabel} for ${exerciseName}, set ${setItem.setIndex + 1}`}
            keyboardType="number-pad"
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            onBlur={() => {
              setRepsFocused(false);
              onRepsBlur(setItem.id);
            }}
            onChangeText={(text) => onRepsChange(sessionExerciseId, setItem.id, text)}
            onFocus={() => setRepsFocused(true)}
            placeholder={repsPlaceholder}
            placeholderTextColor={colors.text.muted}
            returnKeyType="done"
            selectTextOnFocus
            style={[
              styles.setInput,
              styles.tabularText,
              {
                color: colors.text.primary,
                fontSize: typography.scale.tableValue.fontSize,
                fontWeight: setItem.completed ? '700' : '600',
                lineHeight: typography.scale.tableValue.lineHeight,
                borderRadius: radius.sm,
                borderWidth: repsFocused ? borderWidth.focus : 0,
                borderColor: repsFocused ? colors.border.strong : 'transparent',
                backgroundColor: repsFocused ? colors.bg.surfaceElevated : 'transparent',
                paddingHorizontal: spacing.xs,
                paddingVertical: spacing.xs,
                minHeight: 40,
              },
            ]}
            testID={`set-reps-input-${sessionExerciseId}-${setItem.setIndex}`}
            value={displayReps}
          />
        </View>

        <View style={[styles.colCheckCluster, { gap: spacing.xs }]}>
          {prBadge ? (
            <View style={styles.prSlot}>
              <PrCelebration
                track="in-session"
                triggerKey={prBadge.key}
                announcement={prBadge.announcement}
                badgeLabel="★ PR"
                width={64}
                height={36}
                testID={`set-pr-badge-${sessionExerciseId}-${setItem.setIndex}`}
              />
            </View>
          ) : null}

          <Pressable
            accessible
            accessibilityRole="checkbox"
            accessibilityState={{ checked: setItem.completed }}
            accessibilityLabel={`Complete set ${setItem.setIndex + 1} of ${exerciseName}`}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            onPress={() => onToggleComplete(sessionExerciseId, setItem.id)}
            style={({ pressed }) => [
              styles.checkHitTarget,
              {
                minWidth: accessibility.minTouchTargetPt,
                minHeight: accessibility.minTouchTargetPt,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
            testID={`set-check-${sessionExerciseId}-${setItem.setIndex}`}
          >
            <View
              style={[
                styles.checkCircle,
                {
                  borderRadius: radius.pill,
                  backgroundColor: setItem.completed ? colors.accent.primary : 'transparent',
                  borderColor: setItem.completed ? colors.accent.primary : colors.icon.muted,
                  borderWidth: 2,
                },
              ]}
            >
              {setItem.completed ? (
                <CheckmarkIcon color={colors.accent.onPrimary} size={15} />
              ) : null}
            </View>
          </Pressable>
        </View>
      </View>

      {isRemoveRevealed ? (
        <View
          style={[
            styles.removeSetBar,
            {
              paddingTop: spacing.xs,
              paddingBottom: spacing.sm,
              gap: spacing.sm,
            },
          ]}
          testID={`set-remove-bar-${sessionExerciseId}-${setItem.setIndex}`}
        >
          <Pressable
            accessible
            accessibilityRole="button"
            accessibilityLabel={`Cancel removing set ${setItem.setIndex + 1}`}
            onPress={() => onToggleRemoveRow(setItem.id)}
            style={({ pressed }) => [
              styles.removeBarButton,
              {
                minHeight: accessibility.minTouchTargetPt,
                borderRadius: radius.pill,
                borderWidth: borderWidth.hairline,
                borderColor: colors.border.strong,
                paddingHorizontal: spacing.md,
                backgroundColor: pressed ? colors.bg.surfaceElevated : colors.bg.surface,
              },
            ]}
            testID={`set-remove-cancel-${sessionExerciseId}-${setItem.setIndex}`}
          >
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.body.fontSize - 2,
                fontWeight: '600',
              }}
            >
              Keep
            </Text>
          </Pressable>

          <Pressable
            accessible
            accessibilityRole="button"
            accessibilityLabel={`Remove set ${setItem.setIndex + 1} from ${exerciseName}`}
            onPress={() => onDeleteSet(sessionExerciseId, setItem.id)}
            style={({ pressed }) => [
              styles.removeBarButton,
              {
                minHeight: accessibility.minTouchTargetPt,
                borderRadius: radius.pill,
                borderWidth: borderWidth.hairline,
                borderColor: colors.status.destructive,
                paddingHorizontal: spacing.md,
                backgroundColor: pressed ? colors.bg.surfaceElevated : colors.bg.surface,
              },
            ]}
            testID={`set-remove-confirm-${sessionExerciseId}-${setItem.setIndex}`}
          >
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.status.destructive,
                fontSize: typography.scale.body.fontSize - 2,
                fontWeight: '600',
              }}
            >
              Remove Set {setItem.setIndex + 1}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
});

interface ActiveExerciseCardProps {
  readonly sessionExercise: SessionExercise;
  readonly exercise: Exercise | undefined;
  readonly supersetLabel?: string;
  readonly baseline: ExerciseBaselineBest;
  readonly unitSystem: UnitSystem;
  readonly themeMode: 'dark' | 'light';
  readonly weightDrafts: Readonly<Record<string, string>>;
  readonly repsDrafts: Readonly<Record<string, string>>;
  readonly prBadgesBySetId: Readonly<Record<string, PrBadgeState>>;
  readonly revealedRemoveSetId: string | null;
  readonly onWeightChange: (sessionExerciseId: string, setId: string, text: string) => void;
  readonly onWeightBlur: (setId: string) => void;
  readonly onRepsChange: (sessionExerciseId: string, setId: string, text: string) => void;
  readonly onRepsBlur: (setId: string) => void;
  readonly onToggleComplete: (sessionExerciseId: string, setId: string) => void;
  readonly onToggleRemoveRow: (setId: string) => void;
  readonly onRevealRemoveRow: (setId: string) => void;
  readonly onDeleteSet: (sessionExerciseId: string, setId: string) => void;
  readonly onAddSet: (sessionExerciseId: string) => void;
  readonly onOpenExerciseDetail: (exerciseId: string) => void;
}

const ActiveExerciseCard = memo(function ActiveExerciseCard({
  sessionExercise,
  exercise,
  supersetLabel,
  baseline,
  unitSystem,
  themeMode,
  weightDrafts,
  repsDrafts,
  prBadgesBySetId,
  revealedRemoveSetId,
  onWeightChange,
  onWeightBlur,
  onRepsChange,
  onRepsBlur,
  onToggleComplete,
  onToggleRemoveRow,
  onRevealRemoveRow,
  onDeleteSet,
  onAddSet,
  onOpenExerciseDetail,
}: ActiveExerciseCardProps) {
  const { theme } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const { fontScale } = useWindowDimensions();
  const isLargeText = fontScale >= 1.25;

  const exerciseName = exercise?.name ?? formatFallbackExerciseName(sessionExercise.exerciseId);
  const loggingUnit: LoggingUnit = exercise?.equivalenceFactors.loggingUnit ?? 'reps';
  const bestLabel = formatBestReference(baseline, unitSystem, loggingUnit);
  const repHeaderLabel = getRepHeaderLabel(loggingUnit);

  return (
    <SurfaceCard
      style={{ gap: spacing.sm, paddingVertical: spacing.md }}
      testID={`exercise-card-${sessionExercise.id}`}
    >
      {supersetLabel ? (
        <View
          style={[
            styles.supersetBadge,
            {
              backgroundColor: colors.bg.surfaceElevated,
              borderColor: colors.border.strong,
              borderWidth: borderWidth.hairline,
              borderRadius: radius.pill,
              paddingHorizontal: spacing.sm,
              paddingVertical: 2,
            },
          ]}
          testID={`active-superset-badge-${sessionExercise.id}`}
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
            {supersetLabel}
          </Text>
        </View>
      ) : null}
      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={`View details and history for ${exerciseName}`}
        onPress={() => onOpenExerciseDetail(sessionExercise.exerciseId)}
        style={({ pressed }) => [
          styles.exerciseHeader,
          { gap: spacing.md, opacity: pressed ? 0.72 : 1 },
        ]}
        testID={`active-exercise-detail-${sessionExercise.id}`}
      >
        <ExerciseMediaFrame
          autoPlay
          exerciseName={exerciseName}
          frames={exercise?.mediaFrames ?? []}
          highlightPrimaryMuscle
          interactive={false}
          showFrameDots={false}
          size={68}
          testID={`active-exercise-media-${sessionExercise.id}`}
          themeMode={themeMode}
        />
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
          style={{
            flex: 1,
            color: colors.text.primary,
            fontSize: typography.scale.cardTitle.fontSize,
            fontWeight: typography.scale.cardTitle.fontWeight,
            lineHeight: typography.scale.cardTitle.lineHeight,
            letterSpacing: typography.scale.cardTitle.letterSpacing,
          }}
        >
          {exerciseName}
        </Text>
        <ChevronRightIcon color={colors.icon.muted} />
      </Pressable>

      <View
        style={[
          styles.tableHeader,
          isLargeText && styles.setRowLargeText,
          {
            paddingTop: spacing.xs,
            paddingBottom: spacing.xs,
          },
        ]}
      >
        <View style={[styles.colSet, isLargeText && styles.colSetLarge]}>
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
            SET
          </Text>
        </View>

        <View style={[styles.colBest, isLargeText && styles.colBestLarge]}>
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
            BEST
          </Text>
        </View>

        <View style={[styles.colWeight, isLargeText && styles.colWeightLarge]}>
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
            {unitSystem.toUpperCase()}
          </Text>
        </View>

        <View style={[styles.colReps, isLargeText && styles.colRepsLarge]}>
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
            {repHeaderLabel}
          </Text>
        </View>

        <View style={styles.colCheckHeader}>
          <CheckmarkIcon color={colors.text.muted} size={14} />
        </View>
      </View>

      <View>
        {sessionExercise.sets.map((setItem, index) => (
          <ActiveSetRow
            key={setItem.id}
            bestLabel={bestLabel}
            exerciseName={exerciseName}
            isRemoveRevealed={revealedRemoveSetId === setItem.id}
            loggingUnit={loggingUnit}
            onDeleteSet={onDeleteSet}
            onRepsBlur={onRepsBlur}
            onRepsChange={onRepsChange}
            onRevealRemoveRow={onRevealRemoveRow}
            onToggleComplete={onToggleComplete}
            onToggleRemoveRow={onToggleRemoveRow}
            onWeightBlur={onWeightBlur}
            onWeightChange={onWeightChange}
            prBadge={prBadgesBySetId[setItem.id]}
            repsDraft={repsDrafts[setItem.id]}
            sessionExerciseId={sessionExercise.id}
            setItem={setItem}
            showTopDivider={index > 0}
            unitSystem={unitSystem}
            weightDraft={weightDrafts[setItem.id]}
          />
        ))}
      </View>

      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={`Add set to ${exerciseName}`}
        onPress={() => onAddSet(sessionExercise.id)}
        style={({ pressed }) => [
          styles.addSetButton,
          {
            minHeight: accessibility.minTouchTargetPt,
            gap: spacing.sm,
            borderRadius: radius.sm,
            paddingHorizontal: spacing.xs,
            opacity: pressed ? 0.68 : 1,
          },
        ]}
        testID={`add-set-${sessionExercise.id}`}
      >
        <PlusIcon color={colors.text.secondary} size={16} />
        <Text
          maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
          style={{
            color: colors.text.secondary,
            fontSize: typography.scale.body.fontSize,
            fontWeight: '500',
            lineHeight: typography.scale.body.lineHeight,
          }}
        >
          Add Set
        </Text>
      </Pressable>
    </SurfaceCard>
  );
});

export default function ActiveWorkoutScreen() {
  const { theme, mode } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ routineId?: string; fromShuffle?: string }>();
  const routineIdParam = formatParam(params.routineId);
  const fromShuffleParam = formatParam(params.fromShuffle);

  const data = useAppData();
  const sessionRepo = data.sessions;
  const routineRepo = data.routines;
  const exerciseRepo = data.exercises;
  const dynamicismService = data.dynamicism;

  const activeSession = useActiveWorkoutStore((state) => state.activeSession);
  const restTimer = useActiveWorkoutStore((state) => state.restTimer);
  const isSessionPaused = useActiveWorkoutStore((state) => state.isSessionPaused);
  const pauseStartedAtMs = useActiveWorkoutStore((state) => state.pauseStartedAtMs);
  const pausedTotalMs = useActiveWorkoutStore((state) => state.pausedTotalMs);
  const toggleSessionPause = useActiveWorkoutStore((state) => state.toggleSessionPause);
  const activeHydrated = useActiveWorkoutStore((state) => state.hydrated);
  const activeSessionRepo = useActiveWorkoutStore((state) => state.sessionRepo);
  const activeDynamicismService = useActiveWorkoutStore((state) => state.dynamicismService);
  const hydrateActiveSession = useActiveWorkoutStore((state) => state.hydrateActiveSession);
  const startFromRoutine = useActiveWorkoutStore((state) => state.startFromRoutine);
  const updateSet = useActiveWorkoutStore((state) => state.updateSet);
  const toggleSetComplete = useActiveWorkoutStore((state) => state.toggleSetComplete);
  const addSet = useActiveWorkoutStore((state) => state.addSet);
  const deleteSet = useActiveWorkoutStore((state) => state.deleteSet);
  const addExercise = useActiveWorkoutStore((state) => state.addExercise);
  const startRest = useActiveWorkoutStore((state) => state.startRest);
  const pauseRest = useActiveWorkoutStore((state) => state.pauseRest);
  const clearRest = useActiveWorkoutStore((state) => state.clearRest);
  const finishWorkout = useActiveWorkoutStore((state) => state.finishWorkout);
  const abandonWorkout = useActiveWorkoutStore((state) => state.abandonWorkout);

  const routinesHydrated = useRoutineStore((state) => state.hydrated);
  const routinesRepo = useRoutineStore((state) => state.repo);
  const userRoutines = useRoutineStore((state) => state.userRoutines);
  const hydrateRoutines = useRoutineStore((state) => state.hydrate);

  const historyHydrated = useHistoryStore((state) => state.hydrated);
  const historySessionRepo = useHistoryStore((state) => state.sessionRepo);
  const historyExerciseRepo = useHistoryStore((state) => state.exerciseRepo);
  const completedSessions = useHistoryStore((state) => state.completedSessions);
  const hydrateHistory = useHistoryStore((state) => state.hydrate);

  const preferences = usePreferencesStore((state) => state.preferences);
  const unitSystem = preferences.unitSystem;
  const referenceBodyweightKg = preferences.referenceBodyweightKg ?? REF_BODYWEIGHT_KG;

  const [exercisesById, setExercisesById] = useState<Readonly<Record<string, Exercise>>>({});
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [initState, setInitState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [initError, setInitError] = useState<string | null>(null);
  const [sourceRoutine, setSourceRoutine] = useState<Routine | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [weightDrafts, setWeightDrafts] = useState<Record<string, string>>({});
  const [repsDrafts, setRepsDrafts] = useState<Record<string, string>>({});
  const [prBadgesBySetId, setPrBadgesBySetId] = useState<Record<string, PrBadgeState>>({});
  const [revealedRemoveSetId, setRevealedRemoveSetId] = useState<string | null>(null);

  const [cancelModalVisible, setCancelModalVisible] = useState(false);
  const [isAbandoning, setIsAbandoning] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);

  const [catalogVisible, setCatalogVisible] = useState(false);
  const [inspectedExerciseId, setInspectedExerciseId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<readonly Exercise[]>([]);
  const [searching, setSearching] = useState(false);

  const initializedKeyRef = useRef<string | null>(null);
  const finishingRef = useRef(false);
  const navigatingAwayRef = useRef(false);
  const prKeySeqRef = useRef(0);
  const activeSessionRef = useRef<WorkoutSession | null>(activeSession);
  activeSessionRef.current = activeSession;
  const liveScoreAnchorMsRef = useRef<number>(Date.now());

  useEffect(() => {
    return () => {
      cancelPendingHaptics();
    };
  }, []);

  useEffect(() => {
    if (
      !activeHydrated ||
      activeSessionRepo !== sessionRepo ||
      activeDynamicismService !== dynamicismService
    ) {
      void hydrateActiveSession(sessionRepo, dynamicismService);
    }
  }, [
    activeHydrated,
    activeSessionRepo,
    activeDynamicismService,
    sessionRepo,
    dynamicismService,
    hydrateActiveSession,
  ]);

  useEffect(() => {
    if (!routinesHydrated || routinesRepo !== routineRepo) {
      void hydrateRoutines(routineRepo);
    }
  }, [routinesHydrated, routinesRepo, routineRepo, hydrateRoutines]);

  useEffect(() => {
    if (
      !historyHydrated ||
      historySessionRepo !== sessionRepo ||
      historyExerciseRepo !== exerciseRepo
    ) {
      void hydrateHistory(sessionRepo, exerciseRepo);
    }
  }, [
    historyHydrated,
    historySessionRepo,
    historyExerciseRepo,
    sessionRepo,
    exerciseRepo,
    hydrateHistory,
  ]);

  useEffect(() => {
    let active = true;
    exerciseRepo
      .listAll()
      .then((all) => {
        if (!active) {
          return;
        }
        const map: Record<string, Exercise> = {};
        for (const exercise of all) {
          map[exercise.id] = exercise;
        }
        setExercisesById(map);
        setCatalogLoaded(true);
      })
      .catch(() => {
        if (active) {
          setCatalogLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, [exerciseRepo]);

  // Clear local editing drafts if the user toggles lb <-> kg in Settings.
  useEffect(() => {
    setWeightDrafts({});
  }, [unitSystem]);

  // Initialize / resume session exactly once per route-param signature after hydration.
  const initKey = `${fromShuffleParam ?? ''}|${routineIdParam ?? ''}`;
  useEffect(() => {
    if (
      !activeHydrated ||
      activeSessionRepo !== sessionRepo ||
      activeDynamicismService !== dynamicismService ||
      !routinesHydrated ||
      routinesRepo !== routineRepo ||
      !historyHydrated
    ) {
      return;
    }
    if (navigatingAwayRef.current) {
      return;
    }
    if (initializedKeyRef.current === initKey) {
      return;
    }
    initializedKeyRef.current = initKey;

    let active = true;

    async function resolveRoutine(targetId: string): Promise<Routine | null> {
      const cached = userRoutines.find((entry) => entry.id === targetId);
      if (cached) {
        return cached;
      }
      return routineRepo.getById(targetId);
    }

    async function initialize(): Promise<void> {
      setInitState('loading');
      setInitError(null);
      try {
        const currentSession = useActiveWorkoutStore.getState().activeSession;

        if (fromShuffleParam === '1') {
          const draft = useShuffleStore.getState().consumeAcceptedDraft();
          if (draft) {
            const matchedRoutine = await resolveRoutine(draft.sourceRoutineId);
            const nowIso = new Date().toISOString();
            const launchRoutine: Routine = matchedRoutine ?? {
              id: draft.sourceRoutineId,
              name: 'Shuffled Workout',
              description: '',
              items: draft.items,
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            await startFromRoutine(launchRoutine, {
              itemsOverride: draft.items,
              shuffleMetadata: draft.shuffleMetadata,
            });
            if (!active) {
              return;
            }
            setSourceRoutine(launchRoutine);
            setWeightDrafts({});
            setRepsDrafts({});
            setPrBadgesBySetId({});
            setInitState('ready');
            return;
          }
          if (currentSession) {
            const matched = currentSession.sourceRoutineId
              ? await resolveRoutine(currentSession.sourceRoutineId)
              : null;
            if (!active) {
              return;
            }
            setSourceRoutine(matched);
            setInitState('ready');
            return;
          }
        }

        if (routineIdParam) {
          const needsNewSession =
            !currentSession || currentSession.sourceRoutineId !== routineIdParam;
          if (needsNewSession) {
            const found = await resolveRoutine(routineIdParam);
            if (!active) {
              return;
            }
            if (found) {
              const pendingShuffleMeta = useShuffleStore
                .getState()
                .consumePendingShuffleMetadata(found.id);
              await startFromRoutine(
                found,
                pendingShuffleMeta ? { shuffleMetadata: pendingShuffleMeta } : undefined,
              );
              if (!active) {
                return;
              }
              setSourceRoutine(found);
              setWeightDrafts({});
              setRepsDrafts({});
              setPrBadgesBySetId({});
              setInitState('ready');
              return;
            }
            if (currentSession) {
              const matched = currentSession.sourceRoutineId
                ? await resolveRoutine(currentSession.sourceRoutineId)
                : null;
              if (!active) {
                return;
              }
              setSourceRoutine(matched);
              setInitState('ready');
              return;
            }
            setInitState('missing');
            return;
          }
        }

        if (currentSession) {
          const matched = currentSession.sourceRoutineId
            ? await resolveRoutine(currentSession.sourceRoutineId)
            : null;
          if (!active) {
            return;
          }
          setSourceRoutine(matched);
          setInitState('ready');
          return;
        }

        setInitState('missing');
      } catch {
        if (!active) {
          return;
        }
        initializedKeyRef.current = null;
        setInitError('Unable to load your workout session. Please try again.');
        setInitState('error');
      }
    }

    void initialize();

    return () => {
      active = false;
    };
  }, [
    activeHydrated,
    activeSessionRepo,
    activeDynamicismService,
    sessionRepo,
    dynamicismService,
    routinesHydrated,
    routinesRepo,
    routineRepo,
    historyHydrated,
    initKey,
    fromShuffleParam,
    routineIdParam,
    userRoutines,
    startFromRoutine,
  ]);

  // 1-second wall-clock ticker for elapsed session clock and rest countdown,
  // synchronized immediately when returning from background (NFR-REL-003).
  useEffect(() => {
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
  }, []);

  // Catalog search modal query effect (FR-LOG-006).
  useEffect(() => {
    if (!catalogVisible) {
      return;
    }
    let active = true;
    setSearching(true);
    const trimmed = searchQuery.trim();
    exerciseRepo
      .search({ text: trimmed.length > 0 ? trimmed : undefined })
      .then((results) => {
        if (!active) {
          return;
        }
        setSearchResults(results);
        setSearching(false);
      })
      .catch(() => {
        if (!active) {
          return;
        }
        setSearchResults([]);
        setSearching(false);
      });
    return () => {
      active = false;
    };
  }, [catalogVisible, searchQuery, exerciseRepo]);

  const baselinesByExerciseId = useMemo(() => {
    const map: Record<string, ExerciseBaselineBest> = {};
    if (!activeSession) {
      return map;
    }
    for (const item of activeSession.exercises) {
      if (!Object.prototype.hasOwnProperty.call(map, item.exerciseId)) {
        map[item.exerciseId] = computeExerciseBaselineBest(
          item.exerciseId,
          completedSessions,
          exercisesById[item.exerciseId],
        );
      }
    }
    return map;
  }, [activeSession, completedSessions, exercisesById]);

  const { totalSets, completedSets } = useMemo(() => {
    if (!activeSession) {
      return { totalSets: 0, completedSets: 0 };
    }
    let total = 0;
    let done = 0;
    for (const exercise of activeSession.exercises) {
      total += exercise.sets.length;
      for (const setItem of exercise.sets) {
        if (setItem.completed) {
          done += 1;
        }
      }
    }
    return { totalSets: total, completedSets: done };
  }, [activeSession]);

  const completedVolumeKg = useMemo(() => {
    if (!activeSession) {
      return 0;
    }
    return computeSessionTotalVolumeKg(activeSession, exercisesById, referenceBodyweightKg);
  }, [activeSession, exercisesById, referenceBodyweightKg]);

  const liveDynamicismScore = useMemo(() => {
    if (!activeSession || completedSets === 0) {
      return null;
    }
    let maxPriorMs = 0;
    for (const prior of completedSessions) {
      if (prior.completedAt) {
        const parsed = Date.parse(prior.completedAt);
        if (Number.isFinite(parsed) && parsed > maxPriorMs) {
          maxPriorMs = parsed;
        }
      }
    }
    const startMs = Date.parse(activeSession.startedAt);
    const anchorMs = Math.max(
      liveScoreAnchorMsRef.current,
      maxPriorMs + 1000,
      Number.isFinite(startMs) ? startMs + 1000 : 0,
    );
    const snapshotIso = new Date(anchorMs).toISOString();
    const record = scoreSessionDynamicism({
      recordId: 'live-preview',
      session: {
        ...activeSession,
        completedAt: snapshotIso,
      },
      exercisesById,
      historyWindow: completedSessions,
      referenceBodyweightKg,
      computedAt: snapshotIso,
      enableFreshness: true,
    });
    return record.score;
  }, [activeSession, completedSets, completedSessions, exercisesById, referenceBodyweightKg]);

  const supersetLabels = useMemo(
    () => (activeSession ? getSupersetGroupLabels(activeSession.exercises) : {}),
    [activeSession],
  );

  const elapsedSeconds = computeActiveElapsedSeconds(
    { activeSession, isSessionPaused, pauseStartedAtMs, pausedTotalMs },
    nowMs,
  );

  const remainingRestSeconds = getRemainingRestSeconds(restTimer, nowMs);

  const handleWeightChange = useCallback(
    (sessionExerciseId: string, setId: string, rawText: string) => {
      if (!DECIMAL_INPUT_RE.test(rawText)) {
        return;
      }
      setActionError(null);
      setWeightDrafts((prev) => ({ ...prev, [setId]: rawText }));
      setPrBadgesBySetId((prev) => {
        if (!prev[setId]) {
          return prev;
        }
        const next = { ...prev };
        delete next[setId];
        return next;
      });
      const parsed = rawText.length === 0 || rawText === '.' ? 0 : Number.parseFloat(rawText);
      const safeValue = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
      const weightKg = unitSystem === 'lb' ? lbToKg(safeValue) : safeValue;
      const weightGrams = kgToGrams(weightKg);
      void updateSet(sessionExerciseId, setId, { weightKg, weightGrams });
    },
    [unitSystem, updateSet],
  );

  const handleWeightBlur = useCallback((setId: string) => {
    setWeightDrafts((prev) => {
      if (!Object.prototype.hasOwnProperty.call(prev, setId)) {
        return prev;
      }
      const next = { ...prev };
      delete next[setId];
      return next;
    });
  }, []);

  const handleRepsChange = useCallback(
    (sessionExerciseId: string, setId: string, rawText: string) => {
      if (!INTEGER_INPUT_RE.test(rawText)) {
        return;
      }
      setActionError(null);
      setRepsDrafts((prev) => ({ ...prev, [setId]: rawText }));
      setPrBadgesBySetId((prev) => {
        if (!prev[setId]) {
          return prev;
        }
        const next = { ...prev };
        delete next[setId];
        return next;
      });
      const parsed = rawText.length === 0 ? 0 : Number.parseInt(rawText, 10);
      const safeReps = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
      void updateSet(sessionExerciseId, setId, { reps: safeReps });
    },
    [updateSet],
  );

  const handleRepsBlur = useCallback((setId: string) => {
    setRepsDrafts((prev) => {
      if (!Object.prototype.hasOwnProperty.call(prev, setId)) {
        return prev;
      }
      const next = { ...prev };
      delete next[setId];
      return next;
    });
  }, []);

  const handleToggleComplete = useCallback(
    (sessionExerciseId: string, setId: string) => {
      const current = activeSessionRef.current;
      if (!current) {
        return;
      }
      const sessionExercise = current.exercises.find((item) => item.id === sessionExerciseId);
      const targetSet = sessionExercise?.sets.find((item) => item.id === setId);
      if (!sessionExercise || !targetSet) {
        return;
      }

      setActionError(null);
      const willComplete = !targetSet.completed;
      const exercise = exercisesById[sessionExercise.exerciseId];
      const exerciseName = exercise?.name ?? formatFallbackExerciseName(sessionExercise.exerciseId);
      const routineSlot = sourceRoutine?.items.find(
        (slot) => slot.exerciseId === sessionExercise.exerciseId,
      );
      const restSeconds = routineSlot?.restSeconds ?? preferences.defaultRestSeconds;

      if (!willComplete) {
        setPrBadgesBySetId((prev) => {
          if (!prev[setId]) {
            return prev;
          }
          const next = { ...prev };
          delete next[setId];
          return next;
        });
      } else if (isSessionPaused) {
        toggleSessionPause(Date.now());
      }

      void toggleSetComplete(sessionExerciseId, setId, {
        exercise,
        priorCompletedSessions: completedSessions,
        restSeconds,
      })
        .then((earnedPr) => {
          setNowMs(Date.now());
          if (!willComplete) {
            return;
          }
          if (earnedPr) {
            triggerPrHitHaptic();
            const key = `${current.id}:${setId}:${++prKeySeqRef.current}`;
            setPrBadgesBySetId((prev) => ({
              ...prev,
              [setId]: {
                key,
                pr: earnedPr,
                announcement: formatPrAnnouncement(exerciseName, earnedPr, unitSystem),
              },
            }));
          } else {
            triggerSetCheckHaptic();
          }
        })
        .catch(() => {
          setActionError('Could not save set change. Please try again.');
        });
    },
    [
      completedSessions,
      exercisesById,
      isSessionPaused,
      preferences.defaultRestSeconds,
      sourceRoutine,
      toggleSessionPause,
      toggleSetComplete,
      unitSystem,
    ],
  );

  const handleToggleRemoveRow = useCallback((setId: string) => {
    setRevealedRemoveSetId((prev) => (prev === setId ? null : setId));
  }, []);

  const handleRevealRemoveRow = useCallback((setId: string) => {
    setRevealedRemoveSetId(setId);
  }, []);

  const handleDeleteSet = useCallback(
    (sessionExerciseId: string, setId: string) => {
      setActionError(null);
      setRevealedRemoveSetId(null);
      setPrBadgesBySetId((prev) => {
        if (!prev[setId]) {
          return prev;
        }
        const next = { ...prev };
        delete next[setId];
        return next;
      });
      void deleteSet(sessionExerciseId, setId).catch(() => {
        setActionError('Could not remove set. Please try again.');
      });
    },
    [deleteSet],
  );

  const handleAddSet = useCallback(
    (sessionExerciseId: string) => {
      setActionError(null);
      void addSet(sessionExerciseId).catch(() => {
        setActionError('Could not add set. Please try again.');
      });
    },
    [addSet],
  );

  const handleSelectCatalogExercise = useCallback(
    (exercise: Exercise) => {
      setActionError(null);
      setInspectedExerciseId(null);
      setCatalogVisible(false);
      setSearchQuery('');
      setExercisesById((prev) =>
        Object.prototype.hasOwnProperty.call(prev, exercise.id)
          ? prev
          : { ...prev, [exercise.id]: exercise },
      );
      void addExercise(exercise.id, 1).catch(() => {
        setActionError('Could not add exercise. Please try again.');
      });
    },
    [addExercise],
  );

  const handleOpenExerciseDetail = useCallback(
    (exerciseId: string) => {
      router.push({ pathname: '/exercises/[id]', params: { id: exerciseId } });
    },
    [router],
  );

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

  const handleTogglePause = useCallback(() => {
    const currentNow = Date.now();
    toggleSessionPause(currentNow);
    setNowMs(currentNow);
  }, [toggleSessionPause]);

  const handleMinimize = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)' as Href);
    }
  }, [router]);

  const handleFinish = useCallback(() => {
    if (finishingRef.current || !activeSessionRef.current) {
      return;
    }
    finishingRef.current = true;
    setIsFinishing(true);
    setActionError(null);
    void finishWorkout({
      exercisesById,
      priorCompletedSessions: completedSessions,
      referenceBodyweightKg,
    })
      .then((completed) => {
        if (completed) {
          navigatingAwayRef.current = true;
          router.replace(`/workout/summary/${encodeURIComponent(completed.id)}` as Href);
        } else {
          finishingRef.current = false;
          setIsFinishing(false);
        }
      })
      .catch(() => {
        finishingRef.current = false;
        setIsFinishing(false);
        setActionError('Could not finish workout. Your logged sets are still saved.');
      });
  }, [completedSessions, exercisesById, finishWorkout, referenceBodyweightKg, router]);

  const handleConfirmCancelWorkout = useCallback(() => {
    if (isAbandoning) {
      return;
    }
    setIsAbandoning(true);
    void abandonWorkout()
      .then(() => {
        navigatingAwayRef.current = true;
        setCancelModalVisible(false);
        setIsAbandoning(false);
        router.replace('/(tabs)' as Href);
      })
      .catch(() => {
        setIsAbandoning(false);
        setCancelModalVisible(false);
        setActionError('Could not cancel workout. Please try again.');
      });
  }, [abandonWorkout, isAbandoning, router]);

  const handleRetryInit = useCallback(() => {
    initializedKeyRef.current = null;
    setInitState('loading');
    setInitError(null);
    void hydrateActiveSession(sessionRepo, dynamicismService);
  }, [dynamicismService, hydrateActiveSession, sessionRepo]);

  if (
    initState === 'loading' ||
    (!catalogLoaded && !activeSession && initState !== 'error') ||
    isFinishing
  ) {
    return (
      <SafeAreaView
        edges={['top', 'bottom']}
        style={[styles.screen, { backgroundColor: colors.bg.canvas }]}
      >
        <View style={styles.centerState} testID="active-workout-loading">
          <ActivityIndicator color={colors.text.primary} size="large" />
          <Text
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            style={{
              color: colors.text.secondary,
              fontSize: typography.scale.body.fontSize,
              marginTop: spacing.md,
            }}
          >
            {isFinishing ? 'Finishing workout…' : 'Loading workout…'}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (initState === 'error') {
    return (
      <SafeAreaView
        edges={['top', 'bottom']}
        style={[styles.screen, { backgroundColor: colors.bg.canvas }]}
      >
        <View
          style={[styles.centerState, { paddingHorizontal: spacing.xl, gap: spacing.lg }]}
          testID="active-workout-error"
        >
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
            Could not start workout
          </Text>
          <Text
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            style={{
              color: colors.text.secondary,
              fontSize: typography.scale.body.fontSize,
              textAlign: 'center',
            }}
          >
            {initError ?? 'Please try again.'}
          </Text>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <SecondaryButton
              label="Back"
              onPress={() => router.replace('/routines' as Href)}
              testID="active-workout-error-back"
            />
            <PrimaryButton
              label="Retry"
              onPress={handleRetryInit}
              testID="active-workout-error-retry"
            />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (!activeSession || initState === 'missing') {
    return (
      <SafeAreaView
        edges={['top', 'bottom']}
        style={[styles.screen, { backgroundColor: colors.bg.canvas }]}
      >
        <View
          style={[styles.centerState, { paddingHorizontal: spacing.xl, gap: spacing.lg }]}
          testID="active-workout-empty"
        >
          <DumbbellIcon color={colors.icon.muted} size={36} />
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
            No active workout
          </Text>
          <Text
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            style={{
              color: colors.text.secondary,
              fontSize: typography.scale.body.fontSize,
              textAlign: 'center',
            }}
          >
            Choose a routine to start logging sets.
          </Text>
          <PrimaryButton
            label="Browse Routines"
            onPress={() => router.replace('/routines' as Href)}
            testID="active-workout-browse-routines"
          />
        </View>
      </SafeAreaView>
    );
  }

  const routineTitle = sourceRoutine?.name ?? 'Active Workout';
  const routineSubtitle = formatMuscleSubtitle(sourceRoutine, activeSession, exercisesById);
  const isShuffled = activeSession.shuffleMetadata !== null;

  const segmentCount = totalSets <= 0 ? 1 : Math.min(totalSets, MAX_PROGRESS_SEGMENTS);
  const filledSegments =
    totalSets <= 0
      ? 0
      : completedSets >= totalSets
        ? segmentCount
        : completedSets === 0
          ? 0
          : totalSets <= MAX_PROGRESS_SEGMENTS
            ? completedSets
            : Math.max(1, Math.floor((completedSets / totalSets) * segmentCount));

  const dynamicismColor =
    liveDynamicismScore !== null
      ? getDynamicismColor(liveDynamicismScore, mode)
      : colors.text.secondary;

  const isRestActive = remainingRestSeconds > 0;

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.screen, { backgroundColor: colors.bg.canvas }]}
      testID="active-workout-screen"
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: spacing.layout.screenGutter,
            paddingTop: spacing.sm,
            paddingBottom: spacing['2xl'],
            gap: spacing.layout.sectionGap,
          }}
          keyboardShouldPersistTaps="handled"
          style={styles.flex}
        >
          {/* Top Header */}
          <View style={[styles.topHeader, { gap: spacing.sm }]}>
            <Pressable
              accessible
              accessibilityRole="button"
              accessibilityLabel="Minimize active workout"
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
              onPress={handleMinimize}
              style={({ pressed }) => [
                styles.cancelIconButton,
                {
                  minWidth: accessibility.minTouchTargetDp,
                  minHeight: accessibility.minTouchTargetDp,
                  borderRadius: radius.pill,
                  backgroundColor: pressed ? colors.bg.surfaceElevated : 'transparent',
                },
              ]}
              testID="active-workout-minimize-button"
            >
              <BackChevronIcon color={colors.icon.default} />
            </Pressable>

            <View
              accessible={false}
              style={[
                styles.headerEmblem,
                {
                  borderColor: colors.text.primary,
                  borderRadius: radius.pill,
                  borderWidth: 1.5,
                },
              ]}
            >
              <DumbbellIcon color={colors.text.primary} size={20} />
            </View>

            <View style={styles.headerTitleBlock}>
              <Text
                accessibilityRole="header"
                maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                numberOfLines={2}
                style={{
                  color: colors.text.primary,
                  fontSize: typography.scale.screenTitle.fontSize,
                  fontWeight: typography.scale.screenTitle.fontWeight,
                  lineHeight: typography.scale.screenTitle.lineHeight,
                  letterSpacing: typography.scale.screenTitle.letterSpacing,
                }}
                testID="active-workout-title"
              >
                {routineTitle}
              </Text>
              <Text
                maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                numberOfLines={1}
                style={{
                  color: colors.text.muted,
                  fontSize: typography.scale.body.fontSize - 1,
                  fontWeight: '500',
                  lineHeight: 19,
                }}
              >
                {routineSubtitle}
              </Text>
            </View>

            <View style={[styles.headerRightCluster, { gap: spacing.xs }]}>
              {isShuffled ? (
                <View
                  style={[
                    styles.shuffledChip,
                    {
                      backgroundColor: colors.bg.surface,
                      borderColor: colors.border.strong,
                      borderWidth: borderWidth.hairline,
                      borderRadius: radius.pill,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.xs + 1,
                    },
                  ]}
                  testID="active-workout-shuffled-badge"
                >
                  <Text
                    maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                    style={{
                      color: colors.text.secondary,
                      fontSize: 12,
                      fontWeight: '600',
                    }}
                  >
                    Shuffled
                  </Text>
                </View>
              ) : null}

              <Pressable
                accessible
                accessibilityRole="button"
                accessibilityLabel="Cancel workout"
                hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                onPress={() => setCancelModalVisible(true)}
                style={({ pressed }) => [
                  styles.cancelIconButton,
                  {
                    minWidth: accessibility.minTouchTargetPt,
                    minHeight: accessibility.minTouchTargetPt,
                    borderRadius: radius.pill,
                    backgroundColor: pressed ? colors.bg.surfaceElevated : 'transparent',
                  },
                ]}
                testID="active-workout-cancel-button"
              >
                <CloseIcon color={colors.text.secondary} />
              </Pressable>
            </View>
          </View>

          {/* Segmented Workout Progress Bar */}
          <View
            accessible
            accessibilityLabel={`Workout progress, ${completedSets} of ${totalSets} sets completed`}
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: totalSets, now: completedSets }}
            style={{ gap: spacing.sm }}
            testID="workout-progress-section"
          >
            <View style={styles.progressLabelRow}>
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
                WORKOUT PROGRESS
              </Text>
              <Text
                maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                style={[
                  styles.tabularText,
                  {
                    color: colors.text.primary,
                    fontSize: typography.scale.body.fontSize - 1,
                    fontWeight: '700',
                    lineHeight: 18,
                  },
                ]}
                testID="workout-progress-fraction"
              >
                {completedSets} / {totalSets}
              </Text>
            </View>
            <View style={[styles.progressTrackRow, { gap: spacing.xs + 1 }]}>
              {Array.from({ length: segmentCount }, (_, idx) => (
                <View
                  key={idx}
                  style={{
                    flex: 1,
                    height: 6,
                    borderRadius: radius.pill,
                    backgroundColor:
                      idx < filledSegments ? colors.accent.primary : colors.track.inactive,
                  }}
                />
              ))}
            </View>
          </View>

          {/* Hero Elapsed Clock */}
          <View style={styles.heroClockSection}>
            <Text
              accessibilityLabel={`Elapsed workout time ${formatClockSeconds(elapsedSeconds)}${isSessionPaused ? ', paused' : ''}`}
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={[
                styles.tabularText,
                {
                  color: colors.text.primary,
                  fontSize: typography.scale.heroTimer.fontSize,
                  fontWeight: typography.scale.heroTimer.fontWeight,
                  lineHeight: typography.scale.heroTimer.lineHeight,
                  letterSpacing: typography.scale.heroTimer.letterSpacing,
                  textAlign: 'center',
                },
              ]}
              testID="active-workout-elapsed-timer"
            >
              {formatClockSeconds(elapsedSeconds)}
            </Text>
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.muted,
                fontSize: typography.scale.microLabel.fontSize + 1,
                fontWeight: typography.scale.microLabel.fontWeight,
                letterSpacing: typography.scale.microLabel.letterSpacing,
                textTransform: typography.scale.microLabel.textTransform,
                marginTop: spacing.xs,
              }}
            >
              {isSessionPaused ? 'PAUSED' : 'ELAPSED TIME'}
            </Text>
          </View>

          {/* 3-Column Live Stats Tray */}
          <SurfaceCard
            style={[
              styles.statsTray,
              {
                paddingVertical: spacing.md,
                paddingHorizontal: spacing.sm,
              },
            ]}
            testID="active-workout-stats-tray"
          >
            <View style={styles.statColumn}>
              <DumbbellIcon color={colors.icon.default} size={20} />
              <View style={styles.statValueInline}>
                <Text
                  maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                  style={[
                    styles.tabularText,
                    {
                      color: colors.text.primary,
                      fontSize: typography.scale.screenTitle.fontSize,
                      fontWeight: '700',
                      lineHeight: 28,
                    },
                  ]}
                  testID="active-workout-volume"
                >
                  {formatVolumeValue(completedVolumeKg, unitSystem)}
                </Text>
                <Text
                  maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                  style={{
                    color: colors.text.secondary,
                    fontSize: typography.scale.body.fontSize - 1,
                    fontWeight: '500',
                    marginLeft: 3,
                  }}
                >
                  {unitSystem}
                </Text>
              </View>
              <Text
                maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                style={{
                  color: colors.text.muted,
                  fontSize: typography.scale.microLabel.fontSize,
                  fontWeight: typography.scale.microLabel.fontWeight,
                  letterSpacing: typography.scale.microLabel.letterSpacing,
                  textTransform: typography.scale.microLabel.textTransform,
                }}
              >
                VOLUME
              </Text>
            </View>

            <View
              style={[
                styles.statDivider,
                { backgroundColor: colors.border.hairline, width: borderWidth.hairline },
              ]}
            />

            <View style={styles.statColumn}>
              <LayersIcon color={colors.icon.default} />
              <Text
                maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                style={[
                  styles.tabularText,
                  {
                    color: colors.text.primary,
                    fontSize: typography.scale.screenTitle.fontSize,
                    fontWeight: '700',
                    lineHeight: 28,
                  },
                ]}
                testID="active-workout-sets-count"
              >
                {completedSets}
              </Text>
              <Text
                maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                style={{
                  color: colors.text.muted,
                  fontSize: typography.scale.microLabel.fontSize,
                  fontWeight: typography.scale.microLabel.fontWeight,
                  letterSpacing: typography.scale.microLabel.letterSpacing,
                  textTransform: typography.scale.microLabel.textTransform,
                }}
              >
                SETS
              </Text>
            </View>

            <View
              style={[
                styles.statDivider,
                { backgroundColor: colors.border.hairline, width: borderWidth.hairline },
              ]}
            />

            <View style={styles.statColumn}>
              <DynamicismIcon
                color={liveDynamicismScore !== null ? dynamicismColor : colors.icon.default}
              />
              <Text
                maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                style={[
                  styles.tabularText,
                  {
                    color: dynamicismColor,
                    fontSize: typography.scale.screenTitle.fontSize,
                    fontWeight: '700',
                    lineHeight: 28,
                  },
                ]}
                testID="active-workout-dynamicism"
              >
                {liveDynamicismScore !== null ? Math.round(liveDynamicismScore) : '—'}
              </Text>
              <Text
                maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                style={{
                  color: colors.text.muted,
                  fontSize: typography.scale.microLabel.fontSize,
                  fontWeight: typography.scale.microLabel.fontWeight,
                  letterSpacing: typography.scale.microLabel.letterSpacing,
                  textTransform: typography.scale.microLabel.textTransform,
                }}
              >
                DYNAMICISM
              </Text>
            </View>
          </SurfaceCard>

          {actionError ? (
            <SurfaceCard
              style={{
                borderColor: colors.border.strong,
                paddingVertical: spacing.md,
              }}
              testID="active-workout-action-error"
            >
              <Text
                accessibilityRole="alert"
                maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                style={{
                  color: colors.text.primary,
                  fontSize: typography.scale.body.fontSize,
                  lineHeight: typography.scale.body.lineHeight,
                }}
              >
                {actionError}
              </Text>
            </SurfaceCard>
          ) : null}

          {/* Exercise Cards */}
          <View>
            {activeSession.exercises.map((sessionExercise, index) => {
              const prevExercise = index > 0 ? activeSession.exercises[index - 1] : undefined;
              const isConnectedToPrev = Boolean(
                sessionExercise.supersetGroupId &&
                prevExercise?.supersetGroupId &&
                sessionExercise.supersetGroupId === prevExercise.supersetGroupId,
              );
              const supersetLabel = sessionExercise.supersetGroupId
                ? supersetLabels[sessionExercise.supersetGroupId]
                : undefined;

              return (
                <React.Fragment key={sessionExercise.id}>
                  {index > 0 ? (
                    isConnectedToPrev ? (
                      <View style={styles.supersetConnectorWrap} accessible={false}>
                        <View
                          style={[
                            styles.supersetConnectorBar,
                            { backgroundColor: colors.border.strong, height: 16 },
                          ]}
                        />
                      </View>
                    ) : (
                      <View style={{ height: spacing.layout.sectionGap }} />
                    )
                  ) : null}
                  <ActiveExerciseCard
                    baseline={
                      baselinesByExerciseId[sessionExercise.exerciseId] ?? {
                        maxWeightKg: 0,
                        maxRepsAtMaxWeight: 0,
                        bestE1rmKg: null,
                        bestRepsOverall: 0,
                        hasPriorHistory: false,
                      }
                    }
                    exercise={exercisesById[sessionExercise.exerciseId]}
                    onAddSet={handleAddSet}
                    onDeleteSet={handleDeleteSet}
                    onOpenExerciseDetail={handleOpenExerciseDetail}
                    onRepsBlur={handleRepsBlur}
                    onRepsChange={handleRepsChange}
                    onRevealRemoveRow={handleRevealRemoveRow}
                    onToggleComplete={handleToggleComplete}
                    onToggleRemoveRow={handleToggleRemoveRow}
                    onWeightBlur={handleWeightBlur}
                    onWeightChange={handleWeightChange}
                    prBadgesBySetId={prBadgesBySetId}
                    repsDrafts={repsDrafts}
                    revealedRemoveSetId={revealedRemoveSetId}
                    sessionExercise={sessionExercise}
                    supersetLabel={supersetLabel}
                    themeMode={mode}
                    unitSystem={unitSystem}
                    weightDrafts={weightDrafts}
                  />
                </React.Fragment>
              );
            })}
          </View>

          {/* + Add Exercise */}
          <View style={styles.addExerciseRow}>
            <Pressable
              accessible
              accessibilityRole="button"
              accessibilityLabel="Add exercise to active workout"
              onPress={() => setCatalogVisible(true)}
              style={({ pressed }) => [
                styles.addExerciseButton,
                {
                  minHeight: accessibility.minTouchTargetPt,
                  backgroundColor: pressed ? colors.bg.surfaceElevated : colors.bg.surface,
                  borderColor: colors.border.strong,
                  borderWidth: borderWidth.hairline,
                  borderRadius: radius.sm,
                  paddingHorizontal: spacing.lg,
                  gap: spacing.sm,
                },
              ]}
              testID="active-workout-add-exercise-button"
            >
              <PlusIcon color={colors.text.primary} size={16} />
              <Text
                maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                style={{
                  color: colors.text.primary,
                  fontSize: typography.scale.body.fontSize,
                  fontWeight: '600',
                  lineHeight: typography.scale.body.lineHeight,
                }}
              >
                Add Exercise
              </Text>
            </Pressable>
          </View>
        </ScrollView>

        {/* Unified Sticky Bottom Dock */}
        <View
          style={[
            styles.stickyDock,
            {
              backgroundColor: colors.bg.surfaceElevated,
              borderTopColor: colors.border.hairline,
              borderTopWidth: borderWidth.hairline,
              paddingBottom: Math.max(insets.bottom, spacing.md),
            },
          ]}
          testID="active-workout-dock"
        >
          <View
            style={[
              styles.restRow,
              {
                paddingHorizontal: spacing.layout.screenGutter,
                paddingVertical: spacing.md,
                gap: spacing.sm,
              },
            ]}
          >
            <View style={styles.restTimerReadout}>
              <Text
                maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                style={{
                  color: colors.text.muted,
                  fontSize: typography.scale.microLabel.fontSize,
                  fontWeight: typography.scale.microLabel.fontWeight,
                  letterSpacing: typography.scale.microLabel.letterSpacing,
                  textTransform: typography.scale.microLabel.textTransform,
                }}
              >
                REST
              </Text>
              <Text
                accessibilityLabel={`Rest timer ${formatClockSeconds(remainingRestSeconds)}`}
                maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                style={[
                  styles.tabularText,
                  {
                    color: isRestActive ? colors.text.primary : colors.text.secondary,
                    fontSize: typography.scale.screenTitle.fontSize,
                    fontWeight: '700',
                    lineHeight: 28,
                  },
                ]}
                testID="rest-timer-display"
              >
                {formatClockSeconds(remainingRestSeconds)}
              </Text>
            </View>

            <View style={[styles.restControlsRow, { gap: spacing.xs + 2 }]}>
              <Pressable
                accessible
                accessibilityRole="button"
                accessibilityLabel="Decrease rest timer by 15 seconds"
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                onPress={() => handleAdjustRest(-REST_DECREASE_SECONDS)}
                style={({ pressed }) => [
                  styles.restChip,
                  {
                    minHeight: accessibility.minTouchTargetPt,
                    minWidth: 52,
                    borderRadius: radius.pill,
                    borderWidth: borderWidth.hairline,
                    borderColor: colors.border.strong,
                    backgroundColor: pressed ? colors.bg.surface : 'transparent',
                    paddingHorizontal: spacing.md,
                  },
                ]}
                testID="rest-decrease-button"
              >
                <Text
                  maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                  style={[
                    styles.tabularText,
                    {
                      color: colors.text.primary,
                      fontSize: typography.scale.body.fontSize - 1,
                      fontWeight: '600',
                    },
                  ]}
                >
                  -15s
                </Text>
              </Pressable>

              <Pressable
                accessible
                accessibilityRole="button"
                accessibilityLabel="Increase rest timer by 30 seconds"
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                onPress={() => handleAdjustRest(REST_INCREASE_SECONDS)}
                style={({ pressed }) => [
                  styles.restChip,
                  {
                    minHeight: accessibility.minTouchTargetPt,
                    minWidth: 54,
                    borderRadius: radius.pill,
                    borderWidth: borderWidth.hairline,
                    borderColor: colors.border.strong,
                    backgroundColor: pressed ? colors.bg.surface : 'transparent',
                    paddingHorizontal: spacing.md,
                  },
                ]}
                testID="rest-increase-button"
              >
                <Text
                  maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                  style={[
                    styles.tabularText,
                    {
                      color: colors.text.primary,
                      fontSize: typography.scale.body.fontSize - 1,
                      fontWeight: '600',
                    },
                  ]}
                >
                  +30s
                </Text>
              </Pressable>

              <Pressable
                accessible
                accessibilityRole="button"
                accessibilityLabel="Skip rest timer"
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                onPress={handleSkipRest}
                style={({ pressed }) => [
                  styles.restChip,
                  {
                    minHeight: accessibility.minTouchTargetPt,
                    minWidth: 52,
                    borderRadius: radius.pill,
                    borderWidth: borderWidth.hairline,
                    borderColor: colors.border.strong,
                    backgroundColor: pressed ? colors.bg.surface : 'transparent',
                    paddingHorizontal: spacing.md,
                  },
                ]}
                testID="rest-skip-button"
              >
                <Text
                  maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                  style={{
                    color: colors.text.primary,
                    fontSize: typography.scale.body.fontSize - 1,
                    fontWeight: '600',
                  }}
                >
                  Skip
                </Text>
              </Pressable>
            </View>
          </View>

          <View
            style={{
              height: borderWidth.hairline,
              backgroundColor: colors.border.hairline,
            }}
          />

          <View
            style={[
              styles.dockActionsRow,
              {
                paddingHorizontal: spacing.layout.screenGutter,
                paddingTop: spacing.md,
                gap: spacing.md,
              },
            ]}
          >
            <PrimaryButton
              accessibilityLabel={isSessionPaused ? 'Resume workout' : 'Pause workout'}
              label={isSessionPaused ? 'RESUME' : 'PAUSE'}
              onPress={handleTogglePause}
              style={styles.flex}
              testID="active-workout-pause-button"
            />
            <SecondaryButton
              accessibilityLabel="Finish workout"
              disabled={isFinishing}
              label="FINISH"
              onPress={handleFinish}
              style={styles.flex}
              testID="active-workout-finish-button"
            />
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Cancel Workout Confirm Modal (status.destructive strictly scoped to delete/abandon action) */}
      <Modal
        animationType="fade"
        onRequestClose={() => {
          if (!isAbandoning) {
            setCancelModalVisible(false);
          }
        }}
        transparent
        visible={cancelModalVisible}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            accessible={false}
            onPress={() => {
              if (!isAbandoning) {
                setCancelModalVisible(false);
              }
            }}
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg.canvas, opacity: 0.78 }]}
          />
          <SurfaceCard
            elevated
            style={[
              styles.confirmModalCard,
              {
                borderColor: colors.border.strong,
                gap: spacing.md,
                marginHorizontal: spacing.layout.screenGutter,
              },
            ]}
            testID="cancel-workout-modal"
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
              Cancel Workout?
            </Text>
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.body.fontSize,
                lineHeight: typography.scale.body.lineHeight,
              }}
            >
              Your in-progress sets will be discarded and will not be saved to history.
            </Text>
            <View style={[styles.confirmModalActions, { gap: spacing.md, marginTop: spacing.xs }]}>
              <SecondaryButton
                disabled={isAbandoning}
                label="Keep Training"
                onPress={() => setCancelModalVisible(false)}
                style={styles.flex}
                testID="cancel-workout-dismiss"
              />
              <SecondaryButton
                accessibilityLabel="Confirm cancel workout"
                disabled={isAbandoning}
                label={isAbandoning ? 'Canceling…' : 'Cancel Workout'}
                onPress={handleConfirmCancelWorkout}
                style={styles.flex}
                testID="cancel-workout-confirm"
                variant="destructive"
              />
            </View>
          </SurfaceCard>
        </View>
      </Modal>

      {/* Add Exercise Catalog Search Modal (FR-LOG-006) */}
      <Modal
        animationType="slide"
        onRequestClose={() => {
          setInspectedExerciseId(null);
          setCatalogVisible(false);
        }}
        visible={catalogVisible}
      >
        <SafeAreaView
          edges={['top', 'bottom']}
          style={[styles.screen, { backgroundColor: colors.bg.canvas }]}
          testID="add-exercise-modal"
        >
          {inspectedExerciseId !== null ? (
            <ExerciseDetailView
              exerciseId={inspectedExerciseId}
              onBack={() => setInspectedExerciseId(null)}
            />
          ) : (
            <>
              <View
                style={[
                  styles.catalogHeader,
                  {
                    paddingHorizontal: spacing.layout.screenGutter,
                    paddingVertical: spacing.sm,
                    borderBottomColor: colors.border.hairline,
                    borderBottomWidth: borderWidth.hairline,
                    gap: spacing.sm,
                  },
                ]}
              >
                <Text
                  accessibilityRole="header"
                  maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                  style={{
                    flex: 1,
                    color: colors.text.primary,
                    fontSize: typography.scale.screenTitle.fontSize,
                    fontWeight: typography.scale.screenTitle.fontWeight,
                  }}
                >
                  Add Exercise
                </Text>
                <Pressable
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel="Close exercise picker"
                  onPress={() => {
                    setInspectedExerciseId(null);
                    setCatalogVisible(false);
                  }}
                  style={({ pressed }) => [
                    styles.cancelIconButton,
                    {
                      minWidth: accessibility.minTouchTargetDp,
                      minHeight: accessibility.minTouchTargetDp,
                      borderRadius: radius.pill,
                      backgroundColor: pressed ? colors.bg.surfaceElevated : 'transparent',
                    },
                  ]}
                  testID="add-exercise-modal-close"
                >
                  <CloseIcon color={colors.text.primary} />
                </Pressable>
              </View>

              <View
                style={{
                  paddingHorizontal: spacing.layout.screenGutter,
                  paddingVertical: spacing.md,
                }}
              >
                <View
                  style={[
                    styles.searchInputRow,
                    {
                      backgroundColor: colors.bg.surfaceElevated,
                      borderColor: colors.border.strong,
                      borderWidth: borderWidth.hairline,
                      borderRadius: radius.input,
                      paddingHorizontal: spacing.md,
                      minHeight: accessibility.minTouchTargetDp,
                      gap: spacing.sm,
                    },
                  ]}
                >
                  <SearchIcon color={colors.text.muted} />
                  <TextInput
                    accessibilityLabel="Search exercises"
                    autoCapitalize="none"
                    autoCorrect={false}
                    clearButtonMode="while-editing"
                    maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                    onChangeText={setSearchQuery}
                    placeholder="Search exercises…"
                    placeholderTextColor={colors.text.muted}
                    returnKeyType="search"
                    style={[
                      styles.searchInput,
                      {
                        color: colors.text.primary,
                        fontSize: typography.scale.body.fontSize,
                        minHeight: accessibility.minTouchTargetPt,
                      },
                    ]}
                    testID="add-exercise-search-input"
                    value={searchQuery}
                  />
                </View>
              </View>

              {searching ? (
                <View style={styles.centerState}>
                  <ActivityIndicator color={colors.text.primary} size="small" />
                </View>
              ) : (
                <FlatList
                  contentContainerStyle={{
                    paddingHorizontal: spacing.layout.screenGutter,
                    paddingBottom: spacing['2xl'],
                    gap: spacing.sm,
                  }}
                  data={searchResults}
                  keyboardShouldPersistTaps="handled"
                  keyExtractor={(item) => item.id}
                  ListEmptyComponent={
                    <View style={[styles.centerState, { paddingVertical: spacing['3xl'] }]}>
                      <Text
                        maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                        style={{
                          color: colors.text.secondary,
                          fontSize: typography.scale.body.fontSize,
                        }}
                      >
                        No matching exercises found.
                      </Text>
                    </View>
                  }
                  renderItem={({ item }) => (
                    <View
                      style={[
                        styles.catalogRow,
                        {
                          backgroundColor: colors.bg.surface,
                          borderColor: colors.border.hairline,
                          borderWidth: borderWidth.hairline,
                          borderRadius: radius.card,
                          minHeight: 68,
                          overflow: 'hidden',
                        },
                      ]}
                    >
                      <Pressable
                        accessible
                        accessibilityRole="button"
                        accessibilityLabel={`Add ${item.name} to workout`}
                        onPress={() => handleSelectCatalogExercise(item)}
                        style={({ pressed }) => [
                          styles.catalogRowMain,
                          {
                            flex: 1,
                            minWidth: 0,
                            backgroundColor: pressed ? colors.bg.surfaceElevated : 'transparent',
                            padding: spacing.md,
                            minHeight: 68,
                            gap: spacing.md,
                          },
                        ]}
                        testID={`add-exercise-option-${item.id}`}
                      >
                        <ExerciseMediaFrame
                          autoPlay={false}
                          exerciseName={item.name}
                          frames={item.mediaFrames}
                          highlightPrimaryMuscle
                          interactive={false}
                          showFrameDots={false}
                          size={56}
                          testID={`catalog-media-${item.id}`}
                          themeMode={mode}
                        />
                        <View style={styles.flex}>
                          <Text
                            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                            style={{
                              color: colors.text.primary,
                              fontSize: typography.scale.cardTitle.fontSize,
                              fontWeight: typography.scale.cardTitle.fontWeight,
                              lineHeight: typography.scale.cardTitle.lineHeight,
                            }}
                          >
                            {item.name}
                          </Text>
                          <Text
                            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                            style={{
                              color: colors.text.secondary,
                              fontSize: typography.scale.body.fontSize - 2,
                              marginTop: 2,
                            }}
                          >
                            {formatExerciseMeta(item)}
                          </Text>
                        </View>
                        <PlusIcon color={colors.text.primary} size={18} />
                      </Pressable>
                      <Pressable
                        accessible
                        accessibilityRole="button"
                        accessibilityLabel={`View details for ${item.name}`}
                        onPress={() => setInspectedExerciseId(item.id)}
                        style={({ pressed }) => [
                          styles.cancelIconButton,
                          {
                            minWidth: accessibility.minTouchTargetDp,
                            minHeight: accessibility.minTouchTargetDp,
                            marginRight: spacing.xs,
                            borderRadius: radius.pill,
                            backgroundColor: pressed ? colors.bg.surfaceElevated : 'transparent',
                          },
                        ]}
                        testID={`add-exercise-info-${item.id}`}
                      >
                        <InfoCircleIcon color={colors.icon.default} />
                      </Pressable>
                    </View>
                  )}
                />
              )}
            </>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabularText: {
    fontVariant: ['tabular-nums'],
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerEmblem: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerTitleBlock: {
    flex: 1,
    minWidth: 0,
  },
  headerRightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  shuffledChip: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelIconButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressTrackRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroClockSection: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  statsTray: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  statColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  statValueInline: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
  },
  statDivider: {
    alignSelf: 'stretch',
    marginVertical: 4,
  },
  exerciseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  supersetBadge: {
    alignSelf: 'flex-start',
  },
  supersetConnectorWrap: {
    alignItems: 'center',
  },
  supersetConnectorBar: {
    width: 2,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  setRowWrapper: {
    width: '100%',
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 2,
  },
  setRowLargeText: {
    flexWrap: 'wrap',
    rowGap: 6,
  },
  colSet: {
    width: 30,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  colSetLarge: {
    width: 36,
  },
  colBest: {
    width: 58,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  colBestLarge: {
    width: 72,
  },
  colWeight: {
    width: 54,
    justifyContent: 'center',
  },
  colWeightLarge: {
    width: 74,
  },
  colReps: {
    width: 48,
    justifyContent: 'center',
  },
  colRepsLarge: {
    width: 62,
  },
  colCheckHeader: {
    flex: 1,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingRight: 14,
  },
  colCheckCluster: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  prSlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  setInput: {
    width: '100%',
    padding: 0,
  },
  checkHitTarget: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircle: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeSetBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  removeBarButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  addSetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  addExerciseRow: {
    alignItems: 'flex-start',
  },
  addExerciseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickyDock: {
    width: '100%',
  },
  restRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  restTimerReadout: {
    minWidth: 76,
    gap: 2,
  },
  restControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  restChip: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmModalCard: {
    width: '92%',
    maxWidth: 420,
  },
  confirmModalActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  catalogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchInput: {
    flex: 1,
  },
  catalogRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  catalogRowMain: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
