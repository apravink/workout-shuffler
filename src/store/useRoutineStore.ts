// Repository-mediated Zustand routine store (NFR-PLAT-004).
// All persistence flows through RoutineRepository; zero SQLite imports.

import { create } from 'zustand';

import type { RoutineRepository } from '../data/repositories';
import type { Routine } from '../domain';

const DEFAULT_BLANK_ROUTINE_NAME = 'New Routine';

/** Pure-JS UUID-v4-like ID generator safe on Hermes and Android API 26 without crypto.randomUUID. */
function generateId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

function requireRepo(repo: RoutineRepository | null): RoutineRepository {
  if (!repo) {
    throw new Error('RoutineStore has not been hydrated with a RoutineRepository.');
  }
  return repo;
}

export interface RoutineStoreState {
  readonly userRoutines: readonly Routine[];
  readonly starterTemplates: readonly Routine[];
  readonly hydrated: boolean;
  readonly repo: RoutineRepository | null;
  readonly hydrate: (repo: RoutineRepository) => Promise<void>;
  readonly refresh: () => Promise<void>;
  readonly saveRoutine: (routine: Routine) => Promise<Routine>;
  readonly createBlankRoutine: (name?: string) => Promise<Routine>;
  readonly createFromTemplate: (templateId: string) => Promise<Routine>;
  readonly duplicateRoutineById: (id: string) => Promise<Routine>;
  readonly deleteRoutineById: (id: string) => Promise<void>;
}

export const useRoutineStore = create<RoutineStoreState>()((set, get) => {
  // Guards async hydrate/refresh reads against overwriting newer state from later requests.
  let userRoutinesRequestId = 0;
  let templatesRequestId = 0;

  async function refreshUserRoutines(repo: RoutineRepository): Promise<void> {
    const requestId = ++userRoutinesRequestId;
    const userRoutines = await repo.listUserRoutines();
    if (get().repo === repo && requestId === userRoutinesRequestId) {
      set({ userRoutines });
    }
  }

  return {
    userRoutines: [],
    starterTemplates: [],
    hydrated: false,
    repo: null,

    async hydrate(repo) {
      const userReqId = ++userRoutinesRequestId;
      const tplReqId = ++templatesRequestId;
      const isNewRepo = get().repo !== repo;
      set(isNewRepo ? { repo, hydrated: false } : { repo });

      const [userRoutines, starterTemplates] = await Promise.all([
        repo.listUserRoutines(),
        repo.listStarterTemplates(),
      ]);

      if (get().repo !== repo) {
        return;
      }

      set((state) => ({
        userRoutines: userReqId === userRoutinesRequestId ? userRoutines : state.userRoutines,
        starterTemplates:
          tplReqId === templatesRequestId ? starterTemplates : state.starterTemplates,
        hydrated: true,
      }));
    },

    async refresh() {
      const repo = get().repo;
      if (!repo) {
        return;
      }

      const userReqId = ++userRoutinesRequestId;
      const tplReqId = ++templatesRequestId;

      const [userRoutines, starterTemplates] = await Promise.all([
        repo.listUserRoutines(),
        repo.listStarterTemplates(),
      ]);

      if (get().repo !== repo) {
        return;
      }

      set((state) => ({
        userRoutines: userReqId === userRoutinesRequestId ? userRoutines : state.userRoutines,
        starterTemplates:
          tplReqId === templatesRequestId ? starterTemplates : state.starterTemplates,
      }));
    },

    async saveRoutine(routine) {
      const repo = requireRepo(get().repo);
      await repo.save(routine);
      await refreshUserRoutines(repo);
      return routine;
    },

    async createBlankRoutine(name) {
      const repo = requireRepo(get().repo);
      const nowIso = new Date().toISOString();
      const trimmedName = name?.trim();
      const routine: Routine = {
        id: generateId(),
        name: trimmedName && trimmedName.length > 0 ? trimmedName : DEFAULT_BLANK_ROUTINE_NAME,
        description: '',
        items: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await repo.save(routine);
      await refreshUserRoutines(repo);
      return routine;
    },

    async createFromTemplate(templateId) {
      const repo = requireRepo(get().repo);
      const created = await repo.duplicate(templateId, generateId(), new Date().toISOString());
      await refreshUserRoutines(repo);
      return created;
    },

    async duplicateRoutineById(id) {
      const repo = requireRepo(get().repo);
      const duplicated = await repo.duplicate(id, generateId(), new Date().toISOString());
      await refreshUserRoutines(repo);
      return duplicated;
    },

    async deleteRoutineById(id) {
      const repo = requireRepo(get().repo);
      await repo.delete(id);
      await refreshUserRoutines(repo);
    },
  };
});
