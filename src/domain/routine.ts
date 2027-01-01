// Pure-TS routine validation, volume tally, cloning, reordering, history streak,
// and relative-recency helpers (FR-RTN-001, FR-RTN-002, FR-RTN-004, FR-RTN-005).
// Zero React, Expo, Node I/O, or non-deterministic globals (NFR-PLAT-002, NFR-SAFE-002).

import type { Exercise, Routine, RoutineExercise, WorkoutSession } from './types';

const TARGET_SETS_MIN = 1;
const TARGET_SETS_MAX = 20;
const REPS_MIN = 1;
const REPS_MAX = 100;
const REST_SECONDS_MIN = 0;
const REST_SECONDS_MAX = 600;
const RPE_MIN = 1;
const RPE_MAX = 10;
const RIR_MIN = 0;
const RIR_MAX = 5;
const MS_PER_DAY = 86_400_000;

function parseTimestampMs(isoTimestamp: string | null): number {
  if (!isoTimestamp) {
    return Number.NaN;
  }
  return Date.parse(isoTimestamp);
}

function cloneSlots(
  items: readonly RoutineExercise[],
  newRoutineId: string,
  forceUnlocked: boolean,
  idFactory?: (idx: number) => string,
): readonly RoutineExercise[] {
  return items.map((item, idx) => ({
    ...item,
    slotId: idFactory ? idFactory(idx) : `${newRoutineId}-slot-${idx}`,
    isLockedByDefault: forceUnlocked ? false : item.isLockedByDefault,
  }));
}

/**
 * Validates a routine and its exercise slots against FR-RTN-002 bounds and
 * slot uniqueness/contiguity rules. Empty `items` is valid for blank routines.
 */
export function validateRoutine(routine: Routine): readonly string[] {
  const errors: string[] = [];

  if (routine.name.trim().length === 0) {
    errors.push('Routine name must not be empty.');
  }

  const slotCount = routine.items.length;
  const seenSlotIds = new Set<string>();
  const seenOrderIndices = new Set<number>();

  for (let i = 0; i < slotCount; i += 1) {
    const item = routine.items[i];
    const trimmedSlotId = item.slotId.trim();
    const label = trimmedSlotId.length > 0 ? trimmedSlotId : `#${i}`;

    if (trimmedSlotId.length === 0) {
      errors.push(`Slot at index ${i} must have a non-empty slotId.`);
    } else if (seenSlotIds.has(item.slotId)) {
      errors.push(`Duplicate slotId "${item.slotId}".`);
    } else {
      seenSlotIds.add(item.slotId);
    }

    if (item.exerciseId.trim().length === 0) {
      errors.push(`Slot "${label}" must reference a non-empty exerciseId.`);
    }

    if (!Number.isInteger(item.orderIndex) || item.orderIndex < 0 || item.orderIndex >= slotCount) {
      errors.push(`Slot "${label}" orderIndex must be an integer between 0 and ${slotCount - 1}.`);
    } else if (seenOrderIndices.has(item.orderIndex)) {
      errors.push(`Duplicate orderIndex ${item.orderIndex} on slot "${label}".`);
    } else {
      seenOrderIndices.add(item.orderIndex);
    }

    if (
      !Number.isInteger(item.targetSets) ||
      item.targetSets < TARGET_SETS_MIN ||
      item.targetSets > TARGET_SETS_MAX
    ) {
      errors.push(
        `Slot "${label}" targetSets must be an integer between ${TARGET_SETS_MIN} and ${TARGET_SETS_MAX}.`,
      );
    }

    const minValid =
      Number.isInteger(item.repRangeMin) &&
      item.repRangeMin >= REPS_MIN &&
      item.repRangeMin <= REPS_MAX;
    const maxValid =
      Number.isInteger(item.repRangeMax) &&
      item.repRangeMax >= REPS_MIN &&
      item.repRangeMax <= REPS_MAX;

    if (!minValid) {
      errors.push(
        `Slot "${label}" repRangeMin must be an integer between ${REPS_MIN} and ${REPS_MAX}.`,
      );
    }
    if (!maxValid) {
      errors.push(
        `Slot "${label}" repRangeMax must be an integer between ${REPS_MIN} and ${REPS_MAX}.`,
      );
    }
    if (minValid && maxValid && item.repRangeMax < item.repRangeMin) {
      errors.push(`Slot "${label}" repRangeMax must be greater than or equal to repRangeMin.`);
    }

    if (
      !Number.isInteger(item.restSeconds) ||
      item.restSeconds < REST_SECONDS_MIN ||
      item.restSeconds > REST_SECONDS_MAX
    ) {
      errors.push(
        `Slot "${label}" restSeconds must be an integer between ${REST_SECONDS_MIN} and ${REST_SECONDS_MAX}.`,
      );
    }

    if (
      item.targetRpe !== undefined &&
      (!Number.isFinite(item.targetRpe) || item.targetRpe < RPE_MIN || item.targetRpe > RPE_MAX)
    ) {
      errors.push(`Slot "${label}" targetRpe must be between ${RPE_MIN} and ${RPE_MAX}.`);
    }

    if (
      item.targetRir !== undefined &&
      (!Number.isInteger(item.targetRir) || item.targetRir < RIR_MIN || item.targetRir > RIR_MAX)
    ) {
      errors.push(
        `Slot "${label}" targetRir must be an integer between ${RIR_MIN} and ${RIR_MAX}.`,
      );
    }
  }

  return errors;
}

/**
 * Counts planned working sets per **primary** muscle group across routine slots
 * for the live muscle-group volume summary bar (FR-RTN-005).
 */
export function computePlannedMuscleSets(
  items: readonly RoutineExercise[],
  exercisesById: Readonly<Record<string, Exercise>>,
): Readonly<Record<string, number>> {
  const totals: Record<string, number> = {};

  for (const item of items) {
    if (!Number.isFinite(item.targetSets) || item.targetSets <= 0) {
      continue;
    }
    if (!Object.hasOwn(exercisesById, item.exerciseId)) {
      continue;
    }
    const exercise = exercisesById[item.exerciseId];
    const uniquePrimary = new Set(exercise.primaryMuscles);
    for (const muscle of uniquePrimary) {
      const current = Object.hasOwn(totals, muscle) ? totals[muscle] : 0;
      totals[muscle] = current + item.targetSets;
    }
  }

  return totals;
}

/**
 * Creates an editable user routine from a starter template (FR-RTN-001):
 * deep-copies slots with fresh `slotId`s, strips `templateMetadata`, and sets
 * `isLockedByDefault: false` on every cloned slot.
 */
export function cloneRoutineFromTemplate(
  template: Routine,
  newId: string,
  nowIso: string,
  nameOverride?: string,
  idFactory?: (idx: number) => string,
): Routine {
  const { templateMetadata: _stripped, ...rest } = template;
  return {
    ...rest,
    id: newId,
    name: nameOverride ?? template.name,
    items: cloneSlots(template.items, newId, true, idFactory),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Duplicates a routine (FR-RTN-004): deep-copies slots with fresh `slotId`s,
 * preserves `isLockedByDefault`, appends `" (Copy)"` to the name, and strips
 * `templateMetadata`.
 */
export function duplicateRoutine(
  source: Routine,
  newId: string,
  nowIso: string,
  idFactory?: (idx: number) => string,
): Routine {
  const { templateMetadata: _stripped, ...rest } = source;
  return {
    ...rest,
    id: newId,
    name: `${source.name} (Copy)`,
    items: cloneSlots(source.items, newId, false, idFactory),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

function getValidSupersetGroupId(supersetGroupId?: string): string | undefined {
  if (supersetGroupId === undefined || supersetGroupId.trim().length === 0) {
    return undefined;
  }
  return supersetGroupId;
}

function omitSupersetGroupId(item: RoutineExercise, orderIndex: number): RoutineExercise {
  const { supersetGroupId: _omitted, ...rest } = item;
  return { ...rest, orderIndex };
}

function suffixForDuplicateRun(occurrence: number): string {
  if (occurrence >= 1 && occurrence <= 25) {
    return String.fromCharCode(97 + occurrence);
  }
  return String(occurrence + 1);
}

function allocateUniqueSupersetGroupId(baseGid: string, reservedIds: Set<string>): string {
  let occurrence = 1;
  while (true) {
    const candidate = `${baseGid}-${suffixForDuplicateRun(occurrence)}`;
    if (!reservedIds.has(candidate)) {
      reservedIds.add(candidate);
      return candidate;
    }
    occurrence += 1;
  }
}

function findContiguousSupersetRuns(
  items: readonly { readonly supersetGroupId?: string }[],
): readonly { readonly gid: string; readonly start: number; readonly end: number }[] {
  const runs: { readonly gid: string; readonly start: number; readonly end: number }[] = [];
  let i = 0;

  while (i < items.length) {
    const gid = getValidSupersetGroupId(items[i].supersetGroupId);
    if (gid === undefined) {
      i += 1;
      continue;
    }
    let end = i + 1;
    while (end < items.length && items[end].supersetGroupId === gid) {
      end += 1;
    }
    if (end - i >= 2) {
      runs.push({ gid, start: i, end });
    }
    i = end;
  }

  return runs;
}

/**
 * Normalizes superset grouping on `items` in array order and re-indexes `orderIndex`
 * contiguously across `0..N-1`: keeps `supersetGroupId` only on contiguous runs of
 * length >= 2, omits the key on orphans/blank IDs, and deterministically suffixes
 * duplicate non-adjacent runs (`${gid}-b`, `${gid}-c`, ...).
 */
export function normalizeSupersetGroups(
  items: readonly RoutineExercise[],
): readonly RoutineExercise[] {
  if (items.length === 0) {
    return [];
  }

  const runs = findContiguousSupersetRuns(items);
  const reservedIds = new Set<string>(runs.map((run) => run.gid));
  const seenPrimaryIds = new Set<string>();
  const assignedGidByIndex = new Map<number, string>();

  for (const run of runs) {
    let finalGid: string;
    if (!seenPrimaryIds.has(run.gid)) {
      seenPrimaryIds.add(run.gid);
      finalGid = run.gid;
    } else {
      finalGid = allocateUniqueSupersetGroupId(run.gid, reservedIds);
    }

    for (let i = run.start; i < run.end; i += 1) {
      assignedGidByIndex.set(i, finalGid);
    }
  }

  return items.map((item, orderIndex) => {
    const finalGid = assignedGidByIndex.get(orderIndex);
    if (finalGid === undefined) {
      return omitSupersetGroupId(item, orderIndex);
    }
    return { ...item, supersetGroupId: finalGid, orderIndex };
  });
}

/**
 * Toggles superset linkage between `items[index]` and `items[index + 1]`:
 * unlinks at that boundary when already paired (assigning a fresh ID if the
 * suffix retains >= 2 slots), or links/merges both slots (absorbing the right
 * contiguous run into the left group ID when both already belong to groups).
 */
export function toggleSupersetLinkWithNext(
  items: readonly RoutineExercise[],
  index: number,
  createGroupId: () => string,
): readonly RoutineExercise[] {
  if (!Number.isInteger(index) || index < 0 || index >= items.length - 1) {
    return normalizeSupersetGroups(items);
  }

  const leftGid = getValidSupersetGroupId(items[index].supersetGroupId);
  const rightGid = getValidSupersetGroupId(items[index + 1].supersetGroupId);
  const next = items.map((item) => ({ ...item }));

  if (leftGid !== undefined && leftGid === rightGid) {
    let runEnd = index + 2;
    while (runEnd < next.length && next[runEnd].supersetGroupId === leftGid) {
      runEnd += 1;
    }
    const suffixLength = runEnd - (index + 1);
    if (suffixLength >= 2) {
      const suffixGid = createGroupId();
      for (let i = index + 1; i < runEnd; i += 1) {
        next[i] = { ...next[i], supersetGroupId: suffixGid };
      }
    } else {
      next[index + 1] = omitSupersetGroupId(next[index + 1], next[index + 1].orderIndex);
    }
    return normalizeSupersetGroups(next);
  }

  const sharedGid = leftGid ?? rightGid ?? createGroupId();
  next[index] = { ...next[index], supersetGroupId: sharedGid };
  next[index + 1] = { ...next[index + 1], supersetGroupId: sharedGid };

  if (rightGid !== undefined && rightGid !== sharedGid) {
    let i = index + 2;
    while (i < next.length && next[i].supersetGroupId === rightGid) {
      next[i] = { ...next[i], supersetGroupId: sharedGid };
      i += 1;
    }
  }

  return normalizeSupersetGroups(next);
}

/**
 * Removes `supersetGroupId` from the slot matching `slotId` and normalizes
 * any resulting orphan or split superset runs.
 */
export function ungroupSupersetSlot(
  items: readonly RoutineExercise[],
  slotId: string,
): readonly RoutineExercise[] {
  const next = items.map((item) =>
    item.slotId === slotId ? omitSupersetGroupId(item, item.orderIndex) : item,
  );
  return normalizeSupersetGroups(next);
}

/**
 * Maps each valid contiguous superset run (length >= 2) in array order to a
 * sequential display label (`'Superset A'` .. `'Superset Z'`, `'Superset 27'`, ...).
 */
export function getSupersetGroupLabels(
  items: readonly { readonly supersetGroupId?: string }[],
): Readonly<Record<string, string>> {
  const labels: Record<string, string> = {};
  const runs = findContiguousSupersetRuns(items);
  let labelIndex = 0;

  for (const run of runs) {
    if (Object.hasOwn(labels, run.gid)) {
      continue;
    }
    labels[run.gid] =
      labelIndex < 26
        ? `Superset ${String.fromCharCode(65 + labelIndex)}`
        : `Superset ${labelIndex + 1}`;
    labelIndex += 1;
  }

  return labels;
}

/**
 * Immutably moves the routine slot at `fromIndex` to `toIndex`, normalizes
 * superset runs, and re-indexes `orderIndex` contiguously across `0..N-1`.
 * Out-of-bounds or no-op moves return an immutable normalized copy without throwing.
 */
export function reorderRoutineItems(
  items: readonly RoutineExercise[],
  fromIndex: number,
  toIndex: number,
): readonly RoutineExercise[] {
  if (items.length === 0) {
    return [];
  }
  const indicesValid =
    Number.isInteger(fromIndex) &&
    Number.isInteger(toIndex) &&
    fromIndex >= 0 &&
    fromIndex < items.length &&
    toIndex >= 0 &&
    toIndex < items.length;

  if (!indicesValid || fromIndex === toIndex) {
    return normalizeSupersetGroups(items);
  }

  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return normalizeSupersetGroups(next);
}

/**
 * Scans completed sessions newest-first (optionally filtered to `routineId`)
 * and counts consecutive sessions where `exerciseId` appeared without being
 * marked `'swapped'` (or `'superset_swap'`). Stops at the first session that
 * omits the exercise or marks it swapped.
 */
export function countConsecutiveUnshuffledSessions(
  exerciseId: string,
  completedSessions: readonly WorkoutSession[],
  routineId?: string,
): number {
  const relevant = completedSessions
    .filter(
      (session) =>
        session.status === 'completed' &&
        (routineId === undefined || session.sourceRoutineId === routineId),
    )
    .map((session, index) => ({
      session,
      index,
      timestampMs: parseTimestampMs(session.completedAt ?? session.startedAt),
    }))
    .sort((a, b) => {
      const aValid = Number.isFinite(a.timestampMs);
      const bValid = Number.isFinite(b.timestampMs);
      if (aValid && bValid && b.timestampMs !== a.timestampMs) {
        return b.timestampMs - a.timestampMs;
      }
      if (aValid !== bValid) {
        return bValid ? 1 : -1;
      }
      return a.index - b.index;
    });

  let count = 0;
  for (const { session } of relevant) {
    const appeared = session.exercises.some((exercise) => exercise.exerciseId === exerciseId);
    if (!appeared) {
      break;
    }
    const wasSwapped =
      session.shuffleMetadata?.changes.some(
        (change) =>
          (change.changeType === 'swapped' || change.changeType === 'superset_swap') &&
          (change.originalExerciseId === exerciseId || change.proposedExerciseId === exerciseId),
      ) ?? false;
    if (wasSwapped) {
      break;
    }
    count += 1;
  }

  return count;
}

/**
 * Formats elapsed whole days between `isoTimestamp` and `nowIso` as `"Never"`,
 * `"Today"`, `"<n>d ago"` (1–6 days), or `"<n>w ago"` (7+ days).
 */
export function formatRelativeDaysAgo(isoTimestamp: string | null, nowIso: string): string {
  const targetMs = parseTimestampMs(isoTimestamp);
  const nowMs = parseTimestampMs(nowIso);
  if (!Number.isFinite(targetMs) || !Number.isFinite(nowMs)) {
    return 'Never';
  }
  const diffDays = Math.floor((nowMs - targetMs) / MS_PER_DAY);
  if (diffDays <= 0) {
    return 'Today';
  }
  if (diffDays < 7) {
    return `${diffDays}d ago`;
  }
  return `${Math.floor(diffDays / 7)}w ago`;
}
