import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { Exercise, LoggedSet, Routine, SessionExercise, WorkoutSession } from '../../types';
import {
  computeExerciseFreshnessSignals,
  computeFreshnessAdjustment,
  computeRoutineFreshnessSummary,
  getLowDynamicismBadgeCopy,
  recomputeSessionHistory,
  scoreFromEffortRatio,
  scoreSessionDynamicism,
  smoothstep,
} from '../index';

const MS_PER_DAY = 86_400_000;
const BASE_MS = Date.parse('2026-09-01T10:00:00.000Z');

function isoAtDay(day: number): string {
  return new Date(BASE_MS + day * MS_PER_DAY).toISOString();
}

function makeExercise(
  id: string,
  movementPattern: Exercise['movementPattern'],
  primaryMuscles: readonly string[],
  secondaryMuscles: readonly string[],
  laterality: Exercise['laterality'],
  leverageLoadFactor: number,
  stabilizationFactor: number,
  unilateralFactor: number,
  romWorkFactor: number,
): Exercise {
  return {
    id,
    name: id,
    aliases: [],
    primaryMuscles,
    secondaryMuscles,
    movementPattern,
    equipment: 'test',
    mechanics: 'compound',
    laterality,
    loadType: 'external',
    mediaFrames: [],
    isBundled: true,
    equivalenceFactors: {
      leverageLoadFactor,
      stabilizationFactor,
      unilateralFactor,
      romWorkFactor,
      loadMultiplier: 1,
      bodyweightRatio: 0,
      loggingUnit: 'reps',
    },
    substitutionEdges: [],
  };
}

const IBP = makeExercise(
  'incline_barbell_bench',
  'horizontal_push',
  ['upper_chest'],
  ['mid_chest', 'front_delt', 'triceps'],
  'bilateral',
  1.12,
  1.0,
  1.0,
  1.0,
);

const LMP_1A = makeExercise(
  'half_kneeling_landmine_press',
  'horizontal_push',
  ['upper_chest', 'front_delt'],
  ['triceps', 'core'],
  'unilateral',
  1.4,
  1.32,
  1.1,
  1.1,
);

const EXERCISES: Readonly<Record<string, Exercise>> = {
  [IBP.id]: IBP,
  [LMP_1A.id]: LMP_1A,
};

function makeRoutine(id: string, exerciseId: string = IBP.id): Routine {
  return {
    id,
    name: 'Upper Push',
    description: '',
    items: [
      {
        slotId: 'slot-1',
        exerciseId,
        orderIndex: 0,
        targetSets: 3,
        repRangeMin: 8,
        repRangeMax: 12,
        restSeconds: 90,
        isLockedByDefault: false,
        notes: '',
      },
    ],
    createdAt: isoAtDay(0),
    updatedAt: isoAtDay(0),
  };
}

function makeSet(id: string, sessionExerciseId: string, weightKg: number, reps: number): LoggedSet {
  return {
    id,
    sessionExerciseId,
    setIndex: 0,
    weightKg,
    reps,
    completed: true,
    completedAt: null,
    notes: '',
  };
}

function makeSession(params: {
  readonly id: string;
  readonly day: number;
  readonly exerciseId: string;
  readonly weightKg: number;
  readonly reps: number;
  readonly routineId?: string | null;
  readonly swappedFrom?: string;
  readonly dynamicismScore?: number | null;
  readonly effortScore?: number;
}): WorkoutSession {
  const seId = `se-${params.id}`;
  const exercises: SessionExercise[] = [
    {
      id: seId,
      exerciseId: params.exerciseId,
      orderIndex: 0,
      sets: [
        makeSet(`set-${params.id}-0`, seId, params.weightKg, params.reps),
        makeSet(`set-${params.id}-1`, seId, params.weightKg, params.reps),
        makeSet(`set-${params.id}-2`, seId, params.weightKg, params.reps),
      ],
      notes: '',
    },
  ];
  const completedAt = isoAtDay(params.day);
  return {
    id: params.id,
    sourceRoutineId: params.routineId ?? 'r-push',
    status: 'completed',
    startedAt: completedAt,
    completedAt,
    exercises,
    totalVolumeKg: params.weightKg * params.reps * 3,
    dynamicismScore: params.dynamicismScore ?? null,
    ...(params.effortScore !== undefined
      ? {
          dynamicismBreakdown: {
            effortScore: params.effortScore,
            effortRatio: 1,
            effortEquivalentVolumeKg: 1000,
            baselineEquivalentVolumeKg: 1000,
            isColdStartBaseline: false,
            coldStartTier: 3 as const,
          },
        }
      : {}),
    shuffleMetadata:
      params.swappedFrom !== undefined
        ? {
            intensity: 'balanced',
            seed: 'seed-1',
            engineSource: 'deterministic',
            appliedScope: 'update_template',
            changes: [
              {
                slotId: 'slot-1',
                originalExerciseId: params.swappedFrom,
                proposedExerciseId: params.exerciseId,
                changeType: 'swapped',
              },
            ],
          }
        : null,
    notes: '',
  };
}

describe('Dynamicism P1 freshness & stagnation engine (RES-003 §3.2–§4.2)', () => {
  it('matches RES-003 §4.1 synthetic trajectories T1–T8 exactly', () => {
    const cases = [
      {
        id: 'T1',
        input: {
          effortScore: scoreFromEffortRatio(1.0),
          daysSinceLastShuffle: 84,
          sessionsSinceLastShuffle: 24,
          isShuffledSlot: false,
          progressDelta: 0,
          preShuffleAppearances12: 12,
          swapMuscleOverlap: 0.5625,
          consecutiveChurnShuffles: 0,
        },
        score: 48.0,
        band: 'low',
        reason: 'stagnation',
        swapWeight: 1.4,
      },
      {
        id: 'T2',
        input: {
          effortScore: scoreFromEffortRatio(1.0),
          daysSinceLastShuffle: 7,
          sessionsSinceLastShuffle: 2,
          isShuffledSlot: true,
          progressDelta: 0,
          preShuffleAppearances12: 0,
          swapMuscleOverlap: 0.5625,
          consecutiveChurnShuffles: 0,
        },
        score: 88.0,
        band: 'high',
        reason: null,
        swapWeight: 0.7,
      },
      {
        id: 'T3',
        input: {
          effortScore: scoreFromEffortRatio(0.85),
          daysSinceLastShuffle: 7,
          sessionsSinceLastShuffle: 2,
          isShuffledSlot: true,
          progressDelta: -0.15,
          preShuffleAppearances12: 0,
          swapMuscleOverlap: 0.5625,
          consecutiveChurnShuffles: 0,
        },
        score: 82.29,
        band: 'high',
        reason: null,
        swapWeight: 0.7,
      },
      {
        id: 'T4',
        input: {
          effortScore: scoreFromEffortRatio(1.08),
          daysSinceLastShuffle: 84,
          sessionsSinceLastShuffle: 24,
          isShuffledSlot: false,
          progressDelta: 0.035,
          preShuffleAppearances12: 12,
          swapMuscleOverlap: 0.5625,
          consecutiveChurnShuffles: 0,
        },
        score: 82.35,
        band: 'high',
        reason: null,
        swapWeight: 1.0,
      },
      {
        id: 'T5',
        input: {
          effortScore: scoreFromEffortRatio(0.25),
          daysSinceLastShuffle: 3,
          sessionsSinceLastShuffle: 0,
          isShuffledSlot: true,
          progressDelta: 0,
          preShuffleAppearances12: 0,
          swapMuscleOverlap: 0.5625,
          consecutiveChurnShuffles: 0,
        },
        score: 20.0,
        band: 'low',
        reason: 'low_effort',
        swapWeight: 1.0,
      },
      {
        id: 'T6',
        input: {
          effortScore: scoreFromEffortRatio(0.9),
          daysSinceLastShuffle: 3,
          sessionsSinceLastShuffle: 0,
          isShuffledSlot: true,
          progressDelta: 0,
          preShuffleAppearances12: 4,
          swapMuscleOverlap: 0.5625,
          consecutiveChurnShuffles: 0,
        },
        score: 76.42,
        band: 'normal',
        reason: null,
        swapWeight: 1.0,
      },
      {
        id: 'T7',
        input: {
          effortScore: scoreFromEffortRatio(0.85),
          daysSinceLastShuffle: 3,
          sessionsSinceLastShuffle: 0,
          isShuffledSlot: true,
          progressDelta: 0,
          preShuffleAppearances12: 0,
          swapMuscleOverlap: 0.5625,
          consecutiveChurnShuffles: 4,
        },
        score: 74.29,
        band: 'normal',
        reason: null,
        swapWeight: 1.0,
      },
      {
        id: 'T8',
        input: {
          effortScore: scoreFromEffortRatio(0.95),
          daysSinceLastShuffle: 90,
          sessionsSinceLastShuffle: 2,
          isShuffledSlot: false,
          progressDelta: 0,
          preShuffleAppearances12: 2,
          swapMuscleOverlap: 0.5625,
          consecutiveChurnShuffles: 0,
        },
        score: 78.31,
        band: 'high',
        reason: null,
        swapWeight: 1.0,
      },
    ] as const;

    for (const testCase of cases) {
      const result = computeFreshnessAdjustment(testCase.input);
      expect(result.score, testCase.id).toBe(testCase.score);
      expect(result.scoreBps, testCase.id).toBe(Math.round(testCase.score * 100));
      expect(result.freshnessBand, testCase.id).toBe(testCase.band);
      expect(result.lowBandReason, testCase.id).toBe(testCase.reason);
      expect(result.swapPriorityWeight, testCase.id).toBeCloseTo(testCase.swapWeight, 4);
    }
  });

  it('clears Low Dynamicism badge immediately on first shuffled session across 18-week arc', () => {
    const wk12Stall = computeFreshnessAdjustment({
      effortScore: scoreFromEffortRatio(1.0),
      daysSinceLastShuffle: 84,
      sessionsSinceLastShuffle: 24,
      isShuffledSlot: false,
      progressDelta: 0,
      preShuffleAppearances12: 12,
      swapMuscleOverlap: 0.5625,
      consecutiveChurnShuffles: 0,
    });
    expect(wk12Stall.score).toBe(48.0);
    expect(wk12Stall.freshnessBand).toBe('low');
    expect(wk12Stall.lowBandReason).toBe('stagnation');
    expect(wk12Stall.swapPriorityWeight).toBeCloseTo(1.4, 4);

    const wk12ShuffleDay = computeFreshnessAdjustment({
      effortScore: scoreFromEffortRatio(0.88),
      daysSinceLastShuffle: 1,
      sessionsSinceLastShuffle: 0,
      isShuffledSlot: true,
      progressDelta: 0,
      preShuffleAppearances12: 0,
      swapMuscleOverlap: 0.5625,
      consecutiveChurnShuffles: 0,
    });
    expect(wk12ShuffleDay.score).toBe(83.6);
    expect(wk12ShuffleDay.freshnessBand).toBe('high');
    expect(wk12ShuffleDay.lowBandReason).toBeNull();
    expect(wk12ShuffleDay.swapPriorityWeight).toBe(0.7);
    expect(wk12ShuffleDay.freshnessBonus).toBe(8.0);

    // Also verify smoothstep bounds, regression reason, and micro-swap damping.
    expect(smoothstep(-1)).toBe(0);
    expect(smoothstep(0.5)).toBe(0.5);
    expect(smoothstep(2)).toBe(1);

    const microSwap = computeFreshnessAdjustment({
      effortScore: 80,
      daysSinceLastShuffle: 3,
      sessionsSinceLastShuffle: 0,
      isShuffledSlot: true,
      progressDelta: 0,
      preShuffleAppearances12: 0,
      swapMuscleOverlap: 0.95,
      consecutiveChurnShuffles: 0,
    });
    expect(microSwap.freshnessBonus).toBeCloseTo(1.6, 4);

    const regressed = computeFreshnessAdjustment({
      effortScore: 65,
      daysSinceLastShuffle: 21,
      sessionsSinceLastShuffle: 4,
      isShuffledSlot: false,
      progressDelta: -0.1,
      preShuffleAppearances12: 4,
      swapMuscleOverlap: 0.5,
      consecutiveChurnShuffles: 0,
    });
    expect(regressed.regressionPenalty).toBeCloseTo(8.0, 4);
    expect(regressed.score).toBe(57.0);
    expect(regressed.freshnessBand).toBe('low');
    expect(regressed.lowBandReason).toBe('regression');
  });

  it('maintains monotonic swapPriorityWeight across weeks 0..14 on a flat trend (fast-check)', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 14, noNaN: true, noDefaultInfinity: true }),
        fc.double({ min: 0, max: 14, noNaN: true, noDefaultInfinity: true }),
        (wA, wB) => {
          const w1 = Math.min(wA, wB);
          const w2 = Math.max(wA, wB);
          const evalAt = (wk: number) =>
            computeFreshnessAdjustment({
              effortScore: 80,
              daysSinceLastShuffle: wk * 7,
              sessionsSinceLastShuffle: Math.floor(wk * 2),
              isShuffledSlot: wk <= 3.0,
              progressDelta: 0,
              preShuffleAppearances12: 0,
              swapMuscleOverlap: 0.5,
              consecutiveChurnShuffles: 0,
            });
          const r1 = evalAt(w1);
          const r2 = evalAt(w2);
          return (
            Number.isFinite(r1.score) &&
            Number.isFinite(r2.score) &&
            r1.score >= 0 &&
            r1.score <= 100 &&
            Number.isInteger(r1.scoreBps) &&
            r2.swapPriorityWeight >= r1.swapPriorityWeight - 1e-12
          );
        },
      ),
      { numRuns: 500 },
    );
  });

  it('keeps P0 scoreSessionDynamicism backward-compatible and activates P1 when enableFreshness is true', () => {
    const history: WorkoutSession[] = [];
    for (let i = 0; i < 24; i += 1) {
      history.push(
        makeSession({
          id: `s-${i}`,
          day: i * 3.5,
          exerciseId: IBP.id,
          weightKg: 60,
          reps: 10,
        }),
      );
    }
    const day84Flat = makeSession({
      id: 's-24',
      day: 84,
      exerciseId: IBP.id,
      weightKg: 60,
      reps: 10,
    });

    const p0Record = scoreSessionDynamicism({
      recordId: 'r-p0',
      session: day84Flat,
      exercisesById: EXERCISES,
      historyWindow: history,
      referenceBodyweightKg: 75,
      computedAt: day84Flat.completedAt as string,
    });
    expect(p0Record.score).toBe(80.0);
    expect(p0Record.freshnessBand).toBeUndefined();
    expect(p0Record.breakdown?.freshnessBonus).toBeUndefined();

    const p1Stall = scoreSessionDynamicism({
      recordId: 'r-p1-stall',
      session: day84Flat,
      exercisesById: EXERCISES,
      historyWindow: history,
      referenceBodyweightKg: 75,
      computedAt: day84Flat.completedAt as string,
      enableFreshness: true,
    });
    expect(p1Stall.breakdown?.effortScore).toBe(80.0);
    expect(p1Stall.score).toBe(48.0);
    expect(p1Stall.freshnessBand).toBe('low');
    expect(p1Stall.lowBandReason).toBe('stagnation');
    expect(p1Stall.breakdown?.swapPriorityWeight).toBeCloseTo(1.4, 4);

    // First shuffled session (~0.88 relative effort on LMP_1A: 60 * (1.12 / 2.23608) * 0.88 ≈ 26.45 kg)
    const day85Shuffled = makeSession({
      id: 's-25',
      day: 85,
      exerciseId: LMP_1A.id,
      weightKg: 26.45,
      reps: 10,
      swappedFrom: IBP.id,
    });
    const p1Shuffled = scoreSessionDynamicism({
      recordId: 'r-p1-shuf',
      session: day85Shuffled,
      exercisesById: EXERCISES,
      historyWindow: [...history, day84Flat],
      referenceBodyweightKg: 75,
      computedAt: day85Shuffled.completedAt as string,
      enableFreshness: true,
    });
    expect(p1Shuffled.freshnessBand).toBe('high');
    expect(p1Shuffled.lowBandReason).toBeNull();
    expect(p1Shuffled.breakdown?.freshnessBonus).toBe(8.0);
    expect(p1Shuffled.score).toBeGreaterThan(80.0);

    const replayedP1 = recomputeSessionHistory([...history, day84Flat], EXERCISES, 75, {
      enableFreshness: true,
    });
    expect(replayedP1[replayedP1.length - 1].dynamicismScore).toBe(48.0);
    expect(replayedP1[replayedP1.length - 1].dynamicismBreakdown?.freshnessBand).toBe('low');

    const replayedDefault = recomputeSessionHistory([...history, day84Flat], EXERCISES, 75);
    expect(replayedDefault[replayedDefault.length - 1].dynamicismScore).toBe(80.0);
    expect(
      replayedDefault[replayedDefault.length - 1].dynamicismBreakdown?.freshnessBand,
    ).toBeUndefined();
  });

  it('computes exercise freshness signals, routine summaries, and approved badge copy', () => {
    const routine = makeRoutine('r-push', IBP.id);
    expect(computeRoutineFreshnessSummary(routine, [], EXERCISES, isoAtDay(0), 75)).toEqual({
      score: null,
      freshnessBand: null,
      lowBandReason: null,
      sessionsSinceLastShuffle: 0,
    });

    const coldSignals = computeExerciseFreshnessSignals(routine, [], EXERCISES, isoAtDay(0), 75);
    expect(coldSignals).toHaveLength(1);
    expect(coldSignals[0].id).toBe(`fresh-r-push-${IBP.id}`);
    expect(coldSignals[0].score).toBe(80.0);
    expect(coldSignals[0].freshnessBand).toBe('high');
    expect(coldSignals[0].breakdown?.swapPriorityWeight).toBe(1.0);

    const stalledSessions: WorkoutSession[] = [];
    for (let i = 0; i < 24; i += 1) {
      stalledSessions.push(
        makeSession({
          id: `rs-${i}`,
          day: i * 3.5,
          exerciseId: IBP.id,
          weightKg: 60,
          reps: 10,
          dynamicismScore: 80.0,
          effortScore: 80.0,
        }),
      );
    }

    const routineStall = computeRoutineFreshnessSummary(
      routine,
      stalledSessions,
      EXERCISES,
      isoAtDay(84),
      75,
    );
    expect(routineStall.score).toBe(48.0);
    expect(routineStall.freshnessBand).toBe('low');
    expect(routineStall.lowBandReason).toBe('stagnation');
    expect(routineStall.sessionsSinceLastShuffle).toBe(24);

    // Passing nowIso far past a previously stored high-band session triggers stagnation re-evaluation.
    const storedHighButOld = stalledSessions.map((session, idx) =>
      idx === stalledSessions.length - 1
        ? {
            ...session,
            dynamicismBreakdown: {
              ...(session.dynamicismBreakdown as NonNullable<
                WorkoutSession['dynamicismBreakdown']
              >),
              freshnessBand: 'high' as const,
              lowBandReason: null,
            },
          }
        : session,
    );
    const reevalSummary = computeRoutineFreshnessSummary(
      routine,
      storedHighButOld,
      EXERCISES,
      isoAtDay(84),
      75,
    );
    expect(reevalSummary.freshnessBand).toBe('low');
    expect(reevalSummary.lowBandReason).toBe('stagnation');

    const signalsStall = computeExerciseFreshnessSignals(
      routine,
      stalledSessions,
      EXERCISES,
      isoAtDay(84),
      75,
    );
    expect(signalsStall[0].score).toBe(48.0);
    expect(signalsStall[0].freshnessBand).toBe('low');
    expect(signalsStall[0].breakdown?.swapPriorityWeight).toBeCloseTo(1.4, 4);

    expect(getLowDynamicismBadgeCopy('stagnation')).toBe('Steady for a while · Try a shuffle');
    expect(getLowDynamicismBadgeCopy('low_effort')).toBe('Lighter than usual');
    expect(getLowDynamicismBadgeCopy('regression')).toBe('Slightly off recent pace');
  });
});
