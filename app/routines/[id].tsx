import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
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
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useAppData } from '../../src/data';
import {
  computePlannedMuscleSets,
  countConsecutiveUnshuffledSessions,
  getSupersetGroupLabels,
  normalizeSupersetGroups,
  reorderRoutineItems,
  toggleSupersetLinkWithNext,
  validateRoutine,
  type Exercise,
  type MovementPattern,
  type Routine,
  type RoutineExercise,
} from '../../src/domain';
import { useHistoryStore, usePreferencesStore, useRoutineStore } from '../../src/store';
import { useTheme } from '../../src/theme';
import {
  ExerciseDetailView,
  ExerciseMediaFrame,
  PrimaryButton,
  SecondaryButton,
  ShuffleButton,
  SurfaceCard,
  triggerDragStartHaptic,
  triggerSetCheckHaptic,
} from '../../src/ui';

type NumericSlotField = 'targetSets' | 'repRangeMin' | 'repRangeMax' | 'restSeconds';
type PatternFilter = 'all' | MovementPattern;

interface FieldBounds {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly label: string;
  readonly shortLabel: string;
}

const NUMERIC_FIELD_BOUNDS: Readonly<Record<NumericSlotField, FieldBounds>> = {
  targetSets: { min: 1, max: 20, step: 1, label: 'Sets', shortLabel: 'SETS' },
  restSeconds: { min: 0, max: 600, step: 15, label: 'Rest (s)', shortLabel: 'REST (S)' },
  repRangeMin: { min: 1, max: 100, step: 1, label: 'Min Reps', shortLabel: 'MIN REPS' },
  repRangeMax: { min: 1, max: 100, step: 1, label: 'Max Reps', shortLabel: 'MAX REPS' },
};

const PATTERN_FILTERS: readonly { readonly value: PatternFilter; readonly label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'squat', label: 'Squat' },
  { value: 'hinge', label: 'Hinge' },
  { value: 'horizontal_push', label: 'Horiz. Push' },
  { value: 'horizontal_pull', label: 'Horiz. Pull' },
  { value: 'vertical_push', label: 'Vert. Push' },
  { value: 'vertical_pull', label: 'Vert. Pull' },
  { value: 'lunge', label: 'Lunge' },
  { value: 'carry', label: 'Carry' },
  { value: 'core', label: 'Core' },
  { value: 'isolation', label: 'Isolation' },
];

const PATTERN_LABELS: Readonly<Record<MovementPattern, string>> = {
  squat: 'Squat',
  hinge: 'Hinge',
  horizontal_push: 'Horiz. Push',
  horizontal_pull: 'Horiz. Pull',
  vertical_push: 'Vert. Push',
  vertical_pull: 'Vert. Pull',
  lunge: 'Lunge',
  carry: 'Carry',
  core: 'Core',
  isolation: 'Isolation',
};

const DEFAULT_TARGET_SETS = 3;
const DEFAULT_REP_MIN = 8;
const DEFAULT_REP_MAX = 12;
const STRICT_UINT_RE = /^\d+$/;
const SAVE_FEEDBACK_MS = 1800;
const SUPERSET_CONNECTOR_LINKED_HEIGHT = 48;
const SUPERSET_CONNECTOR_UNLINKED_HEIGHT = 36;

/** Pure-JS UUID-v4-like ID generator safe on Hermes and Android API 26 without crypto.randomUUID. */
function generateSlotId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

function formatMuscleLabel(raw: string): string {
  return raw.replace(/_/g, ' ').toUpperCase();
}

function formatExerciseMeta(exercise: Exercise): string {
  const primary = exercise.primaryMuscles
    .map((muscle) => muscle.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()))
    .join(', ');
  const parts = [primary, PATTERN_LABELS[exercise.movementPattern]];
  if (exercise.equipment.trim().length > 0) {
    parts.push(
      exercise.equipment.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()),
    );
  }
  return parts.filter((part) => part.length > 0).join(' · ');
}

function formatSlotSummary(item: RoutineExercise): string {
  const setsLabel = !Number.isFinite(item.targetSets)
    ? '— sets'
    : item.targetSets === 1
      ? '1 set'
      : `${item.targetSets} sets`;
  const hasMin = Number.isFinite(item.repRangeMin);
  const hasMax = Number.isFinite(item.repRangeMax);
  const repsLabel =
    !hasMin || !hasMax
      ? `${hasMin ? item.repRangeMin : '—'}–${hasMax ? item.repRangeMax : '—'} reps`
      : item.repRangeMin === item.repRangeMax
        ? `${item.repRangeMin} reps`
        : `${item.repRangeMin}–${item.repRangeMax} reps`;
  const restLabel = Number.isFinite(item.restSeconds) ? `${item.restSeconds}s rest` : '— rest';
  return `${setsLabel} · ${repsLabel} · ${restLabel}`;
}

function formatUnshuffledStreak(count: number): string {
  const noun = count === 1 ? 'session' : 'sessions';
  return `${count} consecutive ${noun} · unshuffled`;
}

function areRoutinesEqual(a: Routine, b: Routine): boolean {
  if (a.name !== b.name || a.description !== b.description || a.items.length !== b.items.length) {
    return false;
  }
  for (let i = 0; i < a.items.length; i += 1) {
    const left = a.items[i];
    const right = b.items[i];
    if (
      !right ||
      left.slotId !== right.slotId ||
      left.exerciseId !== right.exerciseId ||
      left.orderIndex !== right.orderIndex ||
      left.targetSets !== right.targetSets ||
      left.repRangeMin !== right.repRangeMin ||
      left.repRangeMax !== right.repRangeMax ||
      left.restSeconds !== right.restSeconds ||
      left.isLockedByDefault !== right.isLockedByDefault ||
      left.notes !== right.notes ||
      left.supersetGroupId !== right.supersetGroupId
    ) {
      return false;
    }
  }
  return true;
}

function makeDraftKey(slotId: string, field: NumericSlotField): string {
  return `${slotId}:${field}`;
}

function formatValidationError(
  error: string,
  items: readonly RoutineExercise[],
  exercisesById: Readonly<Record<string, Exercise>>,
): string {
  let formatted = error;
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!item || !formatted.includes(item.slotId)) {
      continue;
    }
    const exerciseName = exercisesById[item.exerciseId]?.name ?? item.exerciseId.replace(/_/g, ' ');
    formatted = formatted.replaceAll(`"${item.slotId}"`, `${i + 1} (${exerciseName})`);
  }
  return formatted;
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

function MoreDotsIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Circle cx={5} cy={12} r={2} fill={color} />
      <Circle cx={12} cy={12} r={2} fill={color} />
      <Circle cx={19} cy={12} r={2} fill={color} />
    </Svg>
  );
}

function GripDotsIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Circle cx={7} cy={9} r={2} fill={color} />
      <Circle cx={12} cy={9} r={2} fill={color} />
      <Circle cx={17} cy={9} r={2} fill={color} />
      <Circle cx={7} cy={15} r={2} fill={color} />
      <Circle cx={12} cy={15} r={2} fill={color} />
      <Circle cx={17} cy={15} r={2} fill={color} />
    </Svg>
  );
}

function LockIcon({ locked, color }: { readonly locked: boolean; readonly color: string }) {
  if (locked) {
    return (
      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" accessible={false}>
        <Path d="M7 10V7a5 5 0 0 1 10 0v3" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
        <Rect x={4.5} y={10} width={15} height={11} rx={2.5} fill={color} />
      </Svg>
    );
  }
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d="M7 10V7a5 5 0 0 1 9.6-2" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
      <Rect x={5} y={10.5} width={14} height={10} rx={2.2} stroke={color} strokeWidth={1.9} />
    </Svg>
  );
}

function PlusIcon({ color, size = 18 }: { readonly color: string; readonly size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d="M12 5v14M5 12h14" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function MinusIcon({ color, size = 16 }: { readonly color: string; readonly size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d="M5 12h14" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function CloseIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d="M6 6l12 12M18 6L6 18" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function TrashIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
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

function InfoCircleIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={1.9} />
      <Path d="M12 11v5" stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Circle cx={12} cy={7.75} r={1.1} fill={color} />
    </Svg>
  );
}

interface NumberStepperFieldProps {
  readonly slotId: string;
  readonly index: number;
  readonly field: NumericSlotField;
  readonly exerciseName: string;
  readonly value: number;
  readonly draftText: string | undefined;
  readonly onStep: (slotId: string, field: NumericSlotField, delta: number) => void;
  readonly onChangeText: (slotId: string, field: NumericSlotField, text: string) => void;
}

const NumberStepperField = memo(function NumberStepperField({
  slotId,
  index,
  field,
  exerciseName,
  value,
  draftText,
  onStep,
  onChangeText,
}: NumberStepperFieldProps) {
  const { theme } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const [focused, setFocused] = useState(false);

  const bounds = NUMERIC_FIELD_BOUNDS[field];
  const displayValue = draftText ?? (Number.isFinite(value) ? String(value) : '');
  const numericValid = Number.isInteger(value);
  const canDecrement = numericValid ? value > bounds.min : true;
  const canIncrement = numericValid ? value < bounds.max : true;

  return (
    <View style={styles.stepperCell}>
      <Text
        maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
        style={{
          color: colors.text.muted,
          fontSize: typography.scale.microLabel.fontSize,
          fontWeight: typography.scale.microLabel.fontWeight,
          lineHeight: typography.scale.microLabel.lineHeight,
          letterSpacing: typography.scale.microLabel.letterSpacing,
          textTransform: typography.scale.microLabel.textTransform,
          marginBottom: spacing.xs,
        }}
      >
        {bounds.shortLabel}
      </Text>
      <View
        style={[
          styles.stepperBox,
          {
            backgroundColor: colors.bg.surfaceElevated,
            borderColor: focused ? colors.border.strong : colors.border.hairline,
            borderWidth: focused ? borderWidth.focus : borderWidth.hairline,
            borderRadius: radius.input,
            minHeight: accessibility.minTouchTargetDp,
          },
        ]}
      >
        <Pressable
          accessible
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${bounds.label} for ${exerciseName}`}
          accessibilityState={{ disabled: !canDecrement }}
          disabled={!canDecrement}
          hitSlop={{ left: 2, right: 2, top: 2, bottom: 2 }}
          onPress={() => onStep(slotId, field, -bounds.step)}
          testID={`routine-slot-${field}-dec-${index}`}
          style={({ pressed }) => [
            styles.stepperBtn,
            {
              minWidth: accessibility.minTouchTargetPt,
              minHeight: accessibility.minTouchTargetPt,
              opacity: !canDecrement ? 0.35 : pressed ? 0.65 : 1,
            },
          ]}
        >
          <MinusIcon color={colors.icon.default} />
        </Pressable>

        <TextInput
          accessibilityLabel={`${bounds.label} for ${exerciseName}`}
          keyboardType="number-pad"
          maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
          maxLength={3}
          onBlur={() => setFocused(false)}
          onChangeText={(text) => onChangeText(slotId, field, text)}
          onFocus={() => setFocused(true)}
          selectTextOnFocus
          testID={`routine-slot-${field}-input-${index}`}
          value={displayValue}
          style={[
            styles.stepperInput,
            {
              color: colors.text.primary,
              fontSize: typography.scale.tableValue.fontSize,
              fontWeight: '600',
              lineHeight: typography.scale.tableValue.lineHeight,
              fontVariant: ['tabular-nums'],
              paddingVertical: spacing.xs,
            },
          ]}
        />

        <Pressable
          accessible
          accessibilityRole="button"
          accessibilityLabel={`Increase ${bounds.label} for ${exerciseName}`}
          accessibilityState={{ disabled: !canIncrement }}
          disabled={!canIncrement}
          hitSlop={{ left: 2, right: 2, top: 2, bottom: 2 }}
          onPress={() => onStep(slotId, field, bounds.step)}
          testID={`routine-slot-${field}-inc-${index}`}
          style={({ pressed }) => [
            styles.stepperBtn,
            {
              minWidth: accessibility.minTouchTargetPt,
              minHeight: accessibility.minTouchTargetPt,
              opacity: !canIncrement ? 0.35 : pressed ? 0.65 : 1,
            },
          ]}
        >
          <PlusIcon color={colors.icon.default} size={16} />
        </Pressable>
      </View>
    </View>
  );
});

interface PlannedMuscleSummaryProps {
  readonly muscleCounts: Readonly<Record<string, number>>;
}

function PlannedMuscleSummary({ muscleCounts }: PlannedMuscleSummaryProps) {
  const { theme } = useTheme();
  const { colors, typography, spacing, borderWidth, accessibility } = theme;

  const entries = useMemo(
    () =>
      Object.entries(muscleCounts)
        .filter(([, count]) => count > 0)
        .sort(([nameA, countA], [nameB, countB]) => countB - countA || nameA.localeCompare(nameB)),
    [muscleCounts],
  );

  return (
    <View style={{ gap: spacing.sm }} testID="routine-editor-muscle-summary">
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
        PLANNED SETS BY MUSCLE
      </Text>
      <SurfaceCard>
        {entries.length === 0 ? (
          <Text
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            style={{
              color: colors.text.muted,
              fontSize: typography.scale.body.fontSize,
              fontWeight: typography.scale.body.fontWeight,
              lineHeight: typography.scale.body.lineHeight,
              textAlign: 'center',
              paddingVertical: spacing.xs,
            }}
          >
            Add exercises to see planned working sets.
          </Text>
        ) : (
          <View style={[styles.muscleGrid, { rowGap: spacing.md }]}>
            {entries.map(([muscle, count], idx) => {
              const showLeftDivider = entries.length <= 3 ? idx > 0 : idx % 3 !== 0;
              return (
                <View
                  key={muscle}
                  accessibilityLabel={`${count} planned working sets for ${formatMuscleLabel(muscle)}`}
                  style={[
                    styles.muscleCell,
                    {
                      borderLeftWidth: showLeftDivider ? borderWidth.hairline : 0,
                      borderLeftColor: colors.border.hairline,
                      paddingHorizontal: spacing.sm,
                    },
                  ]}
                  testID={`routine-muscle-stat-${muscle}`}
                >
                  <Text
                    maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                    style={{
                      color: colors.text.primary,
                      fontSize: 24,
                      fontWeight: '700',
                      lineHeight: 28,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {count}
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
                      marginTop: spacing.xs,
                    }}
                  >
                    {formatMuscleLabel(muscle)}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </SurfaceCard>
    </View>
  );
}

interface RoutineSlotCardProps {
  readonly item: RoutineExercise;
  readonly index: number;
  readonly totalItems: number;
  readonly exercise: Exercise | undefined;
  readonly supersetLabel?: string;
  readonly consecutiveUnshuffledSessions: number;
  readonly draftTexts: Readonly<Record<string, string>>;
  readonly isDragging: boolean;
  readonly isAnyDragging: boolean;
  readonly dragY: Animated.Value;
  readonly onCardLayout: (slotId: string, height: number) => void;
  readonly onDragStart: (slotId: string) => void;
  readonly onDragMove: (dy: number) => void;
  readonly onDragEnd: () => void;
  readonly onMoveUp: (index: number) => void;
  readonly onMoveDown: (index: number) => void;
  readonly onOpenExerciseDetail: (exerciseId: string) => void;
  readonly onToggleLock: (slotId: string) => void;
  readonly onRemove: (slotId: string) => void;
  readonly onStepField: (slotId: string, field: NumericSlotField, delta: number) => void;
  readonly onChangeFieldText: (slotId: string, field: NumericSlotField, text: string) => void;
}

const RoutineSlotCard = memo(function RoutineSlotCard({
  item,
  index,
  totalItems,
  exercise,
  supersetLabel,
  consecutiveUnshuffledSessions,
  draftTexts,
  isDragging,
  isAnyDragging,
  dragY,
  onCardLayout,
  onDragStart,
  onDragMove,
  onDragEnd,
  onMoveUp,
  onMoveDown,
  onOpenExerciseDetail,
  onToggleLock,
  onRemove,
  onStepField,
  onChangeFieldText,
}: RoutineSlotCardProps) {
  const { theme, mode } = useTheme();
  const { colors, typography, spacing, borderWidth, radius, accessibility } = theme;
  const [mediaSize, setMediaSize] = useState(80);

  const dragPropsRef = useRef({
    slotId: item.slotId,
    totalItems,
    onDragStart,
    onDragMove,
    onDragEnd,
  });
  dragPropsRef.current = {
    slotId: item.slotId,
    totalItems,
    onDragStart,
    onDragMove,
    onDragEnd,
  };

  // Created once per slotId key so mid-drag index swaps never drop the active gesture.
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => dragPropsRef.current.totalItems > 1,
        onStartShouldSetPanResponderCapture: () => dragPropsRef.current.totalItems > 1,
        onMoveShouldSetPanResponder: () => dragPropsRef.current.totalItems > 1,
        onMoveShouldSetPanResponderCapture: () => dragPropsRef.current.totalItems > 1,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          dragPropsRef.current.onDragStart(dragPropsRef.current.slotId);
        },
        onPanResponderMove: (_evt, gesture) => {
          dragPropsRef.current.onDragMove(gesture.dy);
        },
        onPanResponderRelease: () => {
          dragPropsRef.current.onDragEnd();
        },
        onPanResponderTerminate: () => {
          dragPropsRef.current.onDragEnd();
        },
      }),
    [],
  );

  const exerciseName = exercise?.name ?? item.exerciseId.replace(/_/g, ' ');
  const isFirst = index === 0;
  const isLast = index === totalItems - 1;

  return (
    <Animated.View
      onLayout={(evt) => {
        onCardLayout(item.slotId, evt.nativeEvent.layout.height);
      }}
      style={[
        isDragging
          ? {
              zIndex: 100,
              elevation: 8,
              transform: [{ translateY: dragY }, { scale: 1.02 }],
            }
          : isAnyDragging
            ? { opacity: 0.85 }
            : undefined,
      ]}
    >
      <SurfaceCard
        elevated={isDragging}
        style={[
          { gap: spacing.md },
          isDragging ? { borderColor: colors.border.strong } : undefined,
        ]}
        testID={`routine-slot-card-${index}`}
      >
        <View style={styles.slotTopRow}>
          <View
            accessible
            accessibilityActions={[
              ...(isFirst ? [] : [{ name: 'moveUp', label: 'Move up' }]),
              ...(isLast ? [] : [{ name: 'moveDown', label: 'Move down' }]),
            ]}
            accessibilityHint="Press and drag vertically to reorder exercises"
            accessibilityLabel={`Drag to reorder ${exerciseName}`}
            accessibilityRole="button"
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            onAccessibilityAction={(evt) => {
              if (evt.nativeEvent.actionName === 'moveUp' && !isFirst) {
                onMoveUp(index);
              } else if (evt.nativeEvent.actionName === 'moveDown' && !isLast) {
                onMoveDown(index);
              }
            }}
            style={[
              styles.dragHandleButton,
              {
                backgroundColor: isDragging ? colors.border.strong : colors.bg.surfaceElevated,
                borderColor: colors.border.strong,
                borderWidth: isDragging ? borderWidth.focus : borderWidth.hairline,
                borderRadius: radius.sm,
                minWidth: accessibility.minTouchTargetPt,
                minHeight: 36,
                paddingHorizontal: spacing.sm,
                opacity: totalItems <= 1 ? 0.35 : 1,
              },
            ]}
            testID={`routine-slot-drag-handle-${index}`}
            {...panResponder.panHandlers}
          >
            <GripDotsIcon color={isDragging ? colors.text.primary : colors.icon.default} />
          </View>

          {supersetLabel ? (
            <View
              accessible
              accessibilityLabel={`${supersetLabel} group`}
              style={[
                styles.supersetBadge,
                {
                  backgroundColor: colors.bg.surfaceElevated,
                  borderColor: colors.border.strong,
                  borderWidth: borderWidth.hairline,
                  borderRadius: radius.pill,
                  paddingHorizontal: spacing.sm,
                  paddingVertical: 2,
                  marginHorizontal: spacing.xs,
                },
              ]}
              testID={`routine-slot-superset-badge-${index}`}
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
                {supersetLabel.toUpperCase()}
              </Text>
            </View>
          ) : null}

          <Pressable
            accessible
            accessibilityRole="switch"
            accessibilityLabel={
              item.isLockedByDefault
                ? `Unlock ${exerciseName} for shuffle`
                : `Lock ${exerciseName} during shuffle`
            }
            accessibilityState={{ checked: item.isLockedByDefault }}
            onPress={() => onToggleLock(item.slotId)}
            testID={`routine-slot-lock-${index}`}
            style={({ pressed }) => [
              styles.iconButton,
              {
                minWidth: accessibility.minTouchTargetDp,
                minHeight: accessibility.minTouchTargetDp,
                borderRadius: radius.pill,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <LockIcon
              locked={item.isLockedByDefault}
              color={item.isLockedByDefault ? colors.accent.primary : colors.icon.muted}
            />
          </Pressable>
        </View>

        <Pressable
          accessible
          accessibilityRole="button"
          accessibilityLabel={`View details and history for ${exerciseName}`}
          onPress={() => onOpenExerciseDetail(item.exerciseId)}
          style={({ pressed }) => [
            styles.slotHeaderRow,
            { gap: spacing.md, opacity: pressed ? 0.72 : 1 },
          ]}
          testID={`routine-slot-detail-${index}`}
        >
          <ExerciseMediaFrame
            autoPlay
            exerciseName={exerciseName}
            frames={exercise?.mediaFrames ?? []}
            highlightPrimaryMuscle
            interactive={false}
            showFrameDots={false}
            size={mediaSize}
            testID={`routine-slot-media-${index}`}
            themeMode={mode}
          />

          <View
            onLayout={(evt) => {
              const measured = Math.max(
                80,
                Math.min(104, Math.ceil(evt.nativeEvent.layout.height)),
              );
              setMediaSize((prev) => (Math.abs(measured - prev) >= 2 ? measured : prev));
            }}
            style={[styles.slotTitleBlock, { gap: spacing.xs }]}
          >
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.primary,
                fontSize: typography.scale.cardTitle.fontSize,
                fontWeight: typography.scale.cardTitle.fontWeight,
                lineHeight: typography.scale.cardTitle.lineHeight,
                letterSpacing: typography.scale.cardTitle.letterSpacing,
              }}
              testID={`routine-slot-name-${index}`}
            >
              {exerciseName}
            </Text>
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.muted,
                fontSize: 13,
                fontWeight: '500',
                lineHeight: 18,
                fontVariant: ['tabular-nums'],
              }}
              testID={`routine-slot-freshness-${index}`}
            >
              {formatUnshuffledStreak(consecutiveUnshuffledSessions)}
            </Text>
          </View>

          <ChevronRightIcon color={colors.icon.muted} />
        </Pressable>

        <View
          style={{
            height: borderWidth.hairline,
            backgroundColor: colors.border.hairline,
          }}
        />

        <View style={[styles.steppersGrid, { gap: spacing.sm }]}>
          <NumberStepperField
            draftText={draftTexts[makeDraftKey(item.slotId, 'targetSets')]}
            exerciseName={exerciseName}
            field="targetSets"
            index={index}
            onChangeText={onChangeFieldText}
            onStep={onStepField}
            slotId={item.slotId}
            value={item.targetSets}
          />
          <NumberStepperField
            draftText={draftTexts[makeDraftKey(item.slotId, 'restSeconds')]}
            exerciseName={exerciseName}
            field="restSeconds"
            index={index}
            onChangeText={onChangeFieldText}
            onStep={onStepField}
            slotId={item.slotId}
            value={item.restSeconds}
          />
          <NumberStepperField
            draftText={draftTexts[makeDraftKey(item.slotId, 'repRangeMin')]}
            exerciseName={exerciseName}
            field="repRangeMin"
            index={index}
            onChangeText={onChangeFieldText}
            onStep={onStepField}
            slotId={item.slotId}
            value={item.repRangeMin}
          />
          <NumberStepperField
            draftText={draftTexts[makeDraftKey(item.slotId, 'repRangeMax')]}
            exerciseName={exerciseName}
            field="repRangeMax"
            index={index}
            onChangeText={onChangeFieldText}
            onStep={onStepField}
            slotId={item.slotId}
            value={item.repRangeMax}
          />
        </View>

        <View style={[styles.slotFooterRow, { gap: spacing.sm }]}>
          <View
            style={[
              styles.summaryPill,
              {
                backgroundColor: colors.bg.surfaceElevated,
                borderColor: colors.border.hairline,
                borderWidth: borderWidth.hairline,
                borderRadius: radius.pill,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.xs,
              },
            ]}
          >
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.secondary,
                fontSize: 13,
                fontWeight: '500',
                lineHeight: 18,
                fontVariant: ['tabular-nums'],
              }}
            >
              {formatSlotSummary(item)}
            </Text>
          </View>

          <Pressable
            accessible
            accessibilityRole="button"
            accessibilityLabel={`Remove ${exerciseName} from routine`}
            onPress={() => onRemove(item.slotId)}
            testID={`routine-slot-remove-${index}`}
            style={({ pressed }) => [
              styles.removeButton,
              {
                minHeight: accessibility.minTouchTargetDp,
                minWidth: accessibility.minTouchTargetDp,
                paddingHorizontal: spacing.sm,
                borderRadius: radius.pill,
                gap: spacing.xs,
                opacity: pressed ? 0.65 : 1,
              },
            ]}
          >
            <TrashIcon color={colors.icon.muted} />
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.body.fontSize - 1,
                fontWeight: '500',
                lineHeight: 18,
              }}
            >
              Remove
            </Text>
          </Pressable>
        </View>
      </SurfaceCard>
    </Animated.View>
  );
});

export default function RoutineEditorScreen() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const routineId = Array.isArray(id) ? id[0] : id;

  const router = useRouter();
  const { exercises: exerciseRepo, routines: routineRepo, sessions: sessionRepo } = useAppData();
  const { theme, mode } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;

  const defaultRestSeconds = usePreferencesStore((state) => state.preferences.defaultRestSeconds);
  const storeRepo = useRoutineStore((state) => state.repo);
  const storeHydrated = useRoutineStore((state) => state.hydrated);
  const userRoutines = useRoutineStore((state) => state.userRoutines);
  const hydrateRoutines = useRoutineStore((state) => state.hydrate);
  const saveRoutine = useRoutineStore((state) => state.saveRoutine);
  const duplicateRoutineById = useRoutineStore((state) => state.duplicateRoutineById);
  const deleteRoutineById = useRoutineStore((state) => state.deleteRoutineById);

  const completedSessions = useHistoryStore((state) => state.completedSessions);
  const historyHydrated = useHistoryStore((state) => state.hydrated);
  const historySessionRepo = useHistoryStore((state) => state.sessionRepo);
  const historyExerciseRepo = useHistoryStore((state) => state.exerciseRepo);
  const hydrateHistory = useHistoryStore((state) => state.hydrate);

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [baselineRoutine, setBaselineRoutine] = useState<Routine | null>(null);
  const [draftRoutine, setDraftRoutine] = useState<Routine | null>(null);
  const [numericDrafts, setNumericDrafts] = useState<Record<string, string>>({});
  const [exercisesById, setExercisesById] = useState<Record<string, Exercise>>({});

  const [nameFocused, setNameFocused] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [menuVisible, setMenuVisible] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const [catalogVisible, setCatalogVisible] = useState(false);
  const [inspectedExerciseId, setInspectedExerciseId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPattern, setSelectedPattern] = useState<PatternFilter>('all');
  const [searchResults, setSearchResults] = useState<readonly Exercise[]>([]);
  const [searching, setSearching] = useState(false);

  const [draggingSlotId, setDraggingSlotId] = useState<string | null>(null);
  const dragY = useRef(new Animated.Value(0)).current;
  const cardHeightsRef = useRef<Record<string, number>>({});
  const dragStateRef = useRef<{ slotId: string; currentIndex: number; baseDy: number } | null>(
    null,
  );
  const itemsRef = useRef<readonly RoutineExercise[]>([]);
  itemsRef.current = draftRoutine?.items ?? [];

  const loadedIdRef = useRef<string | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!storeHydrated || storeRepo !== routineRepo) {
      void hydrateRoutines(routineRepo);
    }
  }, [storeHydrated, storeRepo, routineRepo, hydrateRoutines]);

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
      })
      .catch(() => {
        // Keep empty catalog map gracefully; slot cards fall back to exercise IDs.
      });
    return () => {
      active = false;
    };
  }, [exerciseRepo]);

  useEffect(() => {
    if (!routineId) {
      setLoading(false);
      setNotFound(true);
      setBaselineRoutine(null);
      setDraftRoutine(null);
      return;
    }

    if (loadedIdRef.current === routineId) {
      return;
    }

    let active = true;
    setLoading(true);
    setNotFound(false);
    setActionError(null);
    setNumericDrafts({});

    const fromStore = userRoutines.find((entry) => entry.id === routineId);
    if (fromStore) {
      loadedIdRef.current = routineId;
      setBaselineRoutine(fromStore);
      setDraftRoutine(fromStore);
      setLoading(false);
      return;
    }

    routineRepo
      .getById(routineId)
      .then((found) => {
        if (!active) {
          return;
        }
        if (!found) {
          setNotFound(true);
          setBaselineRoutine(null);
          setDraftRoutine(null);
        } else {
          loadedIdRef.current = routineId;
          setBaselineRoutine(found);
          setDraftRoutine(found);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!active) {
          return;
        }
        setNotFound(true);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [routineId, routineRepo, userRoutines]);

  useEffect(() => {
    if (!catalogVisible) {
      return;
    }
    let active = true;
    setSearching(true);
    const trimmed = searchQuery.trim();
    exerciseRepo
      .search({
        text: trimmed.length > 0 ? trimmed : undefined,
        movementPattern: selectedPattern === 'all' ? undefined : selectedPattern,
      })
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
  }, [catalogVisible, searchQuery, selectedPattern, exerciseRepo]);

  const showSaveFeedback = useCallback((message: string) => {
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
    }
    setSaveMessage(message);
    saveTimerRef.current = setTimeout(() => {
      setSaveMessage(null);
    }, SAVE_FEEDBACK_MS);
  }, []);

  const validationErrors = useMemo(() => {
    if (!draftRoutine) {
      return [] as readonly string[];
    }
    return validateRoutine(draftRoutine);
  }, [draftRoutine]);

  const plannedMuscleSets = useMemo(() => {
    if (!draftRoutine) {
      return {} as Readonly<Record<string, number>>;
    }
    return computePlannedMuscleSets(draftRoutine.items, exercisesById);
  }, [draftRoutine, exercisesById]);

  const unshuffledStreaksByExerciseId = useMemo(() => {
    const counts = new Map<string, number>();
    if (!draftRoutine) {
      return counts;
    }
    for (const item of draftRoutine.items) {
      if (!counts.has(item.exerciseId)) {
        counts.set(
          item.exerciseId,
          countConsecutiveUnshuffledSessions(item.exerciseId, completedSessions, draftRoutine.id),
        );
      }
    }
    return counts;
  }, [completedSessions, draftRoutine]);

  const draftItems = draftRoutine?.items;
  const supersetLabels = useMemo(
    () =>
      draftItems ? getSupersetGroupLabels(draftItems) : ({} as Readonly<Record<string, string>>),
    [draftItems],
  );

  const isDirty = useMemo(() => {
    if (!baselineRoutine || !draftRoutine) {
      return false;
    }
    return !areRoutinesEqual(baselineRoutine, draftRoutine);
  }, [baselineRoutine, draftRoutine]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/routines');
    }
  }, [router]);

  const handleNameChange = useCallback((nextName: string) => {
    setActionError(null);
    setDraftRoutine((prev) => (prev ? { ...prev, name: nextName } : prev));
  }, []);

  const handleMoveUp = useCallback((index: number) => {
    if (index <= 0) {
      return;
    }
    setActionError(null);
    setDraftRoutine((prev) =>
      prev ? { ...prev, items: reorderRoutineItems(prev.items, index, index - 1) } : prev,
    );
  }, []);

  const handleMoveDown = useCallback((index: number) => {
    setActionError(null);
    setDraftRoutine((prev) => {
      if (!prev || index >= prev.items.length - 1) {
        return prev;
      }
      return { ...prev, items: reorderRoutineItems(prev.items, index, index + 1) };
    });
  }, []);

  const handleCardLayout = useCallback((slotId: string, height: number) => {
    if (height > 0) {
      cardHeightsRef.current[slotId] = height;
    }
  }, []);

  const handleDragStart = useCallback(
    (slotId: string) => {
      const idx = itemsRef.current.findIndex((item) => item.slotId === slotId);
      if (idx === -1 || itemsRef.current.length <= 1) {
        return;
      }
      dragY.stopAnimation();
      dragY.setValue(0);
      dragStateRef.current = { slotId, currentIndex: idx, baseDy: 0 };
      setDraggingSlotId(slotId);
      triggerDragStartHaptic();
    },
    [dragY],
  );

  const handleDragMove = useCallback(
    (dy: number) => {
      const state = dragStateRef.current;
      if (!state) {
        return;
      }
      let localDy = dy - state.baseDy;
      let currentIndex = state.currentIndex;
      let currentItems = itemsRef.current;
      let baseDy = state.baseDy;
      let didSwap = false;

      // Cross neighbor midpoints one step at a time using measured card heights.
      while (currentIndex < currentItems.length - 1) {
        const currentItem = currentItems[currentIndex];
        const nextItem = currentItems[currentIndex + 1];
        const nextHeight = (nextItem ? cardHeightsRef.current[nextItem.slotId] : undefined) ?? 260;
        const linkedBetween = Boolean(
          currentItem?.supersetGroupId && currentItem.supersetGroupId === nextItem?.supersetGroupId,
        );
        const step =
          nextHeight +
          (linkedBetween ? SUPERSET_CONNECTOR_LINKED_HEIGHT : SUPERSET_CONNECTOR_UNLINKED_HEIGHT);
        if (localDy > step / 2) {
          currentItems = reorderRoutineItems(currentItems, currentIndex, currentIndex + 1);
          currentIndex += 1;
          baseDy += step;
          localDy -= step;
          didSwap = true;
        } else {
          break;
        }
      }

      while (currentIndex > 0) {
        const currentItem = currentItems[currentIndex];
        const prevItem = currentItems[currentIndex - 1];
        const prevHeight = (prevItem ? cardHeightsRef.current[prevItem.slotId] : undefined) ?? 260;
        const linkedBetween = Boolean(
          prevItem?.supersetGroupId && prevItem.supersetGroupId === currentItem?.supersetGroupId,
        );
        const step =
          prevHeight +
          (linkedBetween ? SUPERSET_CONNECTOR_LINKED_HEIGHT : SUPERSET_CONNECTOR_UNLINKED_HEIGHT);
        if (localDy < -step / 2) {
          currentItems = reorderRoutineItems(currentItems, currentIndex, currentIndex - 1);
          currentIndex -= 1;
          baseDy -= step;
          localDy += step;
          didSwap = true;
        } else {
          break;
        }
      }

      if (didSwap) {
        dragStateRef.current = { slotId: state.slotId, currentIndex, baseDy };
        itemsRef.current = currentItems;
        setActionError(null);
        setDraftRoutine((prev) => (prev ? { ...prev, items: currentItems } : prev));
        triggerSetCheckHaptic();
      }
      dragY.setValue(localDy);
    },
    [dragY],
  );

  const handleDragEnd = useCallback(() => {
    dragStateRef.current = null;
    Animated.spring(dragY, {
      toValue: 0,
      speed: 24,
      bounciness: 0,
      useNativeDriver: false,
    }).start(() => {
      dragY.setValue(0);
    });
    setDraggingSlotId(null);
  }, [dragY]);

  const handleToggleLock = useCallback((slotId: string) => {
    setActionError(null);
    setDraftRoutine((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        items: prev.items.map((item) =>
          item.slotId === slotId ? { ...item, isLockedByDefault: !item.isLockedByDefault } : item,
        ),
      };
    });
  }, []);

  const handleToggleSupersetLink = useCallback((index: number) => {
    setActionError(null);
    setDraftRoutine((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        items: toggleSupersetLinkWithNext(
          prev.items,
          index,
          () => `ss-${generateSlotId().slice(0, 8)}`,
        ),
      };
    });
  }, []);

  const handleRemoveSlot = useCallback((slotId: string) => {
    setActionError(null);
    setDraftRoutine((prev) => {
      if (!prev) {
        return prev;
      }
      const remaining = prev.items.filter((item) => item.slotId !== slotId);
      return { ...prev, items: normalizeSupersetGroups(remaining) };
    });
    setNumericDrafts((prev) => {
      const next: Record<string, string> = {};
      for (const [key, val] of Object.entries(prev)) {
        if (!key.startsWith(`${slotId}:`)) {
          next[key] = val;
        }
      }
      return next;
    });
  }, []);

  const handleStepField = useCallback((slotId: string, field: NumericSlotField, delta: number) => {
    const bounds = NUMERIC_FIELD_BOUNDS[field];
    setActionError(null);
    setNumericDrafts((prev) => {
      const key = makeDraftKey(slotId, field);
      if (!(key in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setDraftRoutine((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        items: prev.items.map((item) => {
          if (item.slotId !== slotId) {
            return item;
          }
          const current = Number.isInteger(item[field]) ? item[field] : bounds.min;
          const clamped = Math.min(bounds.max, Math.max(bounds.min, current + delta));
          if (field === 'repRangeMin') {
            return {
              ...item,
              repRangeMin: clamped,
              repRangeMax:
                Number.isInteger(item.repRangeMax) && item.repRangeMax < clamped
                  ? clamped
                  : item.repRangeMax,
            };
          }
          if (field === 'repRangeMax') {
            return {
              ...item,
              repRangeMax: clamped,
              repRangeMin:
                Number.isInteger(item.repRangeMin) && item.repRangeMin > clamped
                  ? clamped
                  : item.repRangeMin,
            };
          }
          return { ...item, [field]: clamped };
        }),
      };
    });
  }, []);

  const handleChangeFieldText = useCallback(
    (slotId: string, field: NumericSlotField, text: string) => {
      const sanitized = text.replace(/[^0-9]/g, '');
      const key = makeDraftKey(slotId, field);
      setActionError(null);
      setNumericDrafts((prev) => ({ ...prev, [key]: sanitized }));
      setDraftRoutine((prev) => {
        if (!prev) {
          return prev;
        }
        const parsed = STRICT_UINT_RE.test(sanitized) ? Number.parseInt(sanitized, 10) : Number.NaN;
        return {
          ...prev,
          items: prev.items.map((item) =>
            item.slotId === slotId ? { ...item, [field]: parsed } : item,
          ),
        };
      });
    },
    [],
  );

  const handleOpenExerciseDetail = useCallback(
    (exerciseId: string) => {
      router.push({ pathname: '/exercises/[id]', params: { id: exerciseId } });
    },
    [router],
  );

  const handleCloseCatalog = useCallback(() => {
    setCatalogVisible(false);
    setInspectedExerciseId(null);
  }, []);

  const handleAddExercise = useCallback(
    (exercise: Exercise) => {
      setActionError(null);
      setExercisesById((prev) => (prev[exercise.id] ? prev : { ...prev, [exercise.id]: exercise }));
      setDraftRoutine((prev) => {
        if (!prev) {
          return prev;
        }
        const newSlot: RoutineExercise = {
          slotId: generateSlotId(),
          exerciseId: exercise.id,
          orderIndex: prev.items.length,
          targetSets: DEFAULT_TARGET_SETS,
          repRangeMin: DEFAULT_REP_MIN,
          repRangeMax: DEFAULT_REP_MAX,
          restSeconds: defaultRestSeconds,
          isLockedByDefault: false,
          notes: '',
        };
        return { ...prev, items: [...prev.items, newSlot] };
      });
      setCatalogVisible(false);
      setInspectedExerciseId(null);
      setSearchQuery('');
      setSelectedPattern('all');
    },
    [defaultRestSeconds],
  );

  const persistDraftIfPossible = useCallback(async (): Promise<Routine | null> => {
    if (!draftRoutine) {
      return null;
    }
    const errors = validateRoutine(draftRoutine);
    if (errors.length > 0) {
      return null;
    }
    const updated: Routine = {
      ...draftRoutine,
      name: draftRoutine.name.trim(),
      updatedAt: new Date().toISOString(),
    };
    setSaving(true);
    setActionError(null);
    try {
      const saved = await saveRoutine(updated);
      setBaselineRoutine(saved);
      setDraftRoutine(saved);
      setNumericDrafts({});
      return saved;
    } catch {
      setActionError('Could not save routine. Please try again.');
      return null;
    } finally {
      setSaving(false);
    }
  }, [draftRoutine, saveRoutine]);

  const handleSave = useCallback(async () => {
    const saved = await persistDraftIfPossible();
    if (saved) {
      showSaveFeedback('Saved');
    }
  }, [persistDraftIfPossible, showSaveFeedback]);

  const handleDuplicate = useCallback(async () => {
    if (!draftRoutine || busyAction) {
      return;
    }
    setMenuVisible(false);
    setBusyAction(true);
    setActionError(null);
    try {
      const copy = await duplicateRoutineById(draftRoutine.id);
      loadedIdRef.current = null;
      router.replace(`/routines/${copy.id}`);
    } catch {
      setActionError('Could not duplicate routine. Please try again.');
    } finally {
      setBusyAction(false);
    }
  }, [draftRoutine, busyAction, duplicateRoutineById, router]);

  const handleConfirmDelete = useCallback(async () => {
    if (!draftRoutine || busyAction) {
      return;
    }
    setBusyAction(true);
    setActionError(null);
    try {
      await deleteRoutineById(draftRoutine.id);
      setDeleteModalVisible(false);
      router.replace('/routines');
    } catch {
      setDeleteModalVisible(false);
      setActionError('Could not delete routine. Please try again.');
    } finally {
      setBusyAction(false);
    }
  }, [draftRoutine, busyAction, deleteRoutineById, router]);

  const handleShuffle = useCallback(async () => {
    if (!draftRoutine || draftRoutine.items.length < 1 || validationErrors.length > 0) {
      return;
    }
    const targetRoutine = isDirty ? await persistDraftIfPossible() : draftRoutine;
    if (!targetRoutine) {
      return;
    }
    router.push(`/shuffle/${targetRoutine.id}`);
  }, [draftRoutine, validationErrors.length, isDirty, persistDraftIfPossible, router]);

  const handleStartWorkout = useCallback(async () => {
    if (!draftRoutine || draftRoutine.items.length < 1 || validationErrors.length > 0) {
      return;
    }
    const targetRoutine = isDirty ? await persistDraftIfPossible() : draftRoutine;
    if (!targetRoutine) {
      return;
    }
    router.push(`/workout/active?routineId=${encodeURIComponent(targetRoutine.id)}`);
  }, [draftRoutine, validationErrors.length, isDirty, persistDraftIfPossible, router]);

  const renderCatalogItem = useCallback(
    ({ item: exercise }: { readonly item: Exercise }) => (
      <View
        style={[
          styles.catalogRow,
          {
            backgroundColor: colors.bg.surface,
            borderColor: colors.border.hairline,
            borderWidth: borderWidth.hairline,
            borderRadius: radius.card,
            minHeight: 72,
            overflow: 'hidden',
          },
        ]}
      >
        <Pressable
          accessible
          accessibilityRole="button"
          accessibilityLabel={`Add ${exercise.name}`}
          onPress={() => handleAddExercise(exercise)}
          testID={`catalog-exercise-${exercise.id}`}
          style={({ pressed }) => [
            styles.catalogAddArea,
            {
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              padding: spacing.md,
              paddingRight: spacing.xs,
              gap: spacing.md,
              backgroundColor: pressed ? colors.bg.surfaceElevated : 'transparent',
            },
          ]}
        >
          <ExerciseMediaFrame
            autoPlay={false}
            exerciseName={exercise.name}
            frames={exercise.mediaFrames}
            highlightPrimaryMuscle
            interactive={false}
            showFrameDots={false}
            size={56}
            testID={`catalog-exercise-media-${exercise.id}`}
            themeMode={mode}
          />
          <View style={[styles.catalogTextBlock, { gap: spacing.xs }]}>
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.primary,
                fontSize: typography.scale.cardTitle.fontSize,
                fontWeight: typography.scale.cardTitle.fontWeight,
                lineHeight: typography.scale.cardTitle.lineHeight,
              }}
            >
              {exercise.name}
            </Text>
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.muted,
                fontSize: 13,
                fontWeight: '500',
                lineHeight: 18,
              }}
            >
              {formatExerciseMeta(exercise)}
            </Text>
          </View>
          <View style={styles.catalogAddIcon}>
            <PlusIcon color={colors.icon.default} size={20} />
          </View>
        </Pressable>

        <Pressable
          accessible
          accessibilityRole="button"
          accessibilityLabel={`View details for ${exercise.name}`}
          onPress={() => setInspectedExerciseId(exercise.id)}
          testID={`catalog-exercise-info-${exercise.id}`}
          style={({ pressed }) => [
            styles.iconButton,
            {
              minWidth: accessibility.minTouchTargetDp,
              minHeight: accessibility.minTouchTargetDp,
              marginRight: spacing.xs,
              borderRadius: radius.pill,
              backgroundColor: pressed ? colors.bg.surfaceElevated : 'transparent',
            },
          ]}
        >
          <InfoCircleIcon color={colors.icon.default} />
        </Pressable>
      </View>
    ),
    [accessibility, borderWidth, colors, handleAddExercise, mode, radius, spacing, typography],
  );

  if (loading) {
    return (
      <SafeAreaView
        edges={['top', 'bottom']}
        style={[styles.screen, { backgroundColor: colors.bg.canvas }]}
      >
        <View style={styles.centerState} testID="routine-editor-loading">
          <ActivityIndicator color={colors.text.primary} size="large" />
          <Text
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            style={{
              color: colors.text.secondary,
              fontSize: typography.scale.body.fontSize,
              marginTop: spacing.md,
            }}
          >
            Loading routine…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (notFound || !draftRoutine) {
    return (
      <SafeAreaView
        edges={['top', 'bottom']}
        style={[styles.screen, { backgroundColor: colors.bg.canvas }]}
      >
        <View
          style={[
            styles.header,
            {
              paddingHorizontal: spacing.layout.screenGutter,
              paddingVertical: spacing.sm,
              gap: spacing.sm,
            },
          ]}
        >
          <Pressable
            accessible
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={handleBack}
            testID="routine-editor-back-button"
            style={[
              styles.iconButton,
              {
                minWidth: accessibility.minTouchTargetDp,
                minHeight: accessibility.minTouchTargetDp,
                borderRadius: radius.pill,
              },
            ]}
          >
            <BackChevronIcon color={colors.text.primary} />
          </Pressable>
        </View>
        <View
          style={[styles.centerState, { paddingHorizontal: spacing.xl, gap: spacing.lg }]}
          testID="routine-editor-not-found"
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
            Routine not found
          </Text>
          <Text
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            style={{
              color: colors.text.secondary,
              fontSize: typography.scale.body.fontSize,
              textAlign: 'center',
            }}
          >
            This routine may have been deleted or could not be loaded.
          </Text>
          <PrimaryButton
            label="Back to Routines"
            onPress={() => router.replace('/routines')}
            testID="routine-editor-return-button"
          />
        </View>
      </SafeAreaView>
    );
  }

  const hasSlots = draftRoutine.items.length > 0;
  const canSave = !saving && !busyAction && validationErrors.length === 0;
  const canLaunch = hasSlots && !saving && !busyAction && validationErrors.length === 0;

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[styles.screen, { backgroundColor: colors.bg.canvas }]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <View
          style={[
            styles.header,
            {
              paddingHorizontal: spacing.sm,
              paddingVertical: spacing.sm,
              gap: spacing.xs,
              borderBottomColor: colors.border.hairline,
              borderBottomWidth: borderWidth.hairline,
            },
          ]}
        >
          <Pressable
            accessible
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={handleBack}
            testID="routine-editor-back-button"
            style={({ pressed }) => [
              styles.iconButton,
              {
                minWidth: accessibility.minTouchTargetDp,
                minHeight: accessibility.minTouchTargetDp,
                borderRadius: radius.pill,
                opacity: pressed ? 0.65 : 1,
              },
            ]}
          >
            <BackChevronIcon color={colors.text.primary} />
          </Pressable>

          <TextInput
            accessibilityLabel="Routine name"
            maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
            onBlur={() => setNameFocused(false)}
            onChangeText={handleNameChange}
            onFocus={() => setNameFocused(true)}
            placeholder="Routine name"
            placeholderTextColor={colors.text.muted}
            returnKeyType="done"
            testID="routine-editor-name-input"
            value={draftRoutine.name}
            style={[
              styles.nameInput,
              {
                color: colors.text.primary,
                fontSize: typography.scale.cardTitle.fontSize,
                fontWeight: typography.scale.screenTitle.fontWeight,
                lineHeight: typography.scale.cardTitle.lineHeight,
                letterSpacing: typography.scale.cardTitle.letterSpacing,
                borderBottomColor: nameFocused ? colors.border.strong : colors.bg.canvas,
                borderBottomWidth: borderWidth.focus,
                paddingHorizontal: spacing.xs,
                paddingVertical: spacing.xs,
                minHeight: accessibility.minTouchTargetDp,
              },
            ]}
          />

          <Pressable
            accessible
            accessibilityRole="button"
            accessibilityLabel="Routine options"
            onPress={() => setMenuVisible(true)}
            testID="routine-editor-menu-button"
            style={({ pressed }) => [
              styles.iconButton,
              {
                minWidth: accessibility.minTouchTargetDp,
                minHeight: accessibility.minTouchTargetDp,
                borderRadius: radius.pill,
                opacity: pressed ? 0.65 : 1,
              },
            ]}
          >
            <MoreDotsIcon color={colors.text.primary} />
          </Pressable>

          <PrimaryButton
            disabled={!canSave}
            label={saving ? 'Saving…' : (saveMessage ?? 'Save')}
            onPress={() => {
              void handleSave();
            }}
            style={styles.headerSaveButton}
            testID="routine-editor-save-button"
          />
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingHorizontal: spacing.layout.screenGutter,
              paddingTop: spacing.lg,
              paddingBottom: spacing['2xl'],
              gap: spacing.layout.sectionGap,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          scrollEnabled={draggingSlotId === null}
          style={styles.flex}
        >
          {actionError ? (
            <SurfaceCard
              style={{
                borderColor: colors.border.strong,
                paddingVertical: spacing.md,
              }}
              testID="routine-editor-action-error"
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

          {validationErrors.length > 0 ? (
            <SurfaceCard
              style={{
                borderColor: colors.border.strong,
                gap: spacing.xs,
                paddingVertical: spacing.md,
              }}
              testID="routine-editor-validation-errors"
            >
              <Text
                accessibilityRole="alert"
                maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                style={{
                  color: colors.text.muted,
                  fontSize: typography.scale.microLabel.fontSize,
                  fontWeight: typography.scale.microLabel.fontWeight,
                  letterSpacing: typography.scale.microLabel.letterSpacing,
                  textTransform: typography.scale.microLabel.textTransform,
                }}
              >
                CHECK ROUTINE DETAILS
              </Text>
              {validationErrors.map((err, idx) => (
                <Text
                  key={`${idx}:${err}`}
                  maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                  style={{
                    color: colors.text.primary,
                    fontSize: typography.scale.body.fontSize,
                    lineHeight: typography.scale.body.lineHeight,
                  }}
                >
                  • {formatValidationError(err, draftRoutine.items, exercisesById)}
                </Text>
              ))}
            </SurfaceCard>
          ) : null}

          <PlannedMuscleSummary muscleCounts={plannedMuscleSets} />

          <View style={{ gap: 0 }}>
            {draftRoutine.items.map((item, index) => {
              const nextItem = draftRoutine.items[index + 1];
              const isLinked = Boolean(
                nextItem &&
                item.supersetGroupId &&
                item.supersetGroupId === nextItem.supersetGroupId,
              );
              const supersetLabel = item.supersetGroupId
                ? supersetLabels[item.supersetGroupId]
                : undefined;
              const currentName =
                exercisesById[item.exerciseId]?.name ?? item.exerciseId.replace(/_/g, ' ');
              const nextName = nextItem
                ? (exercisesById[nextItem.exerciseId]?.name ??
                  nextItem.exerciseId.replace(/_/g, ' '))
                : '';
              const linkedLabel = supersetLabel ?? 'Superset';
              return (
                <React.Fragment key={item.slotId}>
                  <RoutineSlotCard
                    consecutiveUnshuffledSessions={
                      unshuffledStreaksByExerciseId.get(item.exerciseId) ?? 0
                    }
                    dragY={dragY}
                    draftTexts={numericDrafts}
                    exercise={exercisesById[item.exerciseId]}
                    index={index}
                    isAnyDragging={draggingSlotId !== null}
                    isDragging={draggingSlotId === item.slotId}
                    item={item}
                    onCardLayout={handleCardLayout}
                    onChangeFieldText={handleChangeFieldText}
                    onDragEnd={handleDragEnd}
                    onDragMove={handleDragMove}
                    onDragStart={handleDragStart}
                    onMoveDown={handleMoveDown}
                    onMoveUp={handleMoveUp}
                    onOpenExerciseDetail={handleOpenExerciseDetail}
                    onRemove={handleRemoveSlot}
                    onStepField={handleStepField}
                    onToggleLock={handleToggleLock}
                    supersetLabel={supersetLabel}
                    totalItems={draftRoutine.items.length}
                  />
                  {nextItem ? (
                    <View
                      pointerEvents={draggingSlotId !== null ? 'none' : 'auto'}
                      style={[
                        styles.supersetConnectorRow,
                        {
                          gap: 0,
                          paddingVertical: isLinked ? 0 : spacing.xs,
                          opacity: draggingSlotId !== null ? 0.5 : 1,
                        },
                      ]}
                    >
                      {isLinked ? (
                        <View
                          accessible={false}
                          style={[
                            styles.supersetConnectorBar,
                            { backgroundColor: colors.border.strong },
                          ]}
                        />
                      ) : null}
                      <Pressable
                        accessible
                        accessibilityLabel={
                          isLinked
                            ? `Unlink ${linkedLabel} between ${currentName} and ${nextName}`
                            : `Link ${currentName} and ${nextName} as superset`
                        }
                        accessibilityRole="button"
                        hitSlop={{ top: 8, bottom: 8, left: 16, right: 16 }}
                        onPress={() => handleToggleSupersetLink(index)}
                        testID={`routine-superset-toggle-${index}`}
                        style={({ pressed }) => [
                          styles.supersetTogglePill,
                          {
                            backgroundColor: isLinked
                              ? colors.bg.surfaceElevated
                              : colors.bg.surface,
                            borderColor: isLinked ? colors.border.strong : colors.border.hairline,
                            borderWidth: borderWidth.hairline,
                            borderRadius: radius.pill,
                            paddingHorizontal: spacing.md,
                            paddingVertical: spacing.xs,
                            opacity: pressed ? 0.72 : 1,
                          },
                        ]}
                      >
                        <Text
                          maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                          style={{
                            color: isLinked ? colors.text.secondary : colors.text.muted,
                            fontSize: 12,
                            fontWeight: isLinked ? '600' : '500',
                            lineHeight: 16,
                          }}
                        >
                          {isLinked ? `${linkedLabel} · Unlink` : 'Link Superset'}
                        </Text>
                      </Pressable>
                      {isLinked ? (
                        <View
                          accessible={false}
                          style={[
                            styles.supersetConnectorBar,
                            { backgroundColor: colors.border.strong },
                          ]}
                        />
                      ) : null}
                    </View>
                  ) : null}
                </React.Fragment>
              );
            })}
          </View>

          <Pressable
            accessible
            accessibilityRole="button"
            accessibilityLabel="Add exercise to routine"
            onPress={() => setCatalogVisible(true)}
            testID="routine-editor-add-exercise-button"
            style={({ pressed }) => [
              styles.addExerciseButton,
              {
                backgroundColor: pressed ? colors.bg.surfaceElevated : colors.bg.surface,
                borderColor: colors.border.hairline,
                borderWidth: borderWidth.hairline,
                borderRadius: radius.card,
                minHeight: 52,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
                gap: spacing.sm,
              },
            ]}
          >
            <PlusIcon color={colors.icon.default} size={20} />
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.cardTitle.fontSize,
                fontWeight: '500',
                lineHeight: typography.scale.cardTitle.lineHeight,
              }}
            >
              Add Exercise
            </Text>
          </Pressable>
        </ScrollView>

        <View
          style={[
            styles.bottomDock,
            {
              backgroundColor: colors.bg.surfaceElevated,
              borderTopColor: colors.border.hairline,
              borderTopWidth: borderWidth.hairline,
              paddingHorizontal: spacing.layout.screenGutter,
              paddingTop: spacing.md,
              paddingBottom: spacing.md,
              gap: spacing.sm,
            },
          ]}
        >
          {!hasSlots ? (
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.muted,
                fontSize: 13,
                fontWeight: '500',
                textAlign: 'center',
              }}
              testID="routine-editor-empty-dock-hint"
            >
              Add at least 1 exercise to shuffle or start a workout.
            </Text>
          ) : null}
          <View style={[styles.dockRow, { gap: spacing.md }]}>
            <View style={styles.shuffleDockSlot}>
              <ShuffleButton
                accessibilityLabel={
                  hasSlots
                    ? 'Shuffle routine exercises'
                    : 'Shuffle unavailable until an exercise is added'
                }
                disabled={!canLaunch}
                fullWidth
                label="Shuffle"
                onPress={() => {
                  void handleShuffle();
                }}
                testID="routine-editor-shuffle-button"
              />
            </View>
            <View style={styles.startDockSlot}>
              <PrimaryButton
                accessibilityLabel={
                  hasSlots
                    ? 'Start workout with this routine'
                    : 'Start workout unavailable until an exercise is added'
                }
                disabled={!canLaunch}
                fullWidth
                label="Start Workout"
                onPress={() => {
                  void handleStartWorkout();
                }}
                testID="routine-editor-start-button"
              />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Overflow Menu Modal (Duplicate / Delete) */}
      <Modal
        animationType="fade"
        onRequestClose={() => setMenuVisible(false)}
        transparent
        visible={menuVisible}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            accessible={false}
            onPress={() => setMenuVisible(false)}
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
            testID="routine-editor-options-modal"
          >
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.primary,
                fontSize: typography.scale.cardTitle.fontSize,
                fontWeight: typography.scale.cardTitle.fontWeight,
              }}
            >
              Routine Options
            </Text>
            <SecondaryButton
              disabled={busyAction}
              fullWidth
              label="Duplicate Routine"
              onPress={() => {
                void handleDuplicate();
              }}
              testID="routine-editor-duplicate-button"
            />
            <SecondaryButton
              disabled={busyAction}
              fullWidth
              label="Delete Routine"
              onPress={() => {
                setMenuVisible(false);
                setDeleteModalVisible(true);
              }}
              testID="routine-editor-delete-trigger"
              variant="destructive"
            />
            <SecondaryButton
              disabled={busyAction}
              fullWidth
              label="Cancel"
              onPress={() => setMenuVisible(false)}
              testID="routine-editor-options-cancel"
            />
          </SurfaceCard>
        </View>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        animationType="fade"
        onRequestClose={() => setDeleteModalVisible(false)}
        transparent
        visible={deleteModalVisible}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            accessible={false}
            onPress={() => setDeleteModalVisible(false)}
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
            testID="routine-editor-delete-modal"
          >
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.primary,
                fontSize: typography.scale.cardTitle.fontSize,
                fontWeight: typography.scale.cardTitle.fontWeight,
              }}
            >
              Delete Routine?
            </Text>
            <Text
              maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.body.fontSize,
                lineHeight: typography.scale.body.lineHeight,
              }}
            >
              Delete “{draftRoutine.name.trim() || 'Untitled Routine'}”? Past workout sessions and
              history will remain intact.
            </Text>
            <View style={[styles.confirmRow, { gap: spacing.md }]}>
              <View style={styles.flex}>
                <SecondaryButton
                  disabled={busyAction}
                  fullWidth
                  label="Cancel"
                  onPress={() => setDeleteModalVisible(false)}
                  testID="routine-editor-delete-cancel"
                />
              </View>
              <View style={styles.flex}>
                <SecondaryButton
                  disabled={busyAction}
                  fullWidth
                  label={busyAction ? 'Deleting…' : 'Delete'}
                  onPress={() => {
                    void handleConfirmDelete();
                  }}
                  testID="routine-editor-delete-confirm"
                  variant="destructive"
                />
              </View>
            </View>
          </SurfaceCard>
        </View>
      </Modal>

      {/* Add Exercise Catalog Search Modal */}
      <Modal animationType="slide" onRequestClose={handleCloseCatalog} visible={catalogVisible}>
        <SafeAreaView
          edges={['top', 'bottom']}
          style={[styles.screen, { backgroundColor: colors.bg.canvas }]}
        >
          {inspectedExerciseId !== null ? (
            <ExerciseDetailView
              exerciseId={inspectedExerciseId}
              onBack={() => setInspectedExerciseId(null)}
            />
          ) : (
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={styles.flex}
            >
              <View
                style={[
                  styles.catalogHeader,
                  {
                    paddingHorizontal: spacing.layout.screenGutter,
                    paddingVertical: spacing.sm,
                    borderBottomColor: colors.border.hairline,
                    borderBottomWidth: borderWidth.hairline,
                  },
                ]}
              >
                <Text
                  accessibilityRole="header"
                  maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                  style={{
                    color: colors.text.primary,
                    fontSize: typography.scale.screenTitle.fontSize,
                    fontWeight: typography.scale.screenTitle.fontWeight,
                    lineHeight: typography.scale.screenTitle.lineHeight,
                  }}
                >
                  Add Exercise
                </Text>
                <Pressable
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel="Close exercise catalog"
                  onPress={handleCloseCatalog}
                  testID="catalog-modal-close-button"
                  style={({ pressed }) => [
                    styles.iconButton,
                    {
                      minWidth: accessibility.minTouchTargetDp,
                      minHeight: accessibility.minTouchTargetDp,
                      borderRadius: radius.pill,
                      opacity: pressed ? 0.65 : 1,
                    },
                  ]}
                >
                  <CloseIcon color={colors.icon.default} />
                </Pressable>
              </View>

              <View
                style={{
                  paddingHorizontal: spacing.layout.screenGutter,
                  paddingTop: spacing.md,
                  gap: spacing.md,
                }}
              >
                <TextInput
                  accessibilityLabel="Search exercises"
                  autoCapitalize="none"
                  autoCorrect={false}
                  clearButtonMode="while-editing"
                  maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                  onChangeText={setSearchQuery}
                  placeholder="Search exercises, muscles, equipment…"
                  placeholderTextColor={colors.text.muted}
                  returnKeyType="search"
                  testID="catalog-search-input"
                  value={searchQuery}
                  style={[
                    styles.searchInput,
                    {
                      backgroundColor: colors.bg.surfaceElevated,
                      borderColor: colors.border.strong,
                      borderWidth: borderWidth.hairline,
                      borderRadius: radius.input,
                      color: colors.text.primary,
                      fontSize: typography.scale.body.fontSize,
                      minHeight: accessibility.minTouchTargetDp,
                      paddingHorizontal: spacing.lg,
                      paddingVertical: spacing.sm,
                    },
                  ]}
                />

                <ScrollView
                  contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.sm }}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                >
                  {PATTERN_FILTERS.map((filter) => {
                    const active = selectedPattern === filter.value;
                    return (
                      <Pressable
                        key={filter.value}
                        accessible
                        accessibilityRole="button"
                        accessibilityLabel={`Filter by ${filter.label}`}
                        accessibilityState={{ selected: active }}
                        onPress={() => setSelectedPattern(filter.value)}
                        testID={`catalog-filter-${filter.value}`}
                        style={({ pressed }) => [
                          styles.filterChip,
                          {
                            backgroundColor: active
                              ? colors.cta.primaryBg
                              : colors.bg.surfaceElevated,
                            borderColor: active ? colors.cta.primaryBg : colors.border.hairline,
                            borderWidth: borderWidth.hairline,
                            borderRadius: radius.pill,
                            minHeight: accessibility.minTouchTargetDp,
                            paddingHorizontal: spacing.md,
                            paddingVertical: spacing.sm,
                            opacity: pressed ? 0.8 : 1,
                          },
                        ]}
                      >
                        <Text
                          maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                          style={{
                            color: active ? colors.cta.primaryText : colors.text.secondary,
                            fontSize: 13,
                            fontWeight: active ? '700' : '500',
                          }}
                        >
                          {filter.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              {searching ? (
                <View style={styles.centerState}>
                  <ActivityIndicator color={colors.text.primary} />
                </View>
              ) : (
                <FlatList
                  contentContainerStyle={{
                    paddingHorizontal: spacing.layout.screenGutter,
                    paddingTop: spacing.sm,
                    paddingBottom: spacing['2xl'],
                    gap: spacing.sm,
                  }}
                  data={searchResults}
                  keyExtractor={(item) => item.id}
                  keyboardShouldPersistTaps="handled"
                  ListEmptyComponent={
                    <View style={[styles.centerState, { paddingVertical: spacing['3xl'] }]}>
                      <Text
                        maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
                        style={{
                          color: colors.text.muted,
                          fontSize: typography.scale.body.fontSize,
                          textAlign: 'center',
                        }}
                      >
                        No exercises match your search.
                      </Text>
                    </View>
                  }
                  renderItem={renderCatalogItem}
                  testID="catalog-results-list"
                />
              )}
            </KeyboardAvoidingView>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  nameInput: {
    flex: 1,
    minWidth: 0,
  },
  headerSaveButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    flexGrow: 1,
  },
  muscleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  muscleCell: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 88,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  supersetBadge: {
    flexShrink: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supersetConnectorRow: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  supersetConnectorBar: {
    width: 2,
    height: 10,
  },
  supersetTogglePill: {
    minHeight: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dragHandleButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  slotTitleBlock: {
    flex: 1,
    minWidth: 0,
  },
  steppersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  stepperCell: {
    flexGrow: 1,
    flexBasis: '46%',
    minWidth: 132,
  },
  stepperBox: {
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  stepperBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperInput: {
    flex: 1,
    minWidth: 32,
    textAlign: 'center',
  },
  slotFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  summaryPill: {
    flexShrink: 1,
  },
  removeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addExerciseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomDock: {
    width: '100%',
  },
  dockRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  shuffleDockSlot: {
    flex: 0.42,
  },
  startDockSlot: {
    flex: 0.58,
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
  confirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  catalogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  searchInput: {
    width: '100%',
  },
  filterChip: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  catalogRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  catalogAddArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },
  catalogTextBlock: {
    flex: 1,
    minWidth: 0,
  },
  catalogAddIcon: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 4,
  },
});
