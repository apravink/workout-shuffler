// Repository-mediated Zustand history & dashboard store (NFR-PLAT-004, FR-DYN-005).
// All persistence flows through SessionRepository and ExerciseRepository; zero SQLite imports.

import { create } from 'zustand';

import type { ExerciseRepository, SessionRepository } from '../data/repositories';
import {
  computeAverageDynamicism,
  computeWeeklyStreakDays,
  recomputeSessionHistory,
  toScoreBps,
  type Exercise,
  type RetainedRoutineMetrics,
  type WorkoutSession,
} from '../domain';

function requireRepos(
  sessionRepo: SessionRepository | null,
  exerciseRepo: ExerciseRepository | null,
): { sessionRepo: SessionRepository; exerciseRepo: ExerciseRepository } {
  if (!sessionRepo || !exerciseRepo) {
    throw new Error(
      'HistoryStore has not been hydrated with SessionRepository and ExerciseRepository.',
    );
  }
  return { sessionRepo, exerciseRepo };
}

function compareTimestampDesc(a: string | null, b: string | null): number {
  const aStr = a ?? '';
  const bStr = b ?? '';
  if (aStr === bStr) {
    return 0;
  }
  const aMs = Date.parse(aStr);
  const bMs = Date.parse(bStr);
  if (Number.isFinite(aMs) && Number.isFinite(bMs) && aMs !== bMs) {
    return bMs - aMs;
  }
  return aStr < bStr ? 1 : -1;
}

/** Keeps completed sessions ordered completed_at DESC, started_at DESC, id DESC. */
function sortCompletedSessionsDesc(sessions: readonly WorkoutSession[]): WorkoutSession[] {
  return [...sessions].sort((a, b) => {
    const completedCmp = compareTimestampDesc(a.completedAt, b.completedAt);
    if (completedCmp !== 0) {
      return completedCmp;
    }
    const startedCmp = compareTimestampDesc(a.startedAt, b.startedAt);
    if (startedCmp !== 0) {
      return startedCmp;
    }
    if (a.id === b.id) {
      return 0;
    }
    return a.id < b.id ? 1 : -1;
  });
}

function hasComputedMetricsChanged(prev: WorkoutSession, next: WorkoutSession): boolean {
  if (Math.round(prev.totalVolumeKg * 1000) !== Math.round(next.totalVolumeKg * 1000)) {
    return true;
  }
  if (prev.dynamicismScore === null || next.dynamicismScore === null) {
    if (prev.dynamicismScore !== next.dynamicismScore) {
      return true;
    }
  } else if (toScoreBps(prev.dynamicismScore) !== toScoreBps(next.dynamicismScore)) {
    return true;
  }
  return (
    JSON.stringify(prev.dynamicismBreakdown ?? null) !==
    JSON.stringify(next.dynamicismBreakdown ?? null)
  );
}

async function loadExercisesById(
  exerciseRepo: ExerciseRepository,
  sessions: readonly WorkoutSession[],
): Promise<Record<string, Exercise>> {
  const exercisesById: Record<string, Exercise> = {};
  if (sessions.length === 0) {
    return exercisesById;
  }
  const allExercises = await exerciseRepo.listAll();
  for (const exercise of allExercises) {
    exercisesById[exercise.id] = exercise;
  }
  return exercisesById;
}

export interface HistoryStoreState {
  readonly completedSessions: readonly WorkoutSession[];
  readonly retainedMetrics: readonly RetainedRoutineMetrics[];
  readonly hydrated: boolean;
  readonly sessionRepo: SessionRepository | null;
  readonly exerciseRepo: ExerciseRepository | null;
  readonly hydrate: (
    sessionRepo: SessionRepository,
    exerciseRepo: ExerciseRepository,
  ) => Promise<void>;
  readonly refresh: () => Promise<void>;
  readonly saveSessionAndRecompute: (
    session: WorkoutSession,
    bodyweightKg?: number,
  ) => Promise<void>;
  readonly deleteSessionAndRecompute: (sessionId: string, bodyweightKg?: number) => Promise<void>;
}

/** Pure selector: total logged volume in canonical kilograms, including retained routine rollups. */
export function selectTotalVolumeKg(
  state: Pick<HistoryStoreState, 'completedSessions' | 'retainedMetrics'>,
): number {
  let totalKg = 0;
  for (const session of state.completedSessions) {
    totalKg += session.totalVolumeKg;
  }
  for (const slice of state.retainedMetrics) {
    totalKg += slice.totalVolumeKg;
  }
  return Math.round(totalKg * 1000) / 1000;
}

/** Pure selector: total completed session count, including retained routine rollups. */
export function selectTotalSessions(
  state: Pick<HistoryStoreState, 'completedSessions' | 'retainedMetrics'>,
): number {
  let total = state.completedSessions.length;
  for (const slice of state.retainedMetrics) {
    total += slice.totalSessions;
  }
  return total;
}

/** Pure selector: exact drift-free average Dynamicism score using integer bps + retained rollups. */
export function selectAverageDynamicism(
  state: Pick<HistoryStoreState, 'completedSessions' | 'retainedMetrics'>,
): number | null {
  const liveScoresBps: number[] = [];
  for (const session of state.completedSessions) {
    if (session.dynamicismScore !== null) {
      liveScoresBps.push(toScoreBps(session.dynamicismScore));
    }
  }
  return computeAverageDynamicism(liveScoresBps, state.retainedMetrics);
}

/** Pure selector: Monday-Sunday UTC weekly streak indicators and session count for nowIso. */
export function selectWeeklyStreakDays(
  state: Pick<HistoryStoreState, 'completedSessions'>,
  nowIso: string,
): { readonly activeDays: readonly boolean[]; readonly completedCount: number } {
  return computeWeeklyStreakDays(state.completedSessions, nowIso);
}

export const useHistoryStore = create<HistoryStoreState>()((set, get) => {
  // Guards async reads and mutations against stale overwrites across concurrent calls or repo swaps.
  let readRequestId = 0;
  let mutationRequestId = 0;

  function isActiveRepos(
    sessionRepo: SessionRepository,
    exerciseRepo: ExerciseRepository,
  ): boolean {
    return get().sessionRepo === sessionRepo && get().exerciseRepo === exerciseRepo;
  }

  async function recomputeAndPersist(
    sessionRepo: SessionRepository,
    exerciseRepo: ExerciseRepository,
    mutationId: number,
    bodyweightKg?: number,
  ): Promise<void> {
    const [reloaded, retainedMetrics] = await Promise.all([
      sessionRepo.listCompleted(),
      sessionRepo.listRetainedMetrics(),
    ]);

    if (!isActiveRepos(sessionRepo, exerciseRepo) || mutationId !== mutationRequestId) {
      return;
    }

    const exercisesById = await loadExercisesById(exerciseRepo, reloaded);

    if (!isActiveRepos(sessionRepo, exerciseRepo) || mutationId !== mutationRequestId) {
      return;
    }

    const recomputed = sortCompletedSessionsDesc(
      recomputeSessionHistory(reloaded, exercisesById, bodyweightKg, { enableFreshness: true }),
    );
    const prevById = new Map<string, WorkoutSession>();
    for (const prev of reloaded) {
      prevById.set(prev.id, prev);
    }

    // Persist changed sessions sequentially so SQLite write transactions never overlap.
    for (const updated of recomputed) {
      if (!isActiveRepos(sessionRepo, exerciseRepo) || mutationId !== mutationRequestId) {
        return;
      }
      const prev = prevById.get(updated.id);
      if (!prev || hasComputedMetricsChanged(prev, updated)) {
        await sessionRepo.save(updated);
      }
    }

    if (!isActiveRepos(sessionRepo, exerciseRepo) || mutationId !== mutationRequestId) {
      return;
    }

    // Invalidate any in-flight refresh read that may have sampled pre-persist rows.
    ++readRequestId;
    set({ completedSessions: recomputed, retainedMetrics });
  }

  return {
    completedSessions: [],
    retainedMetrics: [],
    hydrated: false,
    sessionRepo: null,
    exerciseRepo: null,

    async hydrate(sessionRepo, exerciseRepo) {
      const requestId = ++readRequestId;
      const isNewRepos = get().sessionRepo !== sessionRepo || get().exerciseRepo !== exerciseRepo;
      set(
        isNewRepos ? { sessionRepo, exerciseRepo, hydrated: false } : { sessionRepo, exerciseRepo },
      );

      const [completedSessions, retainedMetrics] = await Promise.all([
        sessionRepo.listCompleted(),
        sessionRepo.listRetainedMetrics(),
      ]);

      if (!isActiveRepos(sessionRepo, exerciseRepo)) {
        return;
      }

      if (requestId === readRequestId) {
        set({
          completedSessions: sortCompletedSessionsDesc(completedSessions),
          retainedMetrics,
          hydrated: true,
        });
      } else if (!get().hydrated) {
        set({ hydrated: true });
      }
    },

    async refresh() {
      const sessionRepo = get().sessionRepo;
      const exerciseRepo = get().exerciseRepo;
      if (!sessionRepo || !exerciseRepo) {
        return;
      }

      const requestId = ++readRequestId;
      const [completedSessions, retainedMetrics] = await Promise.all([
        sessionRepo.listCompleted(),
        sessionRepo.listRetainedMetrics(),
      ]);

      if (isActiveRepos(sessionRepo, exerciseRepo) && requestId === readRequestId) {
        set({
          completedSessions: sortCompletedSessionsDesc(completedSessions),
          retainedMetrics,
        });
      }
    },

    async saveSessionAndRecompute(session, bodyweightKg) {
      const { sessionRepo, exerciseRepo } = requireRepos(get().sessionRepo, get().exerciseRepo);
      const mutationId = ++mutationRequestId;
      ++readRequestId;

      await sessionRepo.save(session);
      await recomputeAndPersist(sessionRepo, exerciseRepo, mutationId, bodyweightKg);
    },

    async deleteSessionAndRecompute(sessionId, bodyweightKg) {
      const { sessionRepo, exerciseRepo } = requireRepos(get().sessionRepo, get().exerciseRepo);
      const mutationId = ++mutationRequestId;
      ++readRequestId;

      await sessionRepo.delete(sessionId);
      await recomputeAndPersist(sessionRepo, exerciseRepo, mutationId, bodyweightKg);
    },
  };
});
