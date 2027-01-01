// Shared deterministic ConstraintValidator, proposal fingerprinting, and routine effort proxy
// (ADR-004 §2.1, FR-SHF-004, NFR-SAFE-001, NFR-SAFE-002).
// Zero React, Expo, Node I/O, Math.random, or Date.now.

import { computeKappa } from '../dynamicism/equivalence';
import { fnv1a32 } from '../prng';
import { computePlannedMuscleSets } from '../routine';
import type { Exercise, RoutineExercise, ShuffleRequest, ShuffleSafetyReport } from '../types';

const MUSCLE_VOLUME_TOLERANCE_RATIO = 0.2;
const MUSCLE_VOLUME_MIN_TOLERANCE_SETS = 1;
const EFFORT_PROXY_TOLERANCE_RATIO = 0.2;
const FLOAT_EPSILON = 1e-9;
const NON_REP_DIVISOR = 10;
const RPE_ANCHOR = 8.0;
const RPE_SLOPE = 0.075;
const PHI_RPE_MIN = 0.55;
const PHI_RPE_MAX = 1.15;

function compareAscii(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value) || value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
}

function formatTolerance(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/**
 * Computes a deterministic 8-char hex FNV-1a fingerprint over the canonical
 * ASCII-sorted `slotId:exerciseId` pairs of a routine proposal.
 */
export function computeProposalFingerprint(items: readonly RoutineExercise[]): string {
  const canonical = items
    .map((item) => `${item.slotId}:${item.exerciseId}`)
    .sort(compareAscii)
    .join('|');
  return fnv1a32(canonical).toString(16).padStart(8, '0');
}

/**
 * Estimates a weight-independent routine effort proxy from prescribed sets, midpoint reps
 * (scaled by 1/10 for holds/carries), biomechanical `kappa`, and optional RPE/RIR targets.
 */
export function estimateRoutineEffortProxy(
  items: readonly RoutineExercise[],
  exercisesById: Readonly<Record<string, Exercise>>,
): number {
  let total = 0;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!Object.hasOwn(exercisesById, item.exerciseId)) {
      continue;
    }
    if (!Number.isFinite(item.targetSets) || item.targetSets <= 0) {
      continue;
    }
    if (!Number.isFinite(item.repRangeMin) || !Number.isFinite(item.repRangeMax)) {
      continue;
    }
    const avgReps = (item.repRangeMin + item.repRangeMax) / 2;
    if (avgReps <= 0) {
      continue;
    }

    const exercise = exercisesById[item.exerciseId];
    const unit = exercise.equivalenceFactors.loggingUnit ?? 'reps';
    const repEquiv = unit === 'seconds' || unit === 'meters' ? avgReps / NON_REP_DIVISOR : avgReps;
    const kappa = computeKappa(exercise.equivalenceFactors);

    let intensityFactor = 1.0;
    const hasRpe = item.targetRpe !== undefined && Number.isFinite(item.targetRpe);
    const hasRir = item.targetRir !== undefined && Number.isFinite(item.targetRir);
    if (hasRpe || hasRir) {
      const rpeEff = hasRpe ? (item.targetRpe as number) : 10 - (item.targetRir as number);
      intensityFactor = clamp(1.0 + RPE_SLOPE * (rpeEff - RPE_ANCHOR), PHI_RPE_MIN, PHI_RPE_MAX);
    }

    const slotEffort = item.targetSets * repEquiv * kappa * intensityFactor;
    if (Number.isFinite(slotEffort) && slotEffort > 0) {
      total += slotEffort;
    }
  }

  return total;
}

/**
 * Validates a proposed shuffle against all hard safety invariants and soft quality heuristics.
 * Hard failures set `passed = false` and populate `violations`.
 * Soft heuristic deviations preserve `passed = true` and populate `warnings`.
 */
export function validateShuffleProposal(
  request: ShuffleRequest,
  proposedItems: readonly RoutineExercise[],
  exercisesById: Readonly<Record<string, Exercise>>,
): ShuffleSafetyReport {
  const violations: string[] = [];
  const warnings: string[] = [];

  const originalItems = request.routineSnapshot.items;
  const lockedSlotSet = new Set(request.lockedSlotIds);
  const origBySlotId = new Map<string, RoutineExercise>();
  const lockedExerciseIds = new Set<string>();

  for (let i = 0; i < originalItems.length; i += 1) {
    const orig = originalItems[i];
    origBySlotId.set(orig.slotId, orig);
    if (lockedSlotSet.has(orig.slotId)) {
      lockedExerciseIds.add(orig.exerciseId);
    }
  }

  // Hard 1: exact slot count preserved.
  if (proposedItems.length !== originalItems.length) {
    violations.push(
      `Slot count mismatch: expected ${originalItems.length}, received ${proposedItems.length}.`,
    );
  }

  // Hard 1b, 2, 3, 4: slotId set preserved, catalog validity, locked slot integrity, no non-locked duplicates.
  const seenProposedSlotIds = new Set<string>();
  const seenUnlockedExerciseSlot = new Map<string, string>();

  for (let i = 0; i < proposedItems.length; i += 1) {
    const item = proposedItems[i];

    if (seenProposedSlotIds.has(item.slotId)) {
      violations.push(`Duplicate slotId "${item.slotId}" in proposed items.`);
    } else {
      seenProposedSlotIds.add(item.slotId);
    }

    const orig = origBySlotId.get(item.slotId);
    if (orig === undefined) {
      violations.push(`Unknown slotId "${item.slotId}" not present in source routine.`);
    }

    if (!Object.hasOwn(exercisesById, item.exerciseId)) {
      violations.push(`Slot "${item.slotId}" references unknown exerciseId "${item.exerciseId}".`);
    }

    if (lockedSlotSet.has(item.slotId)) {
      if (orig !== undefined) {
        const mismatches: string[] = [];
        if (item.exerciseId !== orig.exerciseId) {
          mismatches.push(`exerciseId ("${orig.exerciseId}" -> "${item.exerciseId}")`);
        }
        if (item.targetSets !== orig.targetSets) {
          mismatches.push(`targetSets (${orig.targetSets} -> ${item.targetSets})`);
        }
        if (item.repRangeMin !== orig.repRangeMin) {
          mismatches.push(`repRangeMin (${orig.repRangeMin} -> ${item.repRangeMin})`);
        }
        if (item.repRangeMax !== orig.repRangeMax) {
          mismatches.push(`repRangeMax (${orig.repRangeMax} -> ${item.repRangeMax})`);
        }
        if (item.restSeconds !== orig.restSeconds) {
          mismatches.push(`restSeconds (${orig.restSeconds} -> ${item.restSeconds})`);
        }
        if (mismatches.length > 0) {
          violations.push(`Locked slot "${item.slotId}" mutated: ${mismatches.join(', ')}.`);
        }
      }
      continue;
    }

    if (lockedExerciseIds.has(item.exerciseId)) {
      violations.push(
        `Unlocked slot "${item.slotId}" duplicates locked exercise "${item.exerciseId}".`,
      );
      continue;
    }

    const existingSlotId = seenUnlockedExerciseSlot.get(item.exerciseId);
    if (existingSlotId !== undefined) {
      violations.push(
        `Duplicate exercise "${item.exerciseId}" across unlocked slots "${existingSlotId}" and "${item.slotId}".`,
      );
    } else {
      seenUnlockedExerciseSlot.set(item.exerciseId, item.slotId);
    }
  }

  for (let i = 0; i < originalItems.length; i += 1) {
    const orig = originalItems[i];
    if (!seenProposedSlotIds.has(orig.slotId)) {
      violations.push(`Missing slotId "${orig.slotId}" from proposed items.`);
    }
  }

  // Soft 1: primary muscle working-set volume within ±max(1, origSets * 0.2).
  const muscleBefore = computePlannedMuscleSets(originalItems, exercisesById);
  const muscleAfter = computePlannedMuscleSets(proposedItems, exercisesById);
  const originalMuscles = Object.keys(muscleBefore).sort(compareAscii);

  for (let i = 0; i < originalMuscles.length; i += 1) {
    const muscle = originalMuscles[i];
    const origSets = muscleBefore[muscle];
    const propSets = Object.hasOwn(muscleAfter, muscle) ? muscleAfter[muscle] : 0;
    const tolerance = Math.max(
      MUSCLE_VOLUME_MIN_TOLERANCE_SETS,
      origSets * MUSCLE_VOLUME_TOLERANCE_RATIO,
    );
    if (Math.abs(propSets - origSets) > tolerance + FLOAT_EPSILON) {
      warnings.push(
        `Primary muscle "${muscle}" volume shifted from ${origSets} to ${propSets} sets (tolerance ±${formatTolerance(tolerance)}).`,
      );
    }
  }

  // Soft 2: comparable routine effort proxy within ±20%.
  const effortBefore = estimateRoutineEffortProxy(originalItems, exercisesById);
  const effortAfter = estimateRoutineEffortProxy(proposedItems, exercisesById);

  if (effortBefore > 0) {
    const deltaRatio = (effortAfter - effortBefore) / effortBefore;
    if (Math.abs(deltaRatio) > EFFORT_PROXY_TOLERANCE_RATIO + FLOAT_EPSILON) {
      const signedPct = deltaRatio * 100;
      const prefix = signedPct >= 0 ? '+' : '';
      warnings.push(
        `Estimated effort proxy shifted by ${prefix}${signedPct.toFixed(1)}% (tolerance ±20%).`,
      );
    }
  } else if (effortAfter > 0) {
    warnings.push(
      `Estimated effort proxy shifted from 0 to ${effortAfter.toFixed(1)} (tolerance ±20%).`,
    );
  }

  // Soft 3: compound exercises should precede isolation exercises (excluding locked overrides).
  const orderedProposed = [...proposedItems].sort((a, b) => {
    if (a.orderIndex !== b.orderIndex) {
      return a.orderIndex - b.orderIndex;
    }
    return compareAscii(a.slotId, b.slotId);
  });

  let firstIsolationSlotId: string | null = null;
  for (let i = 0; i < orderedProposed.length; i += 1) {
    const item = orderedProposed[i];
    if (lockedSlotSet.has(item.slotId) || !Object.hasOwn(exercisesById, item.exerciseId)) {
      continue;
    }
    const exercise = exercisesById[item.exerciseId];
    if (exercise.mechanics === 'isolation') {
      if (firstIsolationSlotId === null) {
        firstIsolationSlotId = item.slotId;
      }
    } else if (exercise.mechanics === 'compound' && firstIsolationSlotId !== null) {
      warnings.push(
        `Compound exercise "${exercise.id}" (slot "${item.slotId}") appears after isolation slot "${firstIsolationSlotId}".`,
      );
    }
  }

  return {
    passed: violations.length === 0,
    violations,
    warnings,
  };
}
