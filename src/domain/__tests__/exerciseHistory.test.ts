import { describe, expect, it } from 'vitest';

import { buildExerciseHistory, formatExerciseHistorySet } from '../exerciseHistory';
import type { LoggedSet, Routine, SessionExercise, WorkoutSession } from '../types';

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
