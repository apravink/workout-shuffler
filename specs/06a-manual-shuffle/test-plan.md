# Test Plan: One-Tap Manual Shuffle Engine & Diff Preview (`06a-manual-shuffle`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec Reference** | [`spec.md`](spec.md) (`06a-manual-shuffle`) |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.4.0` §8.3 Test Pyramid & §8.4 `EVAL-*`) |
| **ADRs & Research** | [`ADR-003`](../../docs/architecture/ADR-003-dynamicism-engine-and-prng.md) · [`ADR-004`](../../docs/architecture/ADR-004-shuffle-engine-and-advisor-boundary.md) · [`RES-002`](../../docs/research/model-architecture-eval.md) |
| **Design Kit & Mock** | [`docs/design/tokens.json`](../../docs/design/tokens.json) (`DES-001` `v1.2.0`) · [`04-shuffle-diff.png`](../../docs/design/mocks/04-shuffle-diff.png) |
| **Covered Requirements** | `FR-SHF-001`, `FR-SHF-002`, `FR-SHF-003`, `FR-SHF-004`, `FR-SHF-005`, `FR-SHF-006`, `FR-SHF-010`, `NFR-PERF-002`, `NFR-SAFE-001`, `NFR-SAFE-002`, `NFR-SAFE-003`, `NFR-PLAT-002`, `NFR-PLAT-004`, `NFR-A11Y-001`–`004`, `EVAL-SAFE-001`, `EVAL-BAL-001`, `EVAL-NOV-001`, `EVAL-ORD-001`, `EVAL-LAT-001` |
| **Authoring Date** | `2027-01-01` |

**Guiding Principle (PO Lean-Test Rule)**: Keep automated unit/property/integration tests crisp at **`9` high-signal behavioral and invariant tests** — zero constant/static-literal tests, zero duplicated suites. Golden benchmark scenarios live in `evals/datasets/shuffle-golden.json` and run under `EVAL-*` in `pnpm run ci`.

---

## 2. Lean Test Matrix (`9` High-Signal Behavioral & Invariant Tests)

| # | Test File | Layer | Behavioral / Invariant Check | Covered IDs |
| :---: | --- | --- | --- | --- |
| 1 | `src/domain/shuffle/__tests__/shuffle.test.ts` | Layer 1 | **Deterministic seed reproducibility**: invoking `proposeShuffle` twice with identical `(routineSnapshot, historyWindow, intensity, lockedSlotIds, seed, avoidProposalFingerprints)` returns deeply equal `ShuffleProposal` objects (identical `proposalId`, `proposedItems`, `changes`, and `proposalFingerprint`), while differing seeds vary unlocked selections on feasible routines. | `FR-SHF-001`, `FR-SHF-005`, `NFR-SAFE-002` |
| 2 | `src/domain/shuffle/__tests__/shuffle.test.ts` | Layer 1 | **Intensity change budgets (`conservative` / `balanced` / `adventurous`)**: across a 6-slot routine with full `catalog.p0.json` candidates, verifies `conservative` swaps `<= 35%` (min `1`, `variation` preferred, rep shift `<= ±2`), `balanced` swaps `40%–70%` (rep shift `<= ±4`), and `adventurous` swaps `70%–100%` (rep shift `<= ±6`). | `FR-SHF-002` |
| 3 | `src/domain/shuffle/__tests__/shuffle.test.ts` | Layer 1 | **6-week / 12-session recency anti-repetition**: when two equivalent unused/recent candidates tie on biomechanics, an exercise logged in the last `2` completed sessions ranks strictly below an unused exercise; sessions older than `42 days` or beyond the `12`-session cutoff do not penalize candidates. | `FR-SHF-005` |
| 4 | `src/domain/shuffle/__tests__/shuffle.test.ts` | Layer 1 | **`avoidProposalFingerprints` & consecutive `Shuffle Again`**: supplying prior proposal fingerprints yields distinct unlocked selections and `proposalFingerprint` values while remaining bounded and deterministic when alternatives are exhausted. | `FR-SHF-006`, `FR-SHF-010` |
| 5 | `src/domain/shuffle/__tests__/shuffle.test.ts` | Layer 1 | **Silent retention on empty allowlist (`FR-SHF-010`)**: adversarial tiny catalog (zero substitutes) and all-alternatives-locked routines return valid proposals retaining original exercises as `kept` with zero exceptions, zero duplicates, and zero infinite loops. | `FR-SHF-010`, `FR-SHF-004` |
| 6 | `src/domain/shuffle/__tests__/shuffle.test.ts` | Layer 1 | **Shared `ConstraintValidator` hard & soft checks**: rejects out-of-catalog IDs, unlocked duplicates, and mutated locked fields (`exerciseId`, `targetSets`, `repRangeMin`, `repRangeMax`, `restSeconds`) with `passed: false`, while preserving `passed: true` and populating structured `warnings[]` for `±20%`/`±1` muscle-set drift, high effort delta, and `isolation`-before-`compound` order. | `FR-SHF-004`, `NFR-SAFE-001` |
| 7 | `src/domain/shuffle/__tests__/shuffle.test.ts` | Layer 2 (`fast-check`) | **Fuzzed hard invariants (`>= 1,000` runs)**: generates arbitrary valid routines (`1–15` slots), random subsets of `lockedSlotIds`, intensities, seeds, and history windows; asserts **`100%`** pass rate on catalog validity, zero duplicates (excluding intentional locked duplicates), and zero mutations to any locked slot. | `FR-SHF-003`, `FR-SHF-004`, `NFR-SAFE-001`, `NFR-SAFE-002` |
| 8 | `src/domain/shuffle/__tests__/shuffle.test.ts` | Layer 2 (`fast-check`) | **Fuzzed ordering & volume feasibility (`>= 1,000` runs)**: verifies no unlocked `isolation` slot precedes an unlocked `compound` slot unless blocked by locked ordering, and confirms `muscleVolumeBefore` / `muscleVolumeAfter` match `computePlannedMuscleSets` exactly on every output. | `FR-SHF-004`, `FR-RTN-005` |
| 9 | `src/data/__tests__/localShuffleService.test.ts` | Layer 3 | **`LocalShuffleService` + `useShuffleStore` end-to-end state flow**: runs against real `catalog.p0.json` via `InMemoryExerciseRepository` and `InMemoryRoutineRepository`; verifies `togglePreviewLock` + `shuffleAgain` keeps `previewLockedSlotIds` fixed across reshuffles while avoiding prior fingerprints, `acceptForActiveWorkout` stages `acceptedOneTimeDraft` with `appliedScope: 'one_time'` without mutating the saved `Routine`, and `cancel` leaves state untouched. | `FR-SHF-003`, `FR-SHF-006`, `NFR-PLAT-004` |

---

## 3. `EVAL-*` Golden Benchmark Gates (`evals/datasets/shuffle-golden.json`)

Executed by `evals/run-evals.ts` inside `pnpm run eval` / `pnpm run ci` against the real `src/domain/shuffle/` engine (`10+` realistic starter-template scenarios plus adversarial/edge-case `P0` fixtures; full `22`-scenario target in `BRD-001` §8.4):

| Eval ID | Phase | Scenario Coverage | Mandatory Gate Threshold |
| --- | --- | --- | --- |
| `EVAL-SAFE-001` | `P0` | All shuffle golden scenarios (incl. mid-preview lock sequence, 1-slot, 15-slot, all-locked, tiny-catalog silent retention) + existing PRNG vectors | **`100%`** (zero tolerance) |
| `EVAL-BAL-001` | `P0` | Feasible `conservative` / `balanced` / `adventurous` scenarios across push/pull/legs/full-body starter routines | **`>= 95%`** within `±20%` or `±1` working set |
| `EVAL-NOV-001` | `P0` | `Balanced`/`Adventurous` scenarios with populated last-2-session history + 3 consecutive *Shuffle Again* calls | **`>= 90%`** novel slots; mean Jaccard **`>= 0.50`** |
| `EVAL-ORD-001` | `P0` | All feasible scenarios with mixed `compound` and `isolation` slots (excluding locked order overrides) | **`>= 95%`** `compound` before `isolation` |
| `EVAL-LAT-001` | `P0` | Worst-case synthetic benchmark: `S = 15` unlocked slots, `H = 1,000` unsorted sessions, `C = 500` exercises, parent-pointer beam search (`B = 32`) + 2-opt (`200` measured runs after `20` warmup) | **`p95 <= 150 ms`** *(real iOS/Android Hermes check before release)* |

*Note: `P1` fault-injection replay (`6` advisor fault classes) under `EVAL-LAT-001` activates in `07-model-intelligence-layer`.*

---

## 4. Existing CI Gates, Visual & Deferred E2E Checks

- **`pnpm run ci`**: runs `tsc --noEmit`, `eslint .` (including `src/domain/shuffle/**/*.ts` banning `Math.random`, `Date.now`, `Math.pow`, `Math.exp`, `Math.log`, React/Expo/Node imports, and `workout-shuffler/no-raw-color-literals`), `prettier --check .`, `vitest run`, `check:assets`, and upgraded `eval` (`EVAL-SAFE-001`, `EVAL-BAL-001`, `EVAL-NOV-001`, `EVAL-ORD-001`, `EVAL-DYN-001`, `EVAL-LAT-001`).
- **Visual & Accessibility Spot-Check (`DES-001`, `NFR-A11Y-001`–`004`, `NFR-SAFE-003`)**:
  - Compare Dark (default) and Light renders of `app/shuffle/[routineId].tsx` against [`04-shuffle-diff.png`](../../docs/design/mocks/04-shuffle-diff.png):
    - `Shuffle Preview` header + `<Routine Name> · Today Only` subtitle.
    - Monochrome `Conservative | Balanced | Adventurous` segmented pill control.
    - `VOLUME DELTA` tray with `tabular-nums` before → after counts (and signed delta when non-zero).
    - Swapped rows: `3 px` `accent.primary` left stripe, `status.destructive` struck-off original name above `text.primary` proposed name, whisper-subtle `Swapped` dot pill, `48×48` SVG thumbnail, **zero per-pair rationale prose**, **zero per-slot re-roll/revert**.
    - Locked rows: filled `accent.primary` closed padlock; unlocked rows: monochrome open padlock outline (`>= 48×48 dp` hit area).
    - Bottom bar: `Cancel` (outlined) | `Shuffle Again` (dark/surface fill + `1.5 px` emerald border) | `Accept` (stark primary pill, never emerald).
    - First-time `NFR-SAFE-003` non-medical disclaimer card rendered below diff stack before any shuffled session completes; zero raw color literals; `150%` Dynamic Type wrapping.
- **Deferred Layer 4/5 (RNTL / Maestro E2E)**: Open routine → tap `Shuffle` → toggle intensity → lock swapped lift mid-preview → tap `Shuffle Again` verifying locked row unchanged and fingerprint distinct → tap `Cancel` verifying saved routine untouched → reopen → tap `Accept` verifying one-time draft staged with zero saved routine mutation.

---

## 5. Exit Criteria

1. `pnpm run ci` exits `0`, with `EVAL-SAFE-001 = 100%`, `EVAL-BAL-001 >= 95%`, `EVAL-NOV-001 >= 90%` & Jaccard `>= 0.50`, `EVAL-ORD-001 >= 95%`, and `EVAL-LAT-001 p95 <= 150 ms`.
2. All `9` lean behavioral/invariant tests pass with zero skipped tests, zero constant tests, and `>= 1,000` `fast-check` runs per property.
3. Zero new SQLite migrations, zero raw color literals outside `src/theme/`, zero `P0` network/model calls, and zero removed `BRD-001 v1.4.0` concepts (`EquipmentProfile`, injury exclusions, user-selected modes, per-pair rationale prose, BYOK).
