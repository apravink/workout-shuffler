// Pure-TS recency summary & O(C) pattern-bucket allowlist builder (ADR-004 §2.1, FR-SHF-002/003/005).
// Zero React, Expo, Node I/O, Math.random, Date.now, or transcendental Math calls.

import { computeKappa, computeMuscleOverlap } from '../dynamicism/equivalence';
import type {
  Exercise,
  MovementPattern,
  Routine,
  ShuffleIntensity,
  SubstitutionEdge,
  SubstitutionRelationship,
  WorkoutSession,
} from '../types';

export interface CandidateScore {
  readonly exerciseId: string;
  readonly score: number;
  readonly relationship: SubstitutionRelationship | 'pattern_match';
  readonly recentlyUsedRank: number;
  readonly muscleOverlap: number;
}

export interface RecencySummary {
  /** Zero-indexed rank in the newest-first rolling window (`0` = most recent completed session). */
  readonly lastSessionRankByExerciseId: Readonly<Record<string, number>>;
  /** Number of distinct sessions inside the rolling window containing each exercise. */
  readonly countsByExerciseId: Readonly<Record<string, number>>;
  /** Up to 2 newest completed session IDs inside the rolling window. */
  readonly recentTwoSessionIds: readonly string[];
}

const DEFAULT_MAX_CANDIDATES = 10;
const RECENCY_MAX_SESSIONS = 12;
const RECENCY_WINDOW_DAYS = 42;
const MS_PER_DAY = 86_400_000;
const RECENCY_WINDOW_MS = RECENCY_WINDOW_DAYS * MS_PER_DAY;
const SCORE_PRECISION = 1_000_000;

const CONSERVATIVE_MIN_OVERLAP = 0.5;
const BALANCED_MIN_CROSS_EDGE_OVERLAP = 0.45;
const BALANCED_MIN_PATTERN_OVERLAP = 0.4;
const ADVENTUROUS_MIN_PATTERN_OVERLAP = 0.3;
const ADVENTUROUS_MIN_CROSS_OVERLAP = 0.45;

// Heavy penalties ensure any unused biomechanically eligible substitute strictly outranks
// exercises performed in the last 2 completed sessions (max base score ~1.66).
const RECENCY_PENALTY_RANK_0 = 2.0;
const RECENCY_PENALTY_RANK_1 = 1.6;
const RECENCY_DECAY_BASE_PENALTY = 0.3;
const RECENCY_DECAY_FACTOR = 0.78;
const RECENCY_FREQUENCY_PENALTY_PER_SESSION = 0.04;
const RECENCY_FREQUENCY_CAP = 6;

const RECENCY_PENALTY_BY_RANK: readonly number[] = (() => {
  const table: number[] = [RECENCY_PENALTY_RANK_0, RECENCY_PENALTY_RANK_1];
  let decayed = RECENCY_DECAY_BASE_PENALTY;
  for (let rank = 2; rank < RECENCY_MAX_SESSIONS; rank += 1) {
    table.push(decayed);
    decayed *= RECENCY_DECAY_FACTOR;
  }
  return table;
})();

const RELATIONSHIP_PRIORITY: Readonly<Record<SubstitutionRelationship, number>> = {
  variation: 4,
  equivalent: 3,
  progression: 2,
  regression: 1,
};

const PRIMARY_MUSCLE_WEIGHT = 1.0;
const SECONDARY_MUSCLE_WEIGHT = 0.4;

interface TimedSession {
  readonly session: WorkoutSession;
  readonly timestampMs: number;
}

interface IndexedExercise {
  readonly exercise: Exercise;
  readonly kappa: number;
  readonly primaryIds: readonly number[];
  readonly muscleIds: readonly number[];
  readonly muscleWeights: readonly number[];
}

interface CatalogIndex {
  readonly byId: Map<string, IndexedExercise>;
  readonly byPattern: Partial<Record<MovementPattern, IndexedExercise[]>>;
  readonly byPrimaryMuscle: Map<number, IndexedExercise[]>;
}

function compareAscii(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function isNewerSession(candidate: TimedSession, existing: TimedSession): boolean {
  const cValid = Number.isFinite(candidate.timestampMs);
  const eValid = Number.isFinite(existing.timestampMs);
  if (cValid && eValid && candidate.timestampMs !== existing.timestampMs) {
    return candidate.timestampMs > existing.timestampMs;
  }
  if (cValid !== eValid) {
    return cValid;
  }
  return compareAscii(candidate.session.id, existing.session.id) < 0;
}

function insertIntoTopWindow(top: TimedSession[], entry: TimedSession, limit: number): void {
  if (top.length === limit && !isNewerSession(entry, top[top.length - 1])) {
    return;
  }
  let insertAt = top.length;
  while (insertAt > 0 && isNewerSession(entry, top[insertAt - 1])) {
    insertAt -= 1;
  }
  top.splice(insertAt, 0, entry);
  if (top.length > limit) {
    top.pop();
  }
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  if (value > 1) {
    return 1;
  }
  return value;
}

function roundScore(value: number): number {
  const rounded = Math.round(value * SCORE_PRECISION) / SCORE_PRECISION;
  return rounded === 0 ? 0 : rounded;
}

function indexExercise(exercise: Exercise, muscleToId: Map<string, number>): IndexedExercise {
  const getMuscleId = (raw: string): number => {
    const key = raw.trim().toLowerCase();
    if (key.length === 0) {
      return -1;
    }
    const existing = muscleToId.get(key);
    if (existing !== undefined) {
      return existing;
    }
    const id = muscleToId.size;
    muscleToId.set(key, id);
    return id;
  };

  const primarySet = new Set<number>();
  const weightById = new Map<number, number>();

  for (let i = 0; i < exercise.secondaryMuscles.length; i += 1) {
    const id = getMuscleId(exercise.secondaryMuscles[i]);
    if (id >= 0) {
      weightById.set(id, SECONDARY_MUSCLE_WEIGHT);
    }
  }
  for (let i = 0; i < exercise.primaryMuscles.length; i += 1) {
    const id = getMuscleId(exercise.primaryMuscles[i]);
    if (id >= 0) {
      primarySet.add(id);
      weightById.set(id, PRIMARY_MUSCLE_WEIGHT);
    }
  }

  const primaryIds = Array.from(primarySet).sort((a, b) => a - b);
  const muscleIds = Array.from(weightById.keys()).sort((a, b) => a - b);
  const muscleWeights = muscleIds.map((id) => weightById.get(id) ?? 0);

  return {
    exercise,
    kappa: computeKappa(exercise.equivalenceFactors),
    primaryIds,
    muscleIds,
    muscleWeights,
  };
}

function computePrimaryJaccardSorted(
  a: readonly number[],
  b: readonly number[],
): { readonly jaccard: number; readonly shared: boolean } {
  if (a.length === 0 || b.length === 0) {
    return { jaccard: 0, shared: false };
  }
  let i = 0;
  let j = 0;
  let intersection = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      intersection += 1;
      i += 1;
      j += 1;
    } else if (a[i] < b[j]) {
      i += 1;
    } else {
      j += 1;
    }
  }
  if (intersection === 0) {
    return { jaccard: 0, shared: false };
  }
  const union = a.length + b.length - intersection;
  return { jaccard: union > 0 ? intersection / union : 0, shared: true };
}

function computeWeightedJaccardSorted(a: IndexedExercise, b: IndexedExercise): number {
  const idsA = a.muscleIds;
  const wA = a.muscleWeights;
  const idsB = b.muscleIds;
  const wB = b.muscleWeights;
  let i = 0;
  let j = 0;
  let intersection = 0;
  let union = 0;

  while (i < idsA.length && j < idsB.length) {
    const idA = idsA[i];
    const idB = idsB[j];
    if (idA === idB) {
      const va = wA[i];
      const vb = wB[j];
      intersection += va < vb ? va : vb;
      union += va > vb ? va : vb;
      i += 1;
      j += 1;
    } else if (idA < idB) {
      union += wA[i];
      i += 1;
    } else {
      union += wB[j];
      j += 1;
    }
  }
  while (i < idsA.length) {
    union += wA[i];
    i += 1;
  }
  while (j < idsB.length) {
    union += wB[j];
    j += 1;
  }
  if (union <= 0) {
    return 0;
  }
  return clampUnit(intersection / union);
}

function buildCatalogIndex(exercisesById: Readonly<Record<string, Exercise>>): CatalogIndex {
  const muscleToId = new Map<string, number>();
  const byId = new Map<string, IndexedExercise>();
  const byPattern: Partial<Record<MovementPattern, IndexedExercise[]>> = {};
  const byPrimaryMuscle = new Map<number, IndexedExercise[]>();

  for (const key of Object.keys(exercisesById)) {
    const indexed = indexExercise(exercisesById[key], muscleToId);
    byId.set(indexed.exercise.id, indexed);

    let patternBucket = byPattern[indexed.exercise.movementPattern];
    if (patternBucket === undefined) {
      patternBucket = [];
      byPattern[indexed.exercise.movementPattern] = patternBucket;
    }
    patternBucket.push(indexed);

    for (let i = 0; i < indexed.primaryIds.length; i += 1) {
      const muscleId = indexed.primaryIds[i];
      let muscleBucket = byPrimaryMuscle.get(muscleId);
      if (muscleBucket === undefined) {
        muscleBucket = [];
        byPrimaryMuscle.set(muscleId, muscleBucket);
      }
      muscleBucket.push(indexed);
    }
  }

  return { byId, byPattern, byPrimaryMuscle };
}

function buildBestEdgeMap(
  edges: readonly SubstitutionEdge[],
  exercisesById: Readonly<Record<string, Exercise>>,
): Map<string, SubstitutionEdge> {
  const best = new Map<string, SubstitutionEdge>();
  for (let i = 0; i < edges.length; i += 1) {
    const edge = edges[i];
    if (!Object.hasOwn(exercisesById, edge.targetExerciseId)) {
      continue;
    }
    const existing = best.get(edge.targetExerciseId);
    if (existing === undefined) {
      best.set(edge.targetExerciseId, edge);
      continue;
    }
    const curPriority = RELATIONSHIP_PRIORITY[edge.relationship];
    const prevPriority = RELATIONSHIP_PRIORITY[existing.relationship];
    if (
      curPriority > prevPriority ||
      (curPriority === prevPriority && edge.similarityScore > existing.similarityScore)
    ) {
      best.set(edge.targetExerciseId, edge);
    }
  }
  return best;
}

function isCuratedEdgeAllowed(
  intensity: ShuffleIntensity,
  relationship: SubstitutionRelationship,
  samePattern: boolean,
  muscleOverlap: number,
  sharedPrimary: boolean,
): boolean {
  if (intensity === 'conservative') {
    return (
      samePattern &&
      (relationship === 'variation' || relationship === 'equivalent') &&
      muscleOverlap >= CONSERVATIVE_MIN_OVERLAP &&
      sharedPrimary
    );
  }
  if (intensity === 'balanced') {
    if (relationship !== 'variation' && relationship !== 'equivalent') {
      return false;
    }
    if (!sharedPrimary && muscleOverlap < BALANCED_MIN_CROSS_EDGE_OVERLAP) {
      return false;
    }
    return samePattern || muscleOverlap >= BALANCED_MIN_CROSS_EDGE_OVERLAP;
  }
  // adventurous: allows all curated substitution relationships that preserve primary muscle overlap.
  return sharedPrimary || muscleOverlap >= ADVENTUROUS_MIN_CROSS_OVERLAP;
}

function computeEdgeBonus(
  relationship: SubstitutionRelationship | 'pattern_match',
  edgeSimilarity: number,
): number {
  if (relationship === 'variation') {
    return 0.28 + 0.4 * edgeSimilarity;
  }
  if (relationship === 'equivalent') {
    return 0.22 + 0.38 * edgeSimilarity;
  }
  if (relationship === 'regression' || relationship === 'progression') {
    return 0.1 + 0.3 * edgeSimilarity;
  }
  return 0.05;
}

function computeRecencyPenalty(recentlyUsedRank: number, usageCount: number): number {
  let penalty = 0;
  if (recentlyUsedRank >= 0) {
    if (recentlyUsedRank < RECENCY_PENALTY_BY_RANK.length) {
      penalty += RECENCY_PENALTY_BY_RANK[recentlyUsedRank];
    } else {
      penalty += RECENCY_PENALTY_BY_RANK[RECENCY_PENALTY_BY_RANK.length - 1];
    }
  }
  if (usageCount > 0) {
    const cappedCount = usageCount < RECENCY_FREQUENCY_CAP ? usageCount : RECENCY_FREQUENCY_CAP;
    penalty += cappedCount * RECENCY_FREQUENCY_PENALTY_PER_SESSION;
  }
  return penalty;
}

function scoreCandidate(
  original: Exercise,
  origKappa: number,
  candidate: Exercise,
  candKappa: number,
  relationship: SubstitutionRelationship | 'pattern_match',
  edgeSimilarity: number,
  muscleOverlap: number,
  primaryJaccard: number,
  recency: RecencySummary,
): CandidateScore {
  const samePatternBonus = candidate.movementPattern === original.movementPattern ? 0.12 : 0;
  const mechanicsBonus = candidate.mechanics === original.mechanics ? 0.08 : 0;
  const lateralityBonus = candidate.laterality === original.laterality ? 0.04 : 0;
  const loadTypeBonus = candidate.loadType === original.loadType ? 0.03 : 0;

  const kappaDiffRatio = Math.abs(candKappa - origKappa) / Math.max(origKappa, 0.4);
  const kappaBonus = 0.08 * (1 - clampUnit(kappaDiffRatio));

  const baseScore =
    computeEdgeBonus(relationship, edgeSimilarity) +
    muscleOverlap * 0.45 +
    primaryJaccard * 0.18 +
    samePatternBonus +
    mechanicsBonus +
    lateralityBonus +
    loadTypeBonus +
    kappaBonus;

  const recentlyUsedRank = Object.hasOwn(recency.lastSessionRankByExerciseId, candidate.id)
    ? recency.lastSessionRankByExerciseId[candidate.id]
    : -1;
  const usageCount = Object.hasOwn(recency.countsByExerciseId, candidate.id)
    ? recency.countsByExerciseId[candidate.id]
    : 0;

  const netScore = roundScore(baseScore - computeRecencyPenalty(recentlyUsedRank, usageCount));

  return {
    exerciseId: candidate.id,
    score: netScore,
    relationship,
    recentlyUsedRank,
    muscleOverlap,
  };
}

/**
 * Summarizes recency across up to the newest 12 completed sessions within 42 days (6 weeks)
 * of `referenceCompletedAt` (or the latest completed session timestamp when omitted).
 */
export function buildRecencySummary(
  historyWindow: readonly WorkoutSession[],
  referenceCompletedAt?: string,
): RecencySummary {
  const explicitReferenceMs =
    referenceCompletedAt !== undefined ? Date.parse(referenceCompletedAt) : Number.NaN;
  const hasExplicitReference = Number.isFinite(explicitReferenceMs);

  let referenceMs = explicitReferenceMs;
  const topSessions: TimedSession[] = [];

  if (hasExplicitReference) {
    const cutoffMs = referenceMs - RECENCY_WINDOW_MS;
    for (let i = 0; i < historyWindow.length; i += 1) {
      const session = historyWindow[i];
      if (session.status !== 'completed') {
        continue;
      }
      const timestampMs = Date.parse(session.completedAt ?? session.startedAt);
      if (!Number.isFinite(timestampMs) || timestampMs < cutoffMs || timestampMs > referenceMs) {
        continue;
      }
      insertIntoTopWindow(topSessions, { session, timestampMs }, RECENCY_MAX_SESSIONS);
    }
  } else {
    const timestamps: number[] = new Array(historyWindow.length);
    let completedCount = 0;

    for (let i = 0; i < historyWindow.length; i += 1) {
      const session = historyWindow[i];
      if (session.status !== 'completed') {
        timestamps[i] = Number.NaN;
        continue;
      }
      completedCount += 1;
      const timestampMs = Date.parse(session.completedAt ?? session.startedAt);
      timestamps[i] = timestampMs;
      if (Number.isFinite(timestampMs)) {
        if (!Number.isFinite(referenceMs) || timestampMs > referenceMs) {
          referenceMs = timestampMs;
        }
      }
    }

    if (completedCount === 0) {
      return {
        lastSessionRankByExerciseId: {},
        countsByExerciseId: {},
        recentTwoSessionIds: [],
      };
    }

    const hasReferenceMs = Number.isFinite(referenceMs);
    const cutoffMs = hasReferenceMs ? referenceMs - RECENCY_WINDOW_MS : Number.NEGATIVE_INFINITY;

    for (let i = 0; i < historyWindow.length; i += 1) {
      const session = historyWindow[i];
      if (session.status !== 'completed') {
        continue;
      }
      const timestampMs = timestamps[i];
      if (hasReferenceMs) {
        if (!Number.isFinite(timestampMs) || timestampMs < cutoffMs || timestampMs > referenceMs) {
          continue;
        }
      }
      insertIntoTopWindow(topSessions, { session, timestampMs }, RECENCY_MAX_SESSIONS);
    }
  }

  const lastSessionRankByExerciseId: Record<string, number> = {};
  const countsByExerciseId: Record<string, number> = {};
  const recentTwoSessionIds: string[] = [];

  for (let rank = 0; rank < topSessions.length; rank += 1) {
    const session = topSessions[rank].session;
    if (rank < 2) {
      recentTwoSessionIds.push(session.id);
    }
    const seenInSession = new Set<string>();
    for (let j = 0; j < session.exercises.length; j += 1) {
      const exerciseId = session.exercises[j].exerciseId;
      if (seenInSession.has(exerciseId)) {
        continue;
      }
      seenInSession.add(exerciseId);
      if (!Object.hasOwn(lastSessionRankByExerciseId, exerciseId)) {
        lastSessionRankByExerciseId[exerciseId] = rank;
      }
      countsByExerciseId[exerciseId] =
        (Object.hasOwn(countsByExerciseId, exerciseId) ? countsByExerciseId[exerciseId] : 0) + 1;
    }
  }

  return {
    lastSessionRankByExerciseId,
    countsByExerciseId,
    recentTwoSessionIds,
  };
}

/**
 * Builds deterministically scored, intensity-filtered substitution allowlists per routine slot.
 * Uses a single O(C) movement-pattern and primary-muscle bucket index.
 * Locked slots and unindexed original exercises return `[]`.
 */
export function buildSlotAllowlists(
  routine: Routine,
  exercisesById: Readonly<Record<string, Exercise>>,
  intensity: ShuffleIntensity,
  lockedSlotIds: readonly string[],
  recency: RecencySummary,
  maxCandidates: number = DEFAULT_MAX_CANDIDATES,
): Readonly<Record<string, readonly CandidateScore[]>> {
  const cap = Number.isFinite(maxCandidates) ? Math.max(0, Math.floor(maxCandidates)) : 0;
  const lockedSlotSet = new Set(lockedSlotIds);
  const lockedExerciseIds = new Set<string>();

  for (let i = 0; i < routine.items.length; i += 1) {
    const item = routine.items[i];
    if (lockedSlotSet.has(item.slotId)) {
      lockedExerciseIds.add(item.exerciseId);
    }
  }

  const allowlists: Record<string, readonly CandidateScore[]> = {};
  const needsCatalogIndex = intensity !== 'conservative' && cap > 0;
  const index = needsCatalogIndex ? buildCatalogIndex(exercisesById) : null;
  const conservativeMuscleMap = needsCatalogIndex ? null : new Map<string, number>();

  for (let i = 0; i < routine.items.length; i += 1) {
    const slot = routine.items[i];
    if (lockedSlotSet.has(slot.slotId) || cap === 0) {
      allowlists[slot.slotId] = [];
      continue;
    }
    if (!Object.hasOwn(exercisesById, slot.exerciseId)) {
      allowlists[slot.slotId] = [];
      continue;
    }

    const original = exercisesById[slot.exerciseId];
    const indexedOriginal =
      index !== null
        ? index.byId.get(original.id)
        : indexExercise(original, conservativeMuscleMap as Map<string, number>);
    if (indexedOriginal === undefined) {
      allowlists[slot.slotId] = [];
      continue;
    }

    const evaluatedIds = new Set<string>([original.id]);
    const candidates: CandidateScore[] = [];

    const considerCandidate = (
      indexedCandidate: IndexedExercise,
      relationship: SubstitutionRelationship | 'pattern_match',
      edgeSimilarity: number,
      isCuratedEdge: boolean,
    ): void => {
      const candidate = indexedCandidate.exercise;
      if (evaluatedIds.has(candidate.id) || lockedExerciseIds.has(candidate.id)) {
        return;
      }
      evaluatedIds.add(candidate.id);

      const samePattern = candidate.movementPattern === original.movementPattern;
      const { jaccard: primaryJaccard, shared: sharedPrimary } = computePrimaryJaccardSorted(
        indexedOriginal.primaryIds,
        indexedCandidate.primaryIds,
      );
      const muscleOverlap = computeWeightedJaccardSorted(indexedOriginal, indexedCandidate);

      if (isCuratedEdge) {
        if (
          !isCuratedEdgeAllowed(
            intensity,
            relationship as SubstitutionRelationship,
            samePattern,
            muscleOverlap,
            sharedPrimary,
          )
        ) {
          return;
        }
      } else if (intensity === 'balanced') {
        if (!samePattern || !sharedPrimary || muscleOverlap < BALANCED_MIN_PATTERN_OVERLAP) {
          return;
        }
      } else if (intensity === 'adventurous') {
        const samePatternMatch =
          samePattern && sharedPrimary && muscleOverlap >= ADVENTUROUS_MIN_PATTERN_OVERLAP;
        const crossPatternMatch = muscleOverlap >= ADVENTUROUS_MIN_CROSS_OVERLAP;
        if (!samePatternMatch && !crossPatternMatch) {
          return;
        }
      } else {
        return;
      }

      candidates.push(
        scoreCandidate(
          original,
          indexedOriginal.kappa,
          candidate,
          indexedCandidate.kappa,
          relationship,
          clampUnit(edgeSimilarity),
          muscleOverlap,
          primaryJaccard,
          recency,
        ),
      );
    };

    // 1. Curated substitution edges always take precedence over uncurated pattern matches.
    const bestEdges = buildBestEdgeMap(original.substitutionEdges, exercisesById);
    for (const edge of bestEdges.values()) {
      const targetExercise = exercisesById[edge.targetExerciseId];
      const indexedTarget =
        index !== null
          ? index.byId.get(targetExercise.id)
          : indexExercise(targetExercise, conservativeMuscleMap as Map<string, number>);
      if (indexedTarget !== undefined) {
        considerCandidate(indexedTarget, edge.relationship, edge.similarityScore, true);
      }
    }

    // 2. O(bucket) same-pattern expansion for balanced and adventurous intensities.
    if (index !== null && (intensity === 'balanced' || intensity === 'adventurous')) {
      const patternBucket = index.byPattern[original.movementPattern];
      if (patternBucket !== undefined) {
        for (let j = 0; j < patternBucket.length; j += 1) {
          considerCandidate(patternBucket[j], 'pattern_match', 0, false);
        }
      }
    }

    // 3. O(bucket) cross-pattern primary-muscle expansion for adventurous intensity.
    if (index !== null && intensity === 'adventurous') {
      for (let m = 0; m < indexedOriginal.primaryIds.length; m += 1) {
        const muscleBucket = index.byPrimaryMuscle.get(indexedOriginal.primaryIds[m]);
        if (muscleBucket === undefined) {
          continue;
        }
        for (let j = 0; j < muscleBucket.length; j += 1) {
          considerCandidate(muscleBucket[j], 'pattern_match', 0, false);
        }
      }
    }

    candidates.sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      return compareAscii(a.exerciseId, b.exerciseId);
    });

    const trimmed = candidates.length > cap ? candidates.slice(0, cap) : candidates;
    // Canonicalize returned muscleOverlap through shared equivalence helper (at most K items/slot).
    allowlists[slot.slotId] = trimmed.map((entry) => ({
      ...entry,
      muscleOverlap: computeMuscleOverlap(original, exercisesById[entry.exerciseId]),
    }));
  }

  return allowlists;
}
