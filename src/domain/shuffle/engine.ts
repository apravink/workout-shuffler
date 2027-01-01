// Pure-TS deterministic Beam Search (B = 32) + 2-opt Shuffle Engine
// (ADR-004 §2.1, §2.2, FR-SHF-001–006, FR-SHF-010, NFR-PERF-002, NFR-SAFE-001/002).
// Uses parent-pointer backtracking nodes inside Beam Search to eliminate per-expansion
// Set/typed-array cloning, with zero React/Expo/Node I/O or Math.random/Date.now calls.

import { fnv1a32, mulberry32 } from '../prng';
import { computePlannedMuscleSets } from '../routine';
import type {
  EngineSource,
  Exercise,
  RoutineExercise,
  ShuffleIntensity,
  ShuffleProposal,
  ShuffleRequest,
  SlotChange,
  SlotChangeType,
} from '../types';
import {
  buildRecencySummary,
  buildSlotAllowlists,
  type CandidateScore,
  type RecencySummary,
} from './allowlist';
import {
  computeProposalFingerprint,
  estimateRoutineEffortProxy,
  validateShuffleProposal,
} from './validator';

const BEAM_WIDTH = 32;
const MAX_CANDIDATES_PER_SLOT = 10;
const MAX_2OPT_PASSES = 2;
const HARD_COLLISION_PENALTY = 1_000_000;
const AVOID_FINGERPRINT_PENALTY = 10_000;
const SWAP_DISTANCE_PENALTY = 25;
const UNDER_MIN_SWAP_PENALTY = 15;
const MUSCLE_VIOLATION_PENALTY = 18;
const EFFORT_VIOLATION_PENALTY = 12;
const RECENT_KEEP_PENALTY = 14;
const RECENT_CANDIDATE_PENALTY = 12;
const CANDIDATE_JITTER_SCALE = 0.4;
const SLOT_KEEP_JITTER_SCALE = 0.55;
const RETRY_JITTER_STEP = 0.4;
const MAX_AVOID_ATTEMPTS = 3;
const EFFORT_TOLERANCE_RATIO = 0.2;

interface IntensityBudget {
  readonly minSwaps: number;
  readonly targetSwaps: number;
  readonly maxSwaps: number;
}

interface IndexedCandidate {
  readonly candidate: CandidateScore;
  readonly exInt: number;
  readonly exercise: Exercise;
  readonly baseScore: number;
  readonly muscleMatchBonus: number;
  readonly isRecentTwo: boolean;
}

interface BeamNode {
  readonly parent: BeamNode | null;
  readonly slotPos: number;
  readonly exInt: number;
  readonly swapped: boolean;
  readonly swapsSoFar: number;
  readonly score: number;
}

function compareStrings(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function indexCatalog(catalog: readonly Exercise[]): Record<string, Exercise> {
  const byId: Record<string, Exercise> = Object.create(null) as Record<string, Exercise>;
  for (let i = 0; i < catalog.length; i += 1) {
    const exercise = catalog[i];
    byId[exercise.id] = exercise;
  }
  return byId;
}

function computeIntensityBudget(
  intensity: ShuffleIntensity,
  unlockedCount: number,
  eligibleCount: number,
): IntensityBudget {
  if (unlockedCount <= 0 || eligibleCount <= 0) {
    return { minSwaps: 0, targetSwaps: 0, maxSwaps: 0 };
  }

  if (intensity === 'conservative') {
    const maxSwaps = Math.min(eligibleCount, Math.max(1, Math.floor(unlockedCount * 0.35)));
    return {
      minSwaps: 1,
      targetSwaps: maxSwaps,
      maxSwaps,
    };
  }

  if (intensity === 'balanced') {
    const targetSwaps = Math.min(eligibleCount, Math.max(1, Math.round(unlockedCount * 0.55)));
    const rawMax = Math.max(targetSwaps, Math.floor(unlockedCount * 0.7));
    const maxSwaps = Math.min(eligibleCount, rawMax);
    const minSwaps = Math.min(maxSwaps, Math.max(1, Math.ceil(unlockedCount * 0.4)));
    return { minSwaps, targetSwaps, maxSwaps };
  }

  // adventurous: target 70%–100% of unlocked slots.
  const maxSwaps = eligibleCount;
  const minSwaps = Math.min(maxSwaps, Math.max(1, Math.ceil(unlockedCount * 0.7)));
  return {
    minSwaps,
    targetSwaps: maxSwaps,
    maxSwaps,
  };
}

function isUsedInChain(node: BeamNode | null, exInt: number): boolean {
  let curr = node;
  while (curr !== null) {
    if (curr.exInt === exInt) {
      return true;
    }
    curr = curr.parent;
  }
  return false;
}

function buildChanges(
  sortedSlots: readonly RoutineExercise[],
  proposedItems: readonly RoutineExercise[],
  lockedSlotSet: ReadonlySet<string>,
): readonly SlotChange[] {
  const proposedBySlotId = new Map<string, RoutineExercise>();
  for (let i = 0; i < proposedItems.length; i += 1) {
    const item = proposedItems[i];
    proposedBySlotId.set(item.slotId, item);
  }

  const changes: SlotChange[] = [];
  for (let i = 0; i < sortedSlots.length; i += 1) {
    const orig = sortedSlots[i];
    const proposed = proposedBySlotId.get(orig.slotId) ?? orig;
    let changeType: SlotChangeType;
    if (lockedSlotSet.has(orig.slotId)) {
      changeType = 'locked';
    } else if (proposed.exerciseId !== orig.exerciseId) {
      changeType = 'swapped';
    } else if (proposed.orderIndex !== orig.orderIndex) {
      changeType = 'reordered';
    } else {
      changeType = 'kept';
    }
    changes.push({
      slotId: orig.slotId,
      originalExerciseId: orig.exerciseId,
      proposedExerciseId: proposed.exerciseId,
      changeType,
    });
  }

  return changes;
}

function buildDeterministicProposalId(
  seedStr: string,
  intensity: ShuffleIntensity,
  fingerprint: string,
): string {
  const hashHex = fnv1a32(`${seedStr}:${intensity}:${fingerprint}`).toString(16).padStart(8, '0');
  return `prop-${hashHex}`;
}

function computePrimaryMuscleMatchBonus(
  original: Exercise | undefined,
  candidate: Exercise,
): number {
  if (original === undefined || original.primaryMuscles.length === 0) {
    return 0;
  }
  const origSet = new Set(original.primaryMuscles);
  let matched = 0;
  const candUnique = new Set(candidate.primaryMuscles);
  for (const muscle of candUnique) {
    if (origSet.has(muscle)) {
      matched += 1;
    }
  }
  const extra = candUnique.size - matched;
  const missing = origSet.size - matched;
  return matched * 0.6 - (missing + extra) * 0.4;
}

function isInRecentTwo(exerciseId: string, recency: RecencySummary): boolean {
  if (!Object.hasOwn(recency.lastSessionRankByExerciseId, exerciseId)) {
    return false;
  }
  const rank = recency.lastSessionRankByExerciseId[exerciseId];
  return Number.isFinite(rank) && rank >= 0 && rank < 2;
}

function computeExactMusclePenalty(
  assignment: Int32Array,
  slotSets: Float64Array,
  exPrimaryMuscles: readonly Int32Array[],
  origMuscleSets: Float64Array,
  muscleTol: Float64Array,
  scratchMuscleSets: Float64Array,
): number {
  scratchMuscleSets.fill(0);
  for (let i = 0; i < assignment.length; i += 1) {
    const sets = slotSets[i];
    if (sets <= 0) {
      continue;
    }
    const muscles = exPrimaryMuscles[assignment[i]];
    for (let m = 0; m < muscles.length; m += 1) {
      scratchMuscleSets[muscles[m]] += sets;
    }
  }

  let penalty = 0;
  for (let m = 0; m < origMuscleSets.length; m += 1) {
    const diff = Math.abs(scratchMuscleSets[m] - origMuscleSets[m]);
    const tol = muscleTol[m];
    if (diff > tol + 1e-9) {
      penalty += (diff - tol) * MUSCLE_VIOLATION_PENALTY;
    } else {
      penalty += diff * 0.35;
    }
  }
  return penalty;
}

function computeEffortDeltaPenalty(proposedEffort: number, origEffort: number): number {
  if (origEffort <= 0) {
    return proposedEffort === 0 ? 0 : EFFORT_VIOLATION_PENALTY;
  }
  const relDiff = Math.abs(proposedEffort - origEffort) / origEffort;
  if (relDiff > EFFORT_TOLERANCE_RATIO + 1e-9) {
    return (relDiff - EFFORT_TOLERANCE_RATIO) * EFFORT_VIOLATION_PENALTY * 10 + relDiff * 1.5;
  }
  return relDiff * 1.5;
}

function computeEffortProxyFromAssignment(
  assignment: Int32Array,
  slotSetsRepsRpe: Float64Array,
  exKappa: Float64Array,
  exRepDivisor: Float64Array,
): number {
  let total = 0;
  for (let i = 0; i < assignment.length; i += 1) {
    const exInt = assignment[i];
    total += (slotSetsRepsRpe[i] / exRepDivisor[exInt]) * exKappa[exInt];
  }
  return total;
}

function computeKappaLite(exercise: Exercise | undefined): number {
  if (exercise === undefined) {
    return 1.0;
  }
  const f = exercise.equivalenceFactors;
  const prod = f.leverageLoadFactor * f.stabilizationFactor * f.unilateralFactor * f.romWorkFactor;
  if (!Number.isFinite(prod)) {
    return 1.0;
  }
  if (prod < 0.4) {
    return 0.4;
  }
  if (prod > 3.0) {
    return 3.0;
  }
  return prod;
}

function applyCompoundFirstOrdering(
  items: RoutineExercise[],
  lockedFlags: readonly boolean[],
  exercisesById: Readonly<Record<string, Exercise>>,
): void {
  const unlockedPositions: number[] = [];
  const compoundItems: RoutineExercise[] = [];
  const isolationItems: RoutineExercise[] = [];

  for (let i = 0; i < items.length; i += 1) {
    if (lockedFlags[i]) {
      continue;
    }
    unlockedPositions.push(i);
    const item = items[i];
    const ex = Object.hasOwn(exercisesById, item.exerciseId)
      ? exercisesById[item.exerciseId]
      : undefined;
    if (ex !== undefined && ex.mechanics === 'isolation') {
      isolationItems.push(item);
    } else {
      compoundItems.push(item);
    }
  }

  if (compoundItems.length === 0 || isolationItems.length === 0) {
    return;
  }

  const targetOrderIndices = unlockedPositions.map((pos) => items[pos].orderIndex);
  const reordered = [...compoundItems, ...isolationItems];
  for (let u = 0; u < unlockedPositions.length; u += 1) {
    const pos = unlockedPositions[u];
    const item = reordered[u];
    items[pos] = { ...item, orderIndex: targetOrderIndices[u] };
  }
}

function buildFallbackProposal(
  request: ShuffleRequest,
  sortedSlots: readonly RoutineExercise[],
  lockedSlotSet: ReadonlySet<string>,
  exercisesById: Readonly<Record<string, Exercise>>,
  seedStr: string,
  engineSource: EngineSource,
  fallbackReason?: 'constraint_violation',
): ShuffleProposal {
  const retainedItems = sortedSlots.map((item) => ({ ...item }));
  const muscleVolume = computePlannedMuscleSets(retainedItems, exercisesById);
  const proposalFingerprint = computeProposalFingerprint(retainedItems);
  const safetyReport = validateShuffleProposal(request, retainedItems, exercisesById);
  const changes = buildChanges(sortedSlots, retainedItems, lockedSlotSet);

  return {
    proposalId: buildDeterministicProposalId(seedStr, request.intensity, proposalFingerprint),
    requestSeed: seedStr,
    engineSource,
    ...(fallbackReason !== undefined ? { fallbackReason } : {}),
    proposedItems: retainedItems,
    changes,
    muscleVolumeBefore: muscleVolume,
    muscleVolumeAfter: muscleVolume,
    estimatedEffortDeltaPct: 0,
    safetyReport,
    proposalFingerprint,
  };
}

function buildProposedItemsFromAssignment(
  sortedSlots: readonly RoutineExercise[],
  assignment: Int32Array,
  intToId: readonly string[],
  lockedFlags: readonly boolean[],
  exercisesById: Readonly<Record<string, Exercise>>,
): RoutineExercise[] {
  const items: RoutineExercise[] = new Array<RoutineExercise>(sortedSlots.length);
  for (let i = 0; i < sortedSlots.length; i += 1) {
    const orig = sortedSlots[i];
    if (lockedFlags[i]) {
      items[i] = { ...orig };
    } else {
      const nextId = intToId[assignment[i]];
      items[i] = nextId === orig.exerciseId ? { ...orig } : { ...orig, exerciseId: nextId };
    }
  }
  applyCompoundFirstOrdering(items, lockedFlags, exercisesById);
  return items;
}

function countSwaps(assignment: Int32Array, origExInt: Int32Array): number {
  let swaps = 0;
  for (let i = 0; i < assignment.length; i += 1) {
    if (assignment[i] !== origExInt[i]) {
      swaps += 1;
    }
  }
  return swaps;
}

function computeSwapDistancePenalty(swaps: number, budget: IntensityBudget): number {
  let penalty = Math.abs(swaps - budget.targetSwaps) * SWAP_DISTANCE_PENALTY;
  if (swaps < budget.minSwaps) {
    penalty += (budget.minSwaps - swaps) * UNDER_MIN_SWAP_PENALTY;
  }
  return penalty;
}

/**
 * Generates a deterministic, validated ShuffleProposal using pure-TS Beam Search
 * (B = 32 with parent-pointer backtracking) followed by up to 2 passes of 2-opt
 * local refinement (balance + compound-before-isolation ordering).
 */
export function proposeShuffle(
  request: ShuffleRequest,
  catalog: readonly Exercise[],
  exercisesByIdOverride?: Readonly<Record<string, Exercise>>,
): ShuffleProposal {
  const seedStr = String(request.seed);
  const exercisesById = exercisesByIdOverride ?? indexCatalog(catalog);
  const lockedSlotSet = new Set<string>(request.lockedSlotIds);

  // Canonicalize slots by orderIndex (code-unit slotId tie-break) without mutating input.
  const sortedSlots = [...request.routineSnapshot.items].sort(
    (a, b) => a.orderIndex - b.orderIndex || compareStrings(a.slotId, b.slotId),
  );
  const slotCount = sortedSlots.length;
  if (slotCount === 0) {
    return buildFallbackProposal(
      request,
      sortedSlots,
      lockedSlotSet,
      exercisesById,
      seedStr,
      'deterministic',
    );
  }

  const lockedFlags: boolean[] = new Array<boolean>(slotCount);
  let unlockedCount = 0;
  for (let i = 0; i < slotCount; i += 1) {
    const locked = lockedSlotSet.has(sortedSlots[i].slotId);
    lockedFlags[i] = locked;
    if (!locked) {
      unlockedCount += 1;
    }
  }

  const recency = buildRecencySummary(request.historyWindow);
  const allowlists = buildSlotAllowlists(
    request.routineSnapshot,
    exercisesById,
    request.intensity,
    request.lockedSlotIds,
    recency,
    MAX_CANDIDATES_PER_SLOT,
  );

  // Intern exercise IDs and primary muscles into compact dense integers.
  const idToInt = new Map<string, number>();
  const intToId: string[] = [];
  const internEx = (id: string): number => {
    const existing = idToInt.get(id);
    if (existing !== undefined) {
      return existing;
    }
    const next = intToId.length;
    idToInt.set(id, next);
    intToId.push(id);
    return next;
  };

  const origExInt = new Int32Array(slotCount);
  const slotSets = new Float64Array(slotCount);
  const slotWeightProxy = new Float64Array(slotCount);
  const origIsRecentTwo: boolean[] = new Array<boolean>(slotCount);
  const eligibleSlotIndices: number[] = [];

  for (let i = 0; i < slotCount; i += 1) {
    const slot = sortedSlots[i];
    origExInt[i] = internEx(slot.exerciseId);
    slotSets[i] = Number.isFinite(slot.targetSets) && slot.targetSets > 0 ? slot.targetSets : 0;
    const avgReps = (slot.repRangeMin + slot.repRangeMax) * 0.5;
    const baseReps = avgReps > 0 ? avgReps : 0;
    let rpeIntensity = 1.0;
    const hasRpe = slot.targetRpe !== undefined && Number.isFinite(slot.targetRpe);
    const hasRir = slot.targetRir !== undefined && Number.isFinite(slot.targetRir);
    if (hasRpe || hasRir) {
      const rpeEff = hasRpe ? (slot.targetRpe as number) : 10 - (slot.targetRir as number);
      rpeIntensity = Math.min(1.15, Math.max(0.55, 1.0 + 0.075 * (rpeEff - 8.0)));
    }
    slotWeightProxy[i] = slotSets[i] * baseReps * rpeIntensity;
    origIsRecentTwo[i] = isInRecentTwo(slot.exerciseId, recency);

    if (!lockedFlags[i]) {
      const list = Object.hasOwn(allowlists, slot.slotId) ? allowlists[slot.slotId] : [];
      if (list.length > 0) {
        eligibleSlotIndices.push(i);
      }
    }
  }

  const eligibleCount = eligibleSlotIndices.length;
  if (eligibleCount === 0) {
    return buildFallbackProposal(
      request,
      sortedSlots,
      lockedSlotSet,
      exercisesById,
      seedStr,
      'deterministic',
    );
  }

  // Index candidates per eligible slot using allowlist raw scores directly.
  const slotCandidates: IndexedCandidate[][] = new Array<IndexedCandidate[]>(slotCount);
  for (let i = 0; i < slotCount; i += 1) {
    slotCandidates[i] = [];
  }

  for (let e = 0; e < eligibleCount; e += 1) {
    const slotPos = eligibleSlotIndices[e];
    const slot = sortedSlots[slotPos];
    const origEx = Object.hasOwn(exercisesById, slot.exerciseId)
      ? exercisesById[slot.exerciseId]
      : undefined;
    const rawList = allowlists[slot.slotId];

    const indexed: IndexedCandidate[] = [];
    for (let k = 0; k < rawList.length; k += 1) {
      const cand = rawList[k];
      if (!Object.hasOwn(exercisesById, cand.exerciseId)) {
        continue;
      }
      const ex = exercisesById[cand.exerciseId];
      const exInt = internEx(cand.exerciseId);
      const rawScore = Number.isFinite(cand.score) ? cand.score : 0;
      const muscleMatchBonus = computePrimaryMuscleMatchBonus(origEx, ex);
      const recentTwo = cand.recentlyUsedRank >= 0 && cand.recentlyUsedRank < 2;
      const baseScore =
        rawScore * 2.0 + muscleMatchBonus - (recentTwo ? RECENT_CANDIDATE_PENALTY : 0);
      indexed.push({
        candidate: cand,
        exInt,
        exercise: ex,
        baseScore,
        muscleMatchBonus,
        isRecentTwo: recentTwo,
      });
    }
    slotCandidates[slotPos] = indexed;
  }

  const numEx = intToId.length;
  const lockedExInt = new Uint8Array(numEx);
  const forcedKeptExInt = new Uint8Array(numEx);
  for (let i = 0; i < slotCount; i += 1) {
    if (lockedFlags[i]) {
      lockedExInt[origExInt[i]] = 1;
      forcedKeptExInt[origExInt[i]] = 1;
    } else if (slotCandidates[i].length === 0) {
      // FR-SHF-010: empty allowlist silently retains its original exercise.
      forcedKeptExInt[origExInt[i]] = 1;
    }
  }

  // Re-filter eligible slots in case any candidate was dropped for missing catalog entry.
  const activeEligible = eligibleSlotIndices.filter((pos) => slotCandidates[pos].length > 0);
  if (activeEligible.length === 0) {
    return buildFallbackProposal(
      request,
      sortedSlots,
      lockedSlotSet,
      exercisesById,
      seedStr,
      'deterministic',
    );
  }

  // MRV ordering: expand slots with fewest substitutes first to avoid duplicate dead-ends.
  activeEligible.sort(
    (a, b) =>
      slotCandidates[a].length - slotCandidates[b].length ||
      sortedSlots[a].orderIndex - sortedSlots[b].orderIndex ||
      compareStrings(sortedSlots[a].slotId, sortedSlots[b].slotId),
  );

  const budget = computeIntensityBudget(request.intensity, unlockedCount, activeEligible.length);

  // Build compact primary muscle lookup and kappa proxy tables once.
  const muscleToInt = new Map<string, number>();
  const exPrimaryMuscles: Int32Array[] = new Array<Int32Array>(numEx);
  const exKappa = new Float64Array(numEx);
  const exRepDivisor = new Float64Array(numEx);
  for (let exInt = 0; exInt < numEx; exInt += 1) {
    const id = intToId[exInt];
    const ex = Object.hasOwn(exercisesById, id) ? exercisesById[id] : undefined;
    exKappa[exInt] = computeKappaLite(ex);
    const unit = ex?.equivalenceFactors.loggingUnit ?? 'reps';
    exRepDivisor[exInt] = unit === 'seconds' || unit === 'meters' ? 10 : 1;
    if (ex === undefined || ex.primaryMuscles.length === 0) {
      exPrimaryMuscles[exInt] = new Int32Array(0);
      continue;
    }
    const seen = new Set<number>();
    for (let m = 0; m < ex.primaryMuscles.length; m += 1) {
      const muscle = ex.primaryMuscles[m];
      let mInt = muscleToInt.get(muscle);
      if (mInt === undefined) {
        mInt = muscleToInt.size;
        muscleToInt.set(muscle, mInt);
      }
      seen.add(mInt);
    }
    const arr = new Int32Array(seen.size);
    let idx = 0;
    for (const mInt of seen) {
      arr[idx] = mInt;
      idx += 1;
    }
    exPrimaryMuscles[exInt] = arr;
  }

  const numMuscles = muscleToInt.size;
  const origMuscleSets = new Float64Array(numMuscles);
  for (let i = 0; i < slotCount; i += 1) {
    const sets = slotSets[i];
    if (sets <= 0) {
      continue;
    }
    const muscles = exPrimaryMuscles[origExInt[i]];
    for (let m = 0; m < muscles.length; m += 1) {
      origMuscleSets[muscles[m]] += sets;
    }
  }
  const muscleTol = new Float64Array(numMuscles);
  for (let m = 0; m < numMuscles; m += 1) {
    muscleTol[m] = Math.max(1, origMuscleSets[m] * 0.2);
  }
  const origEffortProxy = computeEffortProxyFromAssignment(
    origExInt,
    slotWeightProxy,
    exKappa,
    exRepDivisor,
  );
  const scratchMuscleSets = new Float64Array(numMuscles);
  const avoidSet = new Set<string>(request.avoidProposalFingerprints);

  // Run Beam Search (with deterministic jitter escalation only if all leaves hit avoidSet).
  const maxAttempts = avoidSet.size > 0 ? MAX_AVOID_ATTEMPTS : 1;
  let bestAssignment: Int32Array | null = null;
  let bestLeafScore = Number.NEGATIVE_INFINITY;
  let bestAvoided = true;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const rngSeed = fnv1a32(attempt === 0 ? seedStr : `${seedStr}:retry:${attempt}`);
    const rng = mulberry32(rngSeed);
    const jitterScale = CANDIDATE_JITTER_SCALE + attempt * RETRY_JITTER_STEP;
    const keepJitterScale = SLOT_KEEP_JITTER_SCALE + attempt * RETRY_JITTER_STEP;

    // Precompute deterministic per-slot/candidate jitter once before beam search.
    const slotKeepJitter = new Float64Array(slotCount);
    const candJitter: Float64Array[] = new Array<Float64Array>(slotCount);
    for (let e = 0; e < activeEligible.length; e += 1) {
      const pos = activeEligible[e];
      slotKeepJitter[pos] = (rng() - 0.5) * keepJitterScale * 2.0;
      const list = slotCandidates[pos];
      const arr = new Float64Array(list.length);
      for (let k = 0; k < list.length; k += 1) {
        arr[k] = (rng() - 0.5) * jitterScale * 2.0;
      }
      candJitter[pos] = arr;
    }

    let beam: BeamNode[] = [
      {
        parent: null,
        slotPos: -1,
        exInt: -1,
        swapped: false,
        swapsSoFar: 0,
        score: 0,
      },
    ];

    const totalSteps = activeEligible.length;
    for (let step = 0; step < totalSteps; step += 1) {
      const pos = activeEligible[step];
      const origIdInt = origExInt[pos];
      const list = slotCandidates[pos];
      const jitArr = candJitter[pos];
      const remainingAfter = totalSteps - step - 1;
      const nextBeam: BeamNode[] = [];

      for (let b = 0; b < beam.length; b += 1) {
        const node = beam[b];

        // Option 1: keep original exercise (unless already consumed by an earlier swap).
        const keepCollides = lockedExInt[origIdInt] === 1 || isUsedInChain(node, origIdInt);
        const canSkipKeep = node.swapsSoFar + remainingAfter >= budget.minSwaps;
        if (!keepCollides || list.length === 0) {
          const keepPenalty =
            (origIsRecentTwo[pos] ? RECENT_KEEP_PENALTY : 0) +
            (keepCollides ? HARD_COLLISION_PENALTY : 0) +
            (canSkipKeep ? 0 : UNDER_MIN_SWAP_PENALTY);
          nextBeam.push({
            parent: node,
            slotPos: pos,
            exInt: origIdInt,
            swapped: false,
            swapsSoFar: node.swapsSoFar,
            score: node.score - keepPenalty + slotKeepJitter[pos],
          });
        }

        // Option 2: swap to an allowlisted substitute.
        const overBudget = node.swapsSoFar >= budget.maxSwaps;
        if (!overBudget || keepCollides) {
          const swapBudgetPenalty = overBudget ? SWAP_DISTANCE_PENALTY * 2 : 0;
          const nextSwaps = node.swapsSoFar + 1;
          const keepReward = request.intensity === 'balanced' && origIsRecentTwo[pos] ? 1.5 : 0;
          for (let k = 0; k < list.length; k += 1) {
            const entry = list[k];
            if (
              lockedExInt[entry.exInt] === 1 ||
              forcedKeptExInt[entry.exInt] === 1 ||
              isUsedInChain(node, entry.exInt)
            ) {
              continue;
            }
            nextBeam.push({
              parent: node,
              slotPos: pos,
              exInt: entry.exInt,
              swapped: true,
              swapsSoFar: nextSwaps,
              score: node.score + entry.baseScore + keepReward + jitArr[k] - swapBudgetPenalty,
            });
          }
        }
      }

      if (nextBeam.length === 0) {
        break;
      }

      nextBeam.sort((a, b) => {
        if (b.score !== a.score) {
          return b.score - a.score;
        }
        if (a.exInt !== b.exInt) {
          return a.exInt - b.exInt;
        }
        return a.slotPos - b.slotPos;
      });

      beam = nextBeam.length > BEAM_WIDTH ? nextBeam.slice(0, BEAM_WIDTH) : nextBeam;
    }

    // Score complete beams with exact muscle balance, effort parity, swap budget & avoidSet.
    for (let b = 0; b < beam.length; b += 1) {
      const leaf = beam[b];
      const assignment = new Int32Array(origExInt);
      let depth = 0;
      for (
        let curr: BeamNode | null = leaf;
        curr !== null && curr.slotPos >= 0;
        curr = curr.parent
      ) {
        assignment[curr.slotPos] = curr.exInt;
        depth += 1;
      }
      if (depth !== totalSteps) {
        continue;
      }

      // Guard against accidental duplicate among non-locked slots.
      const seenUnlocked = new Set<number>();
      let hasHardDuplicate = false;
      for (let i = 0; i < slotCount; i += 1) {
        if (lockedFlags[i]) {
          continue;
        }
        const exInt = assignment[i];
        if (lockedExInt[exInt] === 1 || seenUnlocked.has(exInt)) {
          hasHardDuplicate = true;
          break;
        }
        seenUnlocked.add(exInt);
      }

      const swaps = countSwaps(assignment, origExInt);
      const musclePenalty = computeExactMusclePenalty(
        assignment,
        slotSets,
        exPrimaryMuscles,
        origMuscleSets,
        muscleTol,
        scratchMuscleSets,
      );
      const effortProxy = computeEffortProxyFromAssignment(
        assignment,
        slotWeightProxy,
        exKappa,
        exRepDivisor,
      );
      const effortPenalty = computeEffortDeltaPenalty(effortProxy, origEffortProxy);
      const swapPenalty = computeSwapDistancePenalty(swaps, budget);

      let avoided = false;
      if (avoidSet.size > 0) {
        const tempItems = buildProposedItemsFromAssignment(
          sortedSlots,
          assignment,
          intToId,
          lockedFlags,
          exercisesById,
        );
        const fp = computeProposalFingerprint(tempItems);
        avoided = avoidSet.has(fp);
      }

      const leafScore =
        leaf.score -
        musclePenalty -
        effortPenalty -
        swapPenalty -
        (avoided ? AVOID_FINGERPRINT_PENALTY : 0) -
        (hasHardDuplicate ? HARD_COLLISION_PENALTY : 0);

      if (bestAssignment === null || leafScore > bestLeafScore) {
        bestAssignment = assignment;
        bestLeafScore = leafScore;
        bestAvoided = avoided;
      }
    }

    if (bestAssignment !== null && !bestAvoided) {
      break;
    }
  }

  if (bestAssignment === null) {
    return buildFallbackProposal(
      request,
      sortedSlots,
      lockedSlotSet,
      exercisesById,
      seedStr,
      'deterministic_fallback',
      'constraint_violation',
    );
  }

  // 2-opt refinement (up to 2 passes): single-slot candidate replacement improving
  // muscle volume balance and effort parity without violating invariants or avoidSet.
  const currentAssignment = new Int32Array(bestAssignment);
  const usedCounts = new Int32Array(numEx);
  for (let i = 0; i < slotCount; i += 1) {
    usedCounts[currentAssignment[i]] += 1;
  }

  const evaluateObjective = (assignment: Int32Array): number => {
    const swaps = countSwaps(assignment, origExInt);
    const musclePenalty = computeExactMusclePenalty(
      assignment,
      slotSets,
      exPrimaryMuscles,
      origMuscleSets,
      muscleTol,
      scratchMuscleSets,
    );
    const effortProxy = computeEffortProxyFromAssignment(
      assignment,
      slotWeightProxy,
      exKappa,
      exRepDivisor,
    );
    const effortPenalty = computeEffortDeltaPenalty(effortProxy, origEffortProxy);
    const swapPenalty = computeSwapDistancePenalty(swaps, budget);
    return -(musclePenalty + effortPenalty + swapPenalty);
  };

  let currentObj = evaluateObjective(currentAssignment);
  for (let pass = 0; pass < MAX_2OPT_PASSES; pass += 1) {
    let improved = false;
    for (let e = 0; e < activeEligible.length; e += 1) {
      const pos = activeEligible[e];
      const currentEx = currentAssignment[pos];
      if (currentEx === origExInt[pos]) {
        // Keep swap budget counts stable during single-slot candidate refinement.
        continue;
      }
      const list = slotCandidates[pos];
      let bestCandEx = currentEx;
      let bestCandObj = currentObj;

      for (let k = 0; k < list.length; k += 1) {
        const cand = list[k];
        if (cand.exInt === currentEx) {
          continue;
        }
        if (
          cand.isRecentTwo ||
          lockedExInt[cand.exInt] === 1 ||
          forcedKeptExInt[cand.exInt] === 1 ||
          usedCounts[cand.exInt] > 0
        ) {
          continue;
        }

        currentAssignment[pos] = cand.exInt;
        const candObj = evaluateObjective(currentAssignment);
        if (candObj > bestCandObj + 1e-6) {
          if (avoidSet.size > 0) {
            const tempItems = buildProposedItemsFromAssignment(
              sortedSlots,
              currentAssignment,
              intToId,
              lockedFlags,
              exercisesById,
            );
            if (avoidSet.has(computeProposalFingerprint(tempItems))) {
              currentAssignment[pos] = currentEx;
              continue;
            }
          }
          bestCandObj = candObj;
          bestCandEx = cand.exInt;
        }
        currentAssignment[pos] = currentEx;
      }

      if (bestCandEx !== currentEx) {
        usedCounts[currentEx] -= 1;
        usedCounts[bestCandEx] += 1;
        currentAssignment[pos] = bestCandEx;
        currentObj = bestCandObj;
        improved = true;
      }
    }

    if (!improved) {
      break;
    }
  }

  // Finalize items with stable compound-before-isolation ordering (locked slots pinned).
  const proposedItems = buildProposedItemsFromAssignment(
    sortedSlots,
    currentAssignment,
    intToId,
    lockedFlags,
    exercisesById,
  );

  // Mandatory validation gate through shared ConstraintValidator (ADR-004 §2.1).
  const safetyReport = validateShuffleProposal(request, proposedItems, exercisesById);
  if (!safetyReport.passed) {
    return buildFallbackProposal(
      request,
      sortedSlots,
      lockedSlotSet,
      exercisesById,
      seedStr,
      'deterministic_fallback',
      'constraint_violation',
    );
  }

  const muscleVolumeBefore = computePlannedMuscleSets(sortedSlots, exercisesById);
  const muscleVolumeAfter = computePlannedMuscleSets(proposedItems, exercisesById);
  const effortBefore = estimateRoutineEffortProxy(sortedSlots, exercisesById);
  const effortAfter = estimateRoutineEffortProxy(proposedItems, exercisesById);
  const estimatedEffortDeltaPct =
    effortBefore > 0 ? Math.round(((effortAfter - effortBefore) / effortBefore) * 10000) / 100 : 0;
  const proposalFingerprint = computeProposalFingerprint(proposedItems);
  const changes = buildChanges(sortedSlots, proposedItems, lockedSlotSet);

  return {
    proposalId: buildDeterministicProposalId(seedStr, request.intensity, proposalFingerprint),
    requestSeed: seedStr,
    engineSource: 'deterministic',
    proposedItems,
    changes,
    muscleVolumeBefore,
    muscleVolumeAfter,
    estimatedEffortDeltaPct,
    safetyReport,
    proposalFingerprint,
  };
}
