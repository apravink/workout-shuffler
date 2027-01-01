import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import Svg, { Path } from 'react-native-svg';

import { useAppData } from '../../src/data';
import {
  REF_BODYWEIGHT_KG,
  computeSessionTotalVolumeKg,
  getSupersetGroupLabels,
  kgToGrams,
  kgToLb,
  lbToKg,
  roundDisplayWeight,
  type Exercise,
  type LoggedSet,
  type LoggingUnit,
  type SessionExercise,
  type UnitSystem,
  type WorkoutSession,
} from '../../src/domain';
import { useHistoryStore, usePreferencesStore, useRoutineStore } from '../../src/store';
import { getDynamicismColor, useTheme } from '../../src/theme';
import {
  ExerciseMediaFrame,
  PrimaryButton,
  ScreenHeader,
  SecondaryButton,
  SurfaceCard,
} from '../../src/ui';

const QUICK_SESSION_LABEL = 'Quick Session';
const DELETED_ROUTINE_LABEL = 'Deleted Routine';
const MAX_WEIGHT_DISPLAY = 5000;
const MAX_REPS_VALUE = 10000;
const SAVE_FEEDBACK_MS = 2200;

const WEIGHT_INPUT_RE = /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/;
const UINT_INPUT_RE = /^\d+$/;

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

/** Pure-JS UUID-v4-like ID generator safe on Hermes and Android API 26 without crypto.randomUUID. */
function generateSetId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

function formatIntegerWithCommas(value: number): string {
  const rounded = Math.max(0, Math.round(value));
  return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function formatDisplayWeightText(weightKg: number, unitSystem: UnitSystem): string {
  const safeKg = Number.isFinite(weightKg) && weightKg >= 0 ? weightKg : 0;
  const converted = unitSystem === 'lb' ? kgToLb(safeKg) : safeKg;
  const rounded = roundDisplayWeight(converted, 0.1);
  return String(rounded);
}

function formatFullDate(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    return '—';
  }
  const date = new Date(ms);
  const month = MONTH_SHORT[date.getMonth()] ?? '';
  return `${month} ${date.getDate()}, ${date.getFullYear()}`;
}

function formatClockDuration(startedAt: string, completedAt: string | null): string {
  if (!completedAt) {
    return '—';
  }
  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(completedAt);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return '—';
  }
  const totalSeconds = Math.max(0, Math.round((endMs - startMs) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

function formatVolumeAmount(totalVolumeKg: number, unitSystem: UnitSystem): string {
  const safeKg = Number.isFinite(totalVolumeKg) && totalVolumeKg >= 0 ? totalVolumeKg : 0;
  const converted = unitSystem === 'lb' ? kgToLb(safeKg) : safeKg;
  return formatIntegerWithCommas(converted);
}

function getQuantityColumnLabel(loggingUnit: LoggingUnit | undefined): string {
  if (loggingUnit === 'seconds') {
    return 'SEC';
  }
  if (loggingUnit === 'meters') {
    return 'METERS';
  }
  return 'REPS';
}

function cloneSessionExercises(exercises: readonly SessionExercise[]): SessionExercise[] {
  return exercises.map((ex) => ({
    ...ex,
    sets: ex.sets.map((set) => ({ ...set })),
  }));
}

function areExercisesEqual(
  left: readonly SessionExercise[],
  right: readonly SessionExercise[],
): boolean {
  if (left.length !== right.length) {
    return false;
  }
  for (let i = 0; i < left.length; i += 1) {
    const a = left[i];
    const b = right[i];
    if (!a || !b || a.id !== b.id || a.sets.length !== b.sets.length) {
      return false;
    }
    for (let j = 0; j < a.sets.length; j += 1) {
      const sa = a.sets[j];
      const sb = b.sets[j];
      if (
        !sa ||
        !sb ||
        sa.id !== sb.id ||
        sa.setIndex !== sb.setIndex ||
        sa.weightKg !== sb.weightKg ||
        sa.reps !== sb.reps ||
        sa.completed !== sb.completed
      ) {
        return false;
      }
    }
  }
  return true;
}

function formatFallbackExerciseName(exerciseId: string): string {
  return exerciseId
    .split('_')
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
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

function TrashIcon({ color, size = 20 }: { readonly color: string; readonly size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function CheckIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path
        d="M5 12.5L9.5 17L19 7.5"
        stroke={color}
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function CloseIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d="M6 6l12 12M18 6L6 18" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function PlusIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d="M12 5v14M5 12h14" stroke={color} strokeWidth={2} strokeLinecap="round" />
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
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

interface EditableSetRowProps {
  readonly sessionExerciseId: string;
  readonly exerciseIndex: number;
  readonly setItem: LoggedSet;
  readonly setIndex: number;
  readonly exerciseName: string;
  readonly unitSystem: UnitSystem;
  readonly quantityLabel: string;
  readonly weightDraft: string | undefined;
  readonly repsDraft: string | undefined;
  readonly weightInvalid: boolean;
  readonly repsInvalid: boolean;
  readonly canRemove: boolean;
  readonly onChangeWeight: (sessionExerciseId: string, setId: string, text: string) => void;
  readonly onChangeReps: (sessionExerciseId: string, setId: string, text: string) => void;
  readonly onToggleCompleted: (sessionExerciseId: string, setId: string) => void;
  readonly onRemoveSet: (sessionExerciseId: string, setId: string) => void;
}

const EditableSetRow = memo(function EditableSetRow({
  sessionExerciseId,
  exerciseIndex,
  setItem,
  setIndex,
  exerciseName,
  unitSystem,
  quantityLabel,
  weightDraft,
  repsDraft,
  weightInvalid,
  repsInvalid,
  canRemove,
  onChangeWeight,
  onChangeReps,
  onToggleCompleted,
  onRemoveSet,
}: EditableSetRowProps) {
  const { theme } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  const [weightFocused, setWeightFocused] = useState(false);
  const [repsFocused, setRepsFocused] = useState(false);

  const displayedWeight = weightDraft ?? formatDisplayWeightText(setItem.weightKg, unitSystem);
  const displayedReps = repsDraft ?? String(setItem.reps);
  const setNumber = setIndex + 1;

  return (
    <View
      style={[
        styles.setRow,
        {
          minHeight: accessibility.minTouchTargetDp,
          gap: spacing.sm,
        },
      ]}
      testID={`history-set-row-${exerciseIndex}-${setIndex}`}
    >
      <View style={styles.setNumberCol}>
        <Text
          maxFontSizeMultiplier={maxFontScale}
          style={{
            color: colors.text.secondary,
            fontSize: typography.scale.tableValue.fontSize,
            fontWeight: '600',
            lineHeight: typography.scale.tableValue.lineHeight,
            fontVariant: ['tabular-nums'],
          }}
        >
          {setNumber}
        </Text>
      </View>

      <TextInput
        accessibilityLabel={`${exerciseName} set ${setNumber} weight in ${unitSystem}`}
        keyboardType="decimal-pad"
        maxFontSizeMultiplier={maxFontScale}
        maxLength={7}
        onBlur={() => setWeightFocused(false)}
        onChangeText={(text) => onChangeWeight(sessionExerciseId, setItem.id, text)}
        onFocus={() => setWeightFocused(true)}
        selectTextOnFocus
        testID={`history-set-weight-${exerciseIndex}-${setIndex}`}
        value={displayedWeight}
        style={[
          styles.numericInput,
          {
            backgroundColor: colors.bg.surfaceElevated,
            borderColor:
              weightFocused || weightInvalid ? colors.border.strong : colors.border.hairline,
            borderWidth: weightFocused || weightInvalid ? borderWidth.focus : borderWidth.hairline,
            borderRadius: radius.input,
            color: colors.text.primary,
            fontSize: typography.scale.tableValue.fontSize,
            lineHeight: typography.scale.tableValue.lineHeight,
            minHeight: accessibility.minTouchTargetDp,
            paddingHorizontal: spacing.sm,
            paddingVertical: spacing.xs,
          },
        ]}
      />

      <TextInput
        accessibilityLabel={`${exerciseName} set ${setNumber} ${quantityLabel.toLowerCase()}`}
        keyboardType="number-pad"
        maxFontSizeMultiplier={maxFontScale}
        maxLength={5}
        onBlur={() => setRepsFocused(false)}
        onChangeText={(text) => onChangeReps(sessionExerciseId, setItem.id, text)}
        onFocus={() => setRepsFocused(true)}
        selectTextOnFocus
        testID={`history-set-reps-${exerciseIndex}-${setIndex}`}
        value={displayedReps}
        style={[
          styles.numericInput,
          {
            backgroundColor: colors.bg.surfaceElevated,
            borderColor: repsFocused || repsInvalid ? colors.border.strong : colors.border.hairline,
            borderWidth: repsFocused || repsInvalid ? borderWidth.focus : borderWidth.hairline,
            borderRadius: radius.input,
            color: colors.text.primary,
            fontSize: typography.scale.tableValue.fontSize,
            lineHeight: typography.scale.tableValue.lineHeight,
            minHeight: accessibility.minTouchTargetDp,
            paddingHorizontal: spacing.sm,
            paddingVertical: spacing.xs,
          },
        ]}
      />

      {/* Checkbox-only highlight: filled emerald circle when completed, zero full-row fill. */}
      <Pressable
        accessible
        accessibilityRole="checkbox"
        accessibilityLabel={`Mark ${exerciseName} set ${setNumber} ${setItem.completed ? 'incomplete' : 'completed'}`}
        accessibilityState={{ checked: setItem.completed }}
        hitSlop={{ top: 2, bottom: 2, left: 2, right: 2 }}
        onPress={() => onToggleCompleted(sessionExerciseId, setItem.id)}
        testID={`history-set-complete-${exerciseIndex}-${setIndex}`}
        style={({ pressed }) => [
          styles.checkButton,
          {
            minWidth: accessibility.minTouchTargetDp,
            minHeight: accessibility.minTouchTargetDp,
            opacity: pressed ? 0.72 : 1,
          },
        ]}
      >
        <View
          style={[
            styles.checkCircle,
            {
              borderRadius: radius.pill,
              backgroundColor: setItem.completed ? colors.accent.primary : 'transparent',
              borderColor: setItem.completed ? colors.accent.primary : colors.icon.muted,
              borderWidth: borderWidth.focus,
            },
          ]}
        >
          {setItem.completed ? <CheckIcon color={colors.accent.onPrimary} /> : null}
        </View>
      </Pressable>

      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={`Remove ${exerciseName} set ${setNumber}`}
        accessibilityState={{ disabled: !canRemove }}
        disabled={!canRemove}
        hitSlop={{ top: 2, bottom: 2, left: 2, right: 2 }}
        onPress={() => onRemoveSet(sessionExerciseId, setItem.id)}
        testID={`history-set-remove-${exerciseIndex}-${setIndex}`}
        style={({ pressed }) => [
          styles.removeSetButton,
          {
            minWidth: accessibility.minTouchTargetPt,
            minHeight: accessibility.minTouchTargetDp,
            opacity: !canRemove ? 0.25 : pressed ? 0.65 : 1,
          },
        ]}
      >
        <CloseIcon color={colors.icon.muted} />
      </Pressable>
    </View>
  );
});

interface SessionExerciseCardProps {
  readonly sessionExercise: SessionExercise;
  readonly exerciseIndex: number;
  readonly exercise: Exercise | undefined;
  readonly supersetLabel?: string;
  readonly unitSystem: UnitSystem;
  readonly weightDrafts: Readonly<Record<string, string>>;
  readonly repsDrafts: Readonly<Record<string, string>>;
  readonly invalidWeightIds: ReadonlySet<string>;
  readonly invalidRepsIds: ReadonlySet<string>;
  readonly onChangeWeight: (sessionExerciseId: string, setId: string, text: string) => void;
  readonly onChangeReps: (sessionExerciseId: string, setId: string, text: string) => void;
  readonly onToggleCompleted: (sessionExerciseId: string, setId: string) => void;
  readonly onRemoveSet: (sessionExerciseId: string, setId: string) => void;
  readonly onAddSet: (sessionExerciseId: string) => void;
  readonly onOpenExerciseDetail: (exerciseId: string) => void;
}

const SessionExerciseCard = memo(function SessionExerciseCard({
  sessionExercise,
  exerciseIndex,
  exercise,
  supersetLabel,
  unitSystem,
  weightDrafts,
  repsDrafts,
  invalidWeightIds,
  invalidRepsIds,
  onChangeWeight,
  onChangeReps,
  onToggleCompleted,
  onRemoveSet,
  onAddSet,
  onOpenExerciseDetail,
}: SessionExerciseCardProps) {
  const { theme, mode } = useTheme();
  const { colors, typography, spacing, borderWidth, radius, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  const exerciseName = exercise?.name ?? formatFallbackExerciseName(sessionExercise.exerciseId);
  const weightHeader = unitSystem === 'lb' ? 'LB' : 'KG';
  const quantityHeader = getQuantityColumnLabel(exercise?.equivalenceFactors.loggingUnit);
  const canRemoveSet = sessionExercise.sets.length > 1;

  return (
    <SurfaceCard style={{ gap: spacing.md }} testID={`history-exercise-card-${exerciseIndex}`}>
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
          testID={`history-superset-badge-${exerciseIndex}`}
        >
          <Text
            maxFontSizeMultiplier={maxFontScale}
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
        testID={`history-exercise-detail-${exerciseIndex}`}
      >
        <ExerciseMediaFrame
          autoPlay={false}
          exerciseName={exerciseName}
          frames={exercise?.mediaFrames ?? []}
          highlightPrimaryMuscle
          interactive={false}
          showFrameDots={false}
          size={64}
          testID={`history-exercise-media-${exerciseIndex}`}
          themeMode={mode}
        />
        <Text
          maxFontSizeMultiplier={maxFontScale}
          testID={`history-exercise-name-${exerciseIndex}`}
          style={{
            color: colors.text.primary,
            fontSize: typography.scale.cardTitle.fontSize,
            fontWeight: typography.scale.cardTitle.fontWeight,
            lineHeight: typography.scale.cardTitle.lineHeight,
            letterSpacing: typography.scale.cardTitle.letterSpacing,
            flex: 1,
          }}
        >
          {exerciseName}
        </Text>
        <ChevronRightIcon color={colors.icon.muted} />
      </Pressable>

      <View
        style={{
          height: borderWidth.hairline,
          backgroundColor: colors.border.hairline,
        }}
      />

      {/* Column headers: strictly SET | LB/KG | REPS/SEC/METERS | check. */}
      <View style={[styles.tableHeaderRow, { gap: spacing.sm }]}>
        <Text
          maxFontSizeMultiplier={maxFontScale}
          style={[
            styles.setNumberCol,
            styles.microHeaderText,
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
          SET
        </Text>
        <Text
          maxFontSizeMultiplier={maxFontScale}
          style={[
            styles.numericHeaderCol,
            styles.microHeaderText,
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
          {weightHeader}
        </Text>
        <Text
          maxFontSizeMultiplier={maxFontScale}
          style={[
            styles.numericHeaderCol,
            styles.microHeaderText,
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
          {quantityHeader}
        </Text>
        <View style={[styles.checkHeaderCol, { minWidth: accessibility.minTouchTargetDp }]}>
          <CheckIcon color={colors.text.muted} />
        </View>
        <View style={{ width: accessibility.minTouchTargetPt }} />
      </View>

      <View style={{ gap: spacing.sm }}>
        {sessionExercise.sets.map((setItem, setIndex) => (
          <EditableSetRow
            key={setItem.id}
            canRemove={canRemoveSet}
            exerciseIndex={exerciseIndex}
            exerciseName={exerciseName}
            onChangeReps={onChangeReps}
            onChangeWeight={onChangeWeight}
            onRemoveSet={onRemoveSet}
            onToggleCompleted={onToggleCompleted}
            quantityLabel={quantityHeader}
            repsDraft={repsDrafts[setItem.id]}
            repsInvalid={invalidRepsIds.has(setItem.id)}
            sessionExerciseId={sessionExercise.id}
            setIndex={setIndex}
            setItem={setItem}
            unitSystem={unitSystem}
            weightDraft={weightDrafts[setItem.id]}
            weightInvalid={invalidWeightIds.has(setItem.id)}
          />
        ))}
      </View>

      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={`Add set to ${exerciseName}`}
        onPress={() => onAddSet(sessionExercise.id)}
        testID={`history-add-set-${exerciseIndex}`}
        style={({ pressed }) => [
          styles.addSetButton,
          {
            backgroundColor: pressed ? colors.bg.surfaceElevated : 'transparent',
            borderColor: colors.border.hairline,
            borderWidth: borderWidth.hairline,
            borderRadius: radius.pill,
            minHeight: accessibility.minTouchTargetDp,
            gap: spacing.xs,
            paddingHorizontal: spacing.lg,
          },
        ]}
      >
        <PlusIcon color={colors.icon.default} />
        <Text
          maxFontSizeMultiplier={maxFontScale}
          style={{
            color: colors.text.secondary,
            fontSize: typography.scale.body.fontSize,
            fontWeight: typography.scale.body.fontWeight,
            lineHeight: typography.scale.body.lineHeight,
          }}
        >
          Add Set
        </Text>
      </Pressable>
    </SurfaceCard>
  );
});

export default function HistorySessionDetailScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const resolvedSessionId = Array.isArray(sessionId) ? sessionId[0] : sessionId;

  const router = useRouter();
  const data = useAppData();
  const { theme, mode } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  const unitSystem = usePreferencesStore((state) => state.preferences.unitSystem);
  const referenceBodyweightKg = usePreferencesStore(
    (state) => state.preferences.referenceBodyweightKg,
  );
  const bodyweightKg = referenceBodyweightKg ?? REF_BODYWEIGHT_KG;

  const completedSessions = useHistoryStore((state) => state.completedSessions);
  const historyHydrated = useHistoryStore((state) => state.hydrated);
  const sessionRepo = useHistoryStore((state) => state.sessionRepo);
  const exerciseRepo = useHistoryStore((state) => state.exerciseRepo);
  const hydrateHistory = useHistoryStore((state) => state.hydrate);
  const saveSessionAndRecompute = useHistoryStore((state) => state.saveSessionAndRecompute);
  const deleteSessionAndRecompute = useHistoryStore((state) => state.deleteSessionAndRecompute);

  const userRoutines = useRoutineStore((state) => state.userRoutines);
  const routinesHydrated = useRoutineStore((state) => state.hydrated);
  const routineRepo = useRoutineStore((state) => state.repo);
  const hydrateRoutines = useRoutineStore((state) => state.hydrate);

  const [fallbackSession, setFallbackSession] = useState<WorkoutSession | null>(null);
  const [fallbackChecked, setFallbackChecked] = useState(false);
  const [exercisesById, setExercisesById] = useState<Readonly<Record<string, Exercise>>>({});

  const [draftExercises, setDraftExercises] = useState<SessionExercise[] | null>(null);
  const [weightDrafts, setWeightDrafts] = useState<Record<string, string>>({});
  const [repsDrafts, setRepsDrafts] = useState<Record<string, string>>({});
  const [invalidWeightIds, setInvalidWeightIds] = useState<ReadonlySet<string>>(() => new Set());
  const [invalidRepsIds, setInvalidRepsIds] = useState<ReadonlySet<string>>(() => new Set());
  const [draftUnitSystem, setDraftUnitSystem] = useState<UnitSystem>(unitSystem);

  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [busyAction, setBusyAction] = useState<'save' | 'delete' | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [savedNoticeVisible, setSavedNoticeVisible] = useState(false);

  const deletedRef = useRef(false);
  const loadedSessionIdRef = useRef<string | null>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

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

  const storeSession = useMemo(
    () =>
      resolvedSessionId
        ? (completedSessions.find((item) => item.id === resolvedSessionId) ?? null)
        : null,
    [completedSessions, resolvedSessionId],
  );

  useEffect(() => {
    if (!resolvedSessionId || !historyHydrated || storeSession !== null || deletedRef.current) {
      return;
    }
    let active = true;
    void data.sessions
      .getById(resolvedSessionId)
      .then((found) => {
        if (!active || deletedRef.current) {
          return;
        }
        setFallbackSession(found);
        setFallbackChecked(true);
      })
      .catch(() => {
        if (active) {
          setFallbackChecked(true);
        }
      });
    return () => {
      active = false;
    };
  }, [data.sessions, historyHydrated, resolvedSessionId, storeSession]);

  const session = storeSession ?? fallbackSession;

  // Synchronize draft exercises when opening a new session.
  useEffect(() => {
    if (!session) {
      return;
    }
    if (loadedSessionIdRef.current !== session.id) {
      loadedSessionIdRef.current = session.id;
      setDraftExercises(cloneSessionExercises(session.exercises));
      setWeightDrafts({});
      setRepsDrafts({});
      setInvalidWeightIds(new Set());
      setInvalidRepsIds(new Set());
      setDraftUnitSystem(unitSystem);
      setStatusError(null);
    }
  }, [session, unitSystem]);

  // Clear unsubmitted text drafts when the user switches display units so inputs reformat cleanly.
  useEffect(() => {
    if (draftUnitSystem !== unitSystem) {
      setDraftUnitSystem(unitSystem);
      setWeightDrafts({});
      setInvalidWeightIds(new Set());
    }
  }, [draftUnitSystem, unitSystem]);

  // Load exercise metadata for names, SVG artwork, and loggingUnit headers.
  useEffect(() => {
    if (!session) {
      return;
    }
    const uniqueIds = Array.from(new Set(session.exercises.map((item) => item.exerciseId)));
    if (uniqueIds.length === 0) {
      return;
    }
    let active = true;
    void data.exercises
      .getManyByIds(uniqueIds)
      .then((loaded) => {
        if (!active) {
          return;
        }
        const map: Record<string, Exercise> = {};
        for (const ex of loaded) {
          map[ex.id] = ex;
        }
        setExercisesById(map);
      })
      .catch(() => {
        // Fallback labels remain usable if metadata lookup fails.
      });
    return () => {
      active = false;
    };
  }, [data.exercises, session]);

  const routineName = useMemo(() => {
    if (!session || session.sourceRoutineId === null) {
      return QUICK_SESSION_LABEL;
    }
    const match = userRoutines.find((item) => item.id === session.sourceRoutineId);
    return match ? match.name : DELETED_ROUTINE_LABEL;
  }, [session, userRoutines]);

  const isDirty = useMemo(() => {
    if (!session || !draftExercises) {
      return false;
    }
    if (invalidWeightIds.size > 0 || invalidRepsIds.size > 0) {
      return true;
    }
    return !areExercisesEqual(draftExercises, session.exercises);
  }, [draftExercises, invalidRepsIds.size, invalidWeightIds.size, session]);

  const hasValidationErrors = invalidWeightIds.size > 0 || invalidRepsIds.size > 0;

  const displayedVolumeKg = useMemo(() => {
    if (!session) {
      return 0;
    }
    if (!isDirty || !draftExercises) {
      return session.totalVolumeKg;
    }
    return computeSessionTotalVolumeKg(
      { ...session, exercises: draftExercises },
      exercisesById,
      bodyweightKg,
    );
  }, [bodyweightKg, draftExercises, exercisesById, isDirty, session]);

  const supersetLabels = useMemo(
    () => (draftExercises ? getSupersetGroupLabels(draftExercises) : {}),
    [draftExercises],
  );

  const handleChangeWeight = useCallback(
    (sessionExerciseId: string, setId: string, text: string) => {
      setSavedNoticeVisible(false);
      setStatusError(null);
      setWeightDrafts((prev) => ({ ...prev, [setId]: text }));

      const trimmed = text.trim();
      const parsed = WEIGHT_INPUT_RE.test(trimmed) ? Number(trimmed) : Number.NaN;
      const valid = Number.isFinite(parsed) && parsed >= 0 && parsed <= MAX_WEIGHT_DISPLAY;

      setInvalidWeightIds((prev) => {
        const next = new Set(prev);
        if (valid) {
          next.delete(setId);
        } else {
          next.add(setId);
        }
        return next;
      });

      if (!valid) {
        return;
      }

      const canonicalKg = unitSystem === 'lb' ? lbToKg(parsed) : parsed;
      const canonicalGrams = kgToGrams(canonicalKg);

      setDraftExercises((prev) => {
        if (!prev) {
          return prev;
        }
        return prev.map((ex) => {
          if (ex.id !== sessionExerciseId) {
            return ex;
          }
          return {
            ...ex,
            sets: ex.sets.map((s) =>
              s.id === setId ? { ...s, weightKg: canonicalKg, weightGrams: canonicalGrams } : s,
            ),
          };
        });
      });
    },
    [unitSystem],
  );

  const handleChangeReps = useCallback((sessionExerciseId: string, setId: string, text: string) => {
    setSavedNoticeVisible(false);
    setStatusError(null);
    setRepsDrafts((prev) => ({ ...prev, [setId]: text }));

    const trimmed = text.trim();
    const parsed = UINT_INPUT_RE.test(trimmed) ? Number.parseInt(trimmed, 10) : Number.NaN;
    const valid = Number.isInteger(parsed) && parsed >= 0 && parsed <= MAX_REPS_VALUE;

    setInvalidRepsIds((prev) => {
      const next = new Set(prev);
      if (valid) {
        next.delete(setId);
      } else {
        next.add(setId);
      }
      return next;
    });

    if (!valid) {
      return;
    }

    setDraftExercises((prev) => {
      if (!prev) {
        return prev;
      }
      return prev.map((ex) => {
        if (ex.id !== sessionExerciseId) {
          return ex;
        }
        return {
          ...ex,
          sets: ex.sets.map((s) => (s.id === setId ? { ...s, reps: parsed } : s)),
        };
      });
    });
  }, []);

  const handleToggleCompleted = useCallback(
    (sessionExerciseId: string, setId: string) => {
      if (!session) {
        return;
      }
      setSavedNoticeVisible(false);
      setStatusError(null);
      const fallbackTimestamp = session.completedAt ?? session.startedAt;

      setDraftExercises((prev) => {
        if (!prev) {
          return prev;
        }
        return prev.map((ex) => {
          if (ex.id !== sessionExerciseId) {
            return ex;
          }
          return {
            ...ex,
            sets: ex.sets.map((s) => {
              if (s.id !== setId) {
                return s;
              }
              const nextCompleted = !s.completed;
              return {
                ...s,
                completed: nextCompleted,
                completedAt: nextCompleted ? (s.completedAt ?? fallbackTimestamp) : null,
              };
            }),
          };
        });
      });
    },
    [session],
  );

  const handleRemoveSet = useCallback((sessionExerciseId: string, setId: string) => {
    setSavedNoticeVisible(false);
    setStatusError(null);

    setWeightDrafts((prev) => {
      if (!(setId in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[setId];
      return next;
    });
    setRepsDrafts((prev) => {
      if (!(setId in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[setId];
      return next;
    });
    setInvalidWeightIds((prev) => {
      if (!prev.has(setId)) {
        return prev;
      }
      const next = new Set(prev);
      next.delete(setId);
      return next;
    });
    setInvalidRepsIds((prev) => {
      if (!prev.has(setId)) {
        return prev;
      }
      const next = new Set(prev);
      next.delete(setId);
      return next;
    });

    setDraftExercises((prev) => {
      if (!prev) {
        return prev;
      }
      return prev.map((ex) => {
        if (ex.id !== sessionExerciseId || ex.sets.length <= 1) {
          return ex;
        }
        const remaining = ex.sets
          .filter((s) => s.id !== setId)
          .map((s, idx) => ({ ...s, setIndex: idx }));
        return { ...ex, sets: remaining };
      });
    });
  }, []);

  const handleAddSet = useCallback(
    (sessionExerciseId: string) => {
      if (!session) {
        return;
      }
      setSavedNoticeVisible(false);
      setStatusError(null);
      const completedAt = session.completedAt ?? session.startedAt;

      setDraftExercises((prev) => {
        if (!prev) {
          return prev;
        }
        return prev.map((ex) => {
          if (ex.id !== sessionExerciseId) {
            return ex;
          }
          const lastSet = ex.sets[ex.sets.length - 1];
          const weightKg = lastSet?.weightKg ?? 0;
          const nextSet: LoggedSet = {
            id: generateSetId(),
            sessionExerciseId: ex.id,
            setIndex: ex.sets.length,
            weightKg,
            weightGrams: lastSet?.weightGrams ?? kgToGrams(weightKg),
            reps: lastSet?.reps ?? 0,
            completed: true,
            completedAt,
            notes: '',
          };
          return { ...ex, sets: [...ex.sets, nextSet] };
        });
      });
    },
    [session],
  );

  const handleSaveChanges = useCallback(async () => {
    if (!session || !draftExercises || hasValidationErrors || busyAction !== null) {
      return;
    }

    setBusyAction('save');
    setStatusError(null);
    setSavedNoticeVisible(false);

    try {
      const updatedSession: WorkoutSession = {
        ...session,
        exercises: draftExercises.map((ex, exIdx) => ({
          ...ex,
          orderIndex: exIdx,
          sets: ex.sets.map((s, sIdx) => ({ ...s, setIndex: sIdx })),
        })),
      };

      await saveSessionAndRecompute(updatedSession, bodyweightKg);

      const refreshed = useHistoryStore
        .getState()
        .completedSessions.find((item) => item.id === session.id);
      if (refreshed) {
        setDraftExercises(cloneSessionExercises(refreshed.exercises));
        setFallbackSession(refreshed);
      } else {
        setDraftExercises(cloneSessionExercises(updatedSession.exercises));
        setFallbackSession(updatedSession);
      }
      setWeightDrafts({});
      setRepsDrafts({});
      setInvalidWeightIds(new Set());
      setInvalidRepsIds(new Set());
      setSavedNoticeVisible(true);

      if (savedTimerRef.current !== null) {
        clearTimeout(savedTimerRef.current);
      }
      savedTimerRef.current = setTimeout(() => {
        setSavedNoticeVisible(false);
      }, SAVE_FEEDBACK_MS);
    } catch {
      setStatusError('Could not save session changes. Please try again.');
    } finally {
      setBusyAction(null);
    }
  }, [
    bodyweightKg,
    busyAction,
    draftExercises,
    hasValidationErrors,
    saveSessionAndRecompute,
    session,
  ]);

  const handleConfirmDelete = useCallback(async () => {
    if (!session || busyAction !== null) {
      return;
    }

    setBusyAction('delete');
    setStatusError(null);
    deletedRef.current = true;

    try {
      await deleteSessionAndRecompute(session.id, bodyweightKg);
      setDeleteModalVisible(false);
      router.back();
    } catch {
      deletedRef.current = false;
      setDeleteModalVisible(false);
      setStatusError('Could not delete session. Please try again.');
    } finally {
      setBusyAction(null);
    }
  }, [bodyweightKg, busyAction, deleteSessionAndRecompute, router, session]);

  const handleOpenExerciseDetail = useCallback(
    (exerciseId: string) => {
      router.push({ pathname: '/exercises/[id]', params: { id: exerciseId } });
    },
    [router],
  );

  const isLoading =
    (!historyHydrated && !session) ||
    (storeSession === null && !fallbackChecked && !!resolvedSessionId);

  if (isLoading) {
    return (
      <SafeAreaView
        edges={['top', 'left', 'right', 'bottom']}
        style={[styles.safeArea, { backgroundColor: colors.bg.canvas }]}
        testID="history-detail-screen"
      >
        <View
          style={[styles.centeredState, { padding: spacing.layout.screenGutter, gap: spacing.md }]}
        >
          <ActivityIndicator color={colors.text.muted} />
          <Text
            maxFontSizeMultiplier={maxFontScale}
            style={{
              color: colors.text.muted,
              fontSize: typography.scale.body.fontSize,
              lineHeight: typography.scale.body.lineHeight,
            }}
          >
            Loading session…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!session || !draftExercises) {
    return (
      <SafeAreaView
        edges={['top', 'left', 'right', 'bottom']}
        style={[styles.safeArea, { backgroundColor: colors.bg.canvas }]}
        testID="history-detail-screen"
      >
        <View
          style={{
            paddingHorizontal: spacing.layout.screenGutter,
            paddingTop: spacing.sm,
            gap: spacing.layout.sectionGap,
          }}
        >
          <ScreenHeader
            title="Session Details"
            testID="history-detail-header"
            left={
              <Pressable
                accessible
                accessibilityRole="button"
                accessibilityLabel="Back to History"
                onPress={() => router.back()}
                testID="history-detail-back-button"
                style={({ pressed }) => [
                  styles.headerIconButton,
                  {
                    minWidth: accessibility.minTouchTargetDp,
                    minHeight: accessibility.minTouchTargetDp,
                    borderRadius: radius.pill,
                    opacity: pressed ? 0.65 : 1,
                  },
                ]}
              >
                <BackChevronIcon color={colors.icon.default} />
              </Pressable>
            }
          />
          <SurfaceCard style={{ gap: spacing.md }} testID="history-detail-not-found">
            <Text
              maxFontSizeMultiplier={maxFontScale}
              style={{
                color: colors.text.primary,
                fontSize: typography.scale.cardTitle.fontSize,
                fontWeight: typography.scale.cardTitle.fontWeight,
                lineHeight: typography.scale.cardTitle.lineHeight,
              }}
            >
              Session not found
            </Text>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.body.fontSize,
                lineHeight: typography.scale.body.lineHeight,
              }}
            >
              This workout session may have been deleted.
            </Text>
            <PrimaryButton
              label="Back to History"
              onPress={() => router.back()}
              fullWidth
              testID="history-detail-return-button"
            />
          </SurfaceCard>
        </View>
      </SafeAreaView>
    );
  }

  const durationText = formatClockDuration(session.startedAt, session.completedAt);
  const volumeText = formatVolumeAmount(displayedVolumeKg, unitSystem);
  const hasScore =
    typeof session.dynamicismScore === 'number' && Number.isFinite(session.dynamicismScore);
  const scoreText = hasScore ? String(Math.round(session.dynamicismScore as number)) : '—';
  const scoreColor = hasScore
    ? getDynamicismColor(session.dynamicismScore as number, mode)
    : colors.text.muted;
  const fullDateLabel = formatFullDate(session.completedAt ?? session.startedAt);
  const headerSubtitle = session.shuffleMetadata ? `${fullDateLabel} · Shuffled` : fullDateLabel;
  const canSave = isDirty && !hasValidationErrors && busyAction === null;

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safeArea, { backgroundColor: colors.bg.canvas }]}
      testID="history-detail-screen"
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: spacing.layout.screenGutter,
            paddingTop: spacing.sm,
            paddingBottom: spacing['2xl'],
            gap: spacing.layout.sectionGap,
          }}
        >
          <ScreenHeader
            title={routineName}
            subtitle={headerSubtitle}
            testID="history-detail-header"
            left={
              <Pressable
                accessible
                accessibilityRole="button"
                accessibilityLabel="Back to History"
                onPress={() => router.back()}
                testID="history-detail-back-button"
                style={({ pressed }) => [
                  styles.headerIconButton,
                  {
                    minWidth: accessibility.minTouchTargetDp,
                    minHeight: accessibility.minTouchTargetDp,
                    borderRadius: radius.pill,
                    opacity: pressed ? 0.65 : 1,
                  },
                ]}
              >
                <BackChevronIcon color={colors.icon.default} />
              </Pressable>
            }
            right={
              <Pressable
                accessible
                accessibilityRole="button"
                accessibilityLabel="Delete session"
                disabled={busyAction !== null}
                onPress={() => setDeleteModalVisible(true)}
                testID="history-detail-delete-button"
                style={({ pressed }) => [
                  styles.headerIconButton,
                  {
                    minWidth: accessibility.minTouchTargetDp,
                    minHeight: accessibility.minTouchTargetDp,
                    borderRadius: radius.pill,
                    opacity: busyAction !== null ? 0.4 : pressed ? 0.65 : 1,
                  },
                ]}
              >
                <TrashIcon color={colors.icon.default} />
              </Pressable>
            }
          />

          {/* 3-column Summary Tray: DURATION | VOLUME | DYNAMICISM */}
          <SurfaceCard style={styles.summaryRow} testID="history-detail-summary-tray">
            <View
              accessible
              accessibilityLabel={`Duration: ${durationText}`}
              style={[styles.summaryCell, { paddingRight: spacing.sm, gap: spacing.xs }]}
              testID="history-detail-duration"
            >
              <Text
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  color: colors.text.primary,
                  fontSize: typography.scale.screenTitle.fontSize,
                  fontWeight: typography.scale.screenTitle.fontWeight,
                  lineHeight: typography.scale.screenTitle.lineHeight,
                  fontVariant: ['tabular-nums'],
                  textAlign: 'center',
                }}
              >
                {durationText}
              </Text>
              <Text
                maxFontSizeMultiplier={maxFontScale}
                style={[
                  styles.microHeaderText,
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
                styles.verticalDivider,
                { backgroundColor: colors.border.hairline, width: borderWidth.hairline },
              ]}
            />

            <View
              accessible
              accessibilityLabel={`Volume: ${volumeText} ${unitSystem}`}
              style={[styles.summaryCell, { paddingHorizontal: spacing.sm, gap: spacing.xs }]}
              testID="history-detail-volume"
            >
              <Text
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  color: colors.text.primary,
                  fontSize: typography.scale.screenTitle.fontSize,
                  fontWeight: typography.scale.screenTitle.fontWeight,
                  lineHeight: typography.scale.screenTitle.lineHeight,
                  fontVariant: ['tabular-nums'],
                  textAlign: 'center',
                }}
              >
                {volumeText}
              </Text>
              <Text
                maxFontSizeMultiplier={maxFontScale}
                style={[
                  styles.microHeaderText,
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
                {`VOLUME (${unitSystem.toUpperCase()})`}
              </Text>
            </View>

            <View
              style={[
                styles.verticalDivider,
                { backgroundColor: colors.border.hairline, width: borderWidth.hairline },
              ]}
            />

            <View
              accessible
              accessibilityLabel={
                hasScore ? `Dynamicism score: ${scoreText}` : 'Dynamicism score unavailable'
              }
              style={[styles.summaryCell, { paddingLeft: spacing.sm, gap: spacing.xs }]}
              testID="history-detail-dynamicism"
            >
              <Text
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  color: scoreColor,
                  fontSize: typography.scale.screenTitle.fontSize,
                  fontWeight: typography.scale.screenTitle.fontWeight,
                  lineHeight: typography.scale.screenTitle.lineHeight,
                  fontVariant: ['tabular-nums'],
                  textAlign: 'center',
                }}
              >
                {scoreText}
              </Text>
              <Text
                maxFontSizeMultiplier={maxFontScale}
                style={[
                  styles.microHeaderText,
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

          {isDirty ? (
            <Text
              maxFontSizeMultiplier={maxFontScale}
              style={{
                color: colors.text.muted,
                fontSize: typography.scale.body.fontSize,
                lineHeight: typography.scale.body.lineHeight,
                textAlign: 'center',
              }}
              testID="history-detail-dirty-note"
            >
              Save changes to recompute Dynamicism and Dashboard stats.
            </Text>
          ) : null}

          {savedNoticeVisible ? (
            <SurfaceCard
              style={{
                borderColor: colors.border.strong,
                paddingVertical: spacing.md,
              }}
              testID="history-detail-saved-banner"
            >
              <Text
                accessibilityRole="alert"
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  color: colors.text.primary,
                  fontSize: typography.scale.body.fontSize,
                  lineHeight: typography.scale.body.lineHeight,
                  textAlign: 'center',
                }}
              >
                Changes saved. Dynamicism and history stats updated.
              </Text>
            </SurfaceCard>
          ) : null}

          {hasValidationErrors ? (
            <SurfaceCard
              style={{
                borderColor: colors.border.strong,
                gap: spacing.xs,
                paddingVertical: spacing.md,
              }}
              testID="history-detail-validation-banner"
            >
              <Text
                accessibilityRole="alert"
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  color: colors.text.muted,
                  fontSize: typography.scale.microLabel.fontSize,
                  fontWeight: typography.scale.microLabel.fontWeight,
                  letterSpacing: typography.scale.microLabel.letterSpacing,
                  textTransform: typography.scale.microLabel.textTransform,
                }}
              >
                CHECK SET VALUES
              </Text>
              <Text
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  color: colors.text.primary,
                  fontSize: typography.scale.body.fontSize,
                  lineHeight: typography.scale.body.lineHeight,
                }}
              >
                Enter non-negative weights (up to {MAX_WEIGHT_DISPLAY} {unitSystem}) and whole
                numbers (up to {MAX_REPS_VALUE}).
              </Text>
            </SurfaceCard>
          ) : null}

          {statusError ? (
            <SurfaceCard
              style={{
                borderColor: colors.border.strong,
                paddingVertical: spacing.md,
              }}
              testID="history-detail-error-banner"
            >
              <Text
                accessibilityRole="alert"
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  color: colors.text.primary,
                  fontSize: typography.scale.body.fontSize,
                  lineHeight: typography.scale.body.lineHeight,
                }}
              >
                {statusError}
              </Text>
            </SurfaceCard>
          ) : null}

          <View testID="history-detail-exercises">
            {draftExercises.map((sessionExercise, idx) => {
              const prevExercise = idx > 0 ? draftExercises[idx - 1] : undefined;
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
                  {idx > 0 ? (
                    isConnectedToPrev ? (
                      <View style={styles.supersetConnectorWrap} accessible={false}>
                        <View
                          style={[
                            styles.supersetConnectorBar,
                            { backgroundColor: colors.border.strong, height: 12 },
                          ]}
                        />
                      </View>
                    ) : (
                      <View style={{ height: spacing.layout.sectionGap }} />
                    )
                  ) : null}
                  <SessionExerciseCard
                    exercise={exercisesById[sessionExercise.exerciseId]}
                    exerciseIndex={idx}
                    invalidRepsIds={invalidRepsIds}
                    invalidWeightIds={invalidWeightIds}
                    onAddSet={handleAddSet}
                    onChangeReps={handleChangeReps}
                    onChangeWeight={handleChangeWeight}
                    onOpenExerciseDetail={handleOpenExerciseDetail}
                    onRemoveSet={handleRemoveSet}
                    onToggleCompleted={handleToggleCompleted}
                    repsDrafts={repsDrafts}
                    sessionExercise={sessionExercise}
                    supersetLabel={supersetLabel}
                    unitSystem={unitSystem}
                    weightDrafts={weightDrafts}
                  />
                </React.Fragment>
              );
            })}
          </View>
        </ScrollView>

        <SafeAreaView
          edges={['bottom']}
          style={[
            styles.bottomDock,
            {
              backgroundColor: colors.bg.surfaceElevated,
              borderTopColor: colors.border.hairline,
              borderTopWidth: borderWidth.hairline,
              paddingHorizontal: spacing.layout.screenGutter,
              paddingTop: spacing.md,
              paddingBottom: spacing.sm,
            },
          ]}
        >
          <PrimaryButton
            label={busyAction === 'save' ? 'Saving…' : 'Save Changes'}
            onPress={() => {
              void handleSaveChanges();
            }}
            disabled={!canSave}
            fullWidth
            testID="history-detail-save-button"
          />
        </SafeAreaView>
      </KeyboardAvoidingView>

      {/* Delete Session Confirmation Modal */}
      <Modal
        animationType="fade"
        onRequestClose={() => {
          if (busyAction === null) {
            setDeleteModalVisible(false);
          }
        }}
        transparent
        visible={deleteModalVisible}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            accessible={false}
            onPress={() => {
              if (busyAction === null) {
                setDeleteModalVisible(false);
              }
            }}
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
            testID="history-detail-delete-modal"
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
              Delete Session?
            </Text>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.body.fontSize,
                lineHeight: typography.scale.body.lineHeight,
              }}
            >
              Delete this {routineName} workout from {fullDateLabel}? Downstream Dynamicism scores
              and Dashboard stats will recompute automatically.
            </Text>
            <View style={[styles.confirmRow, { gap: spacing.md }]}>
              <View style={styles.flex}>
                <SecondaryButton
                  disabled={busyAction !== null}
                  fullWidth
                  label="Cancel"
                  onPress={() => setDeleteModalVisible(false)}
                  testID="history-detail-delete-cancel"
                />
              </View>
              <View style={styles.flex}>
                <SecondaryButton
                  disabled={busyAction !== null}
                  fullWidth
                  label={busyAction === 'delete' ? 'Deleting…' : 'Delete Session'}
                  onPress={() => {
                    void handleConfirmDelete();
                  }}
                  testID="history-detail-delete-confirm"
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
  flex: {
    flex: 1,
  },
  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  summaryCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verticalDivider: {
    alignSelf: 'stretch',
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
  tableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  setNumberCol: {
    width: 32,
    textAlign: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  numericHeaderCol: {
    flex: 1,
    minWidth: 0,
  },
  checkHeaderCol: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  microHeaderText: {
    textAlign: 'center',
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  numericInput: {
    flex: 1,
    minWidth: 0,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  checkButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircle: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeSetButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  addSetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomDock: {
    width: '100%',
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
});
