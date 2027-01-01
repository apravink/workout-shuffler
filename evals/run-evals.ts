import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

import {
  buildRecencySummary,
  buildSlotAllowlists,
  computeAverageDynamicism,
  computeEffectiveMassKg,
  computeFreshnessAdjustment,
  computeIntensityFactor,
  computeKappa,
  computePlannedMuscleSets,
  computeRepEquiv,
  computeSetEffortVolume,
  createSeededRng,
  dynamicismRepMultiplier,
  estimateDynamicismE1rm,
  estimateE1rm,
  evaluateSupersetEquivalence,
  fnv1a32,
  getBaseSlotId,
  kgToLb,
  lbToKg,
  proposeShuffle,
  scoreFromEffortRatio,
  scoreSessionDynamicism,
  SUPERSET_COMPANION_SUFFIX,
  toScoreBps,
  validateShuffleProposal,
  type DynamicismRecord,
  type Exercise,
  type FreshnessAdjustmentInput,
  type FreshnessBand,
  type LoggedSet,
  type LowBandReason,
  type MovementPattern,
  type Routine,
  type RoutineExercise,
  type SessionExercise,
  type SetSide,
  type ShuffleIntensity,
  type ShuffleProposal,
  type ShuffleRequest,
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
    }
  | {
      readonly id: string;
      readonly phase: string;
      readonly kind: 'freshness_adjustment';
      readonly description: string;
      readonly samples: readonly FreshnessSample[];
      readonly minGapCheck?: {
        readonly sampleLabel: string;
        readonly baselineScore: number;
        readonly minGap: number;
      };
    }
  | {
      readonly id: string;
      readonly phase: string;
      readonly kind: 'superset_equivalence';
      readonly description: string;
      readonly checks: readonly SupersetEquivalenceCheck[];
    };

interface FreshnessSample {
  readonly label: string;
  readonly input: FreshnessAdjustmentInput;
  readonly expected: {
    readonly targetScore: number;
    readonly scoreTolerance: number;
    readonly minScore?: number;
    readonly maxScore?: number;
    readonly expectedBand: FreshnessBand;
    readonly expectedLowBandReason: LowBandReason | null;
    readonly expectedFreshnessBonus?: number;
    readonly expectedStagnationPenalty?: number;
    readonly expectedRegressionPenalty?: number;
    readonly expectedSwapPriorityWeight?: number;
    readonly minSwapPriorityWeight?: number;
  };
}

interface SupersetEquivalenceCheck {
  readonly label: string;
  readonly originalExerciseId: string;
  readonly originalTargetSets: number;
  readonly originalReps: number;
  readonly originalWeightKg: number;
  readonly pairedExercises: readonly [
    {
      readonly exerciseId: string;
      readonly targetSets: number;
      readonly reps: number;
      readonly weightKg: number;
    },
    {
      readonly exerciseId: string;
      readonly targetSets: number;
      readonly reps: number;
      readonly weightKg: number;
    },
  ];
  readonly intraSetRestSeconds: number;
  readonly referenceBodyweightKg: number;
  readonly expectedPassed: boolean;
  readonly maxAbsDeltaPct?: number;
  readonly minAbsDeltaPct?: number;
  readonly expectedDensityMultiplier?: number;
  readonly densityTolerance?: number;
}

interface GoldenDataset {
  readonly $schemaVersion: string;
  readonly suite: string;
  readonly passThreshold: number;
  readonly cases: readonly GoldenCase[];
}

interface ShuffleRecentSessionFixture {
  readonly daysAgo: number;
  readonly exerciseIds: readonly string[];
}

interface ShuffleGoldenScenario {
  readonly id: string;
  readonly category: string;
  readonly description: string;
  readonly templateId?: string;
  readonly customRoutine?: Routine;
  readonly intensity: ShuffleIntensity;
  readonly lockedSlotIds: readonly string[];
  readonly seed: string;
  readonly recentSessions: readonly ShuffleRecentSessionFixture[];
  readonly dynamicismSignals?: readonly DynamicismRecord[];
  readonly checkMultiShuffle: boolean;
  readonly expectSupersetBreak?: boolean;
  readonly expectSupersetSwap?: boolean;
  readonly expectStagnantSwapped?: {
    readonly stagnantExerciseId: string;
    readonly freshExerciseId: string;
  };
}

interface ShuffleGoldenDataset {
  readonly $schemaVersion: string;
  readonly suite: string;
  readonly referenceCompletedAt: string;
  readonly thresholds: {
    readonly safety: number;
    readonly balance: number;
    readonly novelty: number;
    readonly meanJaccardDistance: number;
    readonly ordering: number;
    readonly latencyP95Ms: number;
  };
  readonly scenarios: readonly ShuffleGoldenScenario[];
}

interface PreparedShuffleScenario {
  readonly scenario: ShuffleGoldenScenario;
  readonly request: ShuffleRequest;
  readonly proposal: ShuffleProposal;
  readonly multiProposals: readonly ShuffleProposal[];
}

const EPS = 1e-12;
const LATENCY_BUDGET_MS = 150; // NFR-PERF-002 p95 budget
const SHUFFLE_BENCH_SLOTS = 15;
const SHUFFLE_BENCH_CATALOG_SIZE = 500;
const SHUFFLE_BENCH_SESSIONS = 1_000;
const SHUFFLE_BENCH_WARMUP = 20;
const SHUFFLE_BENCH_ITERS = 200;
const MS_PER_DAY = 86_400_000;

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

function loadCatalogArray(): readonly Exercise[] {
  const catalogPath = path.resolve(process.cwd(), 'src/data/catalog.p0.json');
  return JSON.parse(fs.readFileSync(catalogPath, 'utf8')) as readonly Exercise[];
}

function loadCatalogById(): Record<string, Exercise> {
  const parsed = loadCatalogArray();
  const byId: Record<string, Exercise> = {};
  for (const exercise of parsed) {
    byId[exercise.id] = exercise;
  }
  return byId;
}

function loadStarterTemplatesById(): Record<string, Routine> {
  const templatesPath = path.resolve(process.cwd(), 'src/data/starterTemplates.p0.json');
  const parsed = JSON.parse(fs.readFileSync(templatesPath, 'utf8')) as readonly Routine[];
  const byId: Record<string, Routine> = {};
  for (const template of parsed) {
    byId[template.id] = template;
  }
  return byId;
}

function loadDynamicismDataset(): GoldenDataset {
  const datasetPath = path.resolve(process.cwd(), 'evals/datasets/dynamicism-golden.json');
  return JSON.parse(fs.readFileSync(datasetPath, 'utf8')) as GoldenDataset;
}

function loadShuffleDataset(): ShuffleGoldenDataset {
  const datasetPath = path.resolve(process.cwd(), 'evals/datasets/shuffle-golden.json');
  return JSON.parse(fs.readFileSync(datasetPath, 'utf8')) as ShuffleGoldenDataset;
}

function buildShuffleHistory(
  scenarioId: string,
  fixtures: readonly ShuffleRecentSessionFixture[],
  referenceCompletedAt: string,
): readonly WorkoutSession[] {
  const refMs = Date.parse(referenceCompletedAt);
  return fixtures.map((entry, idx) => {
    const completedAt = new Date(refMs - entry.daysAgo * MS_PER_DAY).toISOString();
    const sessionId = `${scenarioId}-hist-${idx}`;
    const exercises: SessionExercise[] = entry.exerciseIds.map((exerciseId, exIdx) => {
      const sessionExerciseId = `${sessionId}-ex-${exIdx}`;
      return {
        id: sessionExerciseId,
        exerciseId,
        orderIndex: exIdx,
        sets: [
          {
            id: `${sessionExerciseId}-s-0`,
            sessionExerciseId,
            setIndex: 0,
            weightKg: 60,
            reps: 8,
            completed: true,
            completedAt,
            notes: '',
          },
        ],
        notes: '',
      };
    });
    return {
      id: sessionId,
      sourceRoutineId: null,
      status: 'completed',
      startedAt: completedAt,
      completedAt,
      exercises,
      totalVolumeKg: 480 * entry.exerciseIds.length,
      dynamicismScore: 80,
      shuffleMetadata: null,
      notes: '',
    };
  });
}

function prepareShuffleScenarios(
  dataset: ShuffleGoldenDataset,
  catalog: readonly Exercise[],
  templatesById: Readonly<Record<string, Routine>>,
): readonly PreparedShuffleScenario[] {
  return dataset.scenarios.map((scenario) => {
    const routineSnapshot = scenario.customRoutine
      ? scenario.customRoutine
      : scenario.templateId
        ? templatesById[scenario.templateId]
        : undefined;
    if (!routineSnapshot) {
      throw new Error(`Scenario "${scenario.id}" references missing routine/template.`);
    }

    const request: ShuffleRequest = {
      routineSnapshot,
      historyWindow: buildShuffleHistory(
        scenario.id,
        scenario.recentSessions,
        dataset.referenceCompletedAt,
      ),
      ...(scenario.dynamicismSignals !== undefined
        ? { dynamicismSignals: scenario.dynamicismSignals }
        : {}),
      intensity: scenario.intensity,
      lockedSlotIds: scenario.lockedSlotIds,
      seed: scenario.seed,
      avoidProposalFingerprints: [],
    };

    const proposal = proposeShuffle(request, catalog);
    const multiProposals: ShuffleProposal[] = [proposal];

    if (scenario.checkMultiShuffle) {
      const avoided: string[] = [proposal.proposalFingerprint];
      for (let step = 1; step <= 2; step += 1) {
        const nextProposal = proposeShuffle(
          {
            ...request,
            seed: `${scenario.seed}:again:${step}`,
            avoidProposalFingerprints: [...avoided],
          },
          catalog,
        );
        multiProposals.push(nextProposal);
        avoided.push(nextProposal.proposalFingerprint);
      }
    }

    return { scenario, request, proposal, multiProposals };
  });
}

function assertHardProposalInvariants(
  label: string,
  request: ShuffleRequest,
  proposal: ShuffleProposal,
  exercisesById: Readonly<Record<string, Exercise>>,
): void {
  const independent = validateShuffleProposal(request, proposal.proposedItems, exercisesById);
  assert(
    proposal.safetyReport.passed && proposal.safetyReport.violations.length === 0,
    `${label}: safetyReport failed: ${proposal.safetyReport.violations.join('; ')}`,
  );
  assert(
    independent.passed && independent.violations.length === 0,
    `${label}: independent validator failed: ${independent.violations.join('; ')}`,
  );

  const origItems = request.routineSnapshot.items;
  assert(
    proposal.proposedItems.length >= origItems.length,
    `${label}: slot count shrank (${proposal.proposedItems.length} < ${origItems.length})`,
  );

  const origBySlotId = new Map<string, RoutineExercise>(
    origItems.map((item) => [item.slotId, item]),
  );
  const lockedSet = new Set(request.lockedSlotIds);
  const lockedExerciseIds = new Set(
    origItems.filter((item) => lockedSet.has(item.slotId)).map((item) => item.exerciseId),
  );
  const orderedProposed = [...proposal.proposedItems].sort((a, b) =>
    a.orderIndex !== b.orderIndex ? a.orderIndex - b.orderIndex : a.slotId < b.slotId ? -1 : 1,
  );
  const posBySlotId = new Map<string, number>();
  const slotCountById = new Map<string, number>();
  for (let i = 0; i < orderedProposed.length; i += 1) {
    const slotId = orderedProposed[i].slotId;
    if (!posBySlotId.has(slotId)) posBySlotId.set(slotId, i);
    slotCountById.set(slotId, (slotCountById.get(slotId) ?? 0) + 1);
  }

  const seenSlotIds = new Set<string>();
  const seenUnlockedExerciseIds = new Set<string>();
  let validCompanionCount = 0;

  for (const proposed of proposal.proposedItems) {
    assert(!seenSlotIds.has(proposed.slotId), `${label}: duplicate slotId "${proposed.slotId}"`);
    seenSlotIds.add(proposed.slotId);

    assert(
      Object.hasOwn(exercisesById, proposed.exerciseId),
      `${label}: missing catalog exercise "${proposed.exerciseId}"`,
    );

    const orig = origBySlotId.get(proposed.slotId);
    if (orig === undefined) {
      assert(
        proposed.slotId.endsWith(SUPERSET_COMPANION_SUFFIX),
        `${label}: unknown slotId "${proposed.slotId}"`,
      );
      const baseSlotId = getBaseSlotId(proposed.slotId);
      assert(
        origBySlotId.has(baseSlotId),
        `${label}: companion "${proposed.slotId}" references missing base slot "${baseSlotId}"`,
      );
      assert(
        !lockedSet.has(baseSlotId),
        `${label}: companion "${proposed.slotId}" attached to locked base slot "${baseSlotId}"`,
      );
      const basePos = posBySlotId.get(baseSlotId);
      const compPos = posBySlotId.get(proposed.slotId);
      assert(
        basePos !== undefined &&
          compPos !== undefined &&
          slotCountById.get(baseSlotId) === 1 &&
          slotCountById.get(proposed.slotId) === 1,
        `${label}: companion "${proposed.slotId}" and base "${baseSlotId}" must each appear once`,
      );
      const baseItem = orderedProposed[basePos as number];
      assert(
        Math.abs((basePos as number) - (compPos as number)) === 1 &&
          Math.abs(baseItem.orderIndex - proposed.orderIndex) === 1,
        `${label}: companion "${proposed.slotId}" is not adjacent to base slot "${baseSlotId}"`,
      );
      const compGroup = proposed.supersetGroupId ?? '';
      assert(
        compGroup.trim().length > 0 && baseItem.supersetGroupId === compGroup,
        `${label}: companion "${proposed.slotId}" must share exact non-empty supersetGroupId with "${baseSlotId}"`,
      );
      validCompanionCount += 1;
    }

    if (orig && lockedSet.has(proposed.slotId)) {
      assert(
        proposed.exerciseId === orig.exerciseId &&
          proposed.targetSets === orig.targetSets &&
          proposed.repRangeMin === orig.repRangeMin &&
          proposed.repRangeMax === orig.repRangeMax &&
          proposed.restSeconds === orig.restSeconds,
        `${label}: locked slot "${proposed.slotId}" was mutated`,
      );
    } else {
      assert(
        !lockedExerciseIds.has(proposed.exerciseId),
        `${label}: unlocked slot "${proposed.slotId}" duplicates locked exercise "${proposed.exerciseId}"`,
      );
      assert(
        !seenUnlockedExerciseIds.has(proposed.exerciseId),
        `${label}: duplicate unlocked exercise "${proposed.exerciseId}"`,
      );
      seenUnlockedExerciseIds.add(proposed.exerciseId);
    }
  }

  for (const orig of origItems) {
    assert(seenSlotIds.has(orig.slotId), `${label}: missing original slotId "${orig.slotId}"`);
  }
  assert(
    proposal.proposedItems.length === origItems.length + validCompanionCount,
    `${label}: slot count mismatch (${proposal.proposedItems.length} !== ${origItems.length + validCompanionCount})`,
  );
}

function assertP1ScenarioExpectations(entry: PreparedShuffleScenario): void {
  const { scenario, request, proposal } = entry;
  const label = scenario.id;

  if (scenario.expectSupersetBreak) {
    const origGroups = new Map<string, string[]>();
    for (const item of request.routineSnapshot.items) {
      const groupId = item.supersetGroupId?.trim() ?? '';
      if (groupId.length === 0) continue;
      const bucket = origGroups.get(groupId) ?? [];
      bucket.push(item.slotId);
      origGroups.set(groupId, bucket);
    }
    assert(
      origGroups.size > 0,
      `${label}: fixture must define at least one original supersetGroupId`,
    );

    const propGroups = new Map<string, RoutineExercise[]>();
    for (const item of proposal.proposedItems) {
      const groupId = item.supersetGroupId?.trim() ?? '';
      if (groupId.length === 0) continue;
      const bucket = propGroups.get(groupId) ?? [];
      bucket.push(item);
      propGroups.set(groupId, bucket);
    }

    for (const [groupId, members] of propGroups.entries()) {
      assert(
        members.length >= 2,
        `${label}: orphan 1-slot supersetGroupId "${groupId}" left in proposedItems`,
      );
    }

    let brokeOriginal = false;
    for (const [groupId, origSlotIds] of origGroups.entries()) {
      const remaining = propGroups.get(groupId);
      if (!remaining || remaining.length < origSlotIds.length) {
        brokeOriginal = true;
        break;
      }
      const changed = origSlotIds.some((slotId) => {
        const origEx = request.routineSnapshot.items.find((i) => i.slotId === slotId)?.exerciseId;
        const propEx = proposal.proposedItems.find((i) => i.slotId === slotId)?.exerciseId;
        return origEx !== propEx;
      });
      if (changed) {
        brokeOriginal = true;
        break;
      }
    }
    assert(brokeOriginal, `${label}: expected original superset group to be broken`);
  }

  if (scenario.expectSupersetSwap) {
    const ssChanges = proposal.changes.filter((c) => c.changeType === 'superset_swap');
    assert(ssChanges.length >= 2, `${label}: expected superset_swap changes (base + companion)`);
    const companions = proposal.proposedItems.filter((item) =>
      item.slotId.endsWith(SUPERSET_COMPANION_SUFFIX),
    );
    assert(companions.length >= 1, `${label}: expected at least one ::ss companion slot`);
    for (const companion of companions) {
      const baseSlotId = getBaseSlotId(companion.slotId);
      const base = proposal.proposedItems.find((item) => item.slotId === baseSlotId);
      const group = companion.supersetGroupId?.trim() ?? '';
      assert(
        base !== undefined &&
          group.length > 0 &&
          base.supersetGroupId === companion.supersetGroupId,
        `${label}: companion "${companion.slotId}" must share non-empty supersetGroupId with "${baseSlotId}"`,
      );
    }
    assert(
      Math.abs(proposal.estimatedEffortDeltaPct) <= 15,
      `${label}: |estimatedEffortDeltaPct| (${proposal.estimatedEffortDeltaPct}%) exceeded 15%`,
    );
  }

  if (scenario.expectStagnantSwapped) {
    const { stagnantExerciseId, freshExerciseId } = scenario.expectStagnantSwapped;
    const stagnantChange = proposal.changes.find(
      (c) => c.originalExerciseId === stagnantExerciseId,
    );
    const freshChange = proposal.changes.find((c) => c.originalExerciseId === freshExerciseId);
    assert(
      stagnantChange !== undefined &&
        (stagnantChange.changeType === 'swapped' ||
          stagnantChange.changeType === 'superset_swap') &&
        stagnantChange.proposedExerciseId !== stagnantExerciseId,
      `${label}: expected stagnant exercise "${stagnantExerciseId}" to be swapped`,
    );
    assert(
      freshChange !== undefined && freshChange.changeType === 'kept',
      `${label}: expected fresh exercise "${freshExerciseId}" to be kept`,
    );
  }
}

function jaccardDistance(aIds: readonly string[], bIds: readonly string[]): number {
  const setA = new Set(aIds);
  const setB = new Set(bIds);
  let intersection = 0;
  for (const id of setA) {
    if (setB.has(id)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : 1 - intersection / union;
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx] ?? 0;
}

function buildLatencyFixture(): {
  readonly catalog: readonly Exercise[];
  readonly routine: Routine;
  readonly history: readonly WorkoutSession[];
} {
  const rng = createSeededRng('eval-lat-001:synthetic-500x1000');
  const patterns: readonly MovementPattern[] = [
    'squat',
    'hinge',
    'horizontal_push',
    'horizontal_pull',
    'vertical_push',
    'vertical_pull',
    'lunge',
    'carry',
    'core',
    'isolation',
  ];
  const primaryByPattern: Readonly<Record<MovementPattern, readonly string[]>> = {
    squat: ['quads', 'glutes'],
    hinge: ['hamstrings', 'glutes'],
    horizontal_push: ['chest'],
    horizontal_pull: ['lats', 'upper_back'],
    vertical_push: ['shoulders'],
    vertical_pull: ['lats'],
    lunge: ['quads', 'glutes'],
    carry: ['forearms', 'traps'],
    core: ['core'],
    isolation: ['biceps'],
  };

  const perPattern = SHUFFLE_BENCH_CATALOG_SIZE / patterns.length;
  const catalog: Exercise[] = [];
  for (let pIdx = 0; pIdx < patterns.length; pIdx += 1) {
    const pattern = patterns[pIdx];
    const ids: string[] = [];
    for (let i = 0; i < perPattern; i += 1) {
      ids.push(`syn_${pattern}_${i}`);
    }
    for (let i = 0; i < perPattern; i += 1) {
      const id = ids[i];
      const edges = [];
      for (let offset = 1; offset <= 6; offset += 1) {
        const targetExerciseId = ids[(i + offset) % perPattern];
        edges.push({
          targetExerciseId,
          similarityScore: 0.78 + ((offset * 3) % 15) / 100,
          relationship: offset <= 2 ? ('variation' as const) : ('equivalent' as const),
        });
      }
      catalog.push({
        id,
        name: id,
        aliases: [],
        primaryMuscles:
          pattern === 'isolation' && i >= 25 ? ['triceps'] : primaryByPattern[pattern],
        secondaryMuscles: ['core'],
        movementPattern: pattern,
        equipment: i % 2 === 0 ? 'barbell' : 'dumbbell',
        mechanics: pattern === 'isolation' ? 'isolation' : 'compound',
        laterality: i % 4 === 0 ? 'unilateral' : 'bilateral',
        loadType: 'external',
        mediaFrames: [],
        isBundled: true,
        equivalenceFactors: {
          leverageLoadFactor: 1.0,
          stabilizationFactor: 1.0,
          unilateralFactor: i % 4 === 0 ? 1.05 : 1.0,
          romWorkFactor: 1.0,
          loadMultiplier: 1,
          bodyweightRatio: 0,
          loggingUnit: 'reps',
        },
        substitutionEdges: edges,
      });
    }
  }

  const slotExerciseIds = [
    'syn_squat_0',
    'syn_hinge_0',
    'syn_horizontal_push_0',
    'syn_horizontal_pull_0',
    'syn_vertical_push_0',
    'syn_vertical_pull_0',
    'syn_lunge_0',
    'syn_carry_0',
    'syn_core_0',
    'syn_squat_1',
    'syn_hinge_1',
    'syn_horizontal_push_1',
    'syn_horizontal_pull_1',
    'syn_isolation_0',
    'syn_isolation_25',
  ];
  assert(
    slotExerciseIds.length === SHUFFLE_BENCH_SLOTS,
    `Expected ${SHUFFLE_BENCH_SLOTS} benchmark slots`,
  );

  const items: RoutineExercise[] = slotExerciseIds.map((exerciseId, idx) => ({
    slotId: `bench-slot-${idx}`,
    exerciseId,
    orderIndex: idx,
    targetSets: idx < 6 ? 4 : 3,
    repRangeMin: idx < 13 ? 6 : 10,
    repRangeMax: idx < 13 ? 10 : 15,
    restSeconds: idx < 13 ? 120 : 60,
    isLockedByDefault: false,
    notes: '',
  }));

  const routine: Routine = {
    id: 'bench-routine-15',
    name: 'Synthetic 15-Slot Benchmark',
    description: '',
    items,
    createdAt: '2027-01-01T00:00:00.000Z',
    updatedAt: '2027-01-01T00:00:00.000Z',
  };

  // Unsorted 1,000 historical sessions spanning ~180 days so recency scanning runs unfiltered.
  const baseMs = Date.parse('2027-01-01T10:00:00.000Z');
  const history: WorkoutSession[] = [];
  for (let i = 0; i < SHUFFLE_BENCH_SESSIONS; i += 1) {
    const daysAgo = rng.nextInt(180);
    const hoursAgo = rng.nextInt(24);
    const completedAt = new Date(baseMs - (daysAgo * 24 + hoursAgo) * 3_600_000).toISOString();
    const exerciseCount = 5 + rng.nextInt(4);
    const exercises: SessionExercise[] = [];
    for (let e = 0; e < exerciseCount; e += 1) {
      const ex = catalog[rng.nextInt(catalog.length)];
      const sessionExerciseId = `bench-h-${i}-e-${e}`;
      exercises.push({
        id: sessionExerciseId,
        exerciseId: ex.id,
        orderIndex: e,
        sets: [
          {
            id: `${sessionExerciseId}-s-0`,
            sessionExerciseId,
            setIndex: 0,
            weightKg: 60,
            reps: 10,
            completed: true,
            completedAt,
            notes: '',
          },
        ],
        notes: '',
      });
    }
    history.push({
      id: `bench-h-${i}`,
      sourceRoutineId: i % 3 === 0 ? routine.id : null,
      status: 'completed',
      startedAt: completedAt,
      completedAt,
      exercises,
      totalVolumeKg: 2400,
      dynamicismScore: 78,
      shuffleMetadata: null,
      notes: '',
    });
  }

  return { catalog, routine, history };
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

    case 'freshness_adjustment': {
      const scoreByLabel = new Map<string, number>();
      for (const sample of testCase.samples) {
        const result = computeFreshnessAdjustment(sample.input);
        const { expected } = sample;
        scoreByLabel.set(sample.label, result.score);
        assert(
          Number.isFinite(result.score) && result.score >= 0 && result.score <= 100,
          `${sample.label}: score out of [0, 100]: ${result.score}`,
        );
        assert(
          approxEqual(result.score, expected.targetScore, expected.scoreTolerance),
          `${sample.label}: expected score ${expected.targetScore}±${expected.scoreTolerance}, got ${result.score}`,
        );
        if (expected.minScore !== undefined) {
          assert(
            result.score >= expected.minScore,
            `${sample.label}: expected score >= ${expected.minScore}, got ${result.score}`,
          );
        }
        if (expected.maxScore !== undefined) {
          assert(
            result.score <= expected.maxScore,
            `${sample.label}: expected score <= ${expected.maxScore}, got ${result.score}`,
          );
        }
        assert(
          result.freshnessBand === expected.expectedBand,
          `${sample.label}: expected band "${expected.expectedBand}", got "${result.freshnessBand}"`,
        );
        assert(
          result.lowBandReason === expected.expectedLowBandReason,
          `${sample.label}: expected lowBandReason ${String(expected.expectedLowBandReason)}, got ${String(result.lowBandReason)}`,
        );
        if (expected.expectedFreshnessBonus !== undefined) {
          assert(
            approxEqual(result.freshnessBonus, expected.expectedFreshnessBonus, 0.01),
            `${sample.label}: expected freshnessBonus ${expected.expectedFreshnessBonus}, got ${result.freshnessBonus}`,
          );
        }
        if (expected.expectedStagnationPenalty !== undefined) {
          assert(
            approxEqual(result.stagnationPenalty, expected.expectedStagnationPenalty, 0.01),
            `${sample.label}: expected stagnationPenalty ${expected.expectedStagnationPenalty}, got ${result.stagnationPenalty}`,
          );
        }
        if (expected.expectedRegressionPenalty !== undefined) {
          assert(
            approxEqual(result.regressionPenalty, expected.expectedRegressionPenalty, 0.01),
            `${sample.label}: expected regressionPenalty ${expected.expectedRegressionPenalty}, got ${result.regressionPenalty}`,
          );
        }
        if (expected.expectedSwapPriorityWeight !== undefined) {
          assert(
            approxEqual(result.swapPriorityWeight, expected.expectedSwapPriorityWeight, 0.01),
            `${sample.label}: expected swapPriorityWeight ${expected.expectedSwapPriorityWeight}, got ${result.swapPriorityWeight}`,
          );
        }
        if (expected.minSwapPriorityWeight !== undefined) {
          assert(
            result.swapPriorityWeight >= expected.minSwapPriorityWeight,
            `${sample.label}: expected swapPriorityWeight >= ${expected.minSwapPriorityWeight}, got ${result.swapPriorityWeight}`,
          );
        }
      }
      if (testCase.minGapCheck) {
        const sampleScore = scoreByLabel.get(testCase.minGapCheck.sampleLabel);
        assert(
          sampleScore !== undefined,
          `missing sample "${testCase.minGapCheck.sampleLabel}" for minGapCheck`,
        );
        const gap = (sampleScore as number) - testCase.minGapCheck.baselineScore;
        assert(
          gap >= testCase.minGapCheck.minGap,
          `${testCase.minGapCheck.sampleLabel}: gap ${gap.toFixed(2)} < ${testCase.minGapCheck.minGap}`,
        );
      }
      return;
    }

    case 'superset_equivalence': {
      for (const check of testCase.checks) {
        const originalExercise = getExercise(exercisesById, check.originalExerciseId);
        const [p0, p1] = check.pairedExercises;
        const result = evaluateSupersetEquivalence({
          originalExercise,
          originalTargetSets: check.originalTargetSets,
          originalReps: check.originalReps,
          originalWeightKg: check.originalWeightKg,
          pairedExercises: [
            {
              exercise: getExercise(exercisesById, p0.exerciseId),
              targetSets: p0.targetSets,
              reps: p0.reps,
              weightKg: p0.weightKg,
            },
            {
              exercise: getExercise(exercisesById, p1.exerciseId),
              targetSets: p1.targetSets,
              reps: p1.reps,
              weightKg: p1.weightKg,
            },
          ],
          intraSetRestSeconds: check.intraSetRestSeconds,
          referenceBodyweightKg: check.referenceBodyweightKg,
        });
        assert(
          result.passed === check.expectedPassed,
          `${check.label}: expected passed=${String(check.expectedPassed)}, got ${String(result.passed)} (deltaPct=${result.deltaPct.toFixed(2)}%)`,
        );
        if (check.maxAbsDeltaPct !== undefined) {
          assert(
            Math.abs(result.deltaPct) <= check.maxAbsDeltaPct,
            `${check.label}: expected |deltaPct| <= ${check.maxAbsDeltaPct}%, got ${result.deltaPct.toFixed(2)}%`,
          );
        }
        if (check.minAbsDeltaPct !== undefined) {
          assert(
            Math.abs(result.deltaPct) > check.minAbsDeltaPct,
            `${check.label}: expected |deltaPct| > ${check.minAbsDeltaPct}%, got ${result.deltaPct.toFixed(2)}%`,
          );
        }
        if (check.expectedDensityMultiplier !== undefined && check.densityTolerance !== undefined) {
          assert(
            approxEqual(
              result.densityMultiplier,
              check.expectedDensityMultiplier,
              check.densityTolerance,
            ),
            `${check.label}: expected densityMultiplier ${check.expectedDensityMultiplier}±${check.densityTolerance}, got ${result.densityMultiplier}`,
          );
        }
      }
      return;
    }
  }
}

function runFoundationSmokeEvals(): EvalSummary {
  const catalog = loadCatalogArray();
  const exercisesById = loadCatalogById();
  const templatesById = loadStarterTemplatesById();
  const shuffleDataset = loadShuffleDataset();
  let preparedShuffle: readonly PreparedShuffleScenario[] | null = null;

  const getPreparedShuffle = (): readonly PreparedShuffleScenario[] => {
    if (!preparedShuffle) {
      preparedShuffle = prepareShuffleScenarios(shuffleDataset, catalog, templatesById);
    }
    return preparedShuffle;
  };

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

      // Full hard-invariant compliance across all shuffle golden scenarios + multi-shuffles.
      const scenarios = getPreparedShuffle();
      let proposalChecks = 0;
      for (const entry of scenarios) {
        const repeat = proposeShuffle(entry.request, catalog);
        assert(
          JSON.stringify(repeat) === JSON.stringify(entry.proposal),
          `${entry.scenario.id}: non-deterministic proposal output for identical seed`,
        );
        for (let idx = 0; idx < entry.multiProposals.length; idx += 1) {
          assertHardProposalInvariants(
            `${entry.scenario.id}#${idx}`,
            entry.request,
            entry.multiProposals[idx],
            exercisesById,
          );
          proposalChecks += 1;
        }
        assertP1ScenarioExpectations(entry);
      }

      return (
        `PRNG vectors verified; ${proposalChecks}/${proposalChecks} (100.0%) shuffle proposals ` +
        `passed hard invariants across ${scenarios.length} golden scenarios (0 violations)`
      );
    }),

    runGate('EVAL-BAL-001', () => {
      const scenarios = getPreparedShuffle();
      let balancedScenarios = 0;
      let totalMuscles = 0;
      let balancedMuscles = 0;
      const misses: string[] = [];
      const unavoidable: string[] = [];

      for (const entry of scenarios) {
        const before = computePlannedMuscleSets(entry.request.routineSnapshot.items, exercisesById);
        const after = computePlannedMuscleSets(entry.proposal.proposedItems, exercisesById);
        const recency = buildRecencySummary(
          entry.request.historyWindow,
          shuffleDataset.referenceCompletedAt,
        );
        const allowlists = buildSlotAllowlists(
          entry.request.routineSnapshot,
          exercisesById,
          entry.scenario.intensity,
          entry.request.lockedSlotIds,
          recency,
        );
        const origBySlotId = new Map(
          entry.request.routineSnapshot.items.map((item) => [item.slotId, item]),
        );
        const changeBySlotId = new Map(
          entry.proposal.changes.map((change) => [change.slotId, change]),
        );
        let scenarioBalanced = true;

        for (const [muscle, origSets] of Object.entries(before)) {
          totalMuscles += 1;
          const nextSets = after[muscle] ?? 0;
          const tolerance = Math.max(1, origSets * 0.2);
          if (Math.abs(nextSets - origSets) <= tolerance + 1e-9) {
            balancedMuscles += 1;
            continue;
          }

          // Check whether any swapped slot that originally trained this muscle had a valid
          // allowlisted substitute that also lists it as a primary muscle.
          let hadFeasibleAlternative = false;
          for (const proposed of entry.proposal.proposedItems) {
            const change = changeBySlotId.get(proposed.slotId);
            if (change?.changeType !== 'swapped') continue;
            const orig = origBySlotId.get(proposed.slotId);
            const origEx = orig ? exercisesById[orig.exerciseId] : undefined;
            const propEx = exercisesById[proposed.exerciseId];
            if (!origEx || !propEx) continue;
            if (!origEx.primaryMuscles.includes(muscle) || propEx.primaryMuscles.includes(muscle)) {
              continue;
            }
            const candidates = allowlists[proposed.slotId] ?? [];
            if (
              candidates.some((cand) =>
                exercisesById[cand.exerciseId]?.primaryMuscles.includes(muscle),
              )
            ) {
              hadFeasibleAlternative = true;
              break;
            }
          }

          const label = `${entry.scenario.id}:${muscle} ${origSets}->${nextSets}`;
          if (!hadFeasibleAlternative) {
            balancedMuscles += 1;
            unavoidable.push(label);
          } else {
            scenarioBalanced = false;
            misses.push(label);
          }
        }
        if (scenarioBalanced) {
          balancedScenarios += 1;
        }
      }

      const rate = scenarios.length === 0 ? 0 : balancedScenarios / scenarios.length;
      const muscleRate = totalMuscles === 0 ? 0 : balancedMuscles / totalMuscles;
      assert(
        rate >= shuffleDataset.thresholds.balance,
        `Primary muscle balance ${(rate * 100).toFixed(1)}% (${balancedScenarios}/${scenarios.length}) ` +
          `< ${(shuffleDataset.thresholds.balance * 100).toFixed(0)}%: ${misses.join(' | ')}`,
      );

      const notes: string[] = [];
      if (unavoidable.length > 0) {
        notes.push(`unavoidable 1-of-1 primary muscle: ${unavoidable.join('; ')}`);
      }
      if (misses.length > 0) {
        notes.push(`drift: ${misses.join('; ')}`);
      }
      const noteSuffix = notes.length > 0 ? ` (${notes.join(' | ')})` : '';
      return (
        `${balancedScenarios}/${scenarios.length} (${(rate * 100).toFixed(1)}%) feasible scenarios and ` +
        `${balancedMuscles}/${totalMuscles} (${(muscleRate * 100).toFixed(1)}%) primary muscle ` +
        `targets within ±max(1, 20%) (threshold >= ${(shuffleDataset.thresholds.balance * 100).toFixed(0)}%)${noteSuffix}`
      );
    }),

    runGate('EVAL-NOV-001', () => {
      const scenarios = getPreparedShuffle();
      let novelSwappedSlots = 0;
      let totalSwappedFeasibleSlots = 0;
      let novelUnlockedSlots = 0;
      let totalUnlockedFeasibleSlots = 0;
      const jaccardSamples: number[] = [];

      for (const entry of scenarios) {
        if (entry.scenario.intensity === 'conservative') {
          continue;
        }
        const recency = buildRecencySummary(
          entry.request.historyWindow,
          shuffleDataset.referenceCompletedAt,
        );
        const recentTwoSet = new Set(recency.recentTwoSessionIds);
        const recentExerciseIds = new Set<string>();
        for (const session of entry.request.historyWindow) {
          if (!recentTwoSet.has(session.id)) continue;
          for (const ex of session.exercises) {
            recentExerciseIds.add(ex.exerciseId);
          }
        }

        if (recentExerciseIds.size > 0) {
          const allowlists = buildSlotAllowlists(
            entry.request.routineSnapshot,
            exercisesById,
            entry.scenario.intensity,
            entry.request.lockedSlotIds,
            recency,
          );
          const lockedSet = new Set(entry.request.lockedSlotIds);
          const changeBySlotId = new Map(entry.proposal.changes.map((c) => [c.slotId, c]));

          for (const proposed of entry.proposal.proposedItems) {
            if (lockedSet.has(proposed.slotId)) continue;
            if (proposed.slotId.endsWith(SUPERSET_COMPANION_SUFFIX)) continue;
            const baseSlotId = getBaseSlotId(proposed.slotId);
            const candidates = allowlists[baseSlotId] ?? [];
            const hasFreshCandidate = candidates.some(
              (candidate) => !recentExerciseIds.has(candidate.exerciseId),
            );
            if (!hasFreshCandidate) continue;

            totalUnlockedFeasibleSlots += 1;
            const isNovel = !recentExerciseIds.has(proposed.exerciseId);
            if (isNovel) novelUnlockedSlots += 1;

            const change = changeBySlotId.get(proposed.slotId);
            if (change?.changeType === 'swapped' || change?.changeType === 'superset_swap') {
              totalSwappedFeasibleSlots += 1;
              if (isNovel) novelSwappedSlots += 1;
            }
          }
        }

        if (entry.scenario.checkMultiShuffle && entry.multiProposals.length >= 3) {
          const lockedSet = new Set(entry.request.lockedSlotIds);
          const unlockedIdsList = entry.multiProposals.map((p) =>
            p.proposedItems
              .filter((item) => !lockedSet.has(item.slotId))
              .map((item) => item.exerciseId),
          );
          for (let i = 0; i < unlockedIdsList.length; i += 1) {
            for (let j = i + 1; j < unlockedIdsList.length; j += 1) {
              jaccardSamples.push(jaccardDistance(unlockedIdsList[i], unlockedIdsList[j]));
            }
          }
        }
      }

      const noveltyRate =
        totalSwappedFeasibleSlots === 0 ? 1 : novelSwappedSlots / totalSwappedFeasibleSlots;
      const unlockedRate =
        totalUnlockedFeasibleSlots === 0 ? 1 : novelUnlockedSlots / totalUnlockedFeasibleSlots;
      const meanJaccard =
        jaccardSamples.length === 0
          ? 0
          : jaccardSamples.reduce((sum, v) => sum + v, 0) / jaccardSamples.length;

      assert(
        totalSwappedFeasibleSlots > 0,
        'EVAL-NOV-001 found zero swapped feasible slots with recency history',
      );
      assert(
        noveltyRate >= shuffleDataset.thresholds.novelty,
        `Novelty rate ${(noveltyRate * 100).toFixed(1)}% (${novelSwappedSlots}/${totalSwappedFeasibleSlots}) ` +
          `< ${(shuffleDataset.thresholds.novelty * 100).toFixed(0)}%`,
      );
      assert(
        meanJaccard >= shuffleDataset.thresholds.meanJaccardDistance,
        `Mean Jaccard distance ${meanJaccard.toFixed(3)} across 3 Shuffle Again calls ` +
          `< ${shuffleDataset.thresholds.meanJaccardDistance.toFixed(2)}`,
      );

      return (
        `${novelSwappedSlots}/${totalSwappedFeasibleSlots} (${(noveltyRate * 100).toFixed(1)}%) ` +
        `swapped feasible slots absent from last 2 sessions ` +
        `(${novelUnlockedSlots}/${totalUnlockedFeasibleSlots} = ${(unlockedRate * 100).toFixed(1)}% all unlocked); ` +
        `mean Jaccard distance ${meanJaccard.toFixed(3)} across ${jaccardSamples.length} Shuffle Again pairs ` +
        `(thresholds >= ${(shuffleDataset.thresholds.novelty * 100).toFixed(0)}%, Jaccard >= ${shuffleDataset.thresholds.meanJaccardDistance.toFixed(2)})`
      );
    }),

    runGate('EVAL-ORD-001', () => {
      const scenarios = getPreparedShuffle();
      let orderedScenarios = 0;
      const violations: string[] = [];

      for (const entry of scenarios) {
        const lockedSet = new Set(entry.request.lockedSlotIds);
        const sortedUnlocked = [...entry.proposal.proposedItems]
          .filter((item) => !lockedSet.has(item.slotId))
          .sort((a, b) => a.orderIndex - b.orderIndex);

        let seenIsolation = false;
        let badPair: string | null = null;
        for (let i = 0; i < sortedUnlocked.length; i += 1) {
          const item = sortedUnlocked[i];
          const ex = exercisesById[item.exerciseId];
          if (!ex) continue;

          const next = i + 1 < sortedUnlocked.length ? sortedUnlocked[i + 1] : undefined;
          const groupId = item.supersetGroupId?.trim() ?? '';
          const isSupersetPair =
            next !== undefined &&
            groupId.length > 0 &&
            next.supersetGroupId === item.supersetGroupId &&
            getBaseSlotId(item.slotId) === getBaseSlotId(next.slotId) &&
            item.slotId !== next.slotId &&
            Object.hasOwn(exercisesById, next.exerciseId);

          if (isSupersetPair && next !== undefined) {
            const nextEx = exercisesById[next.exerciseId];
            if (ex.mechanics === nextEx.mechanics) {
              if (ex.mechanics === 'isolation') {
                seenIsolation = true;
              } else if (seenIsolation) {
                badPair = `${entry.scenario.id}: compound superset "${ex.id}"/"${nextEx.id}" after isolation`;
                break;
              }
            } else if (ex.mechanics === 'compound' && nextEx.mechanics === 'isolation') {
              if (seenIsolation) {
                badPair = `${entry.scenario.id}: compound "${ex.id}" after isolation`;
                break;
              }
              seenIsolation = true;
            } else {
              badPair = `${entry.scenario.id}: isolation "${ex.id}" before compound "${nextEx.id}" in superset`;
              break;
            }
            i += 1;
            continue;
          }

          if (ex.mechanics === 'isolation') {
            seenIsolation = true;
          } else if (seenIsolation) {
            badPair = `${entry.scenario.id}: compound "${ex.id}" after isolation`;
            break;
          }
        }

        if (badPair) {
          violations.push(badPair);
        } else {
          orderedScenarios += 1;
        }
      }

      const rate = scenarios.length === 0 ? 0 : orderedScenarios / scenarios.length;
      assert(
        rate >= shuffleDataset.thresholds.ordering,
        `Ordering compliance ${(rate * 100).toFixed(1)}% (${orderedScenarios}/${scenarios.length}) ` +
          `< ${(shuffleDataset.thresholds.ordering * 100).toFixed(0)}%: ${violations.join(' | ')}`,
      );

      const suffix = violations.length > 0 ? ` (exceptions: ${violations.join('; ')})` : '';
      return (
        `${orderedScenarios}/${scenarios.length} (${(rate * 100).toFixed(1)}%) scenarios kept ` +
        `compound before isolation on unlocked slots (threshold >= ${(shuffleDataset.thresholds.ordering * 100).toFixed(0)}%)${suffix}`
      );
    }),

    runGate('EVAL-DYN-001', () => {
      const dataset = loadDynamicismDataset();
      const failures: string[] = [];
      let p0Passed = 0;
      let p0Total = 0;
      let p1Passed = 0;
      let p1Total = 0;
      let tpLow = 0;
      let fpLow = 0;
      let fnLow = 0;
      let tnLow = 0;

      for (const testCase of dataset.cases) {
        const isP1 = testCase.phase === 'P1';
        if (isP1) {
          p1Total += 1;
        } else {
          p0Total += 1;
        }

        if (testCase.kind === 'freshness_adjustment') {
          for (const sample of testCase.samples) {
            const actualLow = computeFreshnessAdjustment(sample.input).freshnessBand === 'low';
            const expectedLow = sample.expected.expectedBand === 'low';
            if (actualLow && expectedLow) tpLow += 1;
            else if (actualLow && !expectedLow) fpLow += 1;
            else if (!actualLow && expectedLow) fnLow += 1;
            else tnLow += 1;
          }
        }

        try {
          evaluateGoldenCase(testCase, exercisesById);
          if (isP1) {
            p1Passed += 1;
          } else {
            p0Passed += 1;
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          failures.push(`${testCase.id}: ${message}`);
        }
      }

      const p0Rate = p0Total === 0 ? 0 : p0Passed / p0Total;
      const p1Rate = p1Total === 0 ? 0 : p1Passed / p1Total;
      const precision = tpLow + fpLow === 0 ? 0 : tpLow / (tpLow + fpLow);
      const recall = tpLow + fnLow === 0 ? 0 : tpLow / (tpLow + fnLow);

      assert(
        p0Rate >= dataset.passThreshold,
        `P0 golden accuracy ${(p0Rate * 100).toFixed(1)}% (${p0Passed}/${p0Total}) ` +
          `< ${(dataset.passThreshold * 100).toFixed(0)}%: ${failures.join(' | ')}`,
      );
      assert(
        p1Total > 0 && p1Rate >= dataset.passThreshold,
        `P1 golden accuracy ${(p1Rate * 100).toFixed(1)}% (${p1Passed}/${p1Total}) ` +
          `< ${(dataset.passThreshold * 100).toFixed(0)}%: ${failures.join(' | ')}`,
      );
      assert(
        precision >= dataset.passThreshold && recall >= dataset.passThreshold,
        `P1 low-band classification below ${(dataset.passThreshold * 100).toFixed(0)}%: ` +
          `precision=${(precision * 100).toFixed(1)}% (tp=${tpLow}, fp=${fpLow}), ` +
          `recall=${(recall * 100).toFixed(1)}% (tp=${tpLow}, fn=${fnLow})`,
      );

      // Retain strict Epley foundation anchor check (OC-05).
      assert(estimateE1rm(100, 1) === 100, 'Expected Epley(100, 1) === 100');
      assert(estimateE1rm(100, 15) === 150, 'Expected Epley(100, 15) === 150');
      assert(estimateE1rm(100, 16) === null, 'Expected Epley(100, 16) === null');

      const failureSuffix = failures.length > 0 ? ` (non-blocking: ${failures.join('; ')})` : '';
      return (
        `P0 ${p0Passed}/${p0Total} (${(p0Rate * 100).toFixed(1)}%), ` +
        `P1 ${p1Passed}/${p1Total} (${(p1Rate * 100).toFixed(1)}%), ` +
        `P1 low-band precision ${(precision * 100).toFixed(1)}% / recall ${(recall * 100).toFixed(1)}% ` +
        `(tp=${tpLow}, fp=${fpLow}, fn=${fnLow}, tn=${tnLow}; threshold >= ${(dataset.passThreshold * 100).toFixed(0)}%)${failureSuffix}`
      );
    }),

    runGate('EVAL-LAT-001', () => {
      const { catalog: synCatalog, routine, history } = buildLatencyFixture();
      const intensities: readonly ShuffleIntensity[] = ['conservative', 'balanced', 'adventurous'];

      for (let w = 0; w < SHUFFLE_BENCH_WARMUP; w += 1) {
        const res = proposeShuffle(
          {
            routineSnapshot: routine,
            historyWindow: history,
            intensity: intensities[w % intensities.length],
            lockedSlotIds: [],
            seed: `warmup:${w}`,
            avoidProposalFingerprints: [],
          },
          synCatalog,
        );
        assert(res.safetyReport.passed, `Warmup ${w} failed safetyReport`);
      }

      const samplesMs: number[] = [];
      for (let i = 0; i < SHUFFLE_BENCH_ITERS; i += 1) {
        const t0 = performance.now();
        const res = proposeShuffle(
          {
            routineSnapshot: routine,
            historyWindow: history,
            intensity: intensities[i % intensities.length],
            lockedSlotIds: [],
            seed: `bench:${i}`,
            avoidProposalFingerprints: [],
          },
          synCatalog,
        );
        const dt = performance.now() - t0;
        assert(res.safetyReport.passed, `Bench iter ${i} failed safetyReport`);
        samplesMs.push(dt);
      }

      const sorted = [...samplesMs].sort((a, b) => a - b);
      const p50 = percentile(sorted, 50);
      const p95 = percentile(sorted, 95);
      const p99 = percentile(sorted, 99);
      const mean = samplesMs.reduce((sum, v) => sum + v, 0) / samplesMs.length;
      const min = sorted[0] ?? 0;
      const max = sorted[sorted.length - 1] ?? 0;

      assert(
        p95 <= LATENCY_BUDGET_MS,
        `Beam Search p95=${p95.toFixed(3)}ms exceeded budget <= ${LATENCY_BUDGET_MS}ms ` +
          `(p50=${p50.toFixed(3)}ms, p99=${p99.toFixed(3)}ms)`,
      );

      return (
        `Beam Search (${SHUFFLE_BENCH_SLOTS} unlocked slots x ${SHUFFLE_BENCH_CATALOG_SIZE} exercises x ` +
        `${SHUFFLE_BENCH_SESSIONS} sessions; ${SHUFFLE_BENCH_ITERS} iters after ${SHUFFLE_BENCH_WARMUP} warmup): ` +
        `p50=${p50.toFixed(3)}ms, p95=${p95.toFixed(3)}ms, p99=${p99.toFixed(3)}ms, ` +
        `mean=${mean.toFixed(3)}ms, min=${min.toFixed(3)}ms, max=${max.toFixed(3)}ms ` +
        `(budget p95 <= ${LATENCY_BUDGET_MS}ms)`
      );
    }),
  ];

  // Extension slot: spec 07-model-intelligence-layer adds P1 advisor fault-injection & fallback replay.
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
