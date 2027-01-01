// Transport-agnostic async service contracts (NFR-PLAT-004, FR-SHF-009, FR-DAT-003).
// All DTO payloads are strictly JSON-serializable with zero provider credentials
// or client-side API-key configuration fields.

import type {
  AdvisorFallbackReason,
  DynamicismRecord,
  Exercise,
  FreshnessBand,
  ShuffleIntensity,
  ShuffleProposal,
  ShuffleRequest,
  WorkoutSession,
} from '../domain';

export interface ShuffleService {
  propose(request: ShuffleRequest): Promise<ShuffleProposal>;
}

export interface RetainedRollupSlice {
  readonly dynamicismScoreSumBps: number;
  readonly dynamicismScoreCount: number;
}

export interface SessionDynamicismInput {
  readonly recordId: string;
  readonly session: WorkoutSession;
  readonly exercisesById: Readonly<Record<string, Exercise>>;
  readonly historyWindow: readonly WorkoutSession[];
  readonly referenceBodyweightKg: number;
  readonly computedAt: string;
  readonly enableFreshness?: boolean;
}

export interface SupersetCandidateItem {
  readonly exercise: Exercise;
  readonly targetSets: number;
  readonly reps: number;
  readonly weightKg: number;
}

export interface SupersetEquivalenceInput {
  readonly originalExercise: Exercise;
  readonly originalTargetSets: number;
  readonly originalReps: number;
  readonly originalWeightKg: number;
  readonly pairedExercises: readonly [SupersetCandidateItem, SupersetCandidateItem];
  readonly intraSetRestSeconds: number;
  readonly referenceBodyweightKg: number;
}

export interface SupersetEquivalenceResult {
  readonly passed: boolean;
  readonly originalEffortVolumeKg: number;
  readonly proposedEffortVolumeKg: number;
  readonly deltaPct: number;
  readonly densityMultiplier: number;
}

export interface DynamicismService {
  computeSessionScore(input: SessionDynamicismInput): Promise<DynamicismRecord>;
  computeDashboardAverage(
    liveSessionScoresBps: readonly number[],
    retainedSlices: readonly RetainedRollupSlice[],
  ): Promise<number | null>;
  evaluateSupersetEquivalence(input: SupersetEquivalenceInput): Promise<SupersetEquivalenceResult>;
}

export interface AdvisorProposalCandidate {
  readonly slotId: string;
  readonly originalExerciseId: string;
  readonly allowedCandidateIds: readonly string[];
  readonly targetSets: number;
  readonly repRangeMin: number;
  readonly repRangeMax: number;
  readonly restSeconds: number;
  readonly freshnessBand?: FreshnessBand;
  readonly eligibleSupersetPairs?: ReadonlyArray<readonly [string, string]>;
}

export interface ShuffleAdvisorInput {
  readonly requestId: string;
  readonly createdAt: string;
  readonly seed: string;
  readonly intensity: ShuffleIntensity;
  readonly lockedSlotIds: readonly string[];
  readonly slots: readonly AdvisorProposalCandidate[];
  readonly recentExerciseIds: readonly string[];
  readonly avoidProposalFingerprints: readonly string[];
  readonly sanitizedRoutineLabel?: string;
}

export interface AdvisorSlotDecision {
  readonly slotId: string;
  readonly choiceProbabilities: Readonly<Record<string, number>>;
  readonly recommendSupersetProb?: number;
  readonly selectedSupersetPair?: readonly [string, string];
}

export interface ShuffleAdvisorOutput {
  readonly advisorModelId: string;
  readonly decisions: readonly AdvisorSlotDecision[];
  readonly coherenceScore?: number;
  readonly fallbackReason?: AdvisorFallbackReason;
  readonly latencyMs: number;
}

export interface ShuffleAdvisor {
  readonly id: string;
  advise(input: ShuffleAdvisorInput, signal?: AbortSignal): Promise<ShuffleAdvisorOutput>;
}
