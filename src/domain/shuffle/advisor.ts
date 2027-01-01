// Transport-agnostic ShuffleAdvisor contract and P0 deterministic adapter
// (ADR-004 §2.6, FR-SHF-004, FR-SHF-009, FR-SHF-010, NFR-PLAT-002, NFR-PLAT-004, NFR-SEC-003).
// Zero React, Expo, Node I/O, HTTP, vendor SDK, or non-deterministic globals.

import type {
  AdvisorFallbackReason,
  EngineSource,
  FreshnessBand,
  ShuffleIntensity,
} from '../types';

export type { AdvisorFallbackReason };

export type AdvisorEngineSource = EngineSource;

/** Identifier emitted by the local P0 deterministic ShuffleAdvisor adapter. */
export const DETERMINISTIC_ADVISOR_ID = 'deterministic-v1' as const;

export interface SlotCandidateSet {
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

export interface AdvisorInput {
  readonly requestId: string;
  readonly createdAt: string;
  readonly seed: string;
  readonly intensity: ShuffleIntensity;
  readonly lockedSlotIds: readonly string[];
  readonly slots: readonly SlotCandidateSet[];
  readonly recentExerciseIds: readonly string[];
  readonly avoidProposalFingerprints: readonly string[];
  readonly sanitizedRoutineLabel?: string;
}

export interface SlotProbabilityDecision {
  readonly slotId: string;
  readonly choiceProbabilities: Readonly<Record<string, number>>;
  readonly recommendSupersetProb?: number;
  readonly selectedSupersetPair?: readonly [string, string];
}

export interface AdvisorOutput {
  readonly advisorModelId: string;
  readonly decisions: readonly SlotProbabilityDecision[];
  readonly coherenceScore?: number;
  readonly latencyMs: number;
}

export interface ShuffleAdvisor {
  readonly id: string;
  advise(input: AdvisorInput, signal?: AbortSignal): Promise<AdvisorOutput>;
}

/**
 * P0 local deterministic ShuffleAdvisor returning empty probability decisions
 * with zero network calls, zero vendor dependencies, and zero runtime variance.
 */
export class DeterministicShuffleAdvisor implements ShuffleAdvisor {
  readonly id: string = DETERMINISTIC_ADVISOR_ID;

  async advise(_input: AdvisorInput, _signal?: AbortSignal): Promise<AdvisorOutput> {
    return {
      advisorModelId: DETERMINISTIC_ADVISOR_ID,
      decisions: [],
      latencyMs: 0,
    };
  }
}
