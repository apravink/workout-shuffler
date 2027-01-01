import { describe, expect, it } from 'vitest';

import { buildExerciseTrendSeries, buildRoutineTrendSeries, downsampleTrendPoints } from '../index';
import type { Exercise, LoggedSet, SlotChange, WorkoutSession } from '../types';

function makeExercise(
  id: string,
  overrides: {
    laterality?: Exercise['laterality'];
    loadType?: Exercise['loadType'];
    loadMultiplier?: 1 | 2;
    bodyweightRatio?: number;
    loggingUnit?: 'reps' | 'seconds' | 'meters';
  } = {},
): Exercise {
  return {
    id,
    name: id,
    aliases: [],
    primaryMuscles: ['chest'],
    secondaryMuscles: [],
    movementPattern: 'horizontal_push',
    equipment: 'dumbbell',
    mechanics: 'compound',
    laterality: overrides.laterality ?? 'bilateral',
    loadType: overrides.loadType ?? 'external',
    mediaFrames: [],
    isBundled: true,
    equivalenceFactors: {
      leverageLoadFactor: 1,
      stabilizationFactor: 1,
      unilateralFactor: 1,
      romWorkFactor: 1,
      loadMultiplier: overrides.loadMultiplier ?? 1,
      bodyweightRatio: overrides.bodyweightRatio ?? 0,
      ...(overrides.loggingUnit !== undefined ? { loggingUnit: overrides.loggingUnit } : {}),
    },
    substitutionEdges: [],
  };
}

function makeSet(
  id: string,
  weightKg: number,
  reps: number,
  overrides: Partial<LoggedSet> = {},
): LoggedSet {
  return {
    id,
    sessionExerciseId: 'se-0',
    setIndex: 0,
    weightKg,
    reps,
    completed: true,
    completedAt: '2026-12-01T10:00:00Z',
    notes: '',
    ...overrides,
  };
}

function makeSession(
  id: string,
  startedAt: string,
  completedAt: string | null,
  exercises: WorkoutSession['exercises'],
  overrides: {
    status?: WorkoutSession['status'];
    sourceRoutineId?: string | null;
    totalVolumeKg?: number;
    dynamicismScore?: number | null;
    changes?: readonly SlotChange[];
  } = {},
): WorkoutSession {
  return {
    id,
    sourceRoutineId: overrides.sourceRoutineId === undefined ? 'rtn-1' : overrides.sourceRoutineId,
    status: overrides.status ?? 'completed',
    startedAt,
    completedAt,
    exercises,
    totalVolumeKg: overrides.totalVolumeKg ?? 0,
    dynamicismScore: overrides.dynamicismScore === undefined ? 65 : overrides.dynamicismScore,
    shuffleMetadata: overrides.changes
      ? {
          intensity: 'balanced',
          seed: 'seed-1',
          engineSource: 'deterministic',
          appliedScope: 'one_time',
          changes: overrides.changes,
        }
      : null,
    notes: '',
  };
}

describe('exerciseTrends domain helpers', () => {
  it('sorts exercise trends oldest-to-newest with tie-breaks, unilateral doubling, multi-block volume, and shuffle markers', () => {
    const exercisesById: Record<string, Exercise> = {
      bench: makeExercise('bench'),
      'uni-press': makeExercise('uni-press', { laterality: 'unilateral' }),
    };

    const sessions: readonly WorkoutSession[] = [
      // Later session listed first
      makeSession(
        's-late',
        '2026-12-05T10:00:00Z',
        '2026-12-05T11:00:00Z',
        [
          {
            id: 'e1',
            exerciseId: 'bench',
            orderIndex: 0,
            sets: [
              makeSet('1', 60, 10),
              makeSet('2', 100, 10, { completed: false }),
              makeSet('3', 100, 0),
              makeSet('4', 100, Number.NaN),
            ],
            notes: '',
          },
          {
            id: 'e2',
            exerciseId: 'bench',
            orderIndex: 1,
            sets: [makeSet('5', 80, 5)],
            notes: '',
          },
        ],
        {
          changes: [
            {
              slotId: 'slot-0',
              originalExerciseId: 'incline-press',
              proposedExerciseId: 'bench',
              changeType: 'superset_swap',
            },
          ],
        },
      ),
      // Tie-break on performedAt -> startedAt ASC -> sessionId ASC
      makeSession(
        's-tie-b',
        '2026-12-01T09:00:00Z',
        '2026-12-01T10:00:00Z',
        [
          {
            id: 'eb',
            exerciseId: 'bench',
            orderIndex: 0,
            sets: [makeSet('sb', 50, 10)],
            notes: '',
          },
        ],
        {
          changes: [
            {
              slotId: 'slot-0',
              originalExerciseId: 'bench',
              proposedExerciseId: 'db-press',
              changeType: 'swapped',
            },
          ],
        },
      ),
      makeSession(
        's-tie-a',
        '2026-12-01T09:00:00Z',
        '2026-12-01T10:00:00Z',
        [
          {
            id: 'ea',
            exerciseId: 'bench',
            orderIndex: 0,
            sets: [makeSet('sa', 40, 10)],
            notes: '',
          },
        ],
        {
          changes: [
            {
              slotId: 'slot-0',
              originalExerciseId: 'row',
              proposedExerciseId: 'pulldown',
              changeType: 'swapped',
            },
          ],
        },
      ),
      // Ignored: in_progress or no valid completed sets
      makeSession(
        's-wip',
        '2026-12-02T10:00:00Z',
        null,
        [
          {
            id: 'ew',
            exerciseId: 'bench',
            orderIndex: 0,
            sets: [makeSet('sw', 100, 5)],
            notes: '',
          },
        ],
        { status: 'in_progress' },
      ),
      makeSession('s-empty', '2026-12-03T10:00:00Z', '2026-12-03T11:00:00Z', [
        {
          id: 'ee',
          exerciseId: 'bench',
          orderIndex: 0,
          sets: [makeSet('se', 100, 0), makeSet('sf', 100, 5, { completed: false })],
          notes: '',
        },
      ]),
      // Earlier startedAt wins tie-break on performedAt
      makeSession('s-tie-early', '2026-12-01T08:00:00Z', '2026-12-01T10:00:00Z', [
        {
          id: 'ee0',
          exerciseId: 'bench',
          orderIndex: 0,
          sets: [makeSet('s0', 30, 10)],
          notes: '',
        },
      ]),
    ];

    const series = buildExerciseTrendSeries('bench', sessions, exercisesById);
    expect(series.map((p) => p.sessionId)).toEqual(['s-tie-early', 's-tie-a', 's-tie-b', 's-late']);
    expect(series.map((p) => p.isShuffleTransition)).toEqual([false, false, true, true]);
    // s-late: block1 60x10 (600, e1RM 80) + block2 80x5 (400, e1RM 93.333...)
    expect(series[3].totalVolumeKg).toBeCloseTo(1000, 6);
    expect(series[3].bestE1rmKg).toBeCloseTo(80 * (1 + 5 / 30), 6);

    const uniSeries = buildExerciseTrendSeries(
      'uni-press',
      [
        makeSession('s-uni', '2026-12-06T10:00:00Z', '2026-12-06T11:00:00Z', [
          {
            id: 'eu',
            exerciseId: 'uni-press',
            orderIndex: 0,
            sets: [
              makeSet('u1', 20, 10, { side: 'left' }),
              makeSet('u2', 20, 10, { side: 'right' }),
            ],
            notes: '',
          },
        ]),
      ],
      exercisesById,
    );
    expect(uniSeries).toHaveLength(1);
    expect(uniSeries[0].totalVolumeKg).toBeCloseTo(400, 6);
    expect(uniSeries[0].bestE1rmKg).toBeCloseTo(40 * (1 + 10 / 30), 6);
  });

  it('returns null bestE1rmKg for non-reps logging units while keeping volume', () => {
    const exercisesById: Record<string, Exercise> = {
      plank: makeExercise('plank', {
        loadType: 'bodyweight',
        bodyweightRatio: 0.6,
        loggingUnit: 'seconds',
      }),
      carry: makeExercise('carry', { loggingUnit: 'meters' }),
    };

    const sessions: readonly WorkoutSession[] = [
      makeSession('s-1', '2026-12-01T10:00:00Z', '2026-12-01T10:30:00Z', [
        {
          id: 'ep',
          exerciseId: 'plank',
          orderIndex: 0,
          sets: [makeSet('p1', 0, 60)],
          notes: '',
        },
        {
          id: 'ec',
          exerciseId: 'carry',
          orderIndex: 1,
          sets: [makeSet('c1', 24, 40)],
          notes: '',
        },
      ]),
    ];

    const plank = buildExerciseTrendSeries('plank', sessions, exercisesById, 80);
    expect(plank).toHaveLength(1);
    expect(plank[0].bestE1rmKg).toBeNull();
    expect(plank[0].totalVolumeKg).toBeCloseTo(48 * 60, 6);

    const carry = buildExerciseTrendSeries('carry', sessions, exercisesById, 80);
    expect(carry).toHaveLength(1);
    expect(carry[0].bestE1rmKg).toBeNull();
    expect(carry[0].totalVolumeKg).toBeCloseTo(24 * 40, 6);
  });

  it('filters routine trends to completed sessions and optional routineId oldest-to-newest', () => {
    const sessions: readonly WorkoutSession[] = [
      makeSession('r1-late', '2026-12-10T10:00:00Z', '2026-12-10T11:00:00Z', [], {
        sourceRoutineId: 'rtn-1',
        totalVolumeKg: 5200,
        dynamicismScore: 72,
        changes: [
          {
            slotId: 'slot-1',
            originalExerciseId: 'a',
            proposedExerciseId: 'b',
            changeType: 'swapped',
          },
        ],
      }),
      makeSession('r2', '2026-12-05T10:00:00Z', '2026-12-05T11:00:00Z', [], {
        sourceRoutineId: 'rtn-2',
        totalVolumeKg: 3100,
        dynamicismScore: 44,
      }),
      makeSession('r1-wip', '2026-12-06T10:00:00Z', null, [], {
        status: 'in_progress',
        sourceRoutineId: 'rtn-1',
      }),
      makeSession('r1-early', '2026-12-01T10:00:00Z', '2026-12-01T11:00:00Z', [], {
        sourceRoutineId: 'rtn-1',
        totalVolumeKg: 4800,
        dynamicismScore: null,
      }),
    ];

    const filtered = buildRoutineTrendSeries(sessions, 'rtn-1');
    expect(filtered.map((p) => p.sessionId)).toEqual(['r1-early', 'r1-late']);
    expect(filtered.map((p) => p.isShuffleTransition)).toEqual([false, true]);
    expect(filtered[0].dynamicismScore).toBeNull();
    expect(filtered[1].totalVolumeKg).toBe(5200);

    const allCompleted = buildRoutineTrendSeries(sessions, null);
    expect(allCompleted.map((p) => p.sessionId)).toEqual(['r1-early', 'r2', 'r1-late']);
    expect(buildRoutineTrendSeries(sessions, '').map((p) => p.sessionId)).toEqual([
      'r1-early',
      'r2',
      'r1-late',
    ]);
  });

  it('downsamples 120 points preserving first, last, shuffle transitions, peaks, and chronological order', () => {
    const points = Array.from({ length: 120 }, (_, idx) => {
      let value = 100;
      if (idx === 23) {
        value = 260;
      } else if (idx === 87) {
        value = 15;
      }
      return {
        idx,
        value,
        isShuffleTransition: idx === 10 || idx === 60 || idx === 100,
      };
    });

    const sampled = downsampleTrendPoints(points, 24, (p) => p.value);
    expect(sampled).toHaveLength(24);

    const sampledIndices = sampled.map((p) => p.idx);
    expect(sampledIndices[0]).toBe(0);
    expect(sampledIndices[sampledIndices.length - 1]).toBe(119);
    // All shuffle transitions retained
    expect(sampledIndices).toContain(10);
    expect(sampledIndices).toContain(60);
    expect(sampledIndices).toContain(100);
    // Peak and valley retained
    expect(sampledIndices).toContain(23);
    expect(sampledIndices).toContain(87);
    // Strictly increasing, zero duplicates
    for (let i = 1; i < sampledIndices.length; i += 1) {
      expect(sampledIndices[i]).toBeGreaterThan(sampledIndices[i - 1]);
    }
  });

  it('handles edge cases in downsampleTrendPoints including excess shuffle transitions', () => {
    const manyShuffles = Array.from({ length: 20 }, (_, idx) => ({
      idx,
      value: idx * 10,
      isShuffleTransition: idx % 2 === 0,
    }));

    expect(downsampleTrendPoints(manyShuffles, 0, (p) => p.value)).toEqual([]);
    expect(downsampleTrendPoints(manyShuffles, -5, (p) => p.value)).toEqual([]);
    expect(downsampleTrendPoints(manyShuffles, 25, (p) => p.value)).toBe(manyShuffles);

    const capped = downsampleTrendPoints(manyShuffles, 5, (p) => p.value);
    expect(capped).toHaveLength(5);
    expect(capped[0].idx).toBe(0);
    expect(capped[capped.length - 1].idx).toBe(19);
    expect(capped.slice(1, -1).every((p) => p.isShuffleTransition)).toBe(true);
    expect(new Set(capped.map((p) => p.idx)).size).toBe(5);
  });
});
