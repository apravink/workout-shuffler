// Pure-TS JSON backup schema, deterministic serializer, and dry-run validator.
// Zero React, Expo, Node I/O, or non-deterministic globals (NFR-PLAT-002, NFR-SAFE-002).

import type { RetainedRoutineMetrics, Routine, UserPreferences, WorkoutSession } from './types';

export const BACKUP_SCHEMA_VERSION = '1.0.0' as const;

export interface BackupPreferencesDto extends UserPreferences {
  readonly onboardingCompleted?: boolean;
  readonly themeMode?: 'dark' | 'light';
}

export interface BackupPayload {
  readonly schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  readonly exportedAt: string;
  readonly preferences: BackupPreferencesDto;
  readonly routines: readonly Routine[];
  readonly sessions: readonly WorkoutSession[];
  readonly retainedMetrics: readonly RetainedRoutineMetrics[];
}

export interface BackupDryRunSummary {
  readonly valid: boolean;
  readonly schemaVersion: string | null;
  readonly routineCount: number;
  readonly sessionCount: number;
  readonly retainedMetricCount: number;
  readonly missingExerciseIds: readonly string[];
  readonly errors: readonly string[];
}

export type ParseBackupResult =
  | {
      readonly ok: true;
      readonly payload: BackupPayload;
      readonly summary: BackupDryRunSummary;
    }
  | {
      readonly ok: false;
      readonly summary: BackupDryRunSummary;
    };

const REMOVED_CONCEPT_KEYS: ReadonlySet<string> = new Set([
  'equipmentProfiles',
  'jointStressTags',
  'setType',
  'tempo',
]);

const UNIT_SYSTEMS: ReadonlySet<string> = new Set(['kg', 'lb']);
const SHUFFLE_INTENSITIES: ReadonlySet<string> = new Set([
  'conservative',
  'balanced',
  'adventurous',
]);
const THEME_MODES: ReadonlySet<string> = new Set(['dark', 'light']);
const EXPERIENCE_LEVELS: ReadonlySet<string> = new Set(['beginner', 'intermediate', 'advanced']);
const SPECIALIZATIONS: ReadonlySet<string> = new Set([
  'strength',
  'hypertrophy',
  'endurance',
  'sport_specific',
]);
const SET_SIDES: ReadonlySet<string> = new Set(['both', 'left', 'right']);
const SESSION_STATUSES: ReadonlySet<string> = new Set(['in_progress', 'completed', 'abandoned']);
const ENGINE_SOURCES: ReadonlySet<string> = new Set([
  'deterministic',
  'model_assisted',
  'deterministic_fallback',
]);
const APPLIED_SCOPES: ReadonlySet<string> = new Set(['one_time', 'update_template', 'save_as_new']);
const SLOT_CHANGE_TYPES: ReadonlySet<string> = new Set([
  'kept',
  'locked',
  'swapped',
  'reordered',
  'superset_swap',
]);
const FRESHNESS_BANDS: ReadonlySet<string> = new Set(['high', 'normal', 'low']);
const LOW_BAND_REASONS: ReadonlySet<string> = new Set(['stagnation', 'low_effort', 'regression']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegativeFinite(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return isFiniteNumber(value) && Number.isInteger(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return isFiniteNumber(value) && Number.isInteger(value) && value >= 1;
}

function isIsoTimestamp(value: unknown): value is string {
  return isNonEmptyString(value) && Number.isFinite(Date.parse(value));
}

function isOneOf(value: unknown, allowed: ReadonlySet<string>): value is string {
  return typeof value === 'string' && allowed.has(value);
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeValue(item));
  }
  if (isRecord(value)) {
    const sorted: Record<string, unknown> = {};
    const keys = Object.keys(value).sort();
    for (const key of keys) {
      const entry = value[key];
      if (entry !== undefined) {
        Object.defineProperty(sorted, key, {
          value: canonicalizeValue(entry),
          enumerable: true,
          configurable: true,
          writable: true,
        });
      }
    }
    return sorted;
  }
  return value;
}

/**
 * Serializes a `BackupPayload` into deterministic, canonically key-sorted,
 * 2-space indented JSON ending with a single trailing newline.
 */
export function serializeBackup(payload: BackupPayload): string {
  return `${JSON.stringify(canonicalizeValue(payload), null, 2)}\n`;
}

function scanRemovedConceptKeys(value: unknown, path: string, errors: string[]): void {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      scanRemovedConceptKeys(value[i], `${path}[${i}]`, errors);
    }
    return;
  }
  if (!isRecord(value)) {
    return;
  }
  for (const key of Object.keys(value)) {
    const childPath = `${path}.${key}`;
    if (REMOVED_CONCEPT_KEYS.has(key)) {
      errors.push(`Removed concept key "${key}" is forbidden at ${childPath}.`);
    }
    scanRemovedConceptKeys(value[key], childPath, errors);
  }
}

function checkExerciseRef(
  exerciseId: string,
  validExerciseIds: ReadonlySet<string> | undefined,
  missingIds: Set<string>,
): void {
  if (validExerciseIds !== undefined && !validExerciseIds.has(exerciseId)) {
    missingIds.add(exerciseId);
  }
}

function validatePreferences(value: unknown, errors: string[]): void {
  const path = '$.preferences';
  if (!isRecord(value)) {
    errors.push(`${path} must be an object.`);
    return;
  }
  if (!isOneOf(value.unitSystem, UNIT_SYSTEMS)) {
    errors.push(`${path}.unitSystem must be "kg" or "lb".`);
  }
  if (!isNonNegativeInteger(value.defaultRestSeconds)) {
    errors.push(`${path}.defaultRestSeconds must be a non-negative integer.`);
  }
  if (!isOneOf(value.defaultShuffleIntensity, SHUFFLE_INTENSITIES)) {
    errors.push(
      `${path}.defaultShuffleIntensity must be "conservative", "balanced", or "adventurous".`,
    );
  }
  if (
    value.referenceBodyweightKg !== undefined &&
    (!isFiniteNumber(value.referenceBodyweightKg) || value.referenceBodyweightKg <= 0)
  ) {
    errors.push(`${path}.referenceBodyweightKg must be a positive finite number.`);
  }
  if (value.onboardingCompleted !== undefined && typeof value.onboardingCompleted !== 'boolean') {
    errors.push(`${path}.onboardingCompleted must be a boolean.`);
  }
  if (value.themeMode !== undefined && !isOneOf(value.themeMode, THEME_MODES)) {
    errors.push(`${path}.themeMode must be "dark" or "light".`);
  }
}

function validateTemplateMetadata(value: unknown, path: string, errors: string[]): void {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object.`);
    return;
  }
  if (!isOneOf(value.experienceLevel, EXPERIENCE_LEVELS)) {
    errors.push(`${path}.experienceLevel must be a valid experience level.`);
  }
  if (!isOneOf(value.specialization, SPECIALIZATIONS)) {
    errors.push(`${path}.specialization must be a valid specialization.`);
  }
  if (value.sportTag !== undefined && typeof value.sportTag !== 'string') {
    errors.push(`${path}.sportTag must be a string.`);
  }
  if (value.programGroupId !== undefined && typeof value.programGroupId !== 'string') {
    errors.push(`${path}.programGroupId must be a string.`);
  }
}

function validateRoutineItem(
  value: unknown,
  path: string,
  seenSlotIds: Set<string>,
  validExerciseIds: ReadonlySet<string> | undefined,
  missingIds: Set<string>,
  errors: string[],
): void {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object.`);
    return;
  }
  if (!isNonEmptyString(value.slotId)) {
    errors.push(`${path}.slotId must be a non-empty string.`);
  } else if (seenSlotIds.has(value.slotId)) {
    errors.push(`Duplicate slotId "${value.slotId}" at ${path}.slotId.`);
  } else {
    seenSlotIds.add(value.slotId);
  }

  if (!isNonEmptyString(value.exerciseId)) {
    errors.push(`${path}.exerciseId must be a non-empty string.`);
  } else {
    checkExerciseRef(value.exerciseId, validExerciseIds, missingIds);
  }

  if (!isNonNegativeInteger(value.orderIndex)) {
    errors.push(`${path}.orderIndex must be a non-negative integer.`);
  }
  if (!isPositiveInteger(value.targetSets)) {
    errors.push(`${path}.targetSets must be a positive integer.`);
  }

  const { repRangeMin, repRangeMax } = value;
  const minValid = isPositiveInteger(repRangeMin);
  const maxValid = isPositiveInteger(repRangeMax);
  if (!minValid) {
    errors.push(`${path}.repRangeMin must be a positive integer.`);
  }
  if (!maxValid) {
    errors.push(`${path}.repRangeMax must be a positive integer.`);
  }
  if (
    isPositiveInteger(repRangeMin) &&
    isPositiveInteger(repRangeMax) &&
    repRangeMax < repRangeMin
  ) {
    errors.push(`${path}.repRangeMax must be greater than or equal to repRangeMin.`);
  }

  if (!isNonNegativeInteger(value.restSeconds)) {
    errors.push(`${path}.restSeconds must be a non-negative integer.`);
  }
  if (
    value.targetRpe !== undefined &&
    (!isFiniteNumber(value.targetRpe) || value.targetRpe < 1 || value.targetRpe > 10)
  ) {
    errors.push(`${path}.targetRpe must be a finite number between 1 and 10.`);
  }
  if (
    value.targetRir !== undefined &&
    (!isNonNegativeInteger(value.targetRir) || value.targetRir > 5)
  ) {
    errors.push(`${path}.targetRir must be an integer between 0 and 5.`);
  }
  if (value.supersetGroupId !== undefined && typeof value.supersetGroupId !== 'string') {
    errors.push(`${path}.supersetGroupId must be a string.`);
  }
  if (typeof value.isLockedByDefault !== 'boolean') {
    errors.push(`${path}.isLockedByDefault must be a boolean.`);
  }
  if (typeof value.notes !== 'string') {
    errors.push(`${path}.notes must be a string.`);
  }
}

function validateRoutines(
  value: unknown,
  validExerciseIds: ReadonlySet<string> | undefined,
  missingIds: Set<string>,
  errors: string[],
): number {
  if (!Array.isArray(value)) {
    errors.push('$.routines must be an array.');
    return 0;
  }

  const seenRoutineIds = new Set<string>();
  const seenSlotIds = new Set<string>();

  for (let i = 0; i < value.length; i += 1) {
    const routine = value[i];
    const path = `$.routines[${i}]`;
    if (!isRecord(routine)) {
      errors.push(`${path} must be an object.`);
      continue;
    }

    if (!isNonEmptyString(routine.id)) {
      errors.push(`${path}.id must be a non-empty string.`);
    } else if (seenRoutineIds.has(routine.id)) {
      errors.push(`Duplicate routine id "${routine.id}" at ${path}.id.`);
    } else {
      seenRoutineIds.add(routine.id);
    }

    if (!isNonEmptyString(routine.name)) {
      errors.push(`${path}.name must be a non-empty string.`);
    }
    if (typeof routine.description !== 'string') {
      errors.push(`${path}.description must be a string.`);
    }
    if (!isIsoTimestamp(routine.createdAt)) {
      errors.push(`${path}.createdAt must be a valid ISO-8601 timestamp.`);
    }
    if (!isIsoTimestamp(routine.updatedAt)) {
      errors.push(`${path}.updatedAt must be a valid ISO-8601 timestamp.`);
    }
    if (routine.templateMetadata !== undefined) {
      validateTemplateMetadata(routine.templateMetadata, `${path}.templateMetadata`, errors);
    }

    if (!Array.isArray(routine.items)) {
      errors.push(`${path}.items must be an array.`);
    } else {
      for (let j = 0; j < routine.items.length; j += 1) {
        validateRoutineItem(
          routine.items[j],
          `${path}.items[${j}]`,
          seenSlotIds,
          validExerciseIds,
          missingIds,
          errors,
        );
      }
    }
  }

  return value.length;
}

function validateDynamicismBreakdown(value: unknown, path: string, errors: string[]): void {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object.`);
    return;
  }
  if (!isFiniteNumber(value.effortScore)) {
    errors.push(`${path}.effortScore must be a finite number.`);
  }
  if (!isFiniteNumber(value.effortRatio)) {
    errors.push(`${path}.effortRatio must be a finite number.`);
  }
  if (!isNonNegativeFinite(value.effortEquivalentVolumeKg)) {
    errors.push(`${path}.effortEquivalentVolumeKg must be a non-negative finite number.`);
  }
  if (!isNonNegativeFinite(value.baselineEquivalentVolumeKg)) {
    errors.push(`${path}.baselineEquivalentVolumeKg must be a non-negative finite number.`);
  }
  if (typeof value.isColdStartBaseline !== 'boolean') {
    errors.push(`${path}.isColdStartBaseline must be a boolean.`);
  }
  if (value.coldStartTier !== 1 && value.coldStartTier !== 2 && value.coldStartTier !== 3) {
    errors.push(`${path}.coldStartTier must be 1, 2, or 3.`);
  }
  for (const optionalNumericKey of [
    'tauWeeks',
    'freshnessBonus',
    'stagnationPenalty',
    'regressionPenalty',
    'swapPriorityWeight',
  ] as const) {
    const field = value[optionalNumericKey];
    if (field !== undefined && !isFiniteNumber(field)) {
      errors.push(`${path}.${optionalNumericKey} must be a finite number.`);
    }
  }
  if (value.freshnessBand !== undefined && !isOneOf(value.freshnessBand, FRESHNESS_BANDS)) {
    errors.push(`${path}.freshnessBand must be "high", "normal", or "low".`);
  }
  if (
    value.lowBandReason !== undefined &&
    value.lowBandReason !== null &&
    !isOneOf(value.lowBandReason, LOW_BAND_REASONS)
  ) {
    errors.push(`${path}.lowBandReason must be null or a valid low-band reason.`);
  }
}

function validateShuffleMetadata(
  value: unknown,
  path: string,
  validExerciseIds: ReadonlySet<string> | undefined,
  missingIds: Set<string>,
  errors: string[],
): void {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object or null.`);
    return;
  }
  if (!isOneOf(value.intensity, SHUFFLE_INTENSITIES)) {
    errors.push(`${path}.intensity must be "conservative", "balanced", or "adventurous".`);
  }
  if (typeof value.seed !== 'string') {
    errors.push(`${path}.seed must be a string.`);
  }
  if (!isOneOf(value.engineSource, ENGINE_SOURCES)) {
    errors.push(`${path}.engineSource must be a valid engine source.`);
  }
  if (!isOneOf(value.appliedScope, APPLIED_SCOPES)) {
    errors.push(`${path}.appliedScope must be a valid applied scope.`);
  }
  if (!Array.isArray(value.changes)) {
    errors.push(`${path}.changes must be an array.`);
    return;
  }
  for (let i = 0; i < value.changes.length; i += 1) {
    const change = value.changes[i];
    const changePath = `${path}.changes[${i}]`;
    if (!isRecord(change)) {
      errors.push(`${changePath} must be an object.`);
      continue;
    }
    if (!isNonEmptyString(change.slotId)) {
      errors.push(`${changePath}.slotId must be a non-empty string.`);
    }
    if (!isNonEmptyString(change.originalExerciseId)) {
      errors.push(`${changePath}.originalExerciseId must be a non-empty string.`);
    } else {
      checkExerciseRef(change.originalExerciseId, validExerciseIds, missingIds);
    }
    if (!isNonEmptyString(change.proposedExerciseId)) {
      errors.push(`${changePath}.proposedExerciseId must be a non-empty string.`);
    } else {
      checkExerciseRef(change.proposedExerciseId, validExerciseIds, missingIds);
    }
    if (!isOneOf(change.changeType, SLOT_CHANGE_TYPES)) {
      errors.push(`${changePath}.changeType must be a valid slot change type.`);
    }
  }
}

function validateLoggedSet(
  value: unknown,
  path: string,
  parentSessionExerciseId: string | null,
  seenSetIds: Set<string>,
  errors: string[],
): void {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object.`);
    return;
  }
  if (!isNonEmptyString(value.id)) {
    errors.push(`${path}.id must be a non-empty string.`);
  } else if (seenSetIds.has(value.id)) {
    errors.push(`Duplicate set id "${value.id}" at ${path}.id.`);
  } else {
    seenSetIds.add(value.id);
  }
  if (!isNonEmptyString(value.sessionExerciseId)) {
    errors.push(`${path}.sessionExerciseId must be a non-empty string.`);
  } else if (
    parentSessionExerciseId !== null &&
    value.sessionExerciseId !== parentSessionExerciseId
  ) {
    errors.push(
      `${path}.sessionExerciseId "${value.sessionExerciseId}" does not match parent "${parentSessionExerciseId}".`,
    );
  }
  if (!isNonNegativeInteger(value.setIndex)) {
    errors.push(`${path}.setIndex must be a non-negative integer.`);
  }
  if (!isNonNegativeFinite(value.weightKg)) {
    errors.push(`${path}.weightKg must be a non-negative finite number.`);
  }
  if (value.weightGrams !== undefined && !isNonNegativeInteger(value.weightGrams)) {
    errors.push(`${path}.weightGrams must be a non-negative integer.`);
  }
  if (!isNonNegativeFinite(value.reps)) {
    errors.push(`${path}.reps must be a non-negative finite number.`);
  }
  if (value.rpe !== undefined && (!isFiniteNumber(value.rpe) || value.rpe < 1 || value.rpe > 10)) {
    errors.push(`${path}.rpe must be a finite number between 1 and 10.`);
  }
  if (value.rir !== undefined && (!isNonNegativeInteger(value.rir) || value.rir > 5)) {
    errors.push(`${path}.rir must be an integer between 0 and 5.`);
  }
  if (value.side !== undefined && !isOneOf(value.side, SET_SIDES)) {
    errors.push(`${path}.side must be "both", "left", or "right".`);
  }
  if (typeof value.completed !== 'boolean') {
    errors.push(`${path}.completed must be a boolean.`);
  }
  if (value.completedAt !== null && !isIsoTimestamp(value.completedAt)) {
    errors.push(`${path}.completedAt must be null or a valid ISO-8601 timestamp.`);
  }
  if (typeof value.notes !== 'string') {
    errors.push(`${path}.notes must be a string.`);
  }
}

function validateSessions(
  value: unknown,
  validExerciseIds: ReadonlySet<string> | undefined,
  missingIds: Set<string>,
  errors: string[],
): number {
  if (!Array.isArray(value)) {
    errors.push('$.sessions must be an array.');
    return 0;
  }

  const seenSessionIds = new Set<string>();
  const seenSessionExerciseIds = new Set<string>();
  const seenSetIds = new Set<string>();

  for (let i = 0; i < value.length; i += 1) {
    const session = value[i];
    const path = `$.sessions[${i}]`;
    if (!isRecord(session)) {
      errors.push(`${path} must be an object.`);
      continue;
    }

    if (!isNonEmptyString(session.id)) {
      errors.push(`${path}.id must be a non-empty string.`);
    } else if (seenSessionIds.has(session.id)) {
      errors.push(`Duplicate session id "${session.id}" at ${path}.id.`);
    } else {
      seenSessionIds.add(session.id);
    }

    if (session.sourceRoutineId !== null && !isNonEmptyString(session.sourceRoutineId)) {
      errors.push(`${path}.sourceRoutineId must be null or a non-empty string.`);
    }
    if (!isOneOf(session.status, SESSION_STATUSES)) {
      errors.push(`${path}.status must be "in_progress", "completed", or "abandoned".`);
    }
    if (!isIsoTimestamp(session.startedAt)) {
      errors.push(`${path}.startedAt must be a valid ISO-8601 timestamp.`);
    }
    if (session.completedAt !== null && !isIsoTimestamp(session.completedAt)) {
      errors.push(`${path}.completedAt must be null or a valid ISO-8601 timestamp.`);
    }
    if (!isNonNegativeFinite(session.totalVolumeKg)) {
      errors.push(`${path}.totalVolumeKg must be a non-negative finite number.`);
    }
    if (
      session.dynamicismScore !== null &&
      (!isFiniteNumber(session.dynamicismScore) ||
        session.dynamicismScore < 0 ||
        session.dynamicismScore > 100)
    ) {
      errors.push(`${path}.dynamicismScore must be null or a finite number between 0 and 100.`);
    }
    if (session.dynamicismBreakdown !== undefined) {
      validateDynamicismBreakdown(
        session.dynamicismBreakdown,
        `${path}.dynamicismBreakdown`,
        errors,
      );
    }
    if (session.shuffleMetadata !== null) {
      validateShuffleMetadata(
        session.shuffleMetadata,
        `${path}.shuffleMetadata`,
        validExerciseIds,
        missingIds,
        errors,
      );
    }
    if (typeof session.notes !== 'string') {
      errors.push(`${path}.notes must be a string.`);
    }

    if (!Array.isArray(session.exercises)) {
      errors.push(`${path}.exercises must be an array.`);
      continue;
    }

    for (let j = 0; j < session.exercises.length; j += 1) {
      const exercise = session.exercises[j];
      const exPath = `${path}.exercises[${j}]`;
      if (!isRecord(exercise)) {
        errors.push(`${exPath} must be an object.`);
        continue;
      }

      let parentSessionExerciseId: string | null = null;
      if (!isNonEmptyString(exercise.id)) {
        errors.push(`${exPath}.id must be a non-empty string.`);
      } else if (seenSessionExerciseIds.has(exercise.id)) {
        errors.push(`Duplicate sessionExercise id "${exercise.id}" at ${exPath}.id.`);
      } else {
        seenSessionExerciseIds.add(exercise.id);
        parentSessionExerciseId = exercise.id;
      }

      if (!isNonEmptyString(exercise.exerciseId)) {
        errors.push(`${exPath}.exerciseId must be a non-empty string.`);
      } else {
        checkExerciseRef(exercise.exerciseId, validExerciseIds, missingIds);
      }

      if (!isNonNegativeInteger(exercise.orderIndex)) {
        errors.push(`${exPath}.orderIndex must be a non-negative integer.`);
      }
      if (exercise.supersetGroupId !== undefined && typeof exercise.supersetGroupId !== 'string') {
        errors.push(`${exPath}.supersetGroupId must be a string.`);
      }
      if (typeof exercise.notes !== 'string') {
        errors.push(`${exPath}.notes must be a string.`);
      }

      if (!Array.isArray(exercise.sets)) {
        errors.push(`${exPath}.sets must be an array.`);
      } else {
        for (let k = 0; k < exercise.sets.length; k += 1) {
          validateLoggedSet(
            exercise.sets[k],
            `${exPath}.sets[${k}]`,
            parentSessionExerciseId,
            seenSetIds,
            errors,
          );
        }
      }
    }
  }

  return value.length;
}

function validateRetainedMetrics(
  value: unknown,
  validExerciseIds: ReadonlySet<string> | undefined,
  missingIds: Set<string>,
  errors: string[],
): number {
  if (!Array.isArray(value)) {
    errors.push('$.retainedMetrics must be an array.');
    return 0;
  }

  const seenIds = new Set<string>();

  for (let i = 0; i < value.length; i += 1) {
    const metric = value[i];
    const path = `$.retainedMetrics[${i}]`;
    if (!isRecord(metric)) {
      errors.push(`${path} must be an object.`);
      continue;
    }

    if (!isNonEmptyString(metric.id)) {
      errors.push(`${path}.id must be a non-empty string.`);
    } else if (seenIds.has(metric.id)) {
      errors.push(`Duplicate retainedMetric id "${metric.id}" at ${path}.id.`);
    } else {
      seenIds.add(metric.id);
    }

    if (!isNonEmptyString(metric.deletedRoutineName)) {
      errors.push(`${path}.deletedRoutineName must be a non-empty string.`);
    }
    if (!isNonNegativeInteger(metric.totalSessions)) {
      errors.push(`${path}.totalSessions must be a non-negative integer.`);
    }
    if (!isNonNegativeFinite(metric.totalVolumeKg)) {
      errors.push(`${path}.totalVolumeKg must be a non-negative finite number.`);
    }
    if (!isNonNegativeInteger(metric.dynamicismScoreSumBps)) {
      errors.push(`${path}.dynamicismScoreSumBps must be a non-negative integer.`);
    }
    if (!isNonNegativeInteger(metric.dynamicismScoreCount)) {
      errors.push(`${path}.dynamicismScoreCount must be a non-negative integer.`);
    }

    if (!isRecord(metric.bestE1rmByExercise)) {
      errors.push(`${path}.bestE1rmByExercise must be an object.`);
    } else {
      for (const exerciseId of Object.keys(metric.bestE1rmByExercise)) {
        if (!isNonEmptyString(exerciseId)) {
          errors.push(`${path}.bestE1rmByExercise contains an empty exerciseId key.`);
        } else {
          checkExerciseRef(exerciseId, validExerciseIds, missingIds);
        }
        if (!isNonNegativeFinite(metric.bestE1rmByExercise[exerciseId])) {
          errors.push(
            `${path}.bestE1rmByExercise["${exerciseId}"] must be a non-negative finite number.`,
          );
        }
      }
    }

    if (!isIsoTimestamp(metric.periodStart)) {
      errors.push(`${path}.periodStart must be a valid ISO-8601 timestamp.`);
    }
    if (!isIsoTimestamp(metric.periodEnd)) {
      errors.push(`${path}.periodEnd must be a valid ISO-8601 timestamp.`);
    }
    if (!isIsoTimestamp(metric.prunedAt)) {
      errors.push(`${path}.prunedAt must be a valid ISO-8601 timestamp.`);
    }
  }

  return value.length;
}

/**
 * Parses and validates a raw JSON backup payload without mutating any external state.
 * Returns a full dry-run summary alongside either the validated `BackupPayload` or
 * actionable validation errors.
 */
export function parseAndValidateBackup(
  rawJson: string,
  validExerciseIds?: ReadonlySet<string>,
): ParseBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to parse JSON.';
    return {
      ok: false,
      summary: {
        valid: false,
        schemaVersion: null,
        routineCount: 0,
        sessionCount: 0,
        retainedMetricCount: 0,
        missingExerciseIds: [],
        errors: [`Invalid JSON: ${message}`],
      },
    };
  }

  if (!isRecord(parsed)) {
    return {
      ok: false,
      summary: {
        valid: false,
        schemaVersion: null,
        routineCount: 0,
        sessionCount: 0,
        retainedMetricCount: 0,
        missingExerciseIds: [],
        errors: ['Backup root must be a JSON object.'],
      },
    };
  }

  const schemaVersion = typeof parsed.schemaVersion === 'string' ? parsed.schemaVersion : null;
  if (schemaVersion !== BACKUP_SCHEMA_VERSION) {
    const versionLabel = schemaVersion === null ? 'missing or non-string' : `"${schemaVersion}"`;
    return {
      ok: false,
      summary: {
        valid: false,
        schemaVersion,
        routineCount: Array.isArray(parsed.routines) ? parsed.routines.length : 0,
        sessionCount: Array.isArray(parsed.sessions) ? parsed.sessions.length : 0,
        retainedMetricCount: Array.isArray(parsed.retainedMetrics)
          ? parsed.retainedMetrics.length
          : 0,
        missingExerciseIds: [],
        errors: [
          `Unsupported schemaVersion (${versionLabel}); expected "${BACKUP_SCHEMA_VERSION}".`,
        ],
      },
    };
  }

  const errors: string[] = [];
  const missingIds = new Set<string>();

  scanRemovedConceptKeys(parsed, '$', errors);

  if (!isIsoTimestamp(parsed.exportedAt)) {
    errors.push('$.exportedAt must be a valid ISO-8601 timestamp.');
  }

  validatePreferences(parsed.preferences, errors);
  const routineCount = validateRoutines(parsed.routines, validExerciseIds, missingIds, errors);
  const sessionCount = validateSessions(parsed.sessions, validExerciseIds, missingIds, errors);
  const retainedMetricCount = validateRetainedMetrics(
    parsed.retainedMetrics,
    validExerciseIds,
    missingIds,
    errors,
  );

  const missingExerciseIds = Array.from(missingIds).sort();
  if (missingExerciseIds.length > 0) {
    errors.push(`Missing exerciseId reference(s): ${missingExerciseIds.join(', ')}.`);
  }

  const valid = errors.length === 0;
  const summary: BackupDryRunSummary = {
    valid,
    schemaVersion,
    routineCount,
    sessionCount,
    retainedMetricCount,
    missingExerciseIds,
    errors,
  };

  if (!valid) {
    return { ok: false, summary };
  }

  return {
    ok: true,
    payload: parsed as unknown as BackupPayload,
    summary,
  };
}
