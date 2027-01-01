import { describe, expect, it } from 'vitest';

import {
  cloneRoutineFromTemplate,
  computePlannedMuscleSets,
  countConsecutiveUnshuffledSessions,
  duplicateRoutine,
  formatRelativeDaysAgo,
  getSupersetGroupLabels,
  normalizeSupersetGroups,
  reorderRoutineItems,
  toggleSupersetLinkWithNext,
  ungroupSupersetSlot,
  validateRoutine,
} from '../index';
import type { Exercise, Routine, RoutineExercise, SlotChange, WorkoutSession } from '../types';

function makeSlot(overrides: Partial<RoutineExercise> = {}): RoutineExercise {
  return {
    slotId: 'slot-0',
    exerciseId: 'barbell-bench-press',
    orderIndex: 0,
    targetSets: 3,
    repRangeMin: 8,
    repRangeMax: 12,
    restSeconds: 90,
    isLockedByDefault: false,
    notes: '',
    ...overrides,
  };
}

function makeRoutine(overrides: Partial<Routine> = {}): Routine {
  return {
    id: 'routine-1',
    name: 'Push Day',
    description: 'Upper push focus',
    items: [makeSlot()],
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

function makeExercise(
  id: string,
  primaryMuscles: readonly string[],
  secondaryMuscles: readonly string[] = [],
): Exercise {
  return {
    id,
    name: id,
    aliases: [],
    primaryMuscles,
    secondaryMuscles,
    movementPattern: 'horizontal_push',
    equipment: 'barbell',
    mechanics: 'compound',
    laterality: 'bilateral',
    loadType: 'external',
    mediaFrames: [],
    isBundled: true,
    equivalenceFactors: {
      leverageLoadFactor: 1,
      stabilizationFactor: 1,
      unilateralFactor: 1,
      romWorkFactor: 1,
      loadMultiplier: 1,
      bodyweightRatio: 0,
    },
    substitutionEdges: [],
  };
}

function makeSession(
  id: string,
  completedAt: string | null,
  exerciseIds: readonly string[],
  options: {
    status?: WorkoutSession['status'];
    sourceRoutineId?: string | null;
    changes?: readonly SlotChange[];
  } = {},
): WorkoutSession {
  return {
    id,
    sourceRoutineId: options.sourceRoutineId === undefined ? 'routine-1' : options.sourceRoutineId,
    status: options.status ?? 'completed',
    startedAt: completedAt ?? '2026-12-01T10:00:00Z',
    completedAt,
    exercises: exerciseIds.map((exerciseId, orderIndex) => ({
      id: `${id}-ex-${orderIndex}`,
      exerciseId,
      orderIndex,
      sets: [],
      notes: '',
    })),
    totalVolumeKg: 0,
    dynamicismScore: null,
    shuffleMetadata: options.changes
      ? {
          intensity: 'balanced',
          seed: 'seed-1',
          engineSource: 'deterministic',
          appliedScope: 'one_time',
          changes: options.changes,
        }
      : null,
    notes: '',
  };
}

describe('routine domain helpers', () => {
  it('validates routine boundaries, RPE/RIR bounds, and slot uniqueness/contiguity', () => {
    expect(validateRoutine(makeRoutine({ items: [] }))).toEqual([]);
    expect(
      validateRoutine(
        makeRoutine({
          items: [
            makeSlot({
              slotId: 'a',
              orderIndex: 0,
              targetSets: 1,
              repRangeMin: 1,
              repRangeMax: 1,
              restSeconds: 0,
              targetRpe: 1,
              targetRir: 0,
            }),
            makeSlot({
              slotId: 'b',
              orderIndex: 1,
              targetSets: 20,
              repRangeMin: 100,
              repRangeMax: 100,
              restSeconds: 600,
              targetRpe: 10,
              targetRir: 5,
            }),
          ],
        }),
      ),
    ).toEqual([]);

    const invalid = makeRoutine({
      name: '   ',
      items: [
        makeSlot({
          slotId: 'dup',
          exerciseId: '',
          orderIndex: 0,
          targetSets: 0,
          repRangeMin: 12,
          repRangeMax: 8,
          restSeconds: 601,
          targetRpe: 11,
          targetRir: 6,
        }),
        makeSlot({
          slotId: 'dup',
          orderIndex: 2,
          targetSets: 21,
          repRangeMin: 0,
          repRangeMax: 101,
          restSeconds: -1,
        }),
      ],
    });

    const errors = validateRoutine(invalid);
    expect(errors.length).toBeGreaterThanOrEqual(10);
    expect(errors.some((msg) => msg.includes('Routine name'))).toBe(true);
    expect(errors.some((msg) => msg.includes('Duplicate slotId'))).toBe(true);
    expect(errors.some((msg) => msg.includes('exerciseId'))).toBe(true);
    expect(errors.some((msg) => msg.includes('orderIndex'))).toBe(true);
    expect(errors.some((msg) => msg.includes('targetSets'))).toBe(true);
    expect(errors.some((msg) => msg.includes('repRangeMin'))).toBe(true);
    expect(errors.some((msg) => msg.includes('repRangeMax must be greater'))).toBe(true);
    expect(errors.some((msg) => msg.includes('restSeconds'))).toBe(true);
    expect(errors.some((msg) => msg.includes('targetRpe'))).toBe(true);
    expect(errors.some((msg) => msg.includes('targetRir'))).toBe(true);
  });

  it('tallies planned working sets per primary muscle group only', () => {
    const exercisesById: Record<string, Exercise> = {
      bench: makeExercise('bench', ['chest'], ['triceps', 'shoulders']),
      incline: makeExercise('incline', ['chest', 'chest'], ['shoulders']),
      row: makeExercise('row', ['back', 'biceps'], ['rear_delts']),
    };

    const totals = computePlannedMuscleSets(
      [
        makeSlot({ slotId: 's0', exerciseId: 'bench', targetSets: 4 }),
        makeSlot({ slotId: 's1', exerciseId: 'incline', orderIndex: 1, targetSets: 3 }),
        makeSlot({ slotId: 's2', exerciseId: 'row', orderIndex: 2, targetSets: 5 }),
        makeSlot({ slotId: 's3', exerciseId: 'unknown', orderIndex: 3, targetSets: 4 }),
      ],
      exercisesById,
    );

    expect(totals).toEqual({
      chest: 7,
      back: 5,
      biceps: 5,
    });
  });

  it('clones templates and duplicates routines with fresh slotIds and no templateMetadata', () => {
    const template = makeRoutine({
      id: 'tpl-push',
      name: 'PPL Push',
      templateMetadata: {
        experienceLevel: 'intermediate',
        specialization: 'hypertrophy',
      },
      items: [
        makeSlot({ slotId: 'tpl-s0', orderIndex: 0, isLockedByDefault: true, targetRpe: 8 }),
        makeSlot({ slotId: 'tpl-s1', orderIndex: 1, isLockedByDefault: false }),
      ],
    });

    const cloned = cloneRoutineFromTemplate(
      template,
      'user-1',
      '2027-01-01T12:00:00Z',
      'My Push',
      (idx) => `fresh-${idx}`,
    );
    expect(cloned.id).toBe('user-1');
    expect(cloned.name).toBe('My Push');
    expect(cloned.createdAt).toBe('2027-01-01T12:00:00Z');
    expect(cloned.updatedAt).toBe('2027-01-01T12:00:00Z');
    expect('templateMetadata' in cloned).toBe(false);
    expect(cloned.items.map((item) => item.slotId)).toEqual(['fresh-0', 'fresh-1']);
    expect(cloned.items.every((item) => item.isLockedByDefault === false)).toBe(true);
    expect(cloned.items[0].targetRpe).toBe(8);
    expect(cloned.items[0]).not.toBe(template.items[0]);
    expect(template.templateMetadata).toBeDefined();
    expect(template.items[0].isLockedByDefault).toBe(true);

    const duplicated = duplicateRoutine(template, 'copy-1', '2027-01-02T12:00:00Z');
    expect(duplicated.name).toBe('PPL Push (Copy)');
    expect('templateMetadata' in duplicated).toBe(false);
    expect(duplicated.items.map((item) => item.slotId)).toEqual(['copy-1-slot-0', 'copy-1-slot-1']);
    expect(duplicated.items[0].isLockedByDefault).toBe(true);
    expect(duplicated.items[0]).not.toBe(template.items[0]);
  });

  it('reorders items immutably and normalizes orderIndex contiguously', () => {
    const original: readonly RoutineExercise[] = [
      makeSlot({ slotId: 'a', orderIndex: 0 }),
      makeSlot({ slotId: 'b', orderIndex: 1 }),
      makeSlot({ slotId: 'c', orderIndex: 2 }),
    ];

    const movedForward = reorderRoutineItems(original, 0, 2);
    expect(movedForward.map((item) => [item.slotId, item.orderIndex])).toEqual([
      ['b', 0],
      ['c', 1],
      ['a', 2],
    ]);
    expect(original.map((item) => [item.slotId, item.orderIndex])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
    ]);

    const movedBackward = reorderRoutineItems(movedForward, 2, 0);
    expect(movedBackward.map((item) => [item.slotId, item.orderIndex])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
    ]);

    expect(reorderRoutineItems([], 0, 1)).toEqual([]);
    const outOfBounds = reorderRoutineItems(original, 0, 9);
    expect(outOfBounds.map((item) => [item.slotId, item.orderIndex])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
    ]);
    expect(outOfBounds[0]).not.toBe(original[0]);
  });

  it('counts consecutive unshuffled completed sessions newest-first', () => {
    const sessions: readonly WorkoutSession[] = [
      // Unsorted order: older session listed first
      makeSession('s-old', '2026-12-01T10:00:00Z', ['bench', 'row']),
      // Stopped here when checking bench (swapped in)
      makeSession('s-swap-in', '2026-12-10T10:00:00Z', ['bench', 'row'], {
        changes: [
          {
            slotId: 'slot-0',
            originalExerciseId: 'incline-bench',
            proposedExerciseId: 'bench',
            changeType: 'swapped',
          },
        ],
      }),
      // Kept bench, another slot swapped -> does not break bench streak
      makeSession('s-other-swap', '2026-12-15T10:00:00Z', ['bench', 'pulldown'], {
        changes: [
          {
            slotId: 'slot-0',
            originalExerciseId: 'bench',
            proposedExerciseId: 'bench',
            changeType: 'kept',
          },
          {
            slotId: 'slot-1',
            originalExerciseId: 'row',
            proposedExerciseId: 'pulldown',
            changeType: 'swapped',
          },
        ],
      }),
      // Non-completed and other routine sessions ignored
      makeSession('s-wip', '2026-12-18T10:00:00Z', ['squat'], { status: 'in_progress' }),
      makeSession('s-other-rtn', '2026-12-19T10:00:00Z', ['squat'], {
        sourceRoutineId: 'routine-2',
      }),
      // Newest completed session for routine-1
      makeSession('s-latest', '2026-12-20T10:00:00Z', ['bench', 'pulldown']),
    ];

    expect(countConsecutiveUnshuffledSessions('bench', sessions, 'routine-1')).toBe(2);
    expect(countConsecutiveUnshuffledSessions('pulldown', sessions, 'routine-1')).toBe(1);
    expect(countConsecutiveUnshuffledSessions('row', sessions, 'routine-1')).toBe(0);
    // Without routineId filter, s-other-rtn (missing bench) stops the streak immediately
    expect(countConsecutiveUnshuffledSessions('bench', sessions)).toBe(1);
  });

  it('formats relative days ago deterministically', () => {
    const nowIso = '2027-01-01T12:00:00Z';
    expect(formatRelativeDaysAgo(null, nowIso)).toBe('Never');
    expect(formatRelativeDaysAgo('not-a-date', nowIso)).toBe('Never');
    expect(formatRelativeDaysAgo('2027-01-01T08:00:00Z', nowIso)).toBe('Today');
    expect(formatRelativeDaysAgo('2027-01-02T12:00:00Z', nowIso)).toBe('Today');
    expect(formatRelativeDaysAgo('2026-12-30T12:00:00Z', nowIso)).toBe('2d ago');
    expect(formatRelativeDaysAgo('2026-12-26T12:00:00Z', nowIso)).toBe('6d ago');
    expect(formatRelativeDaysAgo('2026-12-25T12:00:00Z', nowIso)).toBe('1w ago');
    expect(formatRelativeDaysAgo('2026-12-11T12:00:00Z', nowIso)).toBe('3w ago');
  });

  it('normalizes superset groups, omits orphan/blank keys, and disambiguates split duplicate runs', () => {
    const items: readonly RoutineExercise[] = [
      makeSlot({ slotId: 'a', orderIndex: 5, supersetGroupId: 'g1' }),
      makeSlot({ slotId: 'b', orderIndex: 9, supersetGroupId: 'g1' }),
      makeSlot({ slotId: 'c', orderIndex: 2, supersetGroupId: '   ' }),
      makeSlot({ slotId: 'd', orderIndex: 4, supersetGroupId: 'orphan' }),
      makeSlot({ slotId: 'e', orderIndex: 7, supersetGroupId: 'g1' }),
      makeSlot({ slotId: 'f', orderIndex: 8, supersetGroupId: 'g1' }),
      makeSlot({ slotId: 'g', orderIndex: 10, supersetGroupId: 'g1-b' }),
      makeSlot({ slotId: 'h', orderIndex: 11, supersetGroupId: 'g1-b' }),
    ];

    const normalized = normalizeSupersetGroups(items);
    expect(normalized.map((item) => item.orderIndex)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(normalized.map((item) => item.supersetGroupId)).toEqual([
      'g1',
      'g1',
      undefined,
      undefined,
      'g1-c',
      'g1-c',
      'g1-b',
      'g1-b',
    ]);
    expect('supersetGroupId' in normalized[2]).toBe(false);
    expect('supersetGroupId' in normalized[3]).toBe(false);
    expect(normalizeSupersetGroups([])).toEqual([]);
  });

  it('links, merges adjacent runs, and unlinks boundaries with toggleSupersetLinkWithNext', () => {
    let seq = 0;
    const nextId = () => {
      seq += 1;
      return `ss-${seq}`;
    };

    const base: readonly RoutineExercise[] = [
      makeSlot({ slotId: 's0', orderIndex: 0 }),
      makeSlot({ slotId: 's1', orderIndex: 1 }),
      makeSlot({ slotId: 's2', orderIndex: 2 }),
      makeSlot({ slotId: 's3', orderIndex: 3 }),
    ];

    // Link [0,1] -> ss-1, link [2,3] -> ss-2
    const twoPairs = toggleSupersetLinkWithNext(
      toggleSupersetLinkWithNext(base, 0, nextId),
      2,
      nextId,
    );
    expect(twoPairs.map((item) => item.supersetGroupId)).toEqual(['ss-1', 'ss-1', 'ss-2', 'ss-2']);

    // Merge adjacent runs at index 1 -> absorbs right run into ss-1
    const merged = toggleSupersetLinkWithNext(twoPairs, 1, nextId);
    expect(merged.map((item) => item.supersetGroupId)).toEqual(['ss-1', 'ss-1', 'ss-1', 'ss-1']);

    // Unlink middle boundary (index 1) -> suffix has length 2, gets fresh ss-3
    const splitMid = toggleSupersetLinkWithNext(merged, 1, nextId);
    expect(splitMid.map((item) => item.supersetGroupId)).toEqual(['ss-1', 'ss-1', 'ss-3', 'ss-3']);

    // Unlink 2-slot pair -> both become singletons and lose supersetGroupId
    const unlinkedLeft = toggleSupersetLinkWithNext(splitMid, 0, nextId);
    expect(unlinkedLeft.map((item) => item.supersetGroupId)).toEqual([
      undefined,
      undefined,
      'ss-3',
      'ss-3',
    ]);
    expect('supersetGroupId' in unlinkedLeft[0]).toBe(false);
    expect('supersetGroupId' in unlinkedLeft[1]).toBe(false);

    // Out-of-bounds index still returns normalized copy
    expect(
      toggleSupersetLinkWithNext(unlinkedLeft, 3, nextId).map((i) => i.supersetGroupId),
    ).toEqual([undefined, undefined, 'ss-3', 'ss-3']);
  });

  it('normalizes supersets when reorderRoutineItems breaks a run or splits non-adjacent pairs', () => {
    const quadRun: readonly RoutineExercise[] = [
      makeSlot({ slotId: 'a', orderIndex: 0, supersetGroupId: 'g1' }),
      makeSlot({ slotId: 'b', orderIndex: 1, supersetGroupId: 'g1' }),
      makeSlot({ slotId: 'c', orderIndex: 2, supersetGroupId: 'g1' }),
      makeSlot({ slotId: 'd', orderIndex: 3, supersetGroupId: 'g1' }),
      makeSlot({ slotId: 'x', orderIndex: 4 }),
    ];

    // Move 'x' into index 2 -> [a(g1), b(g1), x, c(g1-b), d(g1-b)]
    const split = reorderRoutineItems(quadRun, 4, 2);
    expect(split.map((i) => [i.slotId, i.supersetGroupId])).toEqual([
      ['a', 'g1'],
      ['b', 'g1'],
      ['x', undefined],
      ['c', 'g1-b'],
      ['d', 'g1-b'],
    ]);

    // Move 'a' to the end -> 'b' becomes singleton and loses supersetGroupId
    const broken = reorderRoutineItems(split, 0, 4);
    expect(broken.map((i) => [i.slotId, i.supersetGroupId])).toEqual([
      ['b', undefined],
      ['x', undefined],
      ['c', 'g1-b'],
      ['d', 'g1-b'],
      ['a', undefined],
    ]);
    expect('supersetGroupId' in broken[0]).toBe(false);
    expect('supersetGroupId' in broken[4]).toBe(false);
  });

  it('ungroups a single slot and cleans up any orphaned neighbor', () => {
    const trio: readonly RoutineExercise[] = [
      makeSlot({ slotId: 's0', orderIndex: 0, supersetGroupId: 'g1' }),
      makeSlot({ slotId: 's1', orderIndex: 1, supersetGroupId: 'g1' }),
      makeSlot({ slotId: 's2', orderIndex: 2, supersetGroupId: 'g1' }),
    ];

    const dropMiddle = ungroupSupersetSlot(trio, 's1');
    expect(dropMiddle.map((i) => i.supersetGroupId)).toEqual([undefined, undefined, undefined]);
    expect('supersetGroupId' in dropMiddle[0]).toBe(false);

    const dropFirst = ungroupSupersetSlot(trio, 's0');
    expect(dropFirst.map((i) => i.supersetGroupId)).toEqual([undefined, 'g1', 'g1']);
  });

  it('labels contiguous superset runs A..Z and then 27+', () => {
    const items: { readonly supersetGroupId?: string }[] = [];
    for (let i = 0; i < 27; i += 1) {
      items.push({ supersetGroupId: `grp-${i}` }, { supersetGroupId: `grp-${i}` });
    }
    items.push({ supersetGroupId: 'orphan' });

    const labels = getSupersetGroupLabels(items);
    expect(labels['grp-0']).toBe('Superset A');
    expect(labels['grp-25']).toBe('Superset Z');
    expect(labels['grp-26']).toBe('Superset 27');
    expect(labels['orphan']).toBeUndefined();
  });
});
