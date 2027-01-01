import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { estimateDynamicismE1rm, estimateE1rm } from '../../e1rm';
import type { Exercise, LoggedSet, SessionExercise, WorkoutSession } from '../../types';
import { lbToKg } from '../../units';
import {
  computeAverageDynamicism,
  computeEffectiveMassKg,
  computeKappa,
  computeRepEquiv,
  computeSetEffortVolume,
  computeWeeklyStreakDays,
  recomputeSessionHistory,
  scoreFromEffortRatio,
  scoreSessionDynamicism,
  toScoreBps,
} from '../index';

function makeExercise(
  id: string,
  movementPattern: Exercise['movementPattern'],
  primaryMuscles: readonly string[],
  secondaryMuscles: readonly string[],
  laterality: Exercise['laterality'],
  loadType: Exercise['loadType'],
  eq: Exercise['equivalenceFactors'],
): Exercise {
  return {
    id,
    name: id,
    aliases: [],
    primaryMuscles,
    secondaryMuscles,
    movementPattern,
    equipment: 'test',
    mechanics: movementPattern === 'isolation' ? 'isolation' : 'compound',
    laterality,
    loadType,
    mediaFrames: [],
    isBundled: true,
    equivalenceFactors: eq,
    substitutionEdges: [],
  };
}

const IBP = makeExercise(
  'incline_barbell_bench',
  'horizontal_push',
  ['chest'],
  ['shoulders', 'triceps'],
  'bilateral',
  'external',
  {
    leverageLoadFactor: 1.12,
    stabilizationFactor: 1,
    unilateralFactor: 1,
    romWorkFactor: 1,
    loadMultiplier: 1,
    bodyweightRatio: 0,
    loggingUnit: 'reps',
  },
);

const LMP_1A = makeExercise(
  'half_kneeling_landmine_press',
  'vertical_push',
  ['shoulders', 'chest'],
  ['triceps', 'core'],
  'unilateral',
  'external',
  {
    leverageLoadFactor: 1.4,
    stabilizationFactor: 1.32,
    unilateralFactor: 1.1,
    romWorkFactor: 1.1,
    loadMultiplier: 1,
    bodyweightRatio: 0,
    loggingUnit: 'reps',
  },
);

const SQUAT = makeExercise(
  'barbell_back_squat',
  'squat',
  ['quads', 'glutes'],
  ['hamstrings', 'core'],
  'bilateral',
  'external',
  {
    leverageLoadFactor: 1,
    stabilizationFactor: 1,
    unilateralFactor: 1,
    romWorkFactor: 1,
    loadMultiplier: 1,
    bodyweightRatio: 0,
    loggingUnit: 'reps',
  },
);

const CURL = makeExercise(
  'barbell_curl',
  'isolation',
  ['biceps'],
  ['forearms'],
  'bilateral',
  'external',
  {
    leverageLoadFactor: 1.42,
    stabilizationFactor: 1.02,
    unilateralFactor: 1,
    romWorkFactor: 1,
    loadMultiplier: 1,
    bodyweightRatio: 0,
    loggingUnit: 'reps',
  },
);

const ASSISTED_PULL_UP = makeExercise(
  'assisted_pull_up',
  'vertical_pull',
  ['lats'],
  ['upper_back', 'biceps'],
  'bilateral',
  'assisted',
  {
    leverageLoadFactor: 0.95,
    stabilizationFactor: 0.9,
    unilateralFactor: 1,
    romWorkFactor: 1,
    loadMultiplier: 1,
    bodyweightRatio: 0.93,
    loggingUnit: 'reps',
  },
);

const PLANK = makeExercise('plank', 'core', ['core'], ['shoulders'], 'bilateral', 'bodyweight', {
  leverageLoadFactor: 1,
  stabilizationFactor: 1,
  unilateralFactor: 1,
  romWorkFactor: 1,
  loadMultiplier: 1,
  bodyweightRatio: 0.64,
  loggingUnit: 'seconds',
});

const FARMERS_CARRY = makeExercise(
  'farmers_carry',
  'carry',
  ['forearms', 'traps', 'core'],
  ['glutes', 'quads'],
  'bilateral',
  'external',
  {
    leverageLoadFactor: 1,
    stabilizationFactor: 1.05,
    unilateralFactor: 1,
    romWorkFactor: 1,
    loadMultiplier: 2,
    bodyweightRatio: 0,
    loggingUnit: 'meters',
  },
);

const EXERCISES: Readonly<Record<string, Exercise>> = {
  [IBP.id]: IBP,
  [LMP_1A.id]: LMP_1A,
  [SQUAT.id]: SQUAT,
  [CURL.id]: CURL,
  [ASSISTED_PULL_UP.id]: ASSISTED_PULL_UP,
  [PLANK.id]: PLANK,
  [FARMERS_CARRY.id]: FARMERS_CARRY,
};

function makeSet(
  id: string,
  sessionExerciseId: string,
  setIndex: number,
  weightKg: number,
  reps: number,
  overrides: Partial<LoggedSet> = {},
): LoggedSet {
  return {
    id,
    sessionExerciseId,
    setIndex,
    weightKg,
    reps,
    completed: true,
    completedAt: '2026-12-24T10:00:00.000Z',
    notes: '',
    ...overrides,
  };
}

function makeSession(
  id: string,
  completedAt: string,
  entries: readonly { exerciseId: string; sets: readonly Partial<LoggedSet>[] }[],
  options: {
    sourceRoutineId?: string | null;
    swap?: { originalExerciseId: string; proposedExerciseId: string };
  } = {},
): WorkoutSession {
  const exercises: SessionExercise[] = entries.map((entry, exIdx) => {
    const seId = `${id}-ex-${exIdx}`;
    return {
      id: seId,
      exerciseId: entry.exerciseId,
      orderIndex: exIdx,
      sets: entry.sets.map((s, sIdx) =>
        makeSet(`${seId}-s-${sIdx}`, seId, sIdx, s.weightKg ?? 0, s.reps ?? 10, {
          ...s,
          completedAt: s.completed === false ? null : completedAt,
        }),
      ),
      notes: '',
    };
  });

  return {
    id,
    sourceRoutineId: options.sourceRoutineId ?? 'routine-a',
    status: 'completed',
    startedAt: completedAt,
    completedAt,
    exercises,
    totalVolumeKg: 0,
    dynamicismScore: null,
    shuffleMetadata: options.swap
      ? {
          intensity: 'balanced',
          seed: `${id}:seed`,
          engineSource: 'deterministic',
          appliedScope: 'one_time',
          changes: [
            {
              slotId: 'slot-0',
              originalExerciseId: options.swap.originalExerciseId,
              proposedExerciseId: options.swap.proposedExerciseId,
              changeType: 'swapped',
            },
          ],
        }
      : null,
    notes: '',
  };
}

describe('dynamicism domain engine', () => {
  it('clamps kappa to [0.40, 3.00] and preserves IBP 1,000 lb vs single-arm landmine 500 lb parity', () => {
    expect(
      computeKappa({
        ...SQUAT.equivalenceFactors,
        leverageLoadFactor: 0.1,
        stabilizationFactor: 0.5,
      }),
    ).toBe(0.4);
    expect(
      computeKappa({
        ...SQUAT.equivalenceFactors,
        leverageLoadFactor: 2.2,
        stabilizationFactor: 1.45,
        unilateralFactor: 1.15,
        romWorkFactor: 1.3,
      }),
    ).toBe(3.0);

    const history = [
      makeSession('h1', '2026-12-10T10:00:00.000Z', [
        { exerciseId: IBP.id, sets: [{ weightKg: lbToKg(100), reps: 10 }] },
      ]),
      makeSession('h2', '2026-12-17T10:00:00.000Z', [
        { exerciseId: IBP.id, sets: [{ weightKg: lbToKg(100), reps: 10 }] },
      ]),
    ];

    const lmpParity = scoreSessionDynamicism({
      recordId: 'r-lmp',
      session: makeSession(
        'lmp-500',
        '2026-12-24T10:00:00.000Z',
        [{ exerciseId: LMP_1A.id, sets: [{ weightKg: lbToKg(25), reps: 10, side: 'both' }] }],
        { swap: { originalExerciseId: IBP.id, proposedExerciseId: LMP_1A.id } },
      ),
      exercisesById: EXERCISES,
      historyWindow: history,
      referenceBodyweightKg: 75,
      computedAt: '2026-12-24T10:00:00.000Z',
    });

    expect(Math.abs(lmpParity.score - 80)).toBeLessThanOrEqual(5);
    expect(lmpParity.score).toBeCloseTo(79.92, 1);
  });

  it('handles cold-start S0, S1 (1/2/3+ sets), and S2 damping', () => {
    expect(computeAverageDynamicism([])).toBeNull();

    const s1One = scoreSessionDynamicism({
      recordId: 'r-s1-1',
      session: makeSession('s1-1', '2026-12-10T10:00:00.000Z', [
        { exerciseId: SQUAT.id, sets: [{ weightKg: 100, reps: 10, rpe: 8 }] },
      ]),
      exercisesById: EXERCISES,
      historyWindow: [],
      referenceBodyweightKg: 75,
      computedAt: '2026-12-10T10:00:00.000Z',
    });
    const s1Two = scoreSessionDynamicism({
      recordId: 'r-s1-2',
      session: makeSession('s1-2', '2026-12-10T10:00:00.000Z', [
        {
          exerciseId: SQUAT.id,
          sets: [
            { weightKg: 100, reps: 10, rpe: 8 },
            { weightKg: 100, reps: 10, rpe: 8 },
          ],
        },
      ]),
      exercisesById: EXERCISES,
      historyWindow: [],
      referenceBodyweightKg: 75,
      computedAt: '2026-12-10T10:00:00.000Z',
    });
    const s1Base = makeSession('s1-base', '2026-12-10T10:00:00.000Z', [
      {
        exerciseId: SQUAT.id,
        sets: [0, 1, 2, 3].map(() => ({ weightKg: 100, reps: 10, rpe: 8 })),
      },
    ]);
    const s1Full = scoreSessionDynamicism({
      recordId: 'r-s1-full',
      session: s1Base,
      exercisesById: EXERCISES,
      historyWindow: [],
      referenceBodyweightKg: 75,
      computedAt: '2026-12-10T10:00:00.000Z',
    });

    expect(s1One.score).toBeCloseTo(26.67, 2);
    expect(s1One.breakdown?.isColdStartBaseline).toBe(true);
    expect(s1One.breakdown?.coldStartTier).toBe(1);
    expect(s1Two.score).toBeCloseTo(53.33, 2);
    expect(s1Full.score).toBe(80);

    const s2 = scoreSessionDynamicism({
      recordId: 'r-s2',
      session: makeSession('s2', '2026-12-17T10:00:00.000Z', [
        {
          exerciseId: SQUAT.id,
          sets: [0, 1, 2, 3].map(() => ({ weightKg: 100, reps: 7, rpe: 8 })),
        },
      ]),
      exercisesById: EXERCISES,
      historyWindow: [s1Base],
      referenceBodyweightKg: 75,
      computedAt: '2026-12-17T10:00:00.000Z',
    });

    expect(s2.breakdown?.coldStartTier).toBe(2);
    expect(s2.score).toBeGreaterThan(scoreFromEffortRatio(0.7));
    expect(s2.score).toBeCloseTo(70.61, 1);
  });

  it('caps unmatched voluntary extra bonus at +15% of planned baseline EV', () => {
    const fourSquats = [0, 1, 2, 3].map(() => ({ weightKg: 100, reps: 10, rpe: 8 }));
    const history = [
      makeSession('sq-1', '2026-12-10T10:00:00.000Z', [{ exerciseId: SQUAT.id, sets: fourSquats }]),
      makeSession('sq-2', '2026-12-17T10:00:00.000Z', [{ exerciseId: SQUAT.id, sets: fourSquats }]),
    ];

    const record = scoreSessionDynamicism({
      recordId: 'r-cap',
      session: makeSession('sq-half-curls', '2026-12-24T10:00:00.000Z', [
        {
          exerciseId: SQUAT.id,
          sets: [
            { weightKg: 100, reps: 10, rpe: 8 },
            { weightKg: 100, reps: 10, rpe: 8 },
          ],
        },
        {
          exerciseId: CURL.id,
          sets: [0, 1, 2, 3].map(() => ({ weightKg: 20, reps: 10, rpe: 8 })),
        },
      ]),
      exercisesById: EXERCISES,
      historyWindow: history,
      referenceBodyweightKg: 75,
      computedAt: '2026-12-24T10:00:00.000Z',
    });

    expect(record.breakdown?.effortRatio).toBeLessThanOrEqual(0.65 + 1e-9);
    expect(record.score).toBeLessThanOrEqual(63);
  });

  it('scales seconds/meters by /10, excludes them from e1RM, and clamps over-assistance to 0 kg', () => {
    const plankSet = makeSet('p0', 'pe0', 0, 0, 60);
    expect(computeRepEquiv(PLANK, plankSet)).toBe(6);
    expect(computeSetEffortVolume(PLANK, plankSet, 75, null)).toBeCloseTo(288, 6);
    expect(estimateE1rm(75, 60, 'seconds')).toBeNull();
    expect(estimateDynamicismE1rm(75, 60, 'seconds')).toBeNull();

    const carrySet = makeSet('c0', 'ce0', 0, 25, 40);
    expect(computeRepEquiv(FARMERS_CARRY, carrySet)).toBe(4);
    expect(computeSetEffortVolume(FARMERS_CARRY, carrySet, 75, null)).toBeCloseTo(210, 6);
    expect(estimateE1rm(25, 40, 'meters')).toBeNull();
    expect(estimateDynamicismE1rm(25, 40, 'meters')).toBeNull();

    const overAssistedSet = makeSet('a0', 'ae0', 0, 80, 10);
    expect(computeEffectiveMassKg(ASSISTED_PULL_UP, overAssistedSet, 75)).toBe(0);
    expect(computeSetEffortVolume(ASSISTED_PULL_UP, overAssistedSet, 75, null)).toBe(0);
  });

  it('satisfies unilateral limb symmetry (left + right === both)', () => {
    const history = [
      makeSession('ibp-1', '2026-12-10T10:00:00.000Z', [
        { exerciseId: IBP.id, sets: [{ weightKg: lbToKg(100), reps: 10 }] },
      ]),
      makeSession('ibp-2', '2026-12-17T10:00:00.000Z', [
        { exerciseId: IBP.id, sets: [{ weightKg: lbToKg(100), reps: 10 }] },
      ]),
    ];

    const bothRec = scoreSessionDynamicism({
      recordId: 'r-both',
      session: makeSession(
        'both',
        '2026-12-24T10:00:00.000Z',
        [{ exerciseId: LMP_1A.id, sets: [{ weightKg: lbToKg(25), reps: 10, side: 'both' }] }],
        { swap: { originalExerciseId: IBP.id, proposedExerciseId: LMP_1A.id } },
      ),
      exercisesById: EXERCISES,
      historyWindow: history,
      referenceBodyweightKg: 75,
      computedAt: '2026-12-24T10:00:00.000Z',
    });

    const splitRec = scoreSessionDynamicism({
      recordId: 'r-split',
      session: makeSession(
        'split',
        '2026-12-24T10:00:00.000Z',
        [
          {
            exerciseId: LMP_1A.id,
            sets: [
              { weightKg: lbToKg(25), reps: 10, side: 'left' },
              { weightKg: lbToKg(25), reps: 10, side: 'right' },
            ],
          },
        ],
        { swap: { originalExerciseId: IBP.id, proposedExerciseId: LMP_1A.id } },
      ),
      exercisesById: EXERCISES,
      historyWindow: history,
      referenceBodyweightKg: 75,
      computedAt: '2026-12-24T10:00:00.000Z',
    });

    expect(
      Math.abs((splitRec.effortEquivalentVolumeKg ?? 0) - (bothRec.effortEquivalentVolumeKg ?? 0)),
    ).toBeLessThan(1e-9);
    expect(splitRec.score).toBe(bothRec.score);
  });

  it('preserves exact scoreBps retained-rollup continuity (50 pruned + 5 live === 55 live)', () => {
    const pruned = Array.from({ length: 50 }, (_, idx) => 6900 + ((idx * 37) % 1400));
    const live = [7992, 8000, 8152, 7429, 7642];

    const avgAllLive = computeAverageDynamicism([...pruned, ...live]);
    const avgWithRetained = computeAverageDynamicism(live, [
      {
        dynamicismScoreSumBps: pruned.reduce((sum, bps) => sum + bps, 0),
        dynamicismScoreCount: pruned.length,
      },
    ]);

    expect(avgAllLive).not.toBeNull();
    expect(avgWithRetained).toBe(avgAllLive);
  });

  it('recomputes history deterministically on edit/delete and buckets weekly streak M-S in UTC', () => {
    const s1 = makeSession('h-s1', '2026-12-21T00:00:00.000Z', [
      { exerciseId: SQUAT.id, sets: [0, 1, 2].map(() => ({ weightKg: 100, reps: 5, rpe: 8 })) },
    ]);
    const s2 = makeSession('h-s2', '2026-12-27T23:59:59.000Z', [
      { exerciseId: SQUAT.id, sets: [0, 1, 2].map(() => ({ weightKg: 100, reps: 5, rpe: 8 })) },
    ]);
    const prevSun = makeSession('prev-sun', '2026-12-20T23:59:59.000Z', [
      { exerciseId: SQUAT.id, sets: [0, 1, 2].map(() => ({ weightKg: 100, reps: 5, rpe: 8 })) },
    ]);
    const nextMon = makeSession('next-mon', '2026-12-28T00:00:00.000Z', [
      { exerciseId: SQUAT.id, sets: [0, 1, 2].map(() => ({ weightKg: 100, reps: 5, rpe: 8 })) },
    ]);

    // Deleting s1 promotes s2 to cold-start S1 deterministically.
    const edited = recomputeSessionHistory([s2], EXERCISES, 75);
    expect(edited).toHaveLength(1);
    expect(edited[0]?.dynamicismScore).toBe(80);
    expect(edited[0]?.dynamicismBreakdown?.coldStartTier).toBe(1);
    const byAsc = recomputeSessionHistory([s1, s2], EXERCISES, 75);
    const byDesc = [...recomputeSessionHistory([s2, s1], EXERCISES, 75)].reverse();
    expect(byAsc).toEqual(byDesc);
    expect(byAsc[0]?.dynamicismBreakdown?.coldStartTier).toBe(1);
    expect(byAsc[1]?.dynamicismBreakdown?.coldStartTier).toBe(2);

    // Week containing Wed 2026-12-23 is Mon 2026-12-21 .. Sun 2026-12-27 UTC.
    const streak = computeWeeklyStreakDays([prevSun, s1, s2, nextMon], '2026-12-23T12:00:00.000Z');
    expect(streak.activeDays).toEqual([true, false, false, false, false, false, true]);
    expect(streak.completedCount).toBe(2);
  });

  it('keeps scoreFromEffortRatio bounded in [0, 100], finite, and monotonically non-decreasing (property)', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -5, max: 100, noNaN: true }),
        fc.double({ min: -5, max: 100, noNaN: true }),
        (a, b) => {
          const low = Math.min(a, b);
          const high = Math.max(a, b);
          const sLow = scoreFromEffortRatio(low);
          const sHigh = scoreFromEffortRatio(high);
          const bpsLow = toScoreBps(sLow);

          expect(Number.isFinite(sLow) && sLow >= 0 && sLow <= 100).toBe(true);
          expect(Number.isFinite(sHigh) && sHigh >= 0 && sHigh <= 100).toBe(true);
          expect(sLow).toBeLessThanOrEqual(sHigh);
          expect(Number.isInteger(bpsLow) && bpsLow >= 0 && bpsLow <= 10000).toBe(true);
        },
      ),
      { numRuns: 1000 },
    );
  });
});
