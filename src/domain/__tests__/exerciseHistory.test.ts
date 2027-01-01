import { describe, expect, it } from 'vitest';

import {
  buildExerciseHistory,
  computeExercisePersonalBest,
  formatExerciseHistorySet,
} from '../exerciseHistory';
import type { Exercise, LoggedSet, Routine, SessionExercise, WorkoutSession } from '../types';

function makeSet(overrides: Partial<LoggedSet> & Pick<LoggedSet, 'id' | 'setIndex'>): LoggedSet {
  return {
    sessionExerciseId: 'se-1',
    weightKg: 60,
    reps: 8,
    completed: true,
    completedAt: '2026-05-01T10:30:00Z',
    notes: '',
    ...overrides,
  };
}

function makeSessionExercise(
  overrides: Partial<SessionExercise> & Pick<SessionExercise, 'id' | 'exerciseId' | 'orderIndex'>,
): SessionExercise {
  return {
    sets: [],
    notes: '',
    ...overrides,
  };
}

function makeSession(
  overrides: Partial<WorkoutSession> & Pick<WorkoutSession, 'id'>,
): WorkoutSession {
  return {
    sourceRoutineId: null,
    status: 'completed',
    startedAt: '2026-05-01T10:00:00Z',
    completedAt: '2026-05-01T10:45:00Z',
    exercises: [],
    totalVolumeKg: 0,
    dynamicismScore: null,
    shuffleMetadata: null,
    notes: '',
    ...overrides,
  };
}

function makeRoutine(id: string, name: string): Routine {
  return {
    id,
    name,
    description: '',
    items: [],
    createdAt: '2026-04-01T00:00:00Z',
    updatedAt: '2026-04-01T00:00:00Z',
  };
}

describe('exerciseHistory', () => {
  it('returns an empty array when no matching history exists', () => {
    const unrelated = makeSession({
      id: 's-1',
      exercises: [
        makeSessionExercise({
          id: 'se-1',
          exerciseId: 'deadlift',
          orderIndex: 0,
          sets: [makeSet({ id: 'set-1', setIndex: 0 })],
        }),
      ],
    });

    expect(buildExerciseHistory('bench-press', [])).toEqual([]);
    expect(buildExerciseHistory('bench-press', [unrelated])).toEqual([]);
  });

  it('orders entries newest-first with deterministic UTF-16 tie-breaking', () => {
    const sessions: WorkoutSession[] = [
      makeSession({
        id: 'B',
        startedAt: '2026-05-02T09:00:00Z',
        completedAt: '2026-05-02T10:00:00Z',
        exercises: [
          makeSessionExercise({
            id: 'se-1',
            exerciseId: 'squat',
            orderIndex: 0,
            sets: [makeSet({ id: 'st-1', setIndex: 0 })],
          }),
        ],
      }),
      makeSession({
        id: 'a',
        startedAt: '2026-05-02T09:00:00Z',
        completedAt: '2026-05-02T10:00:00Z',
        exercises: [
          makeSessionExercise({
            id: 'se-2',
            exerciseId: 'squat',
            orderIndex: 0,
            sets: [makeSet({ id: 'st-2', setIndex: 0 })],
          }),
        ],
      }),
      makeSession({
        id: 'newer-start',
        startedAt: '2026-05-02T09:30:00Z',
        completedAt: '2026-05-02T10:00:00Z',
        exercises: [
          makeSessionExercise({
            id: 'se-3',
            exerciseId: 'squat',
            orderIndex: 0,
            sets: [makeSet({ id: 'st-3', setIndex: 0 })],
          }),
        ],
      }),
      makeSession({
        id: 'oldest',
        startedAt: '2026-04-30T08:00:00Z',
        completedAt: null,
        exercises: [
          makeSessionExercise({
            id: 'se-4',
            exerciseId: 'squat',
            orderIndex: 0,
            sets: [makeSet({ id: 'st-4', setIndex: 0 })],
          }),
        ],
      }),
      makeSession({
        id: 'newest',
        startedAt: '2026-05-03T08:00:00Z',
        completedAt: '2026-05-03T09:00:00Z',
        exercises: [
          makeSessionExercise({
            id: 'se-5',
            exerciseId: 'squat',
            orderIndex: 0,
            sets: [makeSet({ id: 'st-5', setIndex: 0 })],
          }),
        ],
      }),
    ];

    const entries = buildExerciseHistory('squat', sessions);
    expect(entries.map((e) => e.sessionId)).toEqual(['newest', 'newer-start', 'a', 'B', 'oldest']);
    expect(entries[4].performedAt).toBe('2026-04-30T08:00:00Z');
  });

  it('skips non-completed sessions, uncompleted sets, and sessions with zero completed sets', () => {
    const sessions: WorkoutSession[] = [
      makeSession({
        id: 'in-progress',
        status: 'in_progress',
        exercises: [
          makeSessionExercise({
            id: 'se-1',
            exerciseId: 'row',
            orderIndex: 0,
            sets: [makeSet({ id: 'st-1', setIndex: 0, completed: true })],
          }),
        ],
      }),
      makeSession({
        id: 'abandoned',
        status: 'abandoned',
        exercises: [
          makeSessionExercise({
            id: 'se-2',
            exerciseId: 'row',
            orderIndex: 0,
            sets: [makeSet({ id: 'st-2', setIndex: 0, completed: true })],
          }),
        ],
      }),
      makeSession({
        id: 'completed-no-completed-sets',
        status: 'completed',
        exercises: [
          makeSessionExercise({
            id: 'se-3',
            exerciseId: 'row',
            orderIndex: 0,
            sets: [makeSet({ id: 'st-3', setIndex: 0, completed: false })],
          }),
        ],
      }),
      makeSession({
        id: 'completed-mixed',
        status: 'completed',
        exercises: [
          makeSessionExercise({
            id: 'se-4',
            exerciseId: 'row',
            orderIndex: 0,
            sets: [
              makeSet({ id: 'st-4', setIndex: 0, completed: false }),
              makeSet({ id: 'st-5', setIndex: 1, completed: true, reps: 10 }),
            ],
          }),
        ],
      }),
    ];

    const entries = buildExerciseHistory('row', sessions);
    expect(entries).toHaveLength(1);
    expect(entries[0].sessionId).toBe('completed-mixed');
    expect(entries[0].sets).toHaveLength(1);
    expect(entries[0].sets[0].id).toBe('st-5');
    expect(entries[0].sets[0].displayIndex).toBe(1);
  });

  it('merges duplicate SessionExercise blocks sequentially and normalizes weightGrams and optional fields', () => {
    const firstBlock = makeSessionExercise({
      id: 'se-z',
      exerciseId: 'curl',
      orderIndex: 2,
      sets: [
        makeSet({ id: 's-b', setIndex: 0, weightKg: 20, reps: 10, rpe: 8 }),
        makeSet({
          id: 's-a',
          setIndex: 0,
          weightKg: 17.5,
          weightGrams: 17501,
          reps: 12,
          side: 'left',
        }),
      ],
    });
    const secondBlock = makeSessionExercise({
      id: 'se-a',
      exerciseId: 'curl',
      orderIndex: 2,
      sets: [makeSet({ id: 's-c', setIndex: 1, weightKg: 15, reps: 15 })],
    });
    const earliestBlock = makeSessionExercise({
      id: 'se-early',
      exerciseId: 'curl',
      orderIndex: 0,
      sets: [makeSet({ id: 's-0', setIndex: 0, weightKg: 12.5, reps: 12, side: 'right', rpe: 7 })],
    });

    const session = makeSession({
      id: 'sess-1',
      exercises: [firstBlock, secondBlock, earliestBlock],
    });

    const entries = buildExerciseHistory('curl', [session]);
    expect(entries).toHaveLength(1);
    expect(entries[0].sets).toEqual([
      {
        id: 's-0',
        displayIndex: 1,
        weightKg: 12.5,
        weightGrams: 12500,
        reps: 12,
        rpe: 7,
        side: 'right',
      },
      {
        id: 's-c',
        displayIndex: 2,
        weightKg: 15,
        weightGrams: 15000,
        reps: 15,
      },
      {
        id: 's-a',
        displayIndex: 3,
        weightKg: 17.5,
        weightGrams: 17501,
        reps: 12,
        side: 'left',
      },
      {
        id: 's-b',
        displayIndex: 4,
        weightKg: 20,
        weightGrams: 20000,
        reps: 10,
        rpe: 8,
      },
    ]);
    expect('rpe' in entries[0].sets[1]).toBe(false);
    expect('side' in entries[0].sets[1]).toBe(false);
    // Input order must not be mutated.
    expect(session.exercises.map((e) => e.id)).toEqual(['se-z', 'se-a', 'se-early']);
    expect(firstBlock.sets.map((s) => s.id)).toEqual(['s-b', 's-a']);
  });

  it('resolves routineName safely including null, unknown, and prototype keys', () => {
    const routinesById: Record<string, Routine> = {
      'r-push': makeRoutine('r-push', 'Push Day A'),
    };
    const makeWithRoutine = (id: string, sourceRoutineId: string | null, day: string) =>
      makeSession({
        id,
        sourceRoutineId,
        completedAt: `2026-05-${day}T10:00:00Z`,
        exercises: [
          makeSessionExercise({
            id: `se-${id}`,
            exerciseId: 'bench',
            orderIndex: 0,
            sets: [makeSet({ id: `st-${id}`, setIndex: 0 })],
          }),
        ],
      });

    const sessions = [
      makeWithRoutine('s-known', 'r-push', '04'),
      makeWithRoutine('s-null', null, '03'),
      makeWithRoutine('s-unknown', 'r-missing', '02'),
      makeWithRoutine('s-proto', 'toString', '01'),
    ];

    expect(buildExerciseHistory('bench', sessions, routinesById).map((e) => e.routineName)).toEqual(
      ['Push Day A', null, null, null],
    );
    expect(buildExerciseHistory('bench', [sessions[0]])[0].routineName).toBeNull();
  });

  it('formats sets across kg, lb, bodyweight, seconds, meters, and optional RPE', () => {
    expect(formatExerciseHistorySet({ weightKg: 100, reps: 5 }, 'kg')).toBe('100 kg × 5');
    expect(formatExerciseHistorySet({ weightKg: 60, reps: 8, rpe: 8.5 }, 'lb')).toBe(
      '132.3 lb × 8 · RPE 8.5',
    );
    expect(formatExerciseHistorySet({ weightKg: 0, reps: 12 }, 'kg')).toBe('BW × 12');
    expect(formatExerciseHistorySet({ weightKg: 0, reps: 12, rpe: 9 }, 'lb', 'reps')).toBe(
      'BW × 12 · RPE 9',
    );
    expect(formatExerciseHistorySet({ weightKg: 0, reps: 45 }, 'kg', 'seconds')).toBe('45s');
    expect(formatExerciseHistorySet({ weightKg: 20, reps: 30, rpe: 7 }, 'kg', 'seconds')).toBe(
      '20 kg × 30s · RPE 7',
    );
    expect(formatExerciseHistorySet({ weightKg: 0, reps: 100 }, 'kg', 'meters')).toBe('100m');
    expect(formatExerciseHistorySet({ weightKg: 40, reps: 50 }, 'kg', 'meters')).toBe(
      '40 kg × 50m',
    );
  });
});

function makeExercise(overrides: Partial<Exercise> & Pick<Exercise, 'id' | 'name'>): Exercise {
  return {
    aliases: [],
    primaryMuscles: ['chest'],
    secondaryMuscles: [],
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
      loggingUnit: 'reps',
    },
    substitutionEdges: [],
    ...overrides,
  };
}

describe('computeExercisePersonalBest', () => {
  it('selects the highest Epley 1RM across completed sessions and ignores incomplete data', () => {
    const bench = makeExercise({ id: 'bench', name: 'Bench Press' });
    const sessions: WorkoutSession[] = [
      makeSession({
        id: 's-heavy-single',
        completedAt: '2026-05-01T10:00:00Z',
        exercises: [
          makeSessionExercise({
            id: 'se-1',
            exerciseId: 'bench',
            orderIndex: 0,
            sets: [makeSet({ id: 'st-1', setIndex: 0, weightKg: 100, reps: 1 })],
          }),
        ],
      }),
      makeSession({
        id: 's-rep-pr',
        completedAt: '2026-05-05T10:00:00Z',
        exercises: [
          makeSessionExercise({
            id: 'se-2',
            exerciseId: 'bench',
            orderIndex: 0,
            sets: [
              makeSet({ id: 'st-2', setIndex: 0, weightKg: 90, reps: 5 }), // 90 * (1 + 5/30) = 105
              makeSet({ id: 'st-3', setIndex: 1, weightKg: 140, reps: 5, completed: false }),
            ],
          }),
        ],
      }),
      makeSession({
        id: 's-in-progress',
        status: 'in_progress',
        completedAt: null,
        exercises: [
          makeSessionExercise({
            id: 'se-3',
            exerciseId: 'bench',
            orderIndex: 0,
            sets: [makeSet({ id: 'st-4', setIndex: 0, weightKg: 160, reps: 5 })],
          }),
        ],
      }),
    ];

    const pb = computeExercisePersonalBest('bench', sessions, '2026-05-10T10:00:00Z', bench, 75);
    expect(pb).toEqual({
      bestE1rmKg: 105,
      sourceWeightKg: 90,
      sourceReps: 5,
      achievedAt: '2026-05-05T10:00:00Z',
      daysSince: 5,
      isBodyweightOnly: false,
    });
  });

  it('tie-breaks by highest sourceWeightKg, highest reps, then newest performedAt', () => {
    const dbRow = makeExercise({
      id: 'db-row',
      name: 'Single-Arm DB Row',
      laterality: 'unilateral',
    });
    const sessions: WorkoutSession[] = [
      // 60 x 10 -> 80 e1RM (lower weight than 80 x 1)
      makeSession({
        id: 's-1',
        completedAt: '2026-05-02T10:00:00Z',
        exercises: [
          makeSessionExercise({
            id: 'se-1',
            exerciseId: 'squat',
            orderIndex: 0,
            sets: [makeSet({ id: 'st-1', setIndex: 0, weightKg: 60, reps: 10 })],
          }),
        ],
      }),
      // 80 x 1 -> 80 e1RM (wins sourceWeightKg tie-break)
      makeSession({
        id: 's-2',
        completedAt: '2026-05-01T10:00:00Z',
        exercises: [
          makeSessionExercise({
            id: 'se-2',
            exerciseId: 'squat',
            orderIndex: 0,
            sets: [makeSet({ id: 'st-2', setIndex: 0, weightKg: 80, reps: 1 })],
          }),
        ],
      }),
      // Exact same weight & reps, newer date wins UTF-16 comparison.
      makeSession({
        id: 's-3',
        completedAt: '2026-05-08T10:00:00Z',
        exercises: [
          makeSessionExercise({
            id: 'se-3',
            exerciseId: 'squat',
            orderIndex: 0,
            sets: [makeSet({ id: 'st-3', setIndex: 0, weightKg: 80, reps: 1 })],
          }),
        ],
      }),
    ];

    expect(computeExercisePersonalBest('squat', sessions, '2026-05-09T10:00:00Z')).toEqual({
      bestE1rmKg: 80,
      sourceWeightKg: 80,
      sourceReps: 1,
      achievedAt: '2026-05-08T10:00:00Z',
      daysSince: 1,
      isBodyweightOnly: false,
    });

    // Unilateral single-side set doubles effective mass for e1RM consistency.
    const uniSession = makeSession({
      id: 's-uni',
      completedAt: '2026-05-08T12:00:00Z',
      exercises: [
        makeSessionExercise({
          id: 'se-uni',
          exerciseId: 'db-row',
          orderIndex: 0,
          sets: [makeSet({ id: 'st-uni', setIndex: 0, weightKg: 25, reps: 6, side: 'left' })],
        }),
      ],
    });
    expect(
      computeExercisePersonalBest('db-row', [uniSession], '2026-05-08T18:00:00Z', dbRow),
    ).toEqual({
      bestE1rmKg: 60,
      sourceWeightKg: 25,
      sourceReps: 6,
      achievedAt: '2026-05-08T12:00:00Z',
      daysSince: 0,
      isBodyweightOnly: false,
    });
  });

  it('computes bodyweight-only personal bests and clamps daysSince at zero', () => {
    const pullUp = makeExercise({
      id: 'pull-up',
      name: 'Pull-Up',
      loadType: 'bodyweight',
      equivalenceFactors: {
        leverageLoadFactor: 1,
        stabilizationFactor: 1,
        unilateralFactor: 1,
        romWorkFactor: 1,
        loadMultiplier: 1,
        bodyweightRatio: 1,
        loggingUnit: 'reps',
      },
    });
    const session = makeSession({
      id: 's-bw',
      completedAt: '2026-05-10T10:00:00Z',
      exercises: [
        makeSessionExercise({
          id: 'se-bw',
          exerciseId: 'pull-up',
          orderIndex: 0,
          sets: [makeSet({ id: 'st-bw', setIndex: 0, weightKg: 0, reps: 10 })],
        }),
      ],
    });

    const futurePb = computeExercisePersonalBest(
      'pull-up',
      [session],
      '2026-05-13T09:59:59Z',
      pullUp,
      75,
    );
    expect(futurePb).toEqual({
      bestE1rmKg: 100,
      sourceWeightKg: 0,
      sourceReps: 10,
      achievedAt: '2026-05-10T10:00:00Z',
      daysSince: 2,
      isBodyweightOnly: true,
    });

    const clampedPb = computeExercisePersonalBest(
      'pull-up',
      [session],
      '2026-05-09T00:00:00Z',
      pullUp,
      75,
    );
    expect(clampedPb?.daysSince).toBe(0);
  });

  it('returns null for empty sessions, missing positive sets, and non-rep logging units', () => {
    const plank = makeExercise({
      id: 'plank',
      name: 'Plank',
      equivalenceFactors: {
        leverageLoadFactor: 1,
        stabilizationFactor: 1,
        unilateralFactor: 1,
        romWorkFactor: 1,
        loadMultiplier: 1,
        bodyweightRatio: 0.5,
        loggingUnit: 'seconds',
      },
    });
    const carry = makeExercise({
      id: 'carry',
      name: 'Farmer Carry',
      equivalenceFactors: {
        leverageLoadFactor: 1,
        stabilizationFactor: 1,
        unilateralFactor: 1,
        romWorkFactor: 1,
        loadMultiplier: 2,
        bodyweightRatio: 0,
        loggingUnit: 'meters',
      },
    });
    const session = makeSession({
      id: 's-non-rep',
      exercises: [
        makeSessionExercise({
          id: 'se-1',
          exerciseId: 'plank',
          orderIndex: 0,
          sets: [makeSet({ id: 'st-1', setIndex: 0, weightKg: 0, reps: 60 })],
        }),
        makeSessionExercise({
          id: 'se-2',
          exerciseId: 'carry',
          orderIndex: 1,
          sets: [makeSet({ id: 'st-2', setIndex: 0, weightKg: 30, reps: 40 })],
        }),
        makeSessionExercise({
          id: 'se-3',
          exerciseId: 'bw-no-ex',
          orderIndex: 2,
          sets: [makeSet({ id: 'st-3', setIndex: 0, weightKg: 0, reps: 10 })],
        }),
      ],
    });

    expect(computeExercisePersonalBest('bench', [], '2026-05-10T00:00:00Z')).toBeNull();
    expect(
      computeExercisePersonalBest('plank', [session], '2026-05-10T00:00:00Z', plank),
    ).toBeNull();
    expect(
      computeExercisePersonalBest('carry', [session], '2026-05-10T00:00:00Z', carry),
    ).toBeNull();
    expect(computeExercisePersonalBest('bw-no-ex', [session], '2026-05-10T00:00:00Z')).toBeNull();
  });
});
