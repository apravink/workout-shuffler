import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

import {
  computeAverageDynamicism,
  computeEffectiveMassKg,
  computeIntensityFactor,
  computeKappa,
  computeRepEquiv,
  computeSetEffortVolume,
  createSeededRng,
  dynamicismRepMultiplier,
  estimateDynamicismE1rm,
  estimateE1rm,
  fnv1a32,
  kgToLb,
  lbToKg,
  scoreFromEffortRatio,
  scoreSessionDynamicism,
  toScoreBps,
  type Exercise,
  type LoggedSet,
  type SessionExercise,
  type SetSide,
  type WorkoutSession,
} from '../src/domain';

interface GateResult {
  readonly id: string;
  readonly status: 'PASS' | 'FAIL';
  readonly passed: boolean;
  readonly durationMs: number;
  readonly detail: string;
}

interface EvalSummary {
  readonly suite: 'foundation-smoke';
  readonly passed: boolean;
  readonly gates: readonly GateResult[];
}

interface SetFixture {
  readonly weightKg?: number;
  readonly weightLb?: number;
  readonly reps: number;
  readonly rpe?: number;
  readonly rir?: number;
  readonly side?: SetSide;
  readonly completed: boolean;
}

interface ExerciseFixture {
  readonly exerciseId: string;
  readonly sets: readonly SetFixture[];
}

interface SessionFixture {
  readonly id: string;
  readonly sourceRoutineId: string | null;
  readonly completedAt: string;
  readonly shuffleSwap?: {
    readonly originalExerciseId: string;
    readonly proposedExerciseId: string;
  };
  readonly exercises: readonly ExerciseFixture[];
}

interface SessionExpected {
  readonly minScore?: number;
  readonly maxScore?: number;
  readonly targetScore?: number;
  readonly tolerance?: number;
  readonly expectedEvLb?: number;
  readonly evLbTolerance?: number;
  readonly maxEffortRatio?: number;
  readonly coldStartTier?: 1 | 2 | 3;
  readonly isColdStartBaseline?: boolean;
}

type GoldenCase =
  | {
      readonly id: string;
      readonly phase: string;
      readonly kind: 'hill_curve';
      readonly description: string;
      readonly anchors: readonly {
        readonly ratio: number;
        readonly expectedScore: number;
        readonly tolerance: number;
      }[];
    }
  | {
      readonly id: string;
      readonly phase: string;
      readonly kind: 'session_score';
      readonly description: string;
      readonly bodyweightKg: number;
      readonly history: readonly SessionFixture[];
      readonly session: SessionFixture;
      readonly expected: SessionExpected;
    }
  | {
      readonly id: string;
      readonly phase: string;
      readonly kind: 'rpe_rir_parity';
      readonly description: string;
      readonly bodyweightKg: number;
      readonly history: readonly SessionFixture[];
      readonly rpeSession: SessionFixture;
      readonly rirSession: SessionFixture;
      readonly targetScore: number;
      readonly tolerance: number;
    }
  | {
      readonly id: string;
      readonly phase: string;
      readonly kind: 'unilateral_symmetry';
      readonly description: string;
      readonly bodyweightKg: number;
      readonly history: readonly SessionFixture[];
      readonly bothSession: SessionFixture;
      readonly splitSession: SessionFixture;
      readonly evTolerance: number;
    }
  | {
      readonly id: string;
      readonly phase: string;
      readonly kind: 'over_assistance_clamp';
      readonly description: string;
      readonly exerciseId: string;
      readonly assistKg: number;
      readonly reps: number;
      readonly bodyweightKg: number;
    }
  | {
      readonly id: string;
      readonly phase: string;
      readonly kind: 'unit_toggle_lossless';
      readonly description: string;
      readonly weightsKg: readonly number[];
      readonly toggleCount: number;
      readonly tolerance: number;
      readonly sampleScore: number;
    }
  | {
      readonly id: string;
      readonly phase: string;
      readonly kind: 'cold_start_empty';
      readonly description: string;
    }
  | {
      readonly id: string;
      readonly phase: string;
      readonly kind: 'retained_rollup_continuity';
      readonly description: string;
      readonly prunedScoresBps: readonly number[];
      readonly liveScoresBps: readonly number[];
      readonly tolerance: number;
    }
  | {
      readonly id: string;
      readonly phase: string;
      readonly kind: 'logging_unit_non_reps';
      readonly description: string;
      readonly exerciseId: string;
      readonly weightKg: number;
      readonly reps: number;
      readonly bodyweightKg: number;
      readonly expectedRepEquiv: number;
      readonly expectedEvKg: number;
      readonly tolerance: number;
    }
  | {
      readonly id: string;
      readonly phase: string;
      readonly kind: 'warmup_dampening';
      readonly description: string;
      readonly exerciseId: string;
      readonly workingWeightKg: number;
      readonly warmupRatio: number;
      readonly reps: number;
      readonly bodyweightKg: number;
      readonly expectedPhiInt: number;
      readonly expectedEvRatio: number;
      readonly tolerance: number;
    }
  | {
      readonly id: string;
      readonly phase: string;
      readonly kind: 'endurance_taper';
      readonly description: string;
      readonly weightKg: number;
      readonly points: readonly { readonly reps: number; readonly expectedMultiplier: number }[];
      readonly prExcludedReps: number;
      readonly tolerance: number;
    }
  | {
      readonly id: string;
      readonly phase: string;
      readonly kind: 'kappa_sensitivity';
      readonly description: string;
      readonly baselineExerciseId: string;
      readonly baselineWeightLb: number;
      readonly baselineReps: number;
      readonly candidateExerciseId: string;
      readonly candidateWeightLbPerArm: number;
      readonly candidateReps: number;
      readonly rpe: number;
      readonly perturbationsPct: readonly number[];
      readonly targetScore: number;
      readonly maxDeltaPts: number;
    };

interface GoldenDataset {
  readonly $schemaVersion: string;
  readonly suite: string;
  readonly passThreshold: number;
  readonly cases: readonly GoldenCase[];
}

const EPS = 1e-12;
const LATENCY_OPS = 1_000;
const LATENCY_BUDGET_MS = 150; // NFR-PERF-002 p95 budget

function approxEqual(actual: number, expected: number, tolerance = EPS): boolean {
  return Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance;
}

function runGate(id: string, check: () => string): GateResult {
  const start = performance.now();
  try {
    const detail = check();
    return {
      id,
      status: 'PASS',
      passed: true,
      durationMs: Number((performance.now() - start).toFixed(3)),
      detail,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      id,
      status: 'FAIL',
      passed: false,
      durationMs: Number((performance.now() - start).toFixed(3)),
      detail: message,
    };
  }
}

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

function parseOutArg(argv: readonly string[]): string | null {
  const outIdx = argv.indexOf('--out');
  if (outIdx === -1) return null;
  const target = argv[outIdx + 1];
  if (!target || target.startsWith('--')) {
    throw new Error('Missing file path after --out');
  }
  return target;
}

function loadCatalogById(): Record<string, Exercise> {
  const catalogPath = path.resolve(process.cwd(), 'src/data/catalog.p0.json');
  const parsed = JSON.parse(fs.readFileSync(catalogPath, 'utf8')) as readonly Exercise[];
  const byId: Record<string, Exercise> = {};
  for (const exercise of parsed) {
    byId[exercise.id] = exercise;
  }
  return byId;
}

function loadDynamicismDataset(): GoldenDataset {
  const datasetPath = path.resolve(process.cwd(), 'evals/datasets/dynamicism-golden.json');
  return JSON.parse(fs.readFileSync(datasetPath, 'utf8')) as GoldenDataset;
}

function resolveWeightKg(set: SetFixture): number {
  if (typeof set.weightKg === 'number') return set.weightKg;
  if (typeof set.weightLb === 'number') return lbToKg(set.weightLb);
  return 0;
}

function buildSession(fixture: SessionFixture): WorkoutSession {
  const exercises: SessionExercise[] = fixture.exercises.map((ex, exIdx) => {
    const sessionExerciseId = `${fixture.id}-ex-${exIdx}`;
    const sets: LoggedSet[] = ex.sets.map((set, setIdx) => ({
      id: `${sessionExerciseId}-s-${setIdx}`,
      sessionExerciseId,
      setIndex: setIdx,
      weightKg: resolveWeightKg(set),
      reps: set.reps,
      rpe: set.rpe,
      rir: set.rir,
      side: set.side,
      completed: set.completed,
      completedAt: set.completed ? fixture.completedAt : null,
      notes: '',
    }));
    return {
      id: sessionExerciseId,
      exerciseId: ex.exerciseId,
      orderIndex: exIdx,
      sets,
      notes: '',
    };
  });

  return {
    id: fixture.id,
    sourceRoutineId: fixture.sourceRoutineId,
    status: 'completed',
    startedAt: fixture.completedAt,
    completedAt: fixture.completedAt,
    exercises,
    totalVolumeKg: 0,
    dynamicismScore: null,
    shuffleMetadata: fixture.shuffleSwap
      ? {
          intensity: 'balanced',
          seed: `${fixture.id}:seed`,
          engineSource: 'deterministic',
          appliedScope: 'one_time',
          changes: [
            {
              slotId: 'slot-0',
              originalExerciseId: fixture.shuffleSwap.originalExerciseId,
              proposedExerciseId: fixture.shuffleSwap.proposedExerciseId,
              changeType: 'swapped',
            },
          ],
        }
      : null,
    notes: '',
  };
}

function evaluateSession(
  fixture: SessionFixture,
  historyFixtures: readonly SessionFixture[],
  exercisesById: Readonly<Record<string, Exercise>>,
  bodyweightKg: number,
) {
  const historyWindow = historyFixtures.map((entry) => buildSession(entry));
  const session = buildSession(fixture);
  return scoreSessionDynamicism({
    recordId: `rec-${fixture.id}`,
    session,
    exercisesById,
    historyWindow,
    referenceBodyweightKg: bodyweightKg,
    computedAt: fixture.completedAt,
  });
}

function getExercise(byId: Readonly<Record<string, Exercise>>, id: string): Exercise {
  const found = byId[id];
  if (!found) {
    throw new Error(`Missing exercise "${id}" in catalog.p0.json`);
  }
  return found;
}

function evaluateGoldenCase(
  testCase: GoldenCase,
  exercisesById: Readonly<Record<string, Exercise>>,
): void {
  switch (testCase.kind) {
    case 'hill_curve': {
      for (const anchor of testCase.anchors) {
        const actual = scoreFromEffortRatio(anchor.ratio);
        assert(
          approxEqual(actual, anchor.expectedScore, anchor.tolerance),
          `R=${anchor.ratio}: expected ${anchor.expectedScore}±${anchor.tolerance}, got ${actual}`,
        );
      }
      return;
    }

    case 'session_score': {
      const record = evaluateSession(
        testCase.session,
        testCase.history,
        exercisesById,
        testCase.bodyweightKg,
      );
      const { expected } = testCase;
      assert(
        Number.isFinite(record.score) && record.score >= 0 && record.score <= 100,
        `score out of [0, 100]: ${record.score}`,
      );
      if (expected.targetScore !== undefined && expected.tolerance !== undefined) {
        assert(
          approxEqual(record.score, expected.targetScore, expected.tolerance),
          `expected score ${expected.targetScore}±${expected.tolerance}, got ${record.score}`,
        );
      }
      if (expected.minScore !== undefined) {
        assert(
          record.score >= expected.minScore,
          `expected score >= ${expected.minScore}, got ${record.score}`,
        );
      }
      if (expected.maxScore !== undefined) {
        assert(
          record.score <= expected.maxScore,
          `expected score <= ${expected.maxScore}, got ${record.score}`,
        );
      }
      if (expected.expectedEvLb !== undefined && expected.evLbTolerance !== undefined) {
        const evLb = kgToLb(record.effortEquivalentVolumeKg ?? 0);
        assert(
          approxEqual(evLb, expected.expectedEvLb, expected.evLbTolerance),
          `expected EV ${expected.expectedEvLb}±${expected.evLbTolerance} lb-eq, got ${evLb}`,
        );
      }
      if (expected.maxEffortRatio !== undefined) {
        const ratio = record.breakdown?.effortRatio ?? Number.NaN;
        assert(
          ratio <= expected.maxEffortRatio + 1e-9,
          `expected effortRatio <= ${expected.maxEffortRatio}, got ${ratio}`,
        );
      }
      if (expected.coldStartTier !== undefined) {
        assert(
          record.breakdown?.coldStartTier === expected.coldStartTier,
          `expected coldStartTier ${expected.coldStartTier}, got ${String(record.breakdown?.coldStartTier)}`,
        );
      }
      if (expected.isColdStartBaseline !== undefined) {
        assert(
          record.breakdown?.isColdStartBaseline === expected.isColdStartBaseline,
          `expected isColdStartBaseline ${String(expected.isColdStartBaseline)}, got ${String(record.breakdown?.isColdStartBaseline)}`,
        );
      }
      return;
    }

    case 'rpe_rir_parity': {
      const rpeRec = evaluateSession(
        testCase.rpeSession,
        testCase.history,
        exercisesById,
        testCase.bodyweightKg,
      );
      const rirRec = evaluateSession(
        testCase.rirSession,
        testCase.history,
        exercisesById,
        testCase.bodyweightKg,
      );
      assert(rpeRec.score === rirRec.score, `RPE 8 (${rpeRec.score}) !== RIR 2 (${rirRec.score})`);
      assert(
        approxEqual(rpeRec.score, testCase.targetScore, testCase.tolerance),
        `expected ${testCase.targetScore}±${testCase.tolerance}, got ${rpeRec.score}`,
      );
      return;
    }

    case 'unilateral_symmetry': {
      const bothRec = evaluateSession(
        testCase.bothSession,
        testCase.history,
        exercisesById,
        testCase.bodyweightKg,
      );
      const splitRec = evaluateSession(
        testCase.splitSession,
        testCase.history,
        exercisesById,
        testCase.bodyweightKg,
      );
      const evBoth = bothRec.effortEquivalentVolumeKg ?? Number.NaN;
      const evSplit = splitRec.effortEquivalentVolumeKg ?? Number.NaN;
      assert(
        approxEqual(evSplit, evBoth, testCase.evTolerance),
        `EV mismatch: split=${evSplit}, both=${evBoth}`,
      );
      assert(
        splitRec.score === bothRec.score,
        `score mismatch: split=${splitRec.score}, both=${bothRec.score}`,
      );
      return;
    }

    case 'over_assistance_clamp': {
      const ex = getExercise(exercisesById, testCase.exerciseId);
      const set: LoggedSet = {
        id: 'assist-s0',
        sessionExerciseId: 'assist-e0',
        setIndex: 0,
        weightKg: testCase.assistKg,
        reps: testCase.reps,
        completed: true,
        completedAt: '2026-12-24T10:00:00.000Z',
        notes: '',
      };
      const mEff = computeEffectiveMassKg(ex, set, testCase.bodyweightKg);
      const ev = computeSetEffortVolume(ex, set, testCase.bodyweightKg, null);
      const record = evaluateSession(
        {
          id: 'over-assist',
          sourceRoutineId: null,
          completedAt: '2026-12-24T10:00:00.000Z',
          exercises: [
            {
              exerciseId: testCase.exerciseId,
              sets: [{ weightKg: testCase.assistKg, reps: testCase.reps, completed: true }],
            },
          ],
        },
        [
          {
            id: 'over-assist-h1',
            sourceRoutineId: null,
            completedAt: '2026-12-17T10:00:00.000Z',
            exercises: [
              {
                exerciseId: testCase.exerciseId,
                sets: [{ weightKg: 20, reps: testCase.reps, completed: true }],
              },
            ],
          },
        ],
        exercisesById,
        testCase.bodyweightKg,
      );
      assert(mEff === 0, `expected mEff === 0, got ${mEff}`);
      assert(ev === 0, `expected ev === 0, got ${ev}`);
      assert(
        Number.isFinite(record.score) && !Number.isNaN(record.score),
        `expected finite score, got ${record.score}`,
      );
      return;
    }

    case 'unit_toggle_lossless': {
      const initialBps = toScoreBps(testCase.sampleScore);
      for (const canonicalKg of testCase.weightsKg) {
        let displayed = canonicalKg;
        for (let toggle = 0; toggle < testCase.toggleCount; toggle += 1) {
          displayed = lbToKg(kgToLb(displayed));
        }
        assert(
          approxEqual(displayed, canonicalKg, testCase.tolerance),
          `${testCase.toggleCount}x toggle drifted for ${canonicalKg} kg: got ${displayed}`,
        );
      }
      assert(
        toScoreBps(testCase.sampleScore) === initialBps,
        'scoreBps drifted across unit toggles',
      );
      return;
    }

    case 'cold_start_empty': {
      const avg = computeAverageDynamicism([]);
      assert(avg === null, `expected null for empty history, got ${String(avg)}`);
      return;
    }

    case 'retained_rollup_continuity': {
      const allLive = [...testCase.prunedScoresBps, ...testCase.liveScoresBps];
      const avgBefore = computeAverageDynamicism(allLive);
      const prunedSumBps = testCase.prunedScoresBps.reduce((sum, v) => sum + v, 0);
      const avgAfter = computeAverageDynamicism(testCase.liveScoresBps, [
        {
          dynamicismScoreSumBps: prunedSumBps,
          dynamicismScoreCount: testCase.prunedScoresBps.length,
        },
      ]);
      if (avgBefore === null || avgAfter === null) {
        throw new Error('expected non-null rollup averages');
      }
      assert(
        approxEqual(avgAfter, avgBefore, testCase.tolerance),
        `rollup drift: before=${avgBefore}, after=${avgAfter}, diff=${Math.abs(avgAfter - avgBefore)}`,
      );
      return;
    }

    case 'logging_unit_non_reps': {
      const ex = getExercise(exercisesById, testCase.exerciseId);
      const unit = ex.equivalenceFactors.loggingUnit ?? 'reps';
      assert(
        estimateE1rm(Math.max(1, testCase.weightKg), testCase.reps, unit) === null,
        `${testCase.exerciseId} (${unit}) must be excluded from PR e1RM`,
      );
      assert(
        estimateDynamicismE1rm(Math.max(1, testCase.weightKg), testCase.reps, unit) === null,
        `${testCase.exerciseId} (${unit}) must be excluded from Dynamicism e1RM`,
      );
      const set: LoggedSet = {
        id: `${testCase.id}-s0`,
        sessionExerciseId: `${testCase.id}-e0`,
        setIndex: 0,
        weightKg: testCase.weightKg,
        reps: testCase.reps,
        completed: true,
        completedAt: '2026-12-24T10:00:00.000Z',
        notes: '',
      };
      const repEquiv = computeRepEquiv(ex, set);
      const ev = computeSetEffortVolume(ex, set, testCase.bodyweightKg, null);
      assert(
        approxEqual(repEquiv, testCase.expectedRepEquiv, testCase.tolerance),
        `repEquiv expected ${testCase.expectedRepEquiv}, got ${repEquiv}`,
      );
      assert(
        approxEqual(ev, testCase.expectedEvKg, testCase.tolerance),
        `EV expected ${testCase.expectedEvKg}, got ${ev}`,
      );
      return;
    }

    case 'warmup_dampening': {
      const ex = getExercise(exercisesById, testCase.exerciseId);
      const refE1rmKg = estimateDynamicismE1rm(testCase.workingWeightKg, testCase.reps);
      assert(refE1rmKg !== null, 'expected valid working ref e1RM');
      const workingSet: LoggedSet = {
        id: 'work-s0',
        sessionExerciseId: 'work-e0',
        setIndex: 0,
        weightKg: testCase.workingWeightKg,
        reps: testCase.reps,
        completed: true,
        completedAt: '2026-12-24T10:00:00.000Z',
        notes: '',
      };
      const warmupSet: LoggedSet = {
        ...workingSet,
        id: 'warm-s0',
        weightKg: testCase.workingWeightKg * testCase.warmupRatio,
      };
      const warmupMass = computeEffectiveMassKg(ex, warmupSet, testCase.bodyweightKg);
      const warmupPhi = computeIntensityFactor(ex, warmupSet, warmupMass, refE1rmKg);
      const workingEv = computeSetEffortVolume(ex, workingSet, testCase.bodyweightKg, refE1rmKg);
      const warmupEv = computeSetEffortVolume(ex, warmupSet, testCase.bodyweightKg, refE1rmKg);
      const evRatio = warmupEv / workingEv;
      assert(
        approxEqual(warmupPhi, testCase.expectedPhiInt, testCase.tolerance),
        `warm-up phi_int expected ${testCase.expectedPhiInt}, got ${warmupPhi}`,
      );
      assert(
        approxEqual(evRatio, testCase.expectedEvRatio, testCase.tolerance),
        `warm-up EV ratio expected ${testCase.expectedEvRatio}, got ${evRatio}`,
      );
      return;
    }

    case 'endurance_taper': {
      for (const point of testCase.points) {
        const mult = dynamicismRepMultiplier(point.reps);
        assert(
          approxEqual(mult, point.expectedMultiplier, testCase.tolerance),
          `multiplier(${point.reps}) expected ${point.expectedMultiplier}, got ${mult}`,
        );
      }
      assert(
        estimateE1rm(testCase.weightKg, testCase.prExcludedReps) === null,
        `PR e1RM must exclude ${testCase.prExcludedReps} reps`,
      );
      assert(
        estimateDynamicismE1rm(testCase.weightKg, 50) === testCase.weightKg * 1.75,
        'Dynamicism e1RM must cap flat at 1.75x for 50 reps',
      );
      return;
    }

    case 'kappa_sensitivity': {
      const baseEx = getExercise(exercisesById, testCase.baselineExerciseId);
      const candEx = getExercise(exercisesById, testCase.candidateExerciseId);
      const baseSet: LoggedSet = {
        id: 'sens-base',
        sessionExerciseId: 'sens-e0',
        setIndex: 0,
        weightKg: lbToKg(testCase.baselineWeightLb),
        reps: testCase.baselineReps,
        rpe: testCase.rpe,
        completed: true,
        completedAt: '2026-12-24T10:00:00.000Z',
        notes: '',
      };
      const candSet: LoggedSet = {
        ...baseSet,
        id: 'sens-cand',
        weightKg: lbToKg(testCase.candidateWeightLbPerArm),
        reps: testCase.candidateReps,
        side: 'both',
      };
      const baseEv = computeSetEffortVolume(baseEx, baseSet, 75, null);
      const baseKappa = computeKappa(candEx.equivalenceFactors);
      for (const pct of testCase.perturbationsPct) {
        const perturbedKappa = baseKappa * (1 + pct / 100);
        const candMass = computeEffectiveMassKg(candEx, candSet, 75);
        const candPhi = computeIntensityFactor(candEx, candSet, candMass, null);
        const candEv = candMass * computeRepEquiv(candEx, candSet) * perturbedKappa * candPhi;
        const score = scoreFromEffortRatio(candEv / baseEv);
        assert(
          Math.abs(score - testCase.targetScore) <= testCase.maxDeltaPts,
          `kappa ${pct >= 0 ? '+' : ''}${pct}% yielded ${score.toFixed(2)} (outside ${testCase.targetScore}±${testCase.maxDeltaPts})`,
        );
      }
      return;
    }
  }
}

function runFoundationSmokeEvals(): EvalSummary {
  const gates: GateResult[] = [
    runGate('EVAL-SAFE-001', () => {
      // Golden FNV-1a 32-bit vectors locked in ADR-003.
      assert(fnv1a32('') === 0x811c9dc5, `Expected empty FNV-1a 0x811c9dc5, got ${fnv1a32('')}`);
      assert(
        fnv1a32('foobar') === 0xbf9cf968,
        `Expected "foobar" FNV-1a 0xbf9cf968, got ${fnv1a32('foobar')}`,
      );
      const goldenSeed = 'workout-shuffler:v1:seed';
      assert(
        fnv1a32(goldenSeed) === 0x29d3ab28,
        `Expected "${goldenSeed}" FNV-1a 0x29d3ab28, got ${fnv1a32(goldenSeed)}`,
      );

      const expectedFirstThree = [0.1577230147086084, 0.17998701822943985, 0.23468970437534153];
      const goldenRng = createSeededRng(goldenSeed);
      assert(
        goldenRng.seedUint32 === 0x29d3ab28,
        `Expected seedUint32 0x29d3ab28, got ${goldenRng.seedUint32}`,
      );
      for (const [idx, expected] of expectedFirstThree.entries()) {
        const actual = goldenRng.nextFloat();
        assert(actual === expected, `mulberry32[${idx}] expected ${expected}, got ${actual}`);
      }

      // Cross-call determinism + range bounds including astral UTF-8 seed.
      const rngA = createSeededRng('smoke-determinism:🏋️:v1');
      const rngB = createSeededRng('smoke-determinism:🏋️:v1');
      assert(rngA.seedUint32 === rngB.seedUint32, 'Astral UTF-8 seed hash mismatch');
      for (let i = 0; i < 50; i += 1) {
        const fA = rngA.nextFloat();
        const fB = rngB.nextFloat();
        assert(fA === fB, `nextFloat mismatch at draw ${i}`);
        assert(fA >= 0 && fA < 1, `nextFloat out of [0, 1): ${fA}`);

        const nA = rngA.nextInt(17);
        const nB = rngB.nextInt(17);
        assert(nA === nB, `nextInt mismatch at draw ${i}`);
        assert(Number.isInteger(nA) && nA >= 0 && nA < 17, `nextInt out of [0, 17): ${nA}`);
      }

      return 'PRNG golden vectors, astral UTF-8 seed, and 100 cross-call draws verified';
    }),

    runGate('EVAL-DYN-001', () => {
      const exercisesById = loadCatalogById();
      const dataset = loadDynamicismDataset();
      const failures: string[] = [];
      let passedCount = 0;

      for (const testCase of dataset.cases) {
        try {
          evaluateGoldenCase(testCase, exercisesById);
          passedCount += 1;
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          failures.push(`${testCase.id}: ${message}`);
        }
      }

      const totalCount = dataset.cases.length;
      const passRate = totalCount === 0 ? 0 : passedCount / totalCount;
      assert(
        passRate >= dataset.passThreshold,
        `Golden accuracy ${(passRate * 100).toFixed(1)}% (${passedCount}/${totalCount}) ` +
          `< ${(dataset.passThreshold * 100).toFixed(0)}%: ${failures.join(' | ')}`,
      );

      // Retain strict Epley foundation anchor check (OC-05).
      assert(estimateE1rm(100, 1) === 100, 'Expected Epley(100, 1) === 100');
      assert(estimateE1rm(100, 15) === 150, 'Expected Epley(100, 15) === 150');
      assert(estimateE1rm(100, 16) === null, 'Expected Epley(100, 16) === null');

      const failureSuffix = failures.length > 0 ? ` (non-blocking: ${failures.join('; ')})` : '';
      return (
        `${passedCount}/${totalCount} (${(passRate * 100).toFixed(1)}%) P0 golden cases passed ` +
        `(threshold >= ${(dataset.passThreshold * 100).toFixed(0)}%)${failureSuffix}`
      );
    }),

    runGate('EVAL-LAT-001', () => {
      const rng = createSeededRng('eval-lat-001:smoke');
      let checksum = 0;
      const start = performance.now();
      for (let i = 0; i < LATENCY_OPS; i += 1) {
        const wKg = 20 + rng.nextFloat() * 140;
        const reps = 1 + rng.nextInt(35);
        const lb = kgToLb(wKg);
        const backKg = lbToKg(lb);
        checksum += estimateE1rm(backKg, reps) ?? 0;
        checksum += estimateDynamicismE1rm(backKg, reps) ?? 0;
      }
      const elapsedMs = performance.now() - start;

      assert(Number.isFinite(checksum) && checksum > 0, `Invalid checksum: ${checksum}`);
      assert(
        elapsedMs < LATENCY_BUDGET_MS,
        `${LATENCY_OPS} PRNG+e1RM ops took ${elapsedMs.toFixed(3)}ms ` +
          `(budget < ${LATENCY_BUDGET_MS}ms)`,
      );

      return (
        `${LATENCY_OPS} PRNG+e1RM ops completed in ${elapsedMs.toFixed(3)}ms ` +
        `(budget < ${LATENCY_BUDGET_MS}ms)`
      );
    }),
  ];

  // Extension slot: load golden benchmark suites from `evals/datasets/` as later specs land:
  // - spec 06a-manual-shuffle: `EVAL-SAFE-001`, `EVAL-BAL-001`, `EVAL-NOV-001`,
  //   `EVAL-ORD-001`, `EVAL-LAT-001`
  // - spec 07-model-intelligence-layer: P1 advisor fault-injection & deterministic fallback replay

  return {
    suite: 'foundation-smoke',
    passed: gates.every((gate) => gate.passed),
    gates,
  };
}

function main(): void {
  const outPath = parseOutArg(process.argv.slice(2));
  const summary = runFoundationSmokeEvals();

  if (outPath) {
    const resolved = path.resolve(process.cwd(), outPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    fs.writeFileSync(resolved, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
  }

  console.log(JSON.stringify(summary));
  process.exit(summary.passed ? 0 : 1);
}

main();
