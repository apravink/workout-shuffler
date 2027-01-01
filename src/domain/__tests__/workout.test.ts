import { describe, expect, it } from 'vitest';

import type { Exercise, LoggedSet, Routine, RoutineExercise, WorkoutSession } from '../types';
import { kgToLb, lbToKg } from '../units';
import {
  computeExerciseBaselineBest,
  computeSessionEarnedPrs,
  createSessionFromRoutine,
  evaluateSetPr,
  formatClockSeconds,
  getElapsedSessionSeconds,
  getRemainingRestSeconds,
  pauseRestTimer,
  resumeRestTimer,
  startRestTimer,
} from '../workout';

function makeExercise(id: string, loggingUnit: 'reps' | 'seconds' | 'meters' = 'reps'): Exercise {
  return {
    id,
    name: id,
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
      loggingUnit,
    },
    substitutionEdges: [],
  };
}

function makeSet(
  sessionExerciseId: string,
  setIndex: number,
  weightKg: number,
  reps: number,
  completed = true,
): LoggedSet {
  return {
    id: `${sessionExerciseId}-set-${setIndex}`,
    sessionExerciseId,
    setIndex,
    weightKg,
    reps,
    completed,
    completedAt: completed ? '2027-01-01T10:00:00.000Z' : null,
    notes: '',
  };
}

function makeSession(
  id: string,
  exerciseId: string,
  sets: readonly LoggedSet[],
  status: WorkoutSession['status'] = 'completed',
): WorkoutSession {
  return {
    id,
    sourceRoutineId: 'routine-1',
    status,
    startedAt: '2027-01-01T10:00:00.000Z',
    completedAt: status === 'completed' ? '2027-01-01T10:45:00.000Z' : null,
    exercises: [
      {
        id: `${id}-ex-0`,
        exerciseId,
        orderIndex: 0,
        sets,
        notes: '',
      },
    ],
    totalVolumeKg: 0,
    dynamicismScore: null,
    shuffleMetadata: null,
    notes: '',
  };
}

describe('workout domain', () => {
  const bench = makeExercise('bench', 'reps');
  const pullup = makeExercise('pullup', 'reps');
  const plank = makeExercise('plank', 'seconds');
  const carry = makeExercise('carry', 'meters');

  it('keeps cold-start baseline silent and detects weight, e1RM, and reps PRs above prior completed history', () => {
    const emptyBaseline = computeExerciseBaselineBest('bench', [], bench);
    expect(emptyBaseline.hasPriorHistory).toBe(false);
    expect(evaluateSetPr(bench, makeSet('se-0', 0, 100, 5), emptyBaseline)).toBeNull();

    const priorSessions = [
      makeSession('s-1', 'bench', [
        makeSet('s1-ex', 0, 100, 5),
        makeSet('s1-ex', 1, 140, 1, false),
      ]),
      makeSession('s-ignored', 'bench', [makeSet('si-ex', 0, 200, 5)], 'in_progress'),
    ];
    const baseline = computeExerciseBaselineBest('bench', priorSessions, bench);
    expect(baseline).toEqual({
      maxWeightKg: 100,
      maxRepsAtMaxWeight: 5,
      bestE1rmKg: 100 * (1 + 5 / 30),
      bestRepsOverall: 5,
      hasPriorHistory: true,
    });

    // Equal set is not a PR; heavier weight, higher e1RM, and higher reps at max weight are.
    expect(evaluateSetPr(bench, makeSet('se', 0, 100, 5), baseline)).toBeNull();
    expect(evaluateSetPr(bench, makeSet('se', 1, 105, 5), baseline)).toMatchObject({
      kind: 'weight',
      weightKg: 105,
      deltaKg: 5,
    });
    expect(evaluateSetPr(bench, makeSet('se', 2, 90, 10), baseline)).toMatchObject({
      kind: 'e1rm',
      e1rmKg: 120,
    });
    expect(evaluateSetPr(bench, makeSet('se', 2, 100, 6), baseline)?.kind).toBe('e1rm');

    // Bodyweight (0 kg) and >15-rep sets emit kind: 'reps' with null e1RM/deltaKg.
    const bwBaseline = computeExerciseBaselineBest(
      'pullup',
      [makeSession('s-bw', 'pullup', [makeSet('bw-ex', 0, 0, 10)])],
      pullup,
    );
    expect(evaluateSetPr(pullup, makeSet('bw-2', 0, 0, 12), bwBaseline)).toMatchObject({
      kind: 'reps',
      e1rmKg: null,
      previousBestE1rmKg: null,
      deltaKg: null,
    });

    const highRepBaseline = computeExerciseBaselineBest(
      'bench',
      [makeSession('s-hr', 'bench', [makeSet('hr-ex', 0, 60, 16)])],
      bench,
    );
    expect(highRepBaseline.bestE1rmKg).toBeNull();
    expect(evaluateSetPr(bench, makeSet('hr-2', 0, 60, 18), highRepBaseline)).toMatchObject({
      kind: 'reps',
      e1rmKg: null,
      deltaKg: null,
    });
  });

  it('excludes non-rep exercises (seconds, meters) from PR baselines and evaluation', () => {
    const plankPrior = [makeSession('s-p', 'plank', [makeSet('p-ex', 0, 20, 60)])];
    const plankBaseline = computeExerciseBaselineBest('plank', plankPrior, plank);
    expect(plankBaseline.hasPriorHistory).toBe(false);
    expect(evaluateSetPr(plank, makeSet('p-2', 0, 25, 90), plankBaseline)).toBeNull();

    const carryPrior = [makeSession('s-c', 'carry', [makeSet('c-ex', 0, 40, 30)])];
    const carryBaseline = computeExerciseBaselineBest('carry', carryPrior, carry);
    expect(carryBaseline.hasPriorHistory).toBe(false);
    expect(evaluateSetPr(carry, makeSet('c-2', 0, 50, 40), carryBaseline)).toBeNull();
  });

  it('stays invariant under canonical weightKg roundtrips (no phantom unit-toggle PRs)', () => {
    const weight100LbInKg = lbToKg(100);
    const roundtrippedKg = lbToKg(kgToLb(weight100LbInKg));
    const baseline = computeExerciseBaselineBest(
      'bench',
      [makeSession('s-lb', 'bench', [makeSet('lb-ex', 0, weight100LbInKg, 8)])],
      bench,
    );
    expect(evaluateSetPr(bench, makeSet('lb-2', 0, roundtrippedKg, 8), baseline)).toBeNull();
    expect(evaluateSetPr(bench, makeSet('lb-3', 0, lbToKg(102.5), 8), baseline)?.kind).toBe(
      'weight',
    );
  });

  it('deduplicates superseded PR sets on the same exercise and ignores self-session history', () => {
    const prior = makeSession('s-prior', 'bench', [makeSet('p-ex', 0, 100, 5)]);
    const current = makeSession('s-curr', 'bench', [
      makeSet('s-curr-ex-0', 0, 105, 5),
      makeSet('s-curr-ex-0', 1, 110, 5),
      makeSet('s-curr-ex-0', 2, 107.5, 5),
    ]);
    const prs = computeSessionEarnedPrs(current, [prior, current], { bench });
    expect(prs).toHaveLength(1);
    expect(prs[0]).toMatchObject({
      exerciseId: 'bench',
      setIndex: 1,
      kind: 'weight',
      weightKg: 110,
      deltaKg: 10,
    });
  });

  it('creates an in_progress session from a routine or shuffled override with unchecked zero rows', () => {
    const routine: Routine = {
      id: 'rtn-1',
      name: 'Upper A',
      description: '',
      items: [
        {
          slotId: 'slot-1',
          exerciseId: 'bench',
          orderIndex: 1,
          targetSets: 2,
          repRangeMin: 6,
          repRangeMax: 10,
          restSeconds: 90,
          isLockedByDefault: false,
          notes: '',
        },
        {
          slotId: 'slot-0',
          exerciseId: 'pullup',
          orderIndex: 0,
          targetSets: 3,
          repRangeMin: 8,
          repRangeMax: 12,
          restSeconds: 60,
          supersetGroupId: 'ss-1',
          isLockedByDefault: true,
          notes: '',
        },
      ],
      createdAt: '2027-01-01T09:00:00.000Z',
      updatedAt: '2027-01-01T09:00:00.000Z',
    };

    const baseSession = createSessionFromRoutine(routine, 'sess-1', '2027-01-01T10:00:00.000Z');
    expect(baseSession.status).toBe('in_progress');
    expect(baseSession.sourceRoutineId).toBe('rtn-1');
    expect(baseSession.shuffleMetadata).toBeNull();
    expect(baseSession.exercises.map((e) => e.exerciseId)).toEqual(['pullup', 'bench']);
    expect(baseSession.exercises[0].supersetGroupId).toBe('ss-1');
    expect(baseSession.exercises[0].sets).toHaveLength(3);
    expect(baseSession.exercises[0].sets[0]).toMatchObject({
      setIndex: 0,
      weightKg: 0,
      reps: 0,
      completed: false,
      completedAt: null,
    });

    const overrideItems: readonly RoutineExercise[] = [
      { ...routine.items[0], exerciseId: 'incline-db-press', orderIndex: 0, targetSets: 2 },
    ];
    const shuffled = createSessionFromRoutine(routine, 'sess-2', '2027-01-01T11:00:00.000Z', {
      itemsOverride: overrideItems,
      shuffleMetadata: {
        intensity: 'balanced',
        seed: 'seed-1',
        engineSource: 'deterministic',
        appliedScope: 'one_time',
        changes: [
          {
            slotId: 'slot-1',
            originalExerciseId: 'bench',
            proposedExerciseId: 'incline-db-press',
            changeType: 'swapped',
          },
        ],
      },
      idFactory: (prefix, idx) => `custom-${prefix}-${idx}`,
    });
    expect(shuffled.exercises).toHaveLength(1);
    expect(shuffled.exercises[0].id).toBe('custom-ex-0');
    expect(shuffled.exercises[0].sets.map((s) => s.id)).toEqual(['custom-set-0', 'custom-set-1']);
    expect(shuffled.shuffleMetadata?.seed).toBe('seed-1');
  });

  it('tracks wall-clock rest timer across pause/resume and 5-minute jump with zero drift', () => {
    const t0 = 1_700_000_000_000;
    const running = startRestTimer(300, t0);
    expect(running.isRunning).toBe(true);
    expect(getRemainingRestSeconds(running, t0)).toBe(300);

    // Pause at 45.4s elapsed -> 254.6s remaining (255 whole seconds shown).
    const paused = pauseRestTimer(running, t0 + 45_400);
    expect(paused.isRunning).toBe(false);
    expect(pauseRestTimer(paused, t0 + 60_000)).toBe(paused);
    expect(getRemainingRestSeconds(paused, t0 + 180_000)).toBe(255);

    // Resume 2 minutes later; exact sub-second remaining time is preserved.
    const resumed = resumeRestTimer(paused, t0 + 165_400);
    expect(resumed.isRunning).toBe(true);
    expect(resumeRestTimer(resumed, t0 + 170_000)).toBe(resumed);
    expect(getRemainingRestSeconds(resumed, t0 + 165_400)).toBe(255);
    expect(getRemainingRestSeconds(resumed, t0 + 420_000)).toBe(0);
    expect(getRemainingRestSeconds(resumed, t0 + 500_000)).toBe(0);

    // Straight 5-minute jump from start hits 0 with zero drift.
    expect(getRemainingRestSeconds(running, t0 + 299_000)).toBe(1);
    expect(getRemainingRestSeconds(running, t0 + 300_000)).toBe(0);
  });

  it('formats MM:SS / H:MM:SS clocks and computes elapsed session seconds safely', () => {
    expect(formatClockSeconds(-5)).toBe('00:00');
    expect(formatClockSeconds(75.9)).toBe('01:15');
    expect(formatClockSeconds(3665)).toBe('1:01:05');

    const startIso = '2027-01-01T10:00:00.000Z';
    const startMs = Date.parse(startIso);
    expect(getElapsedSessionSeconds(startIso, startMs + 95_800)).toBe(95);
    expect(getElapsedSessionSeconds(startIso, startMs + 999_000, '2027-01-01T10:42:10.000Z')).toBe(
      2530,
    );
    expect(getElapsedSessionSeconds(startIso, startMs - 5_000)).toBe(0);
    expect(getElapsedSessionSeconds('not-a-date', startMs + 5_000)).toBe(0);
  });
});
