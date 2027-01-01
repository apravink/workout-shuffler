import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type {
  DynamicismRecord,
  Exercise,
  Routine,
  RoutineExercise,
  ShuffleIntensity,
  ShuffleRequest,
  WorkoutSession,
} from '../../types';
import {
  buildRecencySummary,
  buildSlotAllowlists,
  estimateRoutineEffortProxy,
  getBaseSlotId,
  proposeShuffle,
  SUPERSET_COMPANION_SUFFIX,
  validateShuffleProposal,
} from '../index';

const BASE_EQ: Exercise['equivalenceFactors'] = {
  leverageLoadFactor: 1.0,
  stabilizationFactor: 1.0,
  unilateralFactor: 1.0,
  romWorkFactor: 1.0,
  loadMultiplier: 1,
  bodyweightRatio: 0,
  loggingUnit: 'reps',
};

function makeExercise(
  id: string,
  movementPattern: Exercise['movementPattern'],
  primaryMuscles: readonly string[],
  secondaryMuscles: readonly string[],
  mechanics: Exercise['mechanics'],
  substitutionEdges: Exercise['substitutionEdges'] = [],
  equipment = 'barbell',
): Exercise {
  return {
    id,
    name: id.replaceAll('_', ' '),
    aliases: [],
    primaryMuscles,
    secondaryMuscles,
    movementPattern,
    equipment,
    mechanics,
    laterality: 'bilateral',
    loadType: 'external',
    mediaFrames: [],
    isBundled: true,
    equivalenceFactors: BASE_EQ,
    substitutionEdges,
  };
}

function makeCatalog(): readonly Exercise[] {
  const mkEdges = (
    ids: readonly string[],
    relationship: 'variation' | 'equivalent' = 'equivalent',
    similarityScore = 0.88,
  ) =>
    ids.map((targetExerciseId) => ({
      targetExerciseId,
      similarityScore,
      relationship,
    }));

  const squatIds = ['squat_a', 'squat_b', 'squat_c', 'squat_d'];
  const hingeIds = ['hinge_a', 'hinge_b', 'hinge_c', 'hinge_d'];
  const hPushIds = ['hpush_a', 'hpush_b', 'hpush_c', 'hpush_d'];
  const hPullIds = ['hpull_a', 'hpull_b', 'hpull_c', 'hpull_d'];
  const vPushIds = ['vpush_a', 'vpush_b', 'vpush_c', 'vpush_d'];
  const vPullIds = ['vpull_a', 'vpull_b', 'vpull_c', 'vpull_d'];
  const curlIds = ['curl_a', 'curl_b', 'curl_c', 'curl_d'];
  const triIds = ['tri_a', 'tri_b', 'tri_c', 'tri_d'];

  const buildGroup = (
    ids: readonly string[],
    pattern: Exercise['movementPattern'],
    primary: readonly string[],
    secondary: readonly string[],
    mechanics: Exercise['mechanics'],
  ): Exercise[] =>
    ids.map((id, idx) =>
      makeExercise(
        id,
        pattern,
        primary,
        secondary,
        mechanics,
        mkEdges(
          ids.filter((other) => other !== id),
          idx === 0 ? 'variation' : 'equivalent',
          idx === 0 ? 0.92 : 0.86,
        ),
        idx % 2 === 0 ? 'barbell' : 'dumbbell',
      ),
    );

  return [
    ...buildGroup(squatIds, 'squat', ['quads', 'glutes'], ['core'], 'compound'),
    ...buildGroup(hingeIds, 'hinge', ['hamstrings', 'glutes'], ['lower_back'], 'compound'),
    ...buildGroup(hPushIds, 'horizontal_push', ['chest'], ['shoulders', 'triceps'], 'compound'),
    ...buildGroup(hPullIds, 'horizontal_pull', ['upper_back', 'lats'], ['biceps'], 'compound'),
    ...buildGroup(vPushIds, 'vertical_push', ['shoulders'], ['triceps'], 'compound'),
    ...buildGroup(vPullIds, 'vertical_pull', ['lats'], ['biceps'], 'compound'),
    ...buildGroup(curlIds, 'isolation', ['biceps'], ['forearms'], 'isolation'),
    ...buildGroup(triIds, 'isolation', ['triceps'], [], 'isolation'),
    // Lone exercise with zero valid substitutes in its pattern for FR-SHF-010 testing.
    makeExercise('carry_solo', 'carry', ['forearms', 'traps'], ['core'], 'compound', []),
  ];
}

const CATALOG = makeCatalog();
const CATALOG_BY_ID: Readonly<Record<string, Exercise>> = Object.fromEntries(
  CATALOG.map((exercise) => [exercise.id, exercise]),
);

function makeSlot(
  slotId: string,
  exerciseId: string,
  orderIndex: number,
  targetSets = 3,
  isLockedByDefault = false,
): RoutineExercise {
  return {
    slotId,
    exerciseId,
    orderIndex,
    targetSets,
    repRangeMin: 8,
    repRangeMax: 12,
    restSeconds: 90,
    isLockedByDefault,
    notes: '',
  };
}

function makeRoutine(id: string, items: readonly RoutineExercise[]): Routine {
  return {
    id,
    name: `Routine ${id}`,
    description: '',
    items,
    createdAt: '2027-01-01T00:00:00.000Z',
    updatedAt: '2027-01-01T00:00:00.000Z',
  };
}

function makeSession(
  id: string,
  completedAt: string,
  exerciseIds: readonly string[],
): WorkoutSession {
  return {
    id,
    sourceRoutineId: null,
    status: 'completed',
    startedAt: completedAt,
    completedAt,
    exercises: exerciseIds.map((exerciseId, orderIndex) => ({
      id: `${id}-ex-${orderIndex}`,
      exerciseId,
      orderIndex,
      sets: [
        {
          id: `${id}-s-${orderIndex}-0`,
          sessionExerciseId: `${id}-ex-${orderIndex}`,
          setIndex: 0,
          weightKg: 60,
          reps: 10,
          completed: true,
          completedAt,
          notes: '',
        },
      ],
      notes: '',
    })),
    totalVolumeKg: 600,
    dynamicismScore: 80,
    shuffleMetadata: null,
    notes: '',
  };
}

function countSwapped(changes: readonly { readonly changeType: string }[]): number {
  return changes.filter((change) => change.changeType === 'swapped').length;
}

const STANDARD_ROUTINE = makeRoutine('rtn-std', [
  makeSlot('slot-0', 'squat_a', 0, 4),
  makeSlot('slot-1', 'hpush_a', 1, 4),
  makeSlot('slot-2', 'hpull_a', 2, 3),
  makeSlot('slot-3', 'hinge_a', 3, 3),
  makeSlot('slot-4', 'vpush_a', 4, 3),
  makeSlot('slot-5', 'vpull_a', 5, 3),
  makeSlot('slot-6', 'curl_a', 6, 3),
  makeSlot('slot-7', 'tri_a', 7, 3),
]);

describe('shuffle domain engine (ADR-004)', () => {
  it('is byte-identical for the same seed and produces a distinct diff with avoidProposalFingerprints', () => {
    const baseRequest: ShuffleRequest = {
      routineSnapshot: STANDARD_ROUTINE,
      historyWindow: [],
      intensity: 'balanced',
      lockedSlotIds: [],
      seed: 'seed:det:1',
      avoidProposalFingerprints: [],
    };

    const first = proposeShuffle(baseRequest, CATALOG);
    const repeat = proposeShuffle(baseRequest, CATALOG);
    expect(repeat).toEqual(first);
    expect(first.safetyReport.passed).toBe(true);

    const next = proposeShuffle(
      {
        ...baseRequest,
        seed: 'seed:det:2',
        avoidProposalFingerprints: [first.proposalFingerprint],
      },
      CATALOG,
    );
    expect(next.safetyReport.passed).toBe(true);
    expect(next.proposalFingerprint).not.toBe(first.proposalFingerprint);
    expect(next.proposedItems.map((i) => i.exerciseId)).not.toEqual(
      first.proposedItems.map((i) => i.exerciseId),
    );
  });

  it('preserves locked slots verbatim and keeps newly added preview locks fixed across Shuffle Again', () => {
    const initialLocked = ['slot-0'];
    const p1 = proposeShuffle(
      {
        routineSnapshot: STANDARD_ROUTINE,
        historyWindow: [],
        intensity: 'adventurous',
        lockedSlotIds: initialLocked,
        seed: 'seed:lock:1',
        avoidProposalFingerprints: [],
      },
      CATALOG,
    );

    const origSlot0 = STANDARD_ROUTINE.items[0];
    const proposedSlot0 = p1.proposedItems.find((item) => item.slotId === 'slot-0');
    expect(proposedSlot0?.exerciseId).toBe(origSlot0?.exerciseId);
    expect(proposedSlot0?.targetSets).toBe(origSlot0?.targetSets);
    expect(proposedSlot0?.repRangeMin).toBe(origSlot0?.repRangeMin);
    expect(proposedSlot0?.repRangeMax).toBe(origSlot0?.repRangeMax);
    expect(proposedSlot0?.restSeconds).toBe(origSlot0?.restSeconds);
    expect(p1.changes.find((change) => change.slotId === 'slot-0')?.changeType).toBe('locked');

    // Simulate locking an additional slot in preview before tapping Shuffle Again.
    const secondLockId = 'slot-2';
    const origSlot2 = STANDARD_ROUTINE.items[2];
    const p2 = proposeShuffle(
      {
        routineSnapshot: STANDARD_ROUTINE,
        historyWindow: [],
        intensity: 'adventurous',
        lockedSlotIds: [...initialLocked, secondLockId],
        seed: 'seed:lock:2',
        avoidProposalFingerprints: [p1.proposalFingerprint],
      },
      CATALOG,
    );

    expect(p2.safetyReport.passed).toBe(true);
    expect(p2.proposedItems.find((item) => item.slotId === 'slot-0')).toEqual(proposedSlot0);
    const proposedSlot2 = p2.proposedItems.find((item) => item.slotId === secondLockId);
    expect(proposedSlot2?.exerciseId).toBe(origSlot2?.exerciseId);
    expect(proposedSlot2?.targetSets).toBe(origSlot2?.targetSets);
    expect(p2.changes.find((change) => change.slotId === secondLockId)?.changeType).toBe('locked');
  });

  it('scales swapped slot counts monotonically across conservative < balanced <= adventurous', () => {
    const run = (intensity: ShuffleIntensity) =>
      proposeShuffle(
        {
          routineSnapshot: STANDARD_ROUTINE,
          historyWindow: [],
          intensity,
          lockedSlotIds: [],
          seed: 'seed:budget:1',
          avoidProposalFingerprints: [],
        },
        CATALOG,
      );

    const cons = run('conservative');
    const bal = run('balanced');
    const adv = run('adventurous');

    expect(countSwapped(cons.changes)).toBeGreaterThanOrEqual(1);
    expect(countSwapped(cons.changes)).toBeLessThan(countSwapped(bal.changes));
    expect(countSwapped(bal.changes)).toBeLessThanOrEqual(countSwapped(adv.changes));
    expect(countSwapped(cons.changes)).toBeLessThanOrEqual(
      Math.max(1, Math.floor(STANDARD_ROUTINE.items.length * 0.35)),
    );
  });

  it('ranks exercises performed in the last 2 sessions strictly below unused equivalents', () => {
    const routine = makeRoutine('rtn-recency', [makeSlot('slot-0', 'squat_a', 0, 4)]);
    const history = [
      makeSession('s-newest', '2026-12-30T10:00:00.000Z', ['squat_b']),
      makeSession('s-prev', '2026-12-27T10:00:00.000Z', ['squat_c']),
      makeSession('s-older', '2026-12-10T10:00:00.000Z', ['squat_d']),
    ];

    const recency = buildRecencySummary(history, '2027-01-01T10:00:00.000Z');
    const allowlists = buildSlotAllowlists(routine, CATALOG_BY_ID, 'balanced', [], recency);
    const candidates = allowlists['slot-0'] ?? [];

    const rankOf = (id: string) => candidates.findIndex((candidate) => candidate.exerciseId === id);
    expect(rankOf('squat_d')).toBeGreaterThanOrEqual(0);
    expect(rankOf('squat_d')).toBeLessThan(rankOf('squat_b'));
    expect(rankOf('squat_d')).toBeLessThan(rankOf('squat_c'));

    const proposal = proposeShuffle(
      {
        routineSnapshot: routine,
        historyWindow: history,
        intensity: 'balanced',
        lockedSlotIds: [],
        seed: 'seed:recency:1',
        avoidProposalFingerprints: [],
      },
      CATALOG,
    );
    expect(proposal.proposedItems[0]?.exerciseId).toBe('squat_d');
  });

  it('silently retains original slot with zero duplicates or warnings when no valid substitute exists (FR-SHF-010)', () => {
    const routine = makeRoutine('rtn-solo', [
      makeSlot('slot-carry', 'carry_solo', 0, 3),
      makeSlot('slot-sq', 'squat_a', 1, 4),
    ]);

    const proposal = proposeShuffle(
      {
        routineSnapshot: routine,
        historyWindow: [],
        intensity: 'adventurous',
        lockedSlotIds: [],
        seed: 'seed:retention:1',
        avoidProposalFingerprints: [],
      },
      CATALOG,
    );

    expect(proposal.safetyReport.passed).toBe(true);
    expect(proposal.safetyReport.violations).toEqual([]);
    expect(proposal.proposedItems.find((item) => item.slotId === 'slot-carry')?.exerciseId).toBe(
      'carry_solo',
    );
    expect(proposal.changes.find((change) => change.slotId === 'slot-carry')?.changeType).toBe(
      'kept',
    );
    const uniqueIds = new Set(proposal.proposedItems.map((item) => item.exerciseId));
    expect(uniqueIds.size).toBe(proposal.proposedItems.length);
  });

  it('detects hard violations and emits soft warnings in validateShuffleProposal', () => {
    const routine = makeRoutine('rtn-val', [
      makeSlot('slot-0', 'squat_a', 0, 4, true),
      makeSlot('slot-1', 'hpush_a', 1, 4),
      makeSlot('slot-2', 'curl_a', 2, 3),
    ]);
    const request: ShuffleRequest = {
      routineSnapshot: routine,
      historyWindow: [],
      intensity: 'balanced',
      lockedSlotIds: ['slot-0'],
      seed: 'seed:val:1',
      avoidProposalFingerprints: [],
    };

    const missingCatalog = validateShuffleProposal(
      request,
      [routine.items[0], { ...routine.items[1], exerciseId: 'does_not_exist' }, routine.items[2]],
      CATALOG_BY_ID,
    );
    expect(missingCatalog.passed).toBe(false);
    expect(missingCatalog.violations.length).toBeGreaterThan(0);

    const duplicateUnlocked = validateShuffleProposal(
      request,
      [routine.items[0], { ...routine.items[1], exerciseId: 'curl_a' }, routine.items[2]],
      CATALOG_BY_ID,
    );
    expect(duplicateUnlocked.passed).toBe(false);
    expect(duplicateUnlocked.violations.length).toBeGreaterThan(0);

    const mutatedLock = validateShuffleProposal(
      request,
      [{ ...routine.items[0], targetSets: 6 }, routine.items[1], routine.items[2]],
      CATALOG_BY_ID,
    );
    expect(mutatedLock.passed).toBe(false);
    expect(mutatedLock.violations.length).toBeGreaterThan(0);

    // Valid hard invariants, but isolation precedes compound and chest volume drops > 20%.
    const softWarnings = validateShuffleProposal(
      request,
      [
        routine.items[0],
        { ...routine.items[2], orderIndex: 1 },
        { ...routine.items[1], exerciseId: 'vpush_a', orderIndex: 2 },
      ],
      CATALOG_BY_ID,
    );
    expect(softWarnings.passed).toBe(true);
    expect(softWarnings.warnings.some((w) => w.toLowerCase().includes('chest'))).toBe(true);
    expect(softWarnings.warnings.some((w) => w.toLowerCase().includes('isolation'))).toBe(true);
  });

  it('satisfies hard safety invariants, lock immutability, uniqueness, and determinism across >= 1,000 random cases', () => {
    const allIds = CATALOG.map((exercise) => exercise.id);
    const routineArb = fc
      .array(fc.constantFrom(...allIds), { minLength: 1, maxLength: 12 })
      .map((ids) => [...new Set(ids)])
      .filter((ids) => ids.length >= 1)
      .chain((uniqueIds) =>
        fc.record({
          exerciseIds: fc.constant(uniqueIds),
          lockFlags: fc.array(fc.boolean(), {
            minLength: uniqueIds.length,
            maxLength: uniqueIds.length,
          }),
          sets: fc.array(fc.integer({ min: 1, max: 6 }), {
            minLength: uniqueIds.length,
            maxLength: uniqueIds.length,
          }),
          intensity: fc.constantFrom<ShuffleIntensity>('conservative', 'balanced', 'adventurous'),
          seed: fc.string({ minLength: 1, maxLength: 24 }),
        }),
      );

    fc.assert(
      fc.property(routineArb, ({ exerciseIds, lockFlags, sets, intensity, seed }) => {
        const items = exerciseIds.map((exerciseId, idx) =>
          makeSlot(`s-${idx}`, exerciseId, idx, sets[idx] ?? 3, lockFlags[idx] ?? false),
        );
        const lockedSlotIds = items.filter((item) => item.isLockedByDefault).map((i) => i.slotId);
        const routine = makeRoutine('prop-rtn', items);
        const request: ShuffleRequest = {
          routineSnapshot: routine,
          historyWindow: [],
          intensity,
          lockedSlotIds,
          seed,
          avoidProposalFingerprints: [],
        };

        const p1 = proposeShuffle(request, CATALOG);
        const p2 = proposeShuffle(request, CATALOG);

        expect(p1).toEqual(p2);
        expect(p1.safetyReport.passed).toBe(true);
        expect(p1.safetyReport.violations).toEqual([]);
        expect(p1.proposedItems.length).toBeGreaterThanOrEqual(items.length);

        const lockedSet = new Set(lockedSlotIds);
        const unlockedIds = new Set<string>();
        const origBySlotId = new Map(items.map((item) => [item.slotId, item]));
        const orderedProposed = [...p1.proposedItems].sort(
          (a, b) =>
            a.orderIndex - b.orderIndex || (a.slotId < b.slotId ? -1 : a.slotId > b.slotId ? 1 : 0),
        );
        const posBySlotId = new Map(orderedProposed.map((item, idx) => [item.slotId, idx]));
        const seenSlotIds = new Set<string>();

        for (const proposed of orderedProposed) {
          expect(seenSlotIds.has(proposed.slotId)).toBe(false);
          seenSlotIds.add(proposed.slotId);
          expect(CATALOG_BY_ID[proposed.exerciseId]).toBeDefined();

          const orig = origBySlotId.get(proposed.slotId);
          if (orig) {
            if (lockedSet.has(proposed.slotId)) {
              expect(proposed.exerciseId).toBe(orig.exerciseId);
              expect(proposed.targetSets).toBe(orig.targetSets);
              expect(proposed.repRangeMin).toBe(orig.repRangeMin);
              expect(proposed.repRangeMax).toBe(orig.repRangeMax);
              expect(proposed.restSeconds).toBe(orig.restSeconds);
            } else {
              expect(unlockedIds.has(proposed.exerciseId)).toBe(false);
              unlockedIds.add(proposed.exerciseId);
            }
          } else {
            expect(proposed.slotId.endsWith(SUPERSET_COMPANION_SUFFIX)).toBe(true);
            const baseSlotId = getBaseSlotId(proposed.slotId);
            expect(origBySlotId.has(baseSlotId)).toBe(true);
            expect(lockedSet.has(baseSlotId)).toBe(false);
            const basePos = posBySlotId.get(baseSlotId);
            const compPos = posBySlotId.get(proposed.slotId);
            expect(basePos).toBeDefined();
            expect(compPos).toBeDefined();
            expect(Math.abs((basePos ?? -99) - (compPos ?? 99))).toBe(1);
            const baseItem = orderedProposed[basePos as number];
            expect(proposed.supersetGroupId).toBeTruthy();
            expect(baseItem?.supersetGroupId).toBe(proposed.supersetGroupId);
            expect(unlockedIds.has(proposed.exerciseId)).toBe(false);
            unlockedIds.add(proposed.exerciseId);
          }
        }

        for (const orig of items) {
          expect(seenSlotIds.has(orig.slotId)).toBe(true);
        }
      }),
      { numRuns: 1000 },
    );
  });

  it('prioritizes swapping stagnant exercises via dynamicismSignals swapPriorityWeight under conservative intensity', () => {
    const routine = makeRoutine('rtn-signals', [
      makeSlot('slot-0', 'squat_a', 0, 4),
      makeSlot('slot-1', 'hpush_a', 1, 4),
    ]);

    const makeSignal = (exerciseId: string, weight: number): DynamicismRecord => ({
      id: `sig-${exerciseId}`,
      scope: 'exercise',
      targetId: exerciseId,
      score: weight > 1 ? 35 : 85,
      scoreBps: weight > 1 ? 3500 : 8500,
      computedAt: '2027-01-01T00:00:00.000Z',
      breakdown: {
        effortScore: 70,
        effortRatio: 1,
        effortEquivalentVolumeKg: 1000,
        baselineEquivalentVolumeKg: 1000,
        isColdStartBaseline: false,
        coldStartTier: 3,
        swapPriorityWeight: weight,
      },
    });

    const swapSlot1 = proposeShuffle(
      {
        routineSnapshot: routine,
        historyWindow: [],
        dynamicismSignals: [makeSignal('squat_a', 0.7), makeSignal('hpush_a', 1.4)],
        intensity: 'conservative',
        lockedSlotIds: [],
        seed: 'seed:sig:1',
        avoidProposalFingerprints: [],
      },
      CATALOG,
    );
    expect(swapSlot1.safetyReport.passed).toBe(true);
    expect(swapSlot1.changes.find((c) => c.slotId === 'slot-1')?.changeType).toBe('swapped');
    expect(swapSlot1.changes.find((c) => c.slotId === 'slot-0')?.changeType).toBe('kept');

    const swapSlot0 = proposeShuffle(
      {
        routineSnapshot: routine,
        historyWindow: [],
        dynamicismSignals: [makeSignal('squat_a', 1.4), makeSignal('hpush_a', 0.7)],
        intensity: 'conservative',
        lockedSlotIds: [],
        seed: 'seed:sig:1',
        avoidProposalFingerprints: [],
      },
      CATALOG,
    );
    expect(swapSlot0.safetyReport.passed).toBe(true);
    expect(swapSlot0.changes.find((c) => c.slotId === 'slot-0')?.changeType).toBe('swapped');
    expect(swapSlot0.changes.find((c) => c.slotId === 'slot-1')?.changeType).toBe('kept');
  });

  it('breaks unlocked supersets cleanly without leaving orphan singleton supersetGroupIds', () => {
    const routine = makeRoutine('rtn-break-ss', [
      { ...makeSlot('slot-0', 'squat_a', 0, 4), supersetGroupId: 'ss-pair' },
      { ...makeSlot('slot-1', 'hpush_a', 1, 4), supersetGroupId: 'ss-pair' },
      makeSlot('slot-2', 'hinge_a', 2, 3),
    ]);

    const signalStagnant: DynamicismRecord = {
      id: 'sig-squat',
      scope: 'exercise',
      targetId: 'squat_a',
      score: 30,
      scoreBps: 3000,
      computedAt: '2027-01-01T00:00:00.000Z',
      breakdown: {
        effortScore: 60,
        effortRatio: 0.9,
        effortEquivalentVolumeKg: 900,
        baselineEquivalentVolumeKg: 1000,
        isColdStartBaseline: false,
        coldStartTier: 3,
        swapPriorityWeight: 1.8,
      },
    };

    const proposal = proposeShuffle(
      {
        routineSnapshot: routine,
        historyWindow: [],
        dynamicismSignals: [signalStagnant],
        intensity: 'conservative',
        lockedSlotIds: [],
        seed: 'seed:break-ss:1',
        avoidProposalFingerprints: [],
      },
      CATALOG,
    );

    expect(proposal.safetyReport.passed).toBe(true);
    expect(proposal.changes.find((c) => c.slotId === 'slot-0')?.changeType).toBe('swapped');
    expect(proposal.changes.find((c) => c.slotId === 'slot-1')?.changeType).toBe('kept');
    for (const item of proposal.proposedItems) {
      expect(item.supersetGroupId).toBeUndefined();
    }
  });

  it('produces valid adventurous superset_swap with ::ss companion, effort parity <= 15%, and RES-003 gamma_ss density bonus', () => {
    const request: ShuffleRequest = {
      routineSnapshot: STANDARD_ROUTINE,
      historyWindow: [],
      intensity: 'adventurous',
      lockedSlotIds: [],
      seed: 'seed:ss-adv:1',
      avoidProposalFingerprints: [],
    };
    const proposal = proposeShuffle(request, CATALOG);

    expect(proposal.safetyReport.passed).toBe(true);
    expect(Math.abs(proposal.estimatedEffortDeltaPct)).toBeLessThanOrEqual(15);

    const companion = proposal.proposedItems.find((item) =>
      item.slotId.endsWith(SUPERSET_COMPANION_SUFFIX),
    );
    expect(companion).toBeDefined();
    const baseSlotId = getBaseSlotId(companion!.slotId);
    const baseOrig = STANDARD_ROUTINE.items.find((item) => item.slotId === baseSlotId);
    const baseProp = proposal.proposedItems.find((item) => item.slotId === baseSlotId);
    expect(baseOrig).toBeDefined();
    expect(baseProp).toBeDefined();
    expect(companion!.supersetGroupId).toBeTruthy();
    expect(baseProp!.supersetGroupId).toBe(companion!.supersetGroupId);
    expect(Math.abs(companion!.orderIndex - baseProp!.orderIndex)).toBe(1);
    expect(baseProp!.targetSets + companion!.targetSets).toBe(baseOrig!.targetSets);

    const ssChanges = proposal.changes.filter((c) => c.changeType === 'superset_swap');
    expect(ssChanges).toHaveLength(2);
    expect(ssChanges.every((c) => c.originalExerciseId === baseOrig!.exerciseId)).toBe(true);

    // Verify exact RES-003 §2.9 density multiplier gamma_ss for agonist (cMu=0.10) vs non-agonist (cMu=0.05).
    const agonistPair: readonly RoutineExercise[] = [
      { ...makeSlot('a', 'squat_b', 0, 2), restSeconds: 15, supersetGroupId: 'ss-a' },
      { ...makeSlot('a::ss', 'squat_c', 1, 2), restSeconds: 90, supersetGroupId: 'ss-a' },
    ];
    const agonistBase = estimateRoutineEffortProxy(
      agonistPair.map(({ supersetGroupId: _omit, ...rest }) => rest),
      CATALOG_BY_ID,
    );
    const expectedAgonistGamma = 1.0 + 0.1 * ((90 - 15) / 90);
    expect(estimateRoutineEffortProxy(agonistPair, CATALOG_BY_ID)).toBeCloseTo(
      agonistBase * expectedAgonistGamma,
      10,
    );

    const nonAgonistPair: readonly RoutineExercise[] = [
      { ...makeSlot('b', 'squat_b', 0, 2), restSeconds: 15, supersetGroupId: 'ss-b' },
      { ...makeSlot('b::ss', 'hpush_b', 1, 2), restSeconds: 90, supersetGroupId: 'ss-b' },
    ];
    const nonAgonistBase = estimateRoutineEffortProxy(
      nonAgonistPair.map(({ supersetGroupId: _omit, ...rest }) => rest),
      CATALOG_BY_ID,
    );
    const expectedNonAgonistGamma = 1.0 + 0.05 * ((90 - 15) / 90);
    expect(estimateRoutineEffortProxy(nonAgonistPair, CATALOG_BY_ID)).toBeCloseTo(
      nonAgonistBase * expectedNonAgonistGamma,
      10,
    );
  });
});
