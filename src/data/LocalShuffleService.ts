// On-device ShuffleService adapter delegating to pure-TS src/domain/shuffle/ (NFR-PLAT-004).

import { proposeShuffle, type ShuffleProposal, type ShuffleRequest } from '../domain';
import type { ExerciseRepository } from './repositories';
import type { ShuffleService } from './services';

/**
 * Local deterministic implementation of ShuffleService backed by the pure-TS
 * Beam Search + 2-opt engine and the active ExerciseRepository catalog.
 */
export class LocalShuffleService implements ShuffleService {
  constructor(private readonly exercises: ExerciseRepository) {}

  async propose(request: ShuffleRequest): Promise<ShuffleProposal> {
    const catalog = await this.exercises.listAll();
    return proposeShuffle(request, catalog);
  }
}
