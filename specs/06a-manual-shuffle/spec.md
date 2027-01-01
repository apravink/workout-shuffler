# Specification: One-Tap Manual Shuffle Engine & Diff Preview (`06a-manual-shuffle`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec ID** | `06a-manual-shuffle` |
| **Phase** | `P0` Deterministic Manual Shuffle Engine, Shared `ConstraintValidator`, Local Service/Store & Whole-Workout Diff Preview *(with `P1` `ShuffleAdvisor` contract cleanly separated)* |
| **Status** | Ready for Implementation |
| **Authoring Date** | `2027-01-01` |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.4.0`) |
| **Architecture ADRs** | [`ADR-001`](../../docs/architecture/ADR-001-platform-navigation-storage-backend-seam.md) · [`ADR-003`](../../docs/architecture/ADR-003-dynamicism-engine-and-prng.md) (`OD-07`) · [`ADR-004`](../../docs/architecture/ADR-004-shuffle-engine-and-advisor-boundary.md) (`OD-04`) |
| **Research Input** | [`docs/research/model-architecture-eval.md`](../../docs/research/model-architecture-eval.md) (`RES-002`) · [`docs/research/dynamicism-metric-design.md`](../../docs/research/dynamicism-metric-design.md) (`RES-003`) |
| **Upstream Specs** | [`00-foundation-platform`](../00-foundation-platform/spec.md) · [`01-exercise-library`](../01-exercise-library/spec.md) · [`02-onboarding-preferences`](../02-onboarding-preferences/spec.md) · [`03-routine-management`](../03-routine-management/spec.md) · [`05-dashboard-dynamicism`](../05-dashboard-dynamicism/spec.md) |
| **Design Kit & Approved Mock** | [`docs/design/design-spec.md`](../../docs/design/design-spec.md) · [`docs/design/tokens.json`](../../docs/design/tokens.json) (`DES-001` Theme Kit `v1.2.0`, **B1 — Stealth + Surgical Emerald**) · [`04-shuffle-diff.png`](../../docs/design/mocks/04-shuffle-diff.png) |
| **Covered Requirements** | `FR-SHF-001`, `FR-SHF-002`, `FR-SHF-003`, `FR-SHF-004`, `FR-SHF-005`, `FR-SHF-006`, `FR-SHF-010`, `NFR-PERF-002`, `NFR-SAFE-001`, `NFR-SAFE-002`, `NFR-SAFE-003` *(first-time Shuffle Preview disclaimer)* *(supporting `FR-RTN-005`, `FR-SHF-009` contract skeleton, `NFR-REL-001`, `NFR-SEC-001`, `NFR-PLAT-001`–`004`, `NFR-A11Y-001`–`004`, `DES-001`, `EVAL-SAFE-001`, `EVAL-BAL-001`, `EVAL-NOV-001`, `EVAL-ORD-001`, `EVAL-LAT-001`)* |
| **Test Plan** | [`test-plan.md`](test-plan.md) |

### Repository Alignment Notes

This spec builds directly on existing immutable repository contracts with **zero new SQLite migrations**:

- **Existing domain primitives reused directly (zero duplication)**:
  - [`src/domain/types.ts`](../../src/domain/types.ts): `ShuffleIntensity`, `SubstitutionRelationship`, `EngineSource`, `AdvisorFallbackReason`, `SlotChangeType`, `AppliedScope`, `SlotChange`, `ShuffleMetadata`, `ShuffleSafetyReport`, `ShuffleRequest`, `ShuffleProposal`, `Exercise`, `Routine`, `RoutineExercise`, `WorkoutSession`, `DynamicismRecord`.
  - [`src/domain/prng.ts`](../../src/domain/prng.ts): `fnv1a32`, `normalizeSeed`, `mulberry32`, `nextInt`, `createSeededRng` (`OD-07`, `NFR-SAFE-002` — strictly 32-bit `Math.imul` and `>>> 0`).
  - [`src/domain/routine.ts`](../../src/domain/routine.ts): `computePlannedMuscleSets(items, exercisesById)` for `muscleVolumeBefore` / `muscleVolumeAfter` (`FR-RTN-005`) and `countConsecutiveUnshuffledSessions` (consumes `shuffleMetadata.changes`).
  - [`src/domain/dynamicism/equivalence.ts`](../../src/domain/dynamicism/equivalence.ts): `clamp`, `computeKappa`, `computeMuscleOverlap` (weighted Jaccard `μ(a, b) ∈ [0, 1]`, primary `1.0`, secondary `0.4`).
- **Existing service contract naming reconciliation (`src/data/services.ts` vs. `ADR-004`)**:
  - [`src/data/services.ts`](../../src/data/services.ts) already defines `ShuffleService` (`propose(request: ShuffleRequest): Promise<ShuffleProposal>`) and the advisor interfaces `ShuffleAdvisor`, `ShuffleAdvisorInput`, `AdvisorProposalCandidate`, `AdvisorSlotDecision`, and `ShuffleAdvisorOutput`.
  - [`src/domain/shuffle/advisor.ts`](../../src/domain/shuffle/advisor.ts) MUST define these canonical pure-TS contracts using the exact existing field shapes (with `src/data/services.ts` re-exporting them or keeping structural identity without breaking existing imports). `ADR-004` §2.6 used draft aliases (`AdvisorInput`, `SlotCandidateSet`, `SlotProbabilityDecision`, `AdvisorOutput`); this spec standardizes on `src/data/services.ts` names as canonical.
- **Catalog verification (`src/data/catalog.p0.json`)**:
  - Ships `97` pure-SVG exercises across all `10` movement patterns (`core: 9`, `vertical_push: 7`, `vertical_pull: 7`, `hinge: 15`, `horizontal_pull: 10`, `squat: 8`, `horizontal_push: 12`, `isolation: 19`, `lunge: 5`, `carry: 5`), `0` broken `substitutionEdges`, `minEdges = 2`, `maxEdges = 6` (`variation: 126`, `equivalent: 133`, `regression: 57`, `progression: 74`). Every `P0` exercise already has `2–3` bundled `512×512` SVG frames with `<g id="primary-muscle-highlight">` (`DES-004`).
- **Existing UI & navigation wiring already in place**:
  - `app/(tabs)/index.tsx`, `app/(tabs)/routines.tsx`, and `app/routines/[id].tsx` already route to `/shuffle/[routineId]` using [`src/ui/ShuffleButton.tsx`](../../src/ui/ShuffleButton.tsx) (dark/surface fill, `1.5 px` `accent.primary` outline, `text.primary` label).
  - [`app/_layout.tsx`](../../app/_layout.tsx) registers `Stack.Screen name="shuffle/[routineId]"` alongside `(tabs)` and `onboarding`.
- **Cross-spec handoff (`04-workout-logging`)**:
  - `04-workout-logging` owns active workout logging (`/workout/active`). On **`Accept`**, `useShuffleStore.acceptForActiveWorkout()` stages `acceptedOneTimeDraft` (`appliedScope: 'one_time'` and full `ShuffleMetadata`) strictly in memory without mutating `RoutineRepository`, and `app/shuffle/[routineId].tsx` routes to `/workout/active?routineId=<id>&fromShuffle=1`. Once `04-workout-logging` mounts `/workout/active`, it calls `consumeAcceptedDraft()` to start the shuffled `WorkoutSession`.
- **ESLint transcendental-math extension (`eslint.config.mjs`)**:
  - `src/domain/**/*.{ts,tsx}` already bans React/Expo/Node/outer-layer imports, `Math.random`, and `Date.now`. Extend the `no-restricted-properties` block to `src/domain/shuffle/**/*.ts` banning `Math.pow`, `Math.exp`, and `Math.log` (retaining `Math.random` and `Date.now` bans, since ESLint flat-config replaces arrays) so recency decay uses exact iterative multiplication and outputs remain bit-identical across Node V8, iOS Hermes, and Android Hermes (`NFR-SAFE-002`).

---

## 2. Scope, Non-Goals & Guardrails

### In Scope (`06a-manual-shuffle`)

1. **Pure-TS Deterministic Shuffle Engine (`src/domain/shuffle/`)** — zero React/Expo/Node/SQLite/HTTP imports (`NFR-PLAT-002`), zero `Math.random`/`Date.now`/`Math.pow`/`Math.exp`/`Math.log` (`NFR-SAFE-002`), `0 MB` binary delta, `0` network calls, `USD 0.0000 / 1K` shuffles:
   - `allowlist.ts`: movement-pattern bucketing (`O(C)`), edge filtering by intensity, locked/active exclusion, 6-week / 12-session rolling recency penalty, `P1` `freshnessBand` hook, top-`K = 10` candidate allowlist builder, and `FR-SHF-010` silent-retention detection.
   - `validator.ts`: single shared deterministic `ConstraintValidator` enforcing `100%` hard invariants (catalog validity, zero duplicates, locked-slot immutability) and emitting structured soft `warnings[]` (primary muscle volume `±20%` / `±1` set, comparable effort/Dynamicism `±20%`, `compound`-before-`isolation`).
   - `engine.ts`: canonical proposal fingerprinting (`fnv1a32`), intensity change budgets (`conservative` / `balanced` / `adventurous`), `avoidProposalFingerprints` penalty, **parent-pointer Beam Search (`B = 32`) + 2-opt refinement**, rep-range budget adjustment, and `proposeShuffle(request, catalog)` entry point.
   - `advisor.ts`: canonical transport-agnostic `ShuffleAdvisor` contract (aligned with `src/data/services.ts`) plus `P0` `DeterministicShuffleAdvisor` (`id: 'deterministic-v1'`, zero network/model calls).
   - `index.ts`: barrel exports re-exported from `src/domain/index.ts`.
2. **Local Service & DI Container (`src/data/`)**:
   - `src/data/LocalShuffleService.ts` implementing `ShuffleService` by delegating to `src/domain/shuffle/engine.ts`.
   - `AppDataContainer.shuffle` wired in `src/data/container.tsx` (both SQLite and in-memory modes) and re-exported in `src/data/index.ts`.
3. **Shuffle Preview & Draft Store (`src/store/useShuffleStore.ts`)**:
   - Holds `routineSnapshot`, `intensity`, `previewLockedSlotIds`, `avoidProposalFingerprints`, `proposal`, `seedCounter`, `isShuffling`, and `acceptedOneTimeDraft`. Re-exported from `src/store/index.ts`.
4. **Whole-Workout Shuffle Diff Screen (`app/shuffle/[routineId].tsx`)**:
   - Faithfully implements [`04-shuffle-diff.png`](../../docs/design/mocks/04-shuffle-diff.png) under `DES-001` Theme Kit `v1.2.0`, including `NFR-SAFE-003` first-time non-medical disclaimer and `Stack.Screen` registration in `app/_layout.tsx`.
5. **Eval Harness Expansion (`evals/`)**:
   - `evals/datasets/shuffle-golden.json` (`10+` realistic starter-template scenarios plus adversarial/edge-case `P0` fixtures; full `22`-scenario target in `BRD-001` §8.4).
   - Upgraded `evals/run-evals.ts` enforcing `EVAL-SAFE-001` (`100%`), `EVAL-BAL-001` (`>= 95%`), `EVAL-NOV-001` (`>= 90%` novel, mean Jaccard `>= 0.50`), `EVAL-ORD-001` (`>= 95%`), and `EVAL-LAT-001` (`p95 <= 150 ms` on `S = 15, H = 1,000, C = 500`).

### Explicit Non-Goals (Deferred)

- **`P1` Additional Apply Scopes (`FR-SHF-007` — `06b-shuffle-enhancements`)**: `Update Routine Template` (overwrite + Undo) and `Save as New Routine` are excluded; `P0` `Accept` is **one-time-only** (`appliedScope: 'one_time'`).
- **`P1` Model-Assisted `ShuffleAdvisor` (`FR-SHF-009`, `FR-DAT-003` — `07-model-intelligence-layer`)**: `TBD` post-`P0` evaluation (Paradigm 6 + TypeSafe `jev-1.16.0` LTSafe shortlisted in `ADR-004`, gated on `RES-002` §8.3 promotion gates; on-device SLMs and generative cloud LLMs are rejected).
- **`P1` Superset Swaps (`FR-RTN-003`) & Freshness Decay (`FR-DYN-003`)**: `advisor.ts` and `ShuffleRequest.dynamicismSignals` expose optional hook fields, unused in `P0`.
- **`P2` Mid-Workout Single-Exercise Quick Swap (`FR-SHF-008`)** and **Per-Slot Re-roll / Individual Slot Revert (`FR-SHF-011`)**.
- **Active Workout Logging (`04-workout-logging`)** owning `/workout/active`.

### Zero Removed Concepts (`BRD-001 v1.4.0` Guardrail)

| Prohibited Concept | Enforcement |
| --- | --- |
| `EquipmentProfile` / gym equipment filters inside shuffle | Excluded from `ShuffleRequest`, `allowlist.ts`, `engine.ts`, `useShuffleStore`, and UI (`Exercise.equipment` is search/filter metadata only, never a shuffle exclusion profile) |
| Injury / contraindication / exercise exclusion lists | Excluded from domain, store, advisor payloads, and UI (users simply delete/remove unwanted exercises from a routine) |
| User-selected shuffle modes (e.g., "Variety", "Strength", "Quick") | Prohibited; one unified **Shuffle** button governed solely by `Conservative` / `Balanced` / `Adventurous` intensity |
| Per-pair rationale prose / explanation blurbs | Prohibited in `ShuffleProposal`, `SlotChange`, and `app/shuffle/[routineId].tsx` |
| BYOK API keys, model pickers, AI on/off toggles | Prohibited in `advisor.ts`, `ShuffleRequest`, Settings, and Shuffle Preview (`NFR-SEC-001`, `NFR-SEC-002`) |
| Per-slot re-roll / individual slot revert buttons | Deferred to `P2` (`FR-SHF-011`); excluded from `04-shuffle-diff.png` implementation |
| Tempo / technique-cue fields, `setType` selectors, routine archive/restore, login walls | Excluded |
| Solid emerald button fills or full-row green/orange tint fills | Prohibited; `Shuffle Again` uses dark/surface fill + `1.5 px` `accent.primary` border; `Accept` uses `cta.primaryBg` / `cta.primaryText` |
| `status.destructive` red outside delete confirmations & struck-off replaced names | Prohibited; red is strictly for struck-off original exercise names on swapped rows here (never warnings, kept rows, or locks) |
| Rust / native JSI / WASM solvers | Rejected for `P0`/`P1` per `ADR-004` §2.3 |

---

## 3. Target File Layout

```text
workout-shuffler/
├── app/
│   ├── _layout.tsx                                 # Register Stack.Screen name="shuffle/[routineId]"
│   └── shuffle/
│       └── [routineId].tsx                         # Whole-workout diff preview (04-shuffle-diff.png)
├── src/
│   ├── domain/
│   │   ├── index.ts                                # Re-export ./shuffle
│   │   └── shuffle/
│   │       ├── allowlist.ts                        # O(C) bucketing, recency decay, top-K=10 allowlist
│   │       ├── validator.ts                        # Shared ConstraintValidator (hard 100% + soft warnings)
│   │       ├── engine.ts                           # Beam Search (B=32) parent-pointer + 2-opt + fingerprint
│   │       ├── advisor.ts                          # Transport-agnostic ShuffleAdvisor + deterministic-v1
│   │       ├── index.ts                            # Barrel exports
│   │       └── __tests__/
│   │           └── shuffle.test.ts                 # Lean unit + fast-check property tests
│   ├── data/
│   │   ├── LocalShuffleService.ts                  # ShuffleService delegating to src/domain/shuffle/
│   │   ├── container.tsx                           # Add shuffle: ShuffleService to AppDataContainer
│   │   ├── index.ts                                # Export LocalShuffleService
│   │   └── __tests__/
│   │       └── localShuffleService.test.ts         # Lean service + store integration test
│   └── store/
│       ├── useShuffleStore.ts                      # Preview state, mid-preview locks, one-time draft staging
│       └── index.ts                                # Export useShuffleStore & ShuffleStoreState
├── evals/
│   ├── datasets/
│   │   └── shuffle-golden.json                     # 10+ starter-template + edge-case P0 scenarios
│   └── run-evals.ts                                # Run EVAL-SAFE/BAL/NOV/ORD/LAT-001 against real engine
├── eslint.config.mjs                               # Extend Math.pow/exp/log ban to src/domain/shuffle/**/*.ts
└── specs/
    └── 06a-manual-shuffle/
        ├── spec.md                                 # This document
        └── test-plan.md                            # Lean 9-test + EVAL-* verification plan
```

---

## 4. Pure-TS Shuffle Engine (`src/domain/shuffle/`)

All modules under `src/domain/shuffle/` are strictly pure TypeScript (`NFR-PLAT-002`, `NFR-SAFE-002`): zero React/Expo/Node/HTTP/SQLite imports, zero `Math.random()`, zero `Date.now()`, zero `Math.pow`/`Math.exp`/`Math.log`, deterministic sorting tie-breakers on every collection (never relying on insertion-order ambiguity), and immutable outputs (never mutating input `Routine`, `Exercise[]`, or `WorkoutSession[]`).

### 4.1 Intensity Change Budgets (`FR-SHF-002`)

| Intensity | Target Unlocked Slot Swap Ratio | Allowed Edge Relationships | Fallback Primary-Muscle Expansion | Max Rep-Range Shift (`±` reps) | Ordering Policy |
| --- | --- | --- | --- | --- | --- |
| `conservative` | `<= 35%` (min `1` when unlocked `>= 1` and feasible) | `variation` preferred (`equivalent` fallback only if `variation` empty) | None (edge-only) | `±2` | Preserve original slot order |
| `balanced` *(default)* | `40%–70%` (midpoint target `~55%`) | `variation`, `equivalent` | None unless both empty (never crosses incompatible pattern) | `±4` | Minor same-tier shifts allowed; `compound` before `isolation` |
| `adventurous` | `70%–100%` (target `100%` when feasible) | `variation`, `equivalent`, `progression`, `regression` | Broader catalog exercises sharing `>= 1` primary muscle and matching `movementPattern` (or compatible compound/isolation tier) | `±6` | Ordering variance allowed while respecting `compound` before `isolation` |

**Small-routine integer rounding** (for `U = unlockedFeasibleCount`):
- `U === 0`: `minSwaps = 0`, `targetSwaps = 0`, `maxSwaps = 0`.
- `conservative`: `maxSwaps = Math.max(1, Math.floor(U * 0.35))`; `minSwaps = 1`; `targetSwaps = maxSwaps` (for `U = 1..5`, swaps exactly `1`; for `U = 6`, swaps `2`).
- `balanced`: `minSwaps = Math.max(1, Math.round(U * 0.40))`; `maxSwaps = Math.max(minSwaps, Math.min(U, Math.round(U * 0.70)))`; `targetSwaps = Math.max(minSwaps, Math.min(maxSwaps, Math.round(U * 0.55)))` (for `U = 1`, swaps `1`; `U = 2`, swaps `1`; `U = 3`, swaps `2`; `U = 4`, swaps `2–3`; `U = 6`, swaps `3–4`).
- `adventurous`: `minSwaps = Math.max(1, Math.round(U * 0.70))`; `maxSwaps = U`; `targetSwaps = U` (for `U = 1..2`, swaps all `U`; `U = 4`, swaps `3–4`).

### 4.2 Candidate Allowlist & Recency Anti-Repetition (`allowlist.ts`, `FR-SHF-005`, `FR-SHF-010`)

Canonical exported contracts:
```ts
export interface CandidateScore {
  readonly exerciseId: string;
  readonly score: number;
  readonly relationship: SubstitutionRelationship | 'pattern_match';
  readonly recentlyUsedRank: number;
  readonly muscleOverlap: number;
}

export interface RecencySummary {
  readonly lastSessionRankByExerciseId: Readonly<Record<string, number>>;
  readonly countsByExerciseId: Readonly<Record<string, number>>;
  readonly recentTwoSessionIds: readonly string[];
}

export function buildRecencySummary(
  historyWindow: readonly WorkoutSession[],
  referenceCompletedAt?: string,
): RecencySummary;

export function buildSlotAllowlists(
  routine: Routine,
  exercisesById: Readonly<Record<string, Exercise>>,
  intensity: ShuffleIntensity,
  lockedSlotIds: readonly string[],
  recency: RecencySummary,
  maxCandidates?: number,
): Readonly<Record<string, readonly CandidateScore[]>>;
```

1. **Movement-Pattern Bucketing (`O(C)`)**:
   - Build pattern buckets once sorted lexicographically by `exercise.id` for deterministic traversal across engines (`S = 15, C = 500` runs in sub-millisecond).
2. **Rolling 6-Week / 12-Session History Scan (`buildRecencySummary`)**:
   - Filter `historyWindow` strictly to `session.status === 'completed'`.
   - Sort deterministically newest-first by `completedAt ?? startedAt` descending, tie-breaking on `session.id` ascending.
   - Anchor timestamp: `referenceCompletedAt` if provided, else newest valid `completedAt ?? startedAt` in `historyWindow`, else no age cutoff when empty/undated (never calls `Date.now()`).
   - Take up to the **12 most recent completed sessions** within `42 days` (`6 weeks`), recording `lastSessionRankByExerciseId`, `countsByExerciseId`, and `recentTwoSessionIds`.
3. **Iterative Geometric Recency Decay (Zero `Math.exp`)**:
   - Exercises performed in the last 2 sessions (`recentTwoSessionIds`) receive a strong novelty penalty so equivalent unused candidates rank **strictly higher** on biomechanics ties (`FR-SHF-005` AC #2).
   - Older appearances within the window decay via iterative multiplication (zero `Math.exp`), keeping V8 and Hermes bit-identical.
4. **Hard Eligibility Filter & Top-`K = 10` Cap (`buildSlotAllowlists`)**:
   - Locked slots return `[]`.
   - Unlocked slots exclude `originalExerciseId`, every `exerciseId` held by a locked slot, and invalid catalog IDs.
   - Candidate filtering by intensity:
     - `conservative`: `variation` / `equivalent` high-overlap edges within the same movement pattern.
     - `balanced`: `variation` / `equivalent` edges plus same-pattern candidates.
     - `adventurous`: `variation` / `equivalent` / `regression` / `progression` edges plus same-pattern or `muscleOverlap >= 0.45` candidates.
   - `computeMuscleOverlap` (primary `1.0`, secondary `0.4`) and `computeKappa` are reused directly from `src/domain/dynamicism/equivalence.ts`.
   - `P1` hook: `request.dynamicismSignals` (`freshnessBand === 'low'`) prioritizes stagnant lifts without changing the unified **Shuffle** UX.
   - Sort deterministically by `score DESC, exerciseId ASC` and truncate to `maxCandidates = 10`.
5. **Silent Retention (`FR-SHF-010`)**:
   - Empty `allowlist[i]` silently retains the original `RoutineExercise` with `changeType: 'kept'` — zero exceptions, zero loops, zero duplicates, and zero UI warning banners.

### 4.3 Shared `ConstraintValidator` (`validator.ts`, `FR-SHF-004`, `NFR-SAFE-001`)

**Single source of truth** invoked identically by `P0` deterministic shuffling and any future `P1+` `ShuffleAdvisor` path.

Canonical exported signatures:
```ts
export function validateShuffleProposal(
  request: ShuffleRequest,
  proposedItems: readonly RoutineExercise[],
  exercisesById: Readonly<Record<string, Exercise>>,
): ShuffleSafetyReport;

export function computeProposalFingerprint(items: readonly RoutineExercise[]): string;

export function estimateRoutineEffortProxy(
  items: readonly RoutineExercise[],
  exercisesById: Readonly<Record<string, Exercise>>,
): number;
```

- `computeProposalFingerprint`: canonical sorted `slotId:exerciseId` join hashed with `fnv1a32` into hex string.
- `estimateRoutineEffortProxy`: pure-TS unit-free planned effort proxy across items using `targetSets`, midpoint reps, and `computeKappa` (zero fabricated lifting weights).

| Tier | Check | Exact Rule & Outcome |
| --- | --- | --- |
| **Hard (`100%`)** | **Catalog Validity** | Every `item.exerciseId` in `proposedItems` MUST exist in `exercisesById`. |
| **Hard (`100%`)** | **Zero Duplicates** | No `exerciseId` may appear more than once among non-locked slots, **unless** that exact excess multiplicity already existed exclusively among `lockedSlotIds` in `routineSnapshot`. |
| **Hard (`100%`)** | **Locked Slot Integrity** | Every `slotId` in `lockedSlotIds` present in `routineSnapshot.items` MUST appear unchanged across `exerciseId`, `targetSets`, `repRangeMin`, `repRangeMax`, and `restSeconds`, and the exact slot count & `slotId` set MUST match `routineSnapshot.items`. |
| **Soft (Warning)** | **Primary Muscle Set Volume** | Using `computePlannedMuscleSets`, each original primary muscle `m` stays within `±max(1, before * 0.20)` when feasible; otherwise pushes structured `warnings[]`. |
| **Soft (Warning)** | **Comparable Effort / Dynamicism** | Comparing `estimateRoutineEffortProxy(proposedItems)` against `estimateRoutineEffortProxy(originalItems)` stays within `±20%`; otherwise pushes structured `warnings[]`. *(For `P1` `FR-RTN-003` superset swaps, delegate to `evaluateSupersetEquivalence` in `src/domain/dynamicism/equivalence.ts`.)* |
| **Soft (Warning)** | **Ordering Heuristic** | Ignoring locked slots (fixed positions), `compound` exercises precede `isolation` exercises; otherwise pushes structured `warnings[]`. |

- `safetyReport.passed` is **`violations.length === 0`**.
- Soft warnings NEVER fail `passed` and NEVER display alarm banners in the `P0` UI (`FR-SHF-010`).
- If any candidate ever fails a hard invariant, the engine deterministically falls back to retaining original items (`changeType: 'kept'` / `'locked'`, `engineSource: 'deterministic_fallback'`) so hard violations **never** reach the UI.

### 4.4 Parent-Pointer Beam Search (`B = 32`) + 2-Opt (`engine.ts`, `NFR-PERF-002`)

```ts
export function proposeShuffle(
  request: ShuffleRequest,
  catalog: readonly Exercise[],
): ShuffleProposal;
```

**Algorithm (exact steps matching `ADR-004` §2.1–§2.2)**:

1. **Normalize & Seed PRNG**:
   - `requestSeed = String(request.seed)`.
   - `rng = createSeededRng(requestSeed)` (`fnv1a32` + `mulberry32`).
   - Build canonical `lockedSet` from `request.lockedSlotIds` intersected with `request.routineSnapshot.items`.
   - Note: `items` sorted by `orderIndex ASC, slotId ASC`.
2. **Build Allowlists (`allowlist.ts`)**:
   - Compute `allowlists` for each unlocked slot (top `K = 10` candidates, excluding locked IDs).
   - Compute feasible unlocked count `U` and intensity budget `[minSwaps, targetSwaps, maxSwaps]`.
   - Compute `muscleVolumeBefore` via `computePlannedMuscleSets`.
   - Parse `avoidSet = new Set(request.avoidProposalFingerprints)`.
3. **Parent-Pointer Beam Search (`B = 32`)**:
   - **Mandatory memory layout (`ADR-004` §2.2)**: represent each beam node as a lightweight immutable record:
     ```ts
     interface BeamNode {
       readonly slotIdx: number;
       readonly exerciseId: string;
       readonly swapped: boolean;
       readonly swapCount: number;
       readonly score: number;
       readonly parent: BeamNode | null;
     }
     ```
   - **No per-expansion `Uint8Array` or `Set` cloning!** Check duplicate `exerciseId` by walking `parent` pointers (at most `S <= 15` steps — zero heap allocation, keeping `S = 15, C = 500, H = 1,000` at **`~1.5 ms` p50 / `~4.3 ms` p95** on Node V8 and **`~13–21 ms` est. p95** on mobile Hermes, `7×–35×` faster than `NFR-PERF-002`'s `150 ms` ceiling).
   - At slot `i`:
     - If locked: emit 1 child node keeping `originalExerciseId`, `swapped: false`.
     - If unlocked: consider keeping `originalExerciseId` (`swapped: false`, **always allowed** when `swapCount <= maxSwaps` and slot not forced, or via `FR-SHF-010` if allowlist empty) plus up to `K = 10` allowlist candidates (`swapped: true`, skipped if `swapCount >= maxSwaps` or `exerciseId` already exists on the `parent` chain or in `lockedSet`).
     - Score increment includes candidate `score` (if swapped) or retention baseline (if kept) + soft swap-count shaping toward `targetSwaps` + `P1` `swapPriorityBoost` + small primary-muscle balance delta shaping so beam prefers volume-preserving combinations.
     - Prune beam to top **`B = 32`** nodes by `score DESC`, breaking ties deterministically on `exerciseId ASC`.
   - Exact worst-case expansions at `S = 15, K = 10, B = 32`: `10 + 100 + 13 × 320 = 4,270` expansions (plus keep option).
   - Reconstruct top beam candidate array (`<= B` complete paths) via `parent` pointers.
4. **Fingerprint Avoidance Selection**:
   - Define `computeProposalFingerprint(items)` = 8-hex-char zero-padded `fnv1a32` over canonical `"slotId=exerciseId|..."` ordered by `orderIndex ASC` (prefix `"fp_"`).
   - Prefer the highest-scoring beam path whose fingerprint is **not** in `avoidSet`. If all beam paths collide (e.g., after many `Shuffle Again` taps on a tiny catalog), select the path maximizing Hamming distance (number of unlocked slots differing) from the most recent avoided proposal; if still identical, allow deterministic fallback without looping.
5. **2-Opt Local-Search Refinement (2 Passes)**:
   - **Pass 1 (Single-Slot Balance Refinement)**: For each unlocked slot `i` (deterministic order), test substituting an unused candidate from `allowlist[i]` that strictly reduces primary-muscle set drift (or improves score without increasing drift and without violating `[minSwaps, maxSwaps]` or `avoidSet`).
   - **Pass 2 (Compound-Before-Isolation Ordering Refinement)**: Only among **unlocked** slots (and preserving locked slots at their exact `orderIndex`; disabled when `intensity === 'conservative'` unless strictly improving compound-before-isolation ordering without moving locked slots), perform pairwise swaps when an `isolation` slot precedes a `compound` slot (`mechanics`), then re-index `orderIndex` strictly preserving every locked slot's fixed `orderIndex`.
   - *(Note on rep-range shifts: when a slot is swapped and the new exercise's typical mechanics or `intensity` shifts reps, keep original `targetSets` and `restSeconds` intact for muscle-volume preservation, and bound any rep-range adjustment strictly within `±2` / `±4` / `±6` clamped to `[1, 100]` and `repRangeMin <= repRangeMax`. For `P0` non-rep holds/carries, keep `repRangeMin`/`repRangeMax` unchanged unless swapped to same `loggingUnit`.)*
   - Note on `loggingUnit` safety: avoid swapping a `'reps'` exercise to a `'seconds'` or `'meters'` exercise (or vice versa) inside `allowlist.ts` so `targetSets × repRangeMin–repRangeMax` stays semantically meaningful!
6. **Build `SlotChange[]`, Validate & Fallback**:
   - Assign `changeType`: `'locked'` if in `lockedSet`; else `'swapped'` if `proposedExerciseId !== originalExerciseId`; else `'reordered'` if `proposedOrderIndex !== originalOrderIndex`; else `'kept'`.
   - Compute `muscleVolumeAfter` via `computePlannedMuscleSets` and `estimatedEffortDeltaPct` (rounded to 2 decimal places).
   - Call `validateShuffleProposal(proposedItems, { routineSnapshot, lockedSlotIds, catalogById })`.
   - If `!safetyReport.passed`, replace `proposedItems` with cloned `routineSnapshot.items` (`kept`/`locked`), re-validate, and record `engineSource: 'deterministic'` (in `P0` deterministic mode, violations should be impossible; defensive fallback guarantees `100%` safety invariant).
   - Return immutable `ShuffleProposal` with deterministic `proposalId` (when omitted, derive UUID-v4-formatted string from `fnv1a32` hashes of `requestSeed + ':' + proposalFingerprint` so calling `proposeShuffle` twice with identical inputs returns **deeply equal** objects — `FR-SHF-005` AC #1!).

### 4.5 Transport-Agnostic Advisor Contract (`advisor.ts`, `FR-SHF-009`)

Defined in `src/domain/shuffle/advisor.ts` with zero RN/Expo/HTTP/vendor imports, matching existing [`src/data/services.ts`](../../src/data/services.ts):

- Types: `AdvisorProposalCandidate`, `ShuffleAdvisorInput`, `AdvisorSlotDecision`, `ShuffleAdvisorOutput`, `ShuffleAdvisor`.
- `DeterministicShuffleAdvisor` (`id = 'deterministic-v1'`): returns empty `decisions: []`, `advisorModelId: 'deterministic-v1'`, `latencyMs: 0`.
- `P0` runtime wires **zero** outbound HTTP calls, **zero** model inference, **zero** API keys, **zero** user toggles (`engineSource = 'deterministic'`).
- Any future `P1+` advisor (`07-model-intelligence-layer`) receives strictly `allowedCandidateIds` from `allowlist.ts`, sanitized structural context (zero PII, zero raw weights), hard `AbortController <= 1,000 ms`, strict `Set.has()` output allowlist checking, bipartite collision resolution, and the **exact same `validateShuffleProposal`**.

---

## 5. Local Service & DI Container (`src/data/`)

### 5.1 `LocalShuffleService` (`src/data/LocalShuffleService.ts`)

Implements `ShuffleService` (`propose(request: ShuffleRequest): Promise<ShuffleProposal>`) from [`src/data/services.ts`](../../src/data/services.ts):

- Constructor: `new LocalShuffleService(exerciseRepo: ExerciseRepository, options?: { nowMs?: () => number })`.
- On `propose(request)`:
  1. Loads `catalog = await exerciseRepo.listAll()` (caches in-memory if catalog revision unchanged or reads directly — `97` rows in `< 1 ms`).
  2. Calls pure `proposeShuffle(request, catalog)`.
  3. Returns the validated `ShuffleProposal`.
- Zero SQLite imports, zero network imports, zero mutations to `RoutineRepository` or `SessionRepository`.

### 5.2 `AppDataContainer` (`src/data/container.tsx`) & Exports (`src/data/index.ts`)

- Extend `AppDataContainer` with `readonly shuffle: ShuffleService;`.
- Wire `shuffle: new LocalShuffleService(exercises)` in both `createMemoryContainer` and SQLite initialization.
- Re-export `LocalShuffleService` from `src/data/index.ts`.

---

## 6. Zustand Store & One-Time Draft Staging (`src/store/useShuffleStore.ts`)

Strictly repository/service-mediated (zero SQLite imports, zero `react-native` runtime imports, zero raw color literals). Re-exported from `src/store/index.ts`.

### State & Actions (`ShuffleStoreState`)

- `routineSnapshot: Routine | null` — cloned saved routine snapshot (never mutates `RoutineRepository`).
- `intensity: ShuffleIntensity` — defaults to `'balanced'`.
- `previewLockedSlotIds: readonly string[]` — initialized from `routine.items.filter(i => i.isLockedByDefault).map(i => i.slotId)`.
- `avoidProposalFingerprints: readonly string[]` — accumulates prior `proposal.proposalFingerprint` values across `Shuffle Again` taps (deduped).
- `proposal: ShuffleProposal | null` — active validated proposal displayed in preview.
- `seedCounter: number` — incremented on each `shuffleAgain` call.
- `isShuffling: boolean` — loading flag guarded by an async request-ID counter so stale `service.propose` responses/errors cannot overwrite newer sessions, accepts, or cancellations.
- `acceptedOneTimeDraft: { readonly sourceRoutineId: string; readonly items: readonly RoutineExercise[]; readonly shuffleMetadata: ShuffleMetadata } | null` — staged strictly with `appliedScope: 'one_time'` and consumed once by `04-workout-logging`.
- `startShuffleSession(routine, intensity, historyWindow, service, baseSeed?)`: clones `routine`, initializes `previewLockedSlotIds` from `isLockedByDefault`, clears `avoidProposalFingerprints` / `seedCounter` / `proposal`, derives deterministic seed when `baseSeed` is passed (else session-unique), and runs `service.propose`.
- `shuffleAgain(historyWindow, service)`: returns `null` when no snapshot exists; appends current `proposal.proposalFingerprint` to `avoidProposalFingerprints`, increments `seedCounter`, preserves `previewLockedSlotIds`, and re-runs `service.propose` (restores prior counter/avoided list on error if still latest request).
- `setIntensity(intensity, historyWindow, service)`: updates `intensity` and re-runs `service.propose` preserving `previewLockedSlotIds` and `avoidProposalFingerprints` (reverts `intensity` on error if still latest request). Screen persists `defaultShuffleIntensity` via `usePreferencesStore` (`FR-SHF-002` AC #2).
- `togglePreviewLock(slotId)`: toggles `slotId` inside `previewLockedSlotIds` synchronously without mutating saved `Routine`.
- `acceptForActiveWorkout()`: stages `acceptedOneTimeDraft` with cloned `items` / `changes` and `appliedScope: 'one_time'`, clears preview state, and invalidates in-flight requests without mutating saved `Routine`.
- `consumeAcceptedDraft()`: returns and clears `acceptedOneTimeDraft`.
- `cancel()`: clears preview state and invalidates in-flight requests with zero mutations (preserving any previously staged `acceptedOneTimeDraft`).

---

## 7. Shuffle Diff Preview Screen (`app/shuffle/[routineId].tsx`)

Layout, hierarchy, spacing, and token bindings strictly match [`docs/design/mocks/04-shuffle-diff.png`](../../docs/design/mocks/04-shuffle-diff.png) and [`DES-001`](../../docs/design/design-spec.md) (`v1.2.0` **B1 — Stealth + Surgical Emerald**). Zero raw hex/rgb/rgba/hsl literals; `maxFontSizeMultiplier={1.5}` (`NFR-A11Y-004`); `>= 44×44 pt` (iOS) / `>= 48×48 dp` (Android) hit targets (`NFR-A11Y-001`); WCAG 2.1 AA Dark (default) & Light (`NFR-A11Y-002`); `accessibilityLabel`, `accessibilityRole`, and `testID` on every interactive control (`NFR-A11Y-003`).

### 7.1 Vertical Visual Structure (Top to Bottom)

1. **Header**:
   - Title: `Shuffle Preview` (`typography.scale.screenTitle`, `colors.text.primary`).
   - Subtitle: `<Routine Name> · Today Only` (`colors.text.muted` / `colors.text.secondary`).
   - *(No mode picker, no `Update Routine` / `Save as New` tabs.)*
2. **Segmented Intensity Control** (`FR-SHF-002`):
   - Rounded pill track (`bg.surface`, `1 px border.hairline`, `radius.pill` / `radius.input`) with three equal segments: `Conservative` | `Balanced` | `Adventurous`.
   - Active segment: matte monochrome pill (`border.strong` / `bg.surfaceElevated`, `text.primary`, bold) — **strictly zero emerald fill**.
   - Inactive segments: transparent background, `text.muted` label. Minimum touch height `>= 48 dp`.
   - Tapping a segment persists `defaultShuffleIntensity` via `usePreferencesStore` and re-proposes immediately keeping current preview locks fixed.
3. **`VOLUME DELTA` Summary Card** (`FR-RTN-005`):
   - Uppercase `microLabel` header: `VOLUME DELTA`.
   - Rounded `SurfaceCard` (`bg.surface`, `1 px border.hairline`, `radius.card`) dividing primary muscles evenly with vertical `1 px border.hairline` rules (wraps cleanly into horizontal rows if `> 3` primary muscles so `150%` Dynamic Type never clips).
   - Each column renders `before → after` in `tabular-nums` (`text.primary`) above uppercase primary muscle label (`microLabel`, `text.muted`). When `after - before !== 0`, appends compact signed delta `(−1)` / `(+2)` in `tabular-nums` (`text.secondary`), keeping chrome strictly monochrome.
4. **Scrollable Diff Card Stack** (`FlatList` / `ScrollView` with bottom padding clearing the sticky action bar):
   - Each slot renders a `SurfaceCard` (`bg.surface`, `1 px border.hairline`, `radius.card`, `overflow: 'hidden'`).
   - **Leading media thumbnail**: `48×48 pt` `ExerciseMediaFrame` (`bg.surfaceElevated`, `radius.sm`) displaying the **displayed** (proposed/locked/kept) exercise's bundled SVG frames with theme-bound `<g id="primary-muscle-highlight">` (`exerciseMuscleHighlight` → `accent.primary`).
   - **Swapped Row** (`changeType === 'swapped'` and not locked):
     - **`3 px` vertical left accent stripe** flush to the card's left edge in `colors.accent.primary` (`shuffleSwappedMarker`).
     - Stacked titles: **original exercise name struck through in `colors.status.destructive`** (`#EF4444` Dark / `#C81E1E` Light, `textDecorationLine: 'line-through'`) directly above crisp `colors.text.primary` **proposed exercise name**.
     - Metadata row: `targetSets × repRangeMin–repRangeMax` (`tabular-nums`, `text.muted`) beside a compact pill (`colors.accent.subtleBg`, `radius.pill` — **never** full-row green fill) containing a small `colors.accent.primary` dot and `Swapped` text.
     - **Zero per-pair rationale prose** and **zero per-slot re-roll/revert buttons**.
   - **Locked Row** (`isLocked === true`):
     - Monochrome card (zero left stripe; displays filled emerald lock and `Locked` status).
     - Metadata: `targetSets × repRangeMin–repRangeMax · Locked` (`tabular-nums`, `text.muted`).
     - Trailing lock button: **filled `colors.accent.primary` closed padlock icon** (`lockedExerciseIcon`, `hitSlop` ensuring `>= 48×48 dp` hit area).
   - **Kept / Reordered Row** (`changeType === 'kept' | 'reordered'` and unlocked):
     - Monochrome card (zero left stripe).
     - Crisp `colors.text.primary` exercise name; metadata `targetSets × repRangeMin–repRangeMax · Kept` (`tabular-nums`, `text.muted`).
     - Trailing lock button: **monochrome open padlock outline** (`colors.icon.muted` / `colors.icon.default`, `>= 48×48 dp` hit area).
   - **Zero silent-retention warning banners (`FR-SHF-010`)**: silently retained slots look identical to `Kept` rows.
   - **First-Time Non-Medical Disclaimer (`NFR-SAFE-003`)**: understated monochrome `SurfaceCard` **below** the exercise diff list when `completedSessions.every(s => s.shuffleMetadata === null)` (zero new SQLite migration required; dismissed inline via local state): concise copy noting that exercise recommendations are informational and users should consult a qualified professional for pain or medical conditions.
5. **Sticky Bottom Action Bar** (`bg.surfaceElevated`, `1 px border.strong` top border, bottom safe-area inset, horizontal `gap: spacing.md`):
   - **`Cancel`** (`SecondaryButton`, monochrome `border.strong` outline, `text.primary`) → calls `cancel()` and navigates back with zero mutations.
   - **`Shuffle Again`** (`ShuffleButton label="Shuffle Again"`, dark/surface fill, `1.5 px` `colors.accent.primary` outline — **never** solid green fill) → calls `shuffleAgain(historyWindow, data.shuffle)`.
   - **`Accept`** (`PrimaryButton label="Accept"`, stark `cta.primaryBg` / `cta.primaryText` — white/black Dark, obsidian/white Light) → calls `acceptForActiveWorkout()` staging `acceptedOneTimeDraft` (`appliedScope: 'one_time'`) without touching `RoutineRepository`, then routes via `router.replace('/workout/active?routineId=' + encodeURIComponent(routine.id) + '&fromShuffle=1')` (consumed by `04-workout-logging`).

### 7.2 Empty / Error / Loading States

- **Missing or invalid `routineId`**: clean B1 card `"Routine not found"` with `Go Back` button.
- **0-slot blank routine**: clean B1 card `"Add at least 1 exercise before shuffling"` with `Edit Routine` action (`/routines/[routineId]`).
- **Hydrating / computing**: brief centered `ActivityIndicator` in `colors.text.muted` on `colors.bg.canvas`.
- **All slots locked**: `Shuffle Again` stays safely enabled or gracefully returns the identical locked proposal with zero errors, zero crashes, and zero warning spam (`FR-SHF-010`).

---

## 8. `EVAL-*` CI Gate Thresholds (`evals/datasets/shuffle-golden.json`)

Per [`docs/BRD.md`](../../docs/BRD.md) §8.4 and [`ADR-004`](../../docs/architecture/ADR-004-shuffle-engine-and-advisor-boundary.md) §5, `evals/run-evals.ts` executes the real `src/domain/shuffle/` engine against `evals/datasets/shuffle-golden.json` (`12` manual shuffle / anti-boredom scenarios + `10` adversarial/edge-case `P0` scenarios):

| Eval ID | Gate Threshold | What It Measures |
| --- | --- | --- |
| `EVAL-SAFE-001` | **`100%`** (zero tolerance) | Catalog validity, zero duplicates, and locked-slot immutability (including mid-preview locks) across all golden scenarios + PRNG golden vectors |
| `EVAL-BAL-001` | **`>= 95%`** | Feasible scenarios keeping every original primary muscle within `±20%` or `±1` working set |
| `EVAL-NOV-001` | **`>= 90%`** novel; mean Jaccard **`>= 0.50`** | At `Balanced`/`Adventurous`: `%` unlocked feasible slots absent from last 2 sessions; mean pairwise Jaccard distance across 3 consecutive *Shuffle Again* calls |
| `EVAL-ORD-001` | **`>= 95%`** | `%` shuffled routines ordering `compound` before `isolation` (excluding locked overrides) |
| `EVAL-LAT-001` | **`p95 <= 150 ms`** | `S = 15, H = 1,000, C = 500` synthetic worst-case benchmark (using `parent`-pointer beam search + 2-opt); real iOS/Android Hermes timings verified separately on device before release |
