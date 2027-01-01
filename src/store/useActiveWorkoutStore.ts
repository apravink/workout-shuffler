// Repository/service-mediated Zustand active workout store (NFR-PLAT-004, FR-LOG-001..006).
// Every session mutation immediately persists atomically via SessionRepository (crash-safe
// write-through, FR-LOG-004); zero SQLite imports and zero raw color literals.

import { create } from 'zustand';

import type { SessionRepository } from '../data/repositories';
import type { DynamicismService } from '../data/services';
import {
  computeExerciseBaselineBest,
  computeSessionTotalVolumeKg,
  createSessionFromRoutine,
  evaluateSetPr,
  getElapsedSessionSeconds,
  gramsToKg,
  kgToGrams,
  pauseRestTimer,
  resumeRestTimer,
  startRestTimer,
  type EarnedPr,
  type Exercise,
  type LoggedSet,
  type RestTimerState,
  type Routine,
  type RoutineExercise,
  type SessionExercise,
  type ShuffleMetadata,
  type WorkoutSession,
} from '../domain';
import { useHistoryStore } from './useHistoryStore';

const INITIAL_REST_TIMER: RestTimerState = {
  targetEndAtMs: null,
  pausedRemainingMs: null,
  durationMs: 0,
  isRunning: false,
};

const INITIAL_SESSION_PAUSE_STATE = {
  isSessionPaused: false,
  pauseStartedAtMs: null,
  pausedTotalMs: 0,
  pausedRestBySessionPause: false,
} as const;

/** Pure-JS UUID-v4-like ID generator safe on Hermes and Android API 26 without crypto.randomUUID. */
function generateId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

function requireSessionRepo(sessionRepo: SessionRepository | null): SessionRepository {
  if (!sessionRepo) {
    throw new Error('ActiveWorkoutStore has not been hydrated with a SessionRepository.');
  }
  return sessionRepo;
}

function requireDependencies(
  sessionRepo: SessionRepository | null,
  dynamicismService: DynamicismService | null,
): { sessionRepo: SessionRepository; dynamicismService: DynamicismService } {
  if (!sessionRepo || !dynamicismService) {
    throw new Error(
      'ActiveWorkoutStore has not been hydrated with SessionRepository and DynamicismService.',
    );
  }
  return { sessionRepo, dynamicismService };
}

function normalizeNonNegativeInt(value: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, Math.round(value));
}

function normalizeVolumeKg(rawVolumeKg: number): number {
  if (!Number.isFinite(rawVolumeKg) || rawVolumeKg <= 0) {
    return 0;
  }
  return gramsToKg(kgToGrams(rawVolumeKg));
}

function resolveSetWeightGrams(set: LoggedSet): number {
  if (set.weightGrams !== undefined && Number.isInteger(set.weightGrams) && set.weightGrams >= 0) {
    return set.weightGrams;
  }
  if (!Number.isFinite(set.weightKg) || set.weightKg <= 0) {
    return 0;
  }
  return kgToGrams(set.weightKg);
}

function mapSessionExercise(
  session: WorkoutSession,
  sessionExerciseId: string,
  updater: (exercise: SessionExercise) => SessionExercise | null,
): WorkoutSession | null {
  let changed = false;
  const exercises = session.exercises.map((exercise) => {
    if (exercise.id !== sessionExerciseId) {
      return exercise;
    }
    const updated = updater(exercise);
    if (!updated) {
      return exercise;
    }
    changed = true;
    return updated;
  });

  if (!changed) {
    return null;
  }

  return {
    ...session,
    exercises,
  };
}

export interface ActiveWorkoutStoreState {
  readonly activeSession: WorkoutSession | null;
  readonly restTimer: RestTimerState;
  readonly isSessionPaused: boolean;
  readonly pauseStartedAtMs: number | null;
  readonly pausedTotalMs: number;
  readonly pausedRestBySessionPause: boolean;
  readonly hydrated: boolean;
  readonly sessionRepo: SessionRepository | null;
  readonly dynamicismService: DynamicismService | null;
  readonly lastPrHit: { readonly key: string; readonly pr: EarnedPr } | null;
  readonly hydrateActiveSession: (
    sessionRepo: SessionRepository,
    dynamicismService: DynamicismService,
  ) => Promise<WorkoutSession | null>;
  readonly startFromRoutine: (
    routine: Routine,
    options?: {
      shuffleMetadata?: ShuffleMetadata;
      itemsOverride?: readonly RoutineExercise[];
    },
  ) => Promise<WorkoutSession>;
  readonly updateSet: (
    sessionExerciseId: string,
    setId: string,
    patch: { weightKg?: number; weightGrams?: number; reps?: number },
  ) => Promise<void>;
  readonly toggleSetComplete: (
    sessionExerciseId: string,
    setId: string,
    ctx: {
      exercise?: Exercise;
      priorCompletedSessions: readonly WorkoutSession[];
      restSeconds: number;
    },
  ) => Promise<EarnedPr | null>;
  readonly addSet: (sessionExerciseId: string) => Promise<void>;
  readonly deleteSet: (sessionExerciseId: string, setId: string) => Promise<void>;
  readonly addExercise: (exerciseId: string, defaultSets?: number) => Promise<void>;
  readonly toggleSessionPause: (nowMs?: number) => void;
  readonly startRest: (durationSeconds: number) => void;
  readonly pauseRest: () => void;
  readonly resumeRest: () => void;
  readonly clearRest: () => void;
  readonly finishWorkout: (ctx: {
    exercisesById: Readonly<Record<string, Exercise>>;
    priorCompletedSessions: readonly WorkoutSession[];
    referenceBodyweightKg: number;
  }) => Promise<WorkoutSession | null>;
  readonly abandonWorkout: () => Promise<void>;
  readonly clearLastPrHit: () => void;
}

/**
 * Computes active workout elapsed seconds excluding paused intervals.
 * Clamps `effectiveNowMs` to `>= 0` before delegating to `getElapsedSessionSeconds`.
 */
export function computeActiveElapsedSeconds(
  state: Pick<
    ActiveWorkoutStoreState,
    'activeSession' | 'isSessionPaused' | 'pauseStartedAtMs' | 'pausedTotalMs'
  >,
  nowMs: number,
): number {
  if (!state.activeSession) {
    return 0;
  }
  const anchor =
    state.isSessionPaused && state.pauseStartedAtMs !== null ? state.pauseStartedAtMs : nowMs;
  const effectiveNowMs = Math.max(0, anchor - state.pausedTotalMs);
  return getElapsedSessionSeconds(state.activeSession.startedAt, effectiveNowMs);
}

export const useActiveWorkoutStore = create<ActiveWorkoutStoreState>()((set, get) => {
  // Serializes all write-through repository mutations so SQLite transactions never overlap
  // and older snapshots cannot overwrite newer ones during rapid edits.
  let persistQueue: Promise<void> = Promise.resolve();
  let hydrateRequestId = 0;
  let sessionEpoch = 0;
  let prHitSeq = 0;

  function enqueuePersist(task: () => Promise<void>): Promise<void> {
    const next = persistQueue.then(task, task);
    persistQueue = next.catch(() => undefined);
    return next;
  }

  return {
    activeSession: null,
    restTimer: INITIAL_REST_TIMER,
    ...INITIAL_SESSION_PAUSE_STATE,
    hydrated: false,
    sessionRepo: null,
    dynamicismService: null,
    lastPrHit: null,

    async hydrateActiveSession(sessionRepo, dynamicismService) {
      const requestId = ++hydrateRequestId;
      const epochAtStart = sessionEpoch;
      const isNewDeps =
        get().sessionRepo !== sessionRepo || get().dynamicismService !== dynamicismService;

      set(
        isNewDeps
          ? { sessionRepo, dynamicismService, hydrated: false }
          : { sessionRepo, dynamicismService },
      );

      const persisted = await sessionRepo.getActiveSession();

      if (get().sessionRepo !== sessionRepo || get().dynamicismService !== dynamicismService) {
        return get().activeSession;
      }

      if (requestId === hydrateRequestId && epochAtStart === sessionEpoch) {
        set(
          persisted === null
            ? { activeSession: null, hydrated: true, ...INITIAL_SESSION_PAUSE_STATE }
            : { activeSession: persisted, hydrated: true },
        );
        return persisted;
      }

      if (!get().hydrated) {
        set({ hydrated: true });
      }
      return get().activeSession;
    },

    async startFromRoutine(routine, options) {
      const sessionRepo = requireSessionRepo(get().sessionRepo);
      hydrateRequestId += 1;
      sessionEpoch += 1;

      const session = createSessionFromRoutine(routine, generateId(), new Date().toISOString(), {
        shuffleMetadata: options?.shuffleMetadata,
        itemsOverride: options?.itemsOverride,
        idFactory: () => generateId(),
      });

      set({
        activeSession: session,
        restTimer: INITIAL_REST_TIMER,
        ...INITIAL_SESSION_PAUSE_STATE,
        lastPrHit: null,
      });

      await enqueuePersist(() => sessionRepo.save(session));
      return session;
    },

    async updateSet(sessionExerciseId, setId, patch) {
      const sessionRepo = requireSessionRepo(get().sessionRepo);
      const current = get().activeSession;
      if (!current) {
        return;
      }

      const updated = mapSessionExercise(current, sessionExerciseId, (exercise) => {
        let matched = false;
        const sets = exercise.sets.map((setItem) => {
          if (setItem.id !== setId) {
            return setItem;
          }
          matched = true;

          let weightGrams = resolveSetWeightGrams(setItem);
          let weightKg = setItem.weightKg;

          if (patch.weightGrams !== undefined && Number.isFinite(patch.weightGrams)) {
            weightGrams = normalizeNonNegativeInt(patch.weightGrams, weightGrams);
            weightKg = gramsToKg(weightGrams);
          } else if (patch.weightKg !== undefined && Number.isFinite(patch.weightKg)) {
            const clampedKg = Math.max(0, patch.weightKg);
            weightGrams = kgToGrams(clampedKg);
            weightKg = gramsToKg(weightGrams);
          }

          const reps =
            patch.reps !== undefined
              ? normalizeNonNegativeInt(patch.reps, setItem.reps)
              : setItem.reps;

          return {
            ...setItem,
            weightKg,
            weightGrams,
            reps,
          };
        });

        return matched ? { ...exercise, sets } : null;
      });

      if (!updated) {
        return;
      }

      set({ activeSession: updated });
      await enqueuePersist(() => sessionRepo.save(updated));
    },

    async toggleSetComplete(sessionExerciseId, setId, ctx) {
      const sessionRepo = requireSessionRepo(get().sessionRepo);
      const current = get().activeSession;
      if (!current) {
        return null;
      }

      const sessionExercise = current.exercises.find(
        (exercise) => exercise.id === sessionExerciseId,
      );
      if (!sessionExercise) {
        return null;
      }

      const targetSet = sessionExercise.sets.find((setItem) => setItem.id === setId);
      if (!targetSet) {
        return null;
      }

      const nextCompleted = !targetSet.completed;
      const updatedSet: LoggedSet = {
        ...targetSet,
        completed: nextCompleted,
        completedAt: nextCompleted ? new Date().toISOString() : null,
      };

      const updated = mapSessionExercise(current, sessionExerciseId, (exercise) => ({
        ...exercise,
        sets: exercise.sets.map((setItem) => (setItem.id === setId ? updatedSet : setItem)),
      }));
      if (!updated) {
        return null;
      }

      let earnedPr: EarnedPr | null = null;
      let nextRestTimer = get().restTimer;
      let nextLastPrHit = get().lastPrHit;

      if (nextCompleted) {
        if (Number.isFinite(ctx.restSeconds) && ctx.restSeconds > 0) {
          nextRestTimer = startRestTimer(ctx.restSeconds, Date.now());
        }
        const baseline = computeExerciseBaselineBest(
          sessionExercise.exerciseId,
          ctx.priorCompletedSessions,
          ctx.exercise,
        );
        const rawPr = evaluateSetPr(ctx.exercise, updatedSet, baseline);
        if (rawPr !== null) {
          earnedPr =
            rawPr.exerciseId === sessionExercise.exerciseId
              ? rawPr
              : { ...rawPr, exerciseId: sessionExercise.exerciseId };
          nextLastPrHit = {
            key: `${updated.id}:${sessionExercise.id}:${updatedSet.id}:${++prHitSeq}`,
            pr: earnedPr,
          };
        }
      }

      set({
        activeSession: updated,
        restTimer: nextRestTimer,
        lastPrHit: nextLastPrHit,
      });

      await enqueuePersist(() => sessionRepo.save(updated));
      return earnedPr;
    },

    async addSet(sessionExerciseId) {
      const sessionRepo = requireSessionRepo(get().sessionRepo);
      const current = get().activeSession;
      if (!current) {
        return;
      }

      const updated = mapSessionExercise(current, sessionExerciseId, (exercise) => {
        const previousSet = exercise.sets[exercise.sets.length - 1];
        const weightGrams = previousSet ? resolveSetWeightGrams(previousSet) : 0;
        const nextSet: LoggedSet = {
          id: generateId(),
          sessionExerciseId: exercise.id,
          setIndex: previousSet ? previousSet.setIndex + 1 : 0,
          weightKg: gramsToKg(weightGrams),
          weightGrams,
          reps: previousSet ? previousSet.reps : 0,
          completed: false,
          completedAt: null,
          notes: '',
        };
        return {
          ...exercise,
          sets: [...exercise.sets, nextSet],
        };
      });

      if (!updated) {
        return;
      }

      set({ activeSession: updated });
      await enqueuePersist(() => sessionRepo.save(updated));
    },

    async deleteSet(sessionExerciseId, setId) {
      const sessionRepo = requireSessionRepo(get().sessionRepo);
      const current = get().activeSession;
      if (!current) {
        return;
      }

      const updated = mapSessionExercise(current, sessionExerciseId, (exercise) => {
        const remaining = exercise.sets.filter((setItem) => setItem.id !== setId);
        if (remaining.length === exercise.sets.length) {
          return null;
        }
        return {
          ...exercise,
          sets: remaining.map((setItem, index) => ({
            ...setItem,
            setIndex: index,
          })),
        };
      });

      if (!updated) {
        return;
      }

      set({ activeSession: updated });
      await enqueuePersist(() => sessionRepo.save(updated));
    },

    async addExercise(exerciseId, defaultSets = 1) {
      const sessionRepo = requireSessionRepo(get().sessionRepo);
      const current = get().activeSession;
      const trimmedExerciseId = exerciseId.trim();
      if (!current || trimmedExerciseId.length === 0) {
        return;
      }

      const setCount = Number.isFinite(defaultSets) ? Math.max(0, Math.floor(defaultSets)) : 1;
      const sessionExerciseId = generateId();
      const nextOrderIndex =
        current.exercises.reduce((max, exercise) => Math.max(max, exercise.orderIndex), -1) + 1;

      const sets: LoggedSet[] = Array.from({ length: setCount }, (_, setIndex) => ({
        id: generateId(),
        sessionExerciseId,
        setIndex,
        weightKg: 0,
        weightGrams: 0,
        reps: 0,
        completed: false,
        completedAt: null,
        notes: '',
      }));

      const newExercise: SessionExercise = {
        id: sessionExerciseId,
        exerciseId: trimmedExerciseId,
        orderIndex: nextOrderIndex,
        sets,
        notes: '',
      };

      const updated: WorkoutSession = {
        ...current,
        exercises: [...current.exercises, newExercise],
      };

      set({ activeSession: updated });
      await enqueuePersist(() => sessionRepo.save(updated));
    },

    toggleSessionPause(nowMs) {
      const now = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
      set((state) => {
        if (!state.isSessionPaused) {
          if (state.restTimer.isRunning) {
            return {
              isSessionPaused: true,
              pauseStartedAtMs: now,
              restTimer: pauseRestTimer(state.restTimer, now),
              pausedRestBySessionPause: true,
            };
          }
          return {
            isSessionPaused: true,
            pauseStartedAtMs: now,
            pausedRestBySessionPause: false,
          };
        }

        const pauseDeltaMs = Math.max(0, now - (state.pauseStartedAtMs ?? now));
        const pausedTotalMs = state.pausedTotalMs + pauseDeltaMs;
        if (state.pausedRestBySessionPause) {
          return {
            isSessionPaused: false,
            pauseStartedAtMs: null,
            pausedTotalMs,
            restTimer: resumeRestTimer(state.restTimer, now),
            pausedRestBySessionPause: false,
          };
        }
        return {
          isSessionPaused: false,
          pauseStartedAtMs: null,
          pausedTotalMs,
          pausedRestBySessionPause: false,
        };
      });
    },

    startRest(durationSeconds) {
      set((state) => ({
        restTimer: startRestTimer(durationSeconds, Date.now()),
        pausedRestBySessionPause: state.isSessionPaused ? state.pausedRestBySessionPause : false,
      }));
    },

    pauseRest() {
      set((state) => ({ restTimer: pauseRestTimer(state.restTimer, Date.now()) }));
    },

    resumeRest() {
      set((state) => ({
        restTimer: resumeRestTimer(state.restTimer, Date.now()),
        pausedRestBySessionPause: false,
      }));
    },

    clearRest() {
      set({ restTimer: INITIAL_REST_TIMER, pausedRestBySessionPause: false });
    },

    async finishWorkout(ctx) {
      const { sessionRepo, dynamicismService } = requireDependencies(
        get().sessionRepo,
        get().dynamicismService,
      );
      const current = get().activeSession;
      if (!current) {
        return null;
      }

      const completedAt = new Date().toISOString();
      const totalVolumeKg = normalizeVolumeKg(
        computeSessionTotalVolumeKg(current, ctx.exercisesById, ctx.referenceBodyweightKg),
      );

      const draftCompleted: WorkoutSession = {
        ...current,
        status: 'completed',
        completedAt,
        totalVolumeKg,
      };

      const record = await dynamicismService.computeSessionScore({
        recordId: draftCompleted.id,
        session: draftCompleted,
        exercisesById: ctx.exercisesById,
        historyWindow: ctx.priorCompletedSessions,
        referenceBodyweightKg: ctx.referenceBodyweightKg,
        computedAt: completedAt,
        enableFreshness: true,
      });

      if (get().sessionRepo !== sessionRepo || get().activeSession?.id !== draftCompleted.id) {
        return null;
      }

      const completed: WorkoutSession = {
        ...draftCompleted,
        dynamicismScore: record.score,
        dynamicismBreakdown: record.breakdown,
      };

      await enqueuePersist(() => sessionRepo.save(completed));

      if (get().sessionRepo === sessionRepo && get().activeSession?.id === completed.id) {
        hydrateRequestId += 1;
        sessionEpoch += 1;
        set({
          activeSession: null,
          restTimer: INITIAL_REST_TIMER,
          ...INITIAL_SESSION_PAUSE_STATE,
          lastPrHit: null,
        });
      }

      await useHistoryStore.getState().refresh();
      return completed;
    },

    async abandonWorkout() {
      const sessionRepo = requireSessionRepo(get().sessionRepo);
      const current = get().activeSession;
      hydrateRequestId += 1;
      sessionEpoch += 1;

      if (!current) {
        set({ restTimer: INITIAL_REST_TIMER, ...INITIAL_SESSION_PAUSE_STATE, lastPrHit: null });
        return;
      }

      await enqueuePersist(() => sessionRepo.delete(current.id));

      if (get().sessionRepo === sessionRepo && get().activeSession?.id === current.id) {
        set({
          activeSession: null,
          restTimer: INITIAL_REST_TIMER,
          ...INITIAL_SESSION_PAUSE_STATE,
          lastPrHit: null,
        });
      }
    },

    clearLastPrHit() {
      set({ lastPrHit: null });
    },
  };
});
