// Shared deterministic ConstraintValidator, proposal fingerprinting, and routine effort proxy
// (ADR-004 §2.1, FR-SHF-004, NFR-SAFE-001, NFR-SAFE-002).
// Zero React, Expo, Node I/O, Math.random, or Date.now.

import { computeKappa, computeMuscleOverlap } from '../dynamicism/equivalence';
import { fnv1a32 } from '../prng';
import { computePlannedMuscleSets } from '../routine';
import type { Exercise, RoutineExercise, ShuffleRequest, ShuffleSafetyReport } from '../types';

export const SUPERSET_COMPANION_SUFFIX = '::ss';

const MUSCLE_VOLUME_TOLERANCE_RATIO = 0.2;
const MUSCLE_VOLUME_MIN_TOLERANCE_SETS = 1;
const EFFORT_PROXY_TOLERANCE_RATIO = 0.2;
const FLOAT_EPSILON = 1e-9;
const NON_REP_DIVISOR = 10;
const RPE_ANCHOR = 8.0;
const RPE_SLOPE = 0.075;
const PHI_RPE_MIN = 0.55;
const PHI_RPE_MAX = 1.15;
const AGONIST_OVERLAP_THRESHOLD = 0.25;
const SUPERSET_FULL_REST_SECONDS = 90;
const GAMMA_SS_MIN = 1.0;
const GAMMA_SS_MAX = 1.1;

/** Returns the base slotId by stripping a trailing `'::ss'` superset companion suffix if present. */
export function getBaseSlotId(slotId: string): string {
  return slotId.endsWith(SUPERSET_COMPANION_SUFFIX)
    ? slotId.slice(0, -SUPERSET_COMPANION_SUFFIX.length)
    : slotId;
}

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

function sortByOrderIndex(items: readonly RoutineExercise[]): RoutineExercise[] {
  return [...items].sort((a, b) => {
    if (a.orderIndex !== b.orderIndex) {
      return a.orderIndex - b.orderIndex;
    }
    return compareAscii(a.slotId, b.slotId);
  });
}

function computeSlotEffortProxy(
  item: RoutineExercise,
  exercisesById: Readonly<Record<string, Exercise>>,
): number {
  if (!Object.hasOwn(exercisesById, item.exerciseId)) {
    return 0;
  }
  if (!Number.isFinite(item.targetSets) || item.targetSets <= 0) {
    return 0;
  }
  if (!Number.isFinite(item.repRangeMin) || !Number.isFinite(item.repRangeMax)) {
    return 0;
  }
  const avgReps = (item.repRangeMin + item.repRangeMax) / 2;
  if (avgReps <= 0) {
    return 0;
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
  return Number.isFinite(slotEffort) && slotEffort > 0 ? slotEffort : 0;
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
 * (scaled by 1/10 for holds/carries), biomechanical `kappa`, optional RPE/RIR targets,
 * and the RES-003 §2.9 density multiplier `gamma_ss` across consecutive superset runs (`len >= 2`).
 */
export function estimateRoutineEffortProxy(
  items: readonly RoutineExercise[],
  exercisesById: Readonly<Record<string, Exercise>>,
): number {
  const ordered = sortByOrderIndex(items);
  let total = 0;

  let i = 0;
  while (i < ordered.length) {
    const rawGroupId = ordered[i].supersetGroupId;
    const trimmedGroupId = rawGroupId !== undefined ? rawGroupId.trim() : '';

    if (trimmedGroupId.length === 0) {
      total += computeSlotEffortProxy(ordered[i], exercisesById);
      i += 1;
      continue;
    }

    let j = i + 1;
    while (j < ordered.length && ordered[j].supersetGroupId === rawGroupId) {
      j += 1;
    }

    let runEffort = 0;
    for (let k = i; k < j; k += 1) {
      runEffort += computeSlotEffortProxy(ordered[k], exercisesById);
    }

    if (j - i < 2) {
      total += runEffort;
    } else {
      let maxOverlap = 0;
      for (let a = i; a < j; a += 1) {
        const exA = Object.hasOwn(exercisesById, ordered[a].exerciseId)
          ? exercisesById[ordered[a].exerciseId]
          : undefined;
        if (exA === undefined) {
          continue;
        }
        for (let b = a + 1; b < j; b += 1) {
          const exB = Object.hasOwn(exercisesById, ordered[b].exerciseId)
            ? exercisesById[ordered[b].exerciseId]
            : undefined;
          if (exB === undefined) {
            continue;
          }
          const overlap = computeMuscleOverlap(exA, exB);
          if (overlap > maxOverlap) {
            maxOverlap = overlap;
          }
        }
      }

      const cMu = maxOverlap >= AGONIST_OVERLAP_THRESHOLD ? 0.1 : 0.05;
      let tIntra = Number.POSITIVE_INFINITY;
      for (let k = i; k < j - 1; k += 1) {
        const rest = ordered[k].restSeconds;
        if (Number.isFinite(rest) && rest < tIntra) {
          tIntra = rest;
        }
      }
      if (!Number.isFinite(tIntra)) {
        const firstRest = ordered[i].restSeconds;
        tIntra = Number.isFinite(firstRest) ? firstRest : SUPERSET_FULL_REST_SECONDS;
      }
      const restFactor = clamp(
        (SUPERSET_FULL_REST_SECONDS - tIntra) / SUPERSET_FULL_REST_SECONDS,
        0,
        1,
      );
      const gammaSs = clamp(1.0 + cMu * restFactor, GAMMA_SS_MIN, GAMMA_SS_MAX);
      total += runEffort * gammaSs;
    }

    i = j;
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

  const orderedProposed = sortByOrderIndex(proposedItems);
  const posBySlotId = new Map<string, number>();
  const slotCountById = new Map<string, number>();
  for (let i = 0; i < orderedProposed.length; i += 1) {
    const slotId = orderedProposed[i].slotId;
    if (!posBySlotId.has(slotId)) {
      posBySlotId.set(slotId, i);
    }
    slotCountById.set(slotId, (slotCountById.get(slotId) ?? 0) + 1);
  }

  // Hard 1b, 2, 3, 4: slotId set preserved (allowing valid unlocked adjacent ::ss companions),
  // catalog validity, locked slot integrity, no duplicates across unlocked slots (including companions).
  const seenProposedSlotIds = new Set<string>();
  const seenUnlockedExerciseSlot = new Map<string, string>();
  let validCompanionCount = 0;

  for (let i = 0; i < proposedItems.length; i += 1) {
    const item = proposedItems[i];
    const isDuplicateSlot = seenProposedSlotIds.has(item.slotId);

    if (isDuplicateSlot) {
      violations.push(`Duplicate slotId "${item.slotId}" in proposed items.`);
    } else {
      seenProposedSlotIds.add(item.slotId);
    }

    const orig = origBySlotId.get(item.slotId);
    let isValidCompanion = false;
    if (orig === undefined) {
      if (item.slotId.endsWith(SUPERSET_COMPANION_SUFFIX)) {
        const baseSlotId = getBaseSlotId(item.slotId);
        const baseOrig = origBySlotId.get(baseSlotId);
        const basePos = posBySlotId.get(baseSlotId);
        const compPos = posBySlotId.get(item.slotId);
        const baseCount = slotCountById.get(baseSlotId) ?? 0;
        const compCount = slotCountById.get(item.slotId) ?? 0;
        const compGroup = item.supersetGroupId;
        const compGroupTrimmed = compGroup !== undefined ? compGroup.trim() : '';

        if (baseOrig === undefined) {
          violations.push(
            `Invalid superset companion "${item.slotId}": base slot "${baseSlotId}" not present in source routine.`,
          );
        } else if (lockedSlotSet.has(baseSlotId)) {
          violations.push(
            `Invalid superset companion "${item.slotId}": base slot "${baseSlotId}" is locked.`,
          );
        } else if (
          basePos === undefined ||
          compPos === undefined ||
          baseCount !== 1 ||
          compCount !== 1
        ) {
          violations.push(
            `Invalid superset companion "${item.slotId}": both "${baseSlotId}" and "${item.slotId}" must appear exactly once.`,
          );
        } else if (Math.abs(basePos - compPos) !== 1) {
          violations.push(
            `Invalid superset companion "${item.slotId}": companion is not adjacent to base slot "${baseSlotId}".`,
          );
        } else {
          const baseItem = orderedProposed[basePos];
          if (compGroupTrimmed.length === 0 || baseItem.supersetGroupId !== compGroup) {
            violations.push(
              `Invalid superset companion "${item.slotId}": must share the same non-empty supersetGroupId with "${baseSlotId}".`,
            );
          } else {
            isValidCompanion = true;
            if (!isDuplicateSlot) {
              validCompanionCount += 1;
            }
          }
        }
      } else {
        violations.push(`Unknown slotId "${item.slotId}" not present in source routine.`);
      }
    }

    if (!Object.hasOwn(exercisesById, item.exerciseId)) {
      violations.push(`Slot "${item.slotId}" references unknown exerciseId "${item.exerciseId}".`);
    }

    if (!isValidCompanion && orig !== undefined && lockedSlotSet.has(item.slotId)) {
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

  // Hard 1: slot count equals original slots plus valid ::ss superset companions.
  const expectedCount = originalItems.length + validCompanionCount;
  if (proposedItems.length !== expectedCount) {
    violations.push(
      `Slot count mismatch: expected ${expectedCount}, received ${proposedItems.length}.`,
    );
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
  // Valid superset pairs with matching mechanics or compound->isolation at the boundary pass cleanly.
  let firstIsolationSlotId: string | null = null;
  for (let i = 0; i < orderedProposed.length; i += 1) {
    const item = orderedProposed[i];
    if (
      (origBySlotId.has(item.slotId) && lockedSlotSet.has(item.slotId)) ||
      !Object.hasOwn(exercisesById, item.exerciseId)
    ) {
      continue;
    }

    const next = i + 1 < orderedProposed.length ? orderedProposed[i + 1] : undefined;
    const isPairedSuperset =
      next !== undefined &&
      item.supersetGroupId !== undefined &&
      item.supersetGroupId.trim().length > 0 &&
      next.supersetGroupId === item.supersetGroupId &&
      getBaseSlotId(item.slotId) === getBaseSlotId(next.slotId) &&
      item.slotId !== next.slotId &&
      Object.hasOwn(exercisesById, next.exerciseId);

    if (isPairedSuperset && next !== undefined) {
      const exFirst = exercisesById[item.exerciseId];
      const exSecond = exercisesById[next.exerciseId];
      if (exFirst.mechanics === exSecond.mechanics) {
        if (exFirst.mechanics === 'isolation') {
          if (firstIsolationSlotId === null) {
            firstIsolationSlotId = item.slotId;
          }
        } else if (firstIsolationSlotId !== null) {
          warnings.push(
            `Compound exercise "${exFirst.id}" (slot "${item.slotId}") appears after isolation slot "${firstIsolationSlotId}".`,
          );
        }
      } else if (exFirst.mechanics === 'compound' && exSecond.mechanics === 'isolation') {
        if (firstIsolationSlotId !== null) {
          warnings.push(
            `Compound exercise "${exFirst.id}" (slot "${item.slotId}") appears after isolation slot "${firstIsolationSlotId}".`,
          );
        }
        if (firstIsolationSlotId === null) {
          firstIsolationSlotId = next.slotId;
        }
      } else {
        if (firstIsolationSlotId === null) {
          firstIsolationSlotId = item.slotId;
        }
        warnings.push(
          `Compound exercise "${exSecond.id}" (slot "${next.slotId}") appears after isolation slot "${firstIsolationSlotId}".`,
        );
      }
      i += 1;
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
