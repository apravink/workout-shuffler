// Service-mediated Zustand shuffle preview store (NFR-PLAT-004, FR-SHF-001..006).
// All shuffle generation flows through ShuffleService; zero SQLite imports and zero
// mutations to saved Routine entities.

import { create } from 'zustand';

import type { ShuffleService } from '../data/services';
import type {
  DynamicismRecord,
  Routine,
  RoutineExercise,
  ShuffleIntensity,
  ShuffleMetadata,
  ShuffleProposal,
  WorkoutSession,
} from '../domain';

interface AcceptedOneTimeShuffleDraft {
  readonly sourceRoutineId: string;
  readonly items: readonly RoutineExercise[];
  readonly shuffleMetadata: ShuffleMetadata;
}

export interface ShuffleStoreState {
  readonly routineSnapshot: Routine | null;
  readonly intensity: ShuffleIntensity;
  readonly previewLockedSlotIds: readonly string[];
  readonly avoidProposalFingerprints: readonly string[];
  readonly dynamicismSignals: readonly DynamicismRecord[];
  readonly proposal: ShuffleProposal | null;
  readonly seedCounter: number;
  readonly isShuffling: boolean;
  readonly acceptedOneTimeDraft: AcceptedOneTimeShuffleDraft | null;
  readonly pendingShuffleMetadataByRoutineId: Readonly<Record<string, ShuffleMetadata>>;
  readonly startShuffleSession: (
    routine: Routine,
    intensity: ShuffleIntensity,
    historyWindow: readonly WorkoutSession[],
    service: ShuffleService,
    baseSeed?: string,
    dynamicismSignals?: readonly DynamicismRecord[],
  ) => Promise<ShuffleProposal>;
  readonly shuffleAgain: (
    historyWindow: readonly WorkoutSession[],
    service: ShuffleService,
  ) => Promise<ShuffleProposal | null>;
  readonly setIntensity: (
    intensity: ShuffleIntensity,
    historyWindow: readonly WorkoutSession[],
    service: ShuffleService,
  ) => Promise<ShuffleProposal | null>;
  readonly togglePreviewLock: (slotId: string) => void;
  readonly acceptForActiveWorkout: () => void;
  readonly consumeAcceptedDraft: () => AcceptedOneTimeShuffleDraft | null;
  readonly acceptRoutineUpdate: () => ShuffleMetadata | null;
  readonly consumePendingShuffleMetadata: (routineId: string) => ShuffleMetadata | null;
  readonly cancel: () => void;
}

const PREVIEW_RESET_STATE = {
  routineSnapshot: null,
  intensity: 'balanced' as ShuffleIntensity,
  previewLockedSlotIds: [] as readonly string[],
  avoidProposalFingerprints: [] as readonly string[],
  dynamicismSignals: [] as readonly DynamicismRecord[],
  proposal: null,
  seedCounter: 0,
  isShuffling: false,
};

function cloneRoutine(routine: Routine): Routine {
  return {
    ...routine,
    ...(routine.templateMetadata ? { templateMetadata: { ...routine.templateMetadata } } : {}),
    items: routine.items.map((item) => ({ ...item })),
  };
}

function deriveSeed(baseSeed: string, seedCounter: number): string {
  return seedCounter === 0 ? baseSeed : `${baseSeed}:${seedCounter}`;
}

export const useShuffleStore = create<ShuffleStoreState>()((set, get) => {
  // Guards async propose calls against overwriting newer sessions, cancellations, or accepts.
  let activeRequestId = 0;
  let activeBaseSeed: string | null = null;
  let sessionCounter = 0;

  return {
    ...PREVIEW_RESET_STATE,
    acceptedOneTimeDraft: null,
    pendingShuffleMetadataByRoutineId: {},

    async startShuffleSession(
      routine,
      intensity,
      historyWindow,
      service,
      baseSeed,
      dynamicismSignals,
    ) {
      const requestId = ++activeRequestId;
      const routineSnapshot = cloneRoutine(routine);
      const previewLockedSlotIds = routineSnapshot.items
        .filter((item) => item.isLockedByDefault)
        .map((item) => item.slotId);
      const nextDynamicismSignals = dynamicismSignals ? [...dynamicismSignals] : [];

      if (baseSeed !== undefined) {
        activeBaseSeed = baseSeed;
      } else {
        sessionCounter += 1;
        activeBaseSeed = `${routineSnapshot.id}:${Date.now()}:${sessionCounter}`;
      }

      const seed = deriveSeed(activeBaseSeed, 0);

      set({
        routineSnapshot,
        intensity,
        previewLockedSlotIds,
        avoidProposalFingerprints: [],
        dynamicismSignals: nextDynamicismSignals,
        proposal: null,
        seedCounter: 0,
        isShuffling: true,
      });

      try {
        const proposal = await service.propose({
          routineSnapshot,
          historyWindow,
          dynamicismSignals: nextDynamicismSignals,
          intensity,
          lockedSlotIds: [...previewLockedSlotIds],
          seed,
          avoidProposalFingerprints: [],
        });

        if (requestId === activeRequestId) {
          set({ proposal, isShuffling: false });
        }

        return proposal;
      } catch (error) {
        if (requestId === activeRequestId) {
          set({ isShuffling: false });
        }
        throw error;
      }
    },

    async shuffleAgain(historyWindow, service) {
      const state = get();
      const { routineSnapshot } = state;
      if (!routineSnapshot) {
        return null;
      }

      const requestId = ++activeRequestId;
      const prevSeedCounter = state.seedCounter;
      const prevAvoided = state.avoidProposalFingerprints;
      const nextSeedCounter = prevSeedCounter + 1;
      const currentFingerprint = state.proposal?.proposalFingerprint;
      const nextAvoided =
        currentFingerprint && !prevAvoided.includes(currentFingerprint)
          ? [...prevAvoided, currentFingerprint]
          : [...prevAvoided];
      const lockedSlotIds = [...state.previewLockedSlotIds];
      const dynamicismSignals = [...state.dynamicismSignals];
      const baseSeed = activeBaseSeed ?? routineSnapshot.id;
      const seed = deriveSeed(baseSeed, nextSeedCounter);

      set({
        seedCounter: nextSeedCounter,
        avoidProposalFingerprints: nextAvoided,
        isShuffling: true,
      });

      try {
        const proposal = await service.propose({
          routineSnapshot,
          historyWindow,
          dynamicismSignals,
          intensity: state.intensity,
          lockedSlotIds,
          seed,
          avoidProposalFingerprints: [...nextAvoided],
        });

        if (requestId === activeRequestId) {
          set({ proposal, isShuffling: false });
        }

        return proposal;
      } catch (error) {
        if (requestId === activeRequestId) {
          set({
            seedCounter: prevSeedCounter,
            avoidProposalFingerprints: prevAvoided,
            isShuffling: false,
          });
        }
        throw error;
      }
    },

    async setIntensity(intensity, historyWindow, service) {
      const state = get();
      const { routineSnapshot } = state;
      if (!routineSnapshot) {
        set({ intensity });
        return null;
      }

      const requestId = ++activeRequestId;
      const prevIntensity = state.intensity;
      const lockedSlotIds = [...state.previewLockedSlotIds];
      const avoidProposalFingerprints = [...state.avoidProposalFingerprints];
      const dynamicismSignals = [...state.dynamicismSignals];
      const baseSeed = activeBaseSeed ?? routineSnapshot.id;
      const seed = deriveSeed(baseSeed, state.seedCounter);

      set({ intensity, isShuffling: true });

      try {
        const proposal = await service.propose({
          routineSnapshot,
          historyWindow,
          dynamicismSignals,
          intensity,
          lockedSlotIds,
          seed,
          avoidProposalFingerprints,
        });

        if (requestId === activeRequestId) {
          set({ proposal, isShuffling: false });
        }

        return proposal;
      } catch (error) {
        if (requestId === activeRequestId) {
          set({ intensity: prevIntensity, isShuffling: false });
        }
        throw error;
      }
    },

    togglePreviewLock(slotId) {
      set((state) => {
        const isLocked = state.previewLockedSlotIds.includes(slotId);
        return {
          previewLockedSlotIds: isLocked
            ? state.previewLockedSlotIds.filter((id) => id !== slotId)
            : [...state.previewLockedSlotIds, slotId],
        };
      });
    },

    acceptForActiveWorkout() {
      const { routineSnapshot, proposal, intensity } = get();
      if (!routineSnapshot || !proposal) {
        return;
      }

      activeRequestId += 1;
      activeBaseSeed = null;

      const acceptedOneTimeDraft: AcceptedOneTimeShuffleDraft = {
        sourceRoutineId: routineSnapshot.id,
        items: proposal.proposedItems.map((item) => ({ ...item })),
        shuffleMetadata: {
          intensity,
          seed: proposal.requestSeed,
          engineSource: proposal.engineSource,
          appliedScope: 'one_time',
          changes: proposal.changes.map((change) => ({ ...change })),
        },
      };

      set({
        acceptedOneTimeDraft,
        ...PREVIEW_RESET_STATE,
      });
    },

    consumeAcceptedDraft() {
      const draft = get().acceptedOneTimeDraft;
      if (!draft) {
        return null;
      }
      set({ acceptedOneTimeDraft: null });
      return draft;
    },

    acceptRoutineUpdate() {
      const { routineSnapshot, proposal, intensity, pendingShuffleMetadataByRoutineId } = get();
      if (!routineSnapshot || !proposal) {
        return null;
      }

      activeRequestId += 1;
      activeBaseSeed = null;

      const metadata: ShuffleMetadata = {
        intensity,
        seed: proposal.requestSeed,
        engineSource: proposal.engineSource,
        appliedScope: 'update_template',
        changes: proposal.changes.map((change) => ({ ...change })),
      };

      set({
        pendingShuffleMetadataByRoutineId: {
          ...pendingShuffleMetadataByRoutineId,
          [routineSnapshot.id]: metadata,
        },
        ...PREVIEW_RESET_STATE,
      });

      return metadata;
    },

    consumePendingShuffleMetadata(routineId) {
      const currentMap = get().pendingShuffleMetadataByRoutineId;
      if (!Object.prototype.hasOwnProperty.call(currentMap, routineId)) {
        return null;
      }
      const metadata = currentMap[routineId] ?? null;
      const nextMap = { ...currentMap };
      delete nextMap[routineId];
      set({ pendingShuffleMetadataByRoutineId: nextMap });
      return metadata;
    },

    cancel() {
      activeRequestId += 1;
      activeBaseSeed = null;
      set(PREVIEW_RESET_STATE);
    },
  };
});
