// On-device DynamicismService adapter delegating to pure-TS src/domain/dynamicism/ (NFR-PLAT-004).

import {
  computeAverageDynamicism,
  evaluateSupersetEquivalence as evaluateSupersetEquivalenceDomain,
  scoreSessionDynamicism,
  type DynamicismRecord,
} from '../domain';
import type {
  DynamicismService,
  RetainedRollupSlice,
  SessionDynamicismInput,
  SupersetEquivalenceInput,
  SupersetEquivalenceResult,
} from './services';

/**
 * Local deterministic implementation of DynamicismService backed by pure domain math.
 */
export class LocalDynamicismService implements DynamicismService {
  async computeSessionScore(input: SessionDynamicismInput): Promise<DynamicismRecord> {
    return scoreSessionDynamicism({
      ...input,
      enableFreshness: input.enableFreshness ?? true,
    });
  }

  async computeDashboardAverage(
    liveSessionScoresBps: readonly number[],
    retainedSlices: readonly RetainedRollupSlice[],
  ): Promise<number | null> {
    return computeAverageDynamicism(liveSessionScoresBps, retainedSlices);
  }

  async evaluateSupersetEquivalence(
    input: SupersetEquivalenceInput,
  ): Promise<SupersetEquivalenceResult> {
    return evaluateSupersetEquivalenceDomain(input);
  }
}
