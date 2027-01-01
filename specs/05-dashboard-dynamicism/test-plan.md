# Test Plan: Dashboard, Dynamicism Engine & Workout History (`05-dashboard-dynamicism`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec Reference** | [`spec.md`](spec.md) (`05-dashboard-dynamicism`) |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.4.0` §8.3 Test Pyramid & §8.4 `EVAL-DYN-001`) |
| **ADRs & Research** | [`ADR-003`](../../docs/architecture/ADR-003-dynamicism-engine-and-prng.md) · [`RES-003`](../../docs/research/dynamicism-metric-design.md) |
| **Design Kit & Mocks** | [`docs/design/tokens.json`](../../docs/design/tokens.json) (`DES-001` `v1.2.0`) · `01-dashboard.png` · `06-summary-history.png` |
| **Covered Requirements** | `FR-DYN-001`, `FR-DYN-002`, `FR-DYN-005`, `FR-DAT-002`, `FR-DAT-004`, `FR-LOG-006`, `NFR-SAFE-002`, `NFR-PERF-004`, `NFR-PLAT-002`, `NFR-PLAT-004`, `NFR-REL-001`, `NFR-REL-002`, `NFR-A11Y-001`–`004`, `EVAL-DYN-001` |
| **Authoring Date** | `2027-01-01` |

**Guiding Principle (PO Lean-Test Rule)**: Keep automated unit/integration tests crisp at **`12` high-signal behavioral and invariant tests** — zero constant/static-literal tests, zero duplicated `InMemory` vs. `Sqlite` suites (exercise real `node:sqlite` thoroughly plus `1` `InMemory` smoke test). Golden calibration fixtures live in `evals/datasets/dynamicism-golden.json` and run under `EVAL-DYN-001` in CI.

---

## 2. Lean Test Matrix (`12` High-Signal Behavioral & Invariant Tests)

| # | Test File | Layer | Behavioral / Invariant Check | Covered IDs |
| :---: | --- | --- | --- | --- |
| 1 | `src/domain/dynamicism/__tests__/dynamicism.test.ts` | Layer 1 | **`κ_e` clamp & cross-shuffle parity**: verifies `computeKappa` clamps into `[0.40, 3.00]`; comparing `1,000 lb` `incline_barbell_bench` against `500 lb` `half_kneeling_landmine_press` lands within `±5.0 pt` of `80.0` (no-RPE ~`79.92`, `RPE 8 === RIR 2` ~`79.94`), under-effort drops below `65`, and progressive overload exceeds `85`. | `FR-DYN-002`, `ADR-003`, `EVAL-DYN-001` |
| 2 | `src/domain/dynamicism/__tests__/dynamicism.test.ts` | Layer 1 | **Cold-start tiers `S0` / `S1` / `S2`**: confirms `S0` yields `null` average (`"—"`), `S1` scales linearly for `1` (`26.67`), `2` (`53.33`), and `3+` (`80.00`) completed sets, and `S2` applies `0.75` calibration damping softening raw swings toward `80`. | `FR-DYN-001`, `FR-DYN-002`, `ADR-003` |
| 3 | `src/domain/dynamicism/__tests__/dynamicism.test.ts` | Layer 1 | **`+15%` unmatched bonus cap**: skipping half of a planned workout and adding `1,000 EV` of brand-new unmatched extras caps bonus credit at `0.15 × EV_plan_base` (`R <= 0.650`, `score <= 63.00`), preventing junk-curl padding. | `FR-LOG-006`, `FR-DYN-002`, `ADR-003` |
| 4 | `src/domain/dynamicism/__tests__/dynamicism.test.ts` | Layer 1 | **`loggingUnit` scaling & over-assistance clamp**: `60s` `plank` (`repEquiv = 6.0`, `EV = 288.0 kg-eq`) and `40m` `farmers_carry` at `25 kg/hand` (`repEquiv = 4.0`, `EV = 210.0 kg-eq`) avoid `10×` inflation and exclude Epley e1RM; over-assisted `assisted_pull_up` (`assistKg > bwRatio × BW`) clamps cleanly to `0 kg` with zero `NaN`. | `FR-DYN-002`, `RES-001`, `OD-05` |
| 5 | `src/domain/dynamicism/__tests__/dynamicism.test.ts` | Layer 1 | **Unilateral limb symmetry invariant**: logging separate `'left'` and `'right'` rows on a unilateral exercise produces equal raw volume, `EV`, and session score to a single `'both'` row at identical weight and reps. | `FR-DYN-002`, `OD-05` |
| 6 | `src/domain/dynamicism/__tests__/dynamicism.test.ts` | Layer 1 | **Exact integer `scoreBps` retained-rollup continuity**: aggregating `50` pruned sessions inside `RetainedRollupSlice` plus `5` live sessions matches all `55` live sessions with `0.00` drift (`abs(after - before) === 0`). | `FR-DYN-001`, `FR-DAT-004`, `ADR-003` |
| 7 | `src/domain/dynamicism/__tests__/dynamicism.test.ts` | Layer 1 | **`recomputeSessionHistory` & UTC `M–S` streak boundary**: editing or deleting an earlier session deterministically recomputes downstream `totalVolumeKg` and `dynamicismScore` oldest → newest; `computeWeeklyStreakDays` assigns Monday `[0]` through Sunday `[6]` in UTC, keeping multi-session days boolean `true` while counting every session in `completedCount`. | `FR-DYN-001`, `FR-DYN-005`, `NFR-SAFE-002` |
| 8 | `src/domain/dynamicism/__tests__/dynamicism.test.ts` | Layer 2 (`fast-check`) | **Hill-curve boundedness & monotonicity (`>= 1,000` runs)**: for arbitrary finite ratios and non-negative set parameters, `0 <= scoreFromEffortRatio(r) <= 100`, `Number.isInteger(toScoreBps(score))`, zero `NaN`/`Infinity`, and increasing effort ratio never decreases the score. | `FR-DYN-002`, `NFR-SAFE-002` |
| 9 | `src/data/__tests__/sessionRepository.test.ts` | Layer 3 (`node:sqlite`) | **Session save/replace/`getById`/`getActiveSession` round-trip**: persists exact integer `weight_grams`, `total_volume_grams`, `dynamicism_score_bps`, optional `rpe`/`rir`/`side`, `dynamicismBreakdown`, and `shuffleMetadata`; re-saving replaces child exercises/sets atomically inside a transaction and `getActiveSession()` returns the newest `in_progress` row. | `FR-DYN-005`, `FR-DAT-002`, `NFR-REL-002` |
| 10 | `src/data/__tests__/sessionRepository.test.ts` | Layer 3 (`node:sqlite`) | **`listCompleted` filtering & delete cascade**: verifies `routineId`, `exerciseId`, `limit`, and `offset` filters in deterministic `completed_at DESC, started_at DESC, id DESC` order; `delete(id)` cascades `session_exercises`, `logged_sets`, and matching `scope = 'session'` `dynamicism_records`. | `FR-DYN-005`, `NFR-REL-002` |
| 11 | `src/data/__tests__/sessionRepository.test.ts` | Layer 3 (`node:sqlite`) | **`LocalDynamicismService` rollup with retained slices**: verifies `computeSessionScore`, `evaluateSupersetEquivalence`, and `computeDashboardAverage` delegating cleanly to `src/domain/dynamicism/` with exact `scoreBps` aggregation across live + `retained_routine_metrics` rows. | `FR-DYN-001`, `FR-DAT-004`, `NFR-PLAT-004` |
| 12 | `src/data/__tests__/sessionRepository.test.ts` | Layer 1 Smoke | **`InMemorySessionRepository` parity smoke**: single concise test confirming save, `getActiveSession`, `listCompleted` filtering, cloning isolation, and delete cascade match SQLite semantics for web/fallback (no duplicated suite). | `NFR-PLAT-004`, `NFR-REL-001` |

---

## 3. `EVAL-DYN-001` Golden Fixture Suite (`evals/datasets/dynamicism-golden.json`)

Executed by `evals/run-evals.ts` inside `pnpm run eval` / `pnpm run ci`. Required gate threshold: **`>= 95%` pass rate** (keeping `EVAL-SAFE-001` and `EVAL-LAT-001` green).

| Gate ID | Phase | Scenario | Key Assertion |
| --- | --- | --- | --- |
| `DYN-G01` | `P0` | `incline_barbell_bench` `100 lb × 10` (`1,000 lb`) baseline | `abs(score - 80.00) <= 0.01`, `evLb === 1120.00` |
| `DYN-G02` | `P0` | `half_kneeling_landmine_press` `25/arm × 10 × 2` (`500 lb`, no RPE) | `abs(score - 80.00) <= 5.00` *(~`79.92`)* |
| `DYN-G03` | `P0` | `half_kneeling_landmine_press` `25/arm × 10 × 2` (`RPE 8` / `RIR 2`) | `RPE 8 === RIR 2`; `abs(score - 80.00) <= 1.00` *(~`79.94`)* |
| `DYN-G04` | `P0` | `half_kneeling_landmine_press` `17.5/arm × 10 × 2` (`350 lb`) | `score < 65.00` *(~`58.49`)* |
| `DYN-G05` | `P0` | `half_kneeling_landmine_press` `30/arm × 10 × 2` (`600 lb`) | `score > 85.00` *(~`87.39`)* |
| `DYN-G06` | `P0` | `landmine_press` `50 × 10` (`500 lb`) & `591 lb` parity | `65 <= score(500) <= 75`; `abs(score(591) - 80.00) <= 1.00` |
| `DYN-G07` | `P0` | Unilateral `left + right` vs. `both` | `abs(evSplit - evBoth) < 1e-9`; `scoreSplit === scoreBoth` |
| `DYN-G08` | `P0` | Over-assisted `assisted_pull_up` (`assistKg > bwRatio × BW`) | `m_eff === 0`, `ev === 0`, finite score, zero `NaN` |
| `DYN-G09` | `P0` | `10×` `kg → lb → kg` UI-boundary toggle (`FR-DAT-002`) | Zero drift in stored `weightKg` and `scoreBps` |
| `DYN-G10` | `P0` | Cold start `S0` / `S1(1 set)` / `S1(12 sets)` / `S2` | `S0 → null`, `S1(1) < 35`, `S1(12) === 80.00`, `S2` damped |
| `DYN-G11` | `P0` | `+ Add Exercise` padding (skip half squat + `1,000 EV` curls) | `R <= 0.650`, `score <= 63.00` |
| `DYN-G12` | `P0` | `50` pruned + `5` live `scoreBps` rollup (`FR-DAT-004`) | `abs(avgAfter - avgBefore) === 0` |
| `DYN-G20` | `P0` | `60s` `plank` & `40m` `farmers_carry` (`25 kg/hand`) | Excluded from Epley e1RM; `EV = 288.0` / `210.0 kg-eq` |

*Additional `P0` golden checks inside `dynamicism-golden.json`: `50%` e1RM warm-up auto-dampening (`φ_int = 0.750`, zero `setType`), `30+` rep endurance taper cap (`1.7500`), and `±10%` `κ` perturbation staying within `±5.0 pt` of `80.0`. `P1` cases `DYN-G13..G19` (`T1`–`T8` freshness trajectories and `FR-RTN-003` runtime integration) remain deferred to `P1`.*

---

## 4. Existing CI Gates, Visual & Deferred E2E Checks

- **`pnpm run ci`**: enforces `tsc --noEmit`, `eslint .` (including the new `Math.pow` / `Math.exp` / `Math.log` ban on `src/domain/dynamicism/**/*.ts`, SQLite bans in `src/store/`, `src/ui/`, `app/`, and `workout-shuffler/no-raw-color-literals`), `prettier --check .`, `vitest run`, `check:assets`, and upgraded `eval` (`EVAL-DYN-001 >= 95%`, `EVAL-SAFE-001`, `EVAL-LAT-001`).
- **Visual & Accessibility Spot-Check (`DES-001`, `NFR-A11Y-001`–`004`)**:
  - Compare Dark (default) and Light Dashboard renders against `01-dashboard.png`: Weekly Streak `M–S` card FIRST (`progressFill` emerald circles / `track.inactive` unfilled rings), 3-column tray (`TOTAL VOLUME | SESSIONS | AVG DYNAMICISM` — zero full-width Dynamicism status bar card), emerald `>= 50` / Caution Orange `< 50` / `"—"` on `S0`, `ROUTINES` list with emerald-bordered `Shuffle` and stark primary `Start`.
  - Verify `app/(tabs)/history.tsx` (`FlatList` row anatomy matching `06-summary-history.png` lower list + routine filter chips) and `app/history/[sessionId].tsx` (summary tray, editable weight/reps with zero `setType`/tempo, `status.destructive` delete confirm only).
  - Verify `tabular-nums`, `>= 44×44 pt` (iOS) / `>= 48×48 dp` (Android) hit targets, `150%` Dynamic Type wrapping, and `<= 10%` chromatic coverage.
- **Deferred Layer 4/5 (RNTL / Maestro E2E)**: Seeded `1,000+`-session smooth `FlatList` scroll (`NFR-PERF-004`), edit historical weight typo → verify Dashboard volume/Dynamicism and downstream history update synchronously, delete erroneous session → verify Dashboard streak/stats decrement cleanly, toggle `LB ↔ KG` `10×` verifying `0` drift.

---

## 5. Exit Criteria

1. `pnpm run ci` exits `0`, including the ESLint transcendental-math ban and `EVAL-DYN-001` `>= 95%` pass rate.
2. All `12` lean behavioral/invariant tests pass with zero skipped tests, zero constant tests, and zero duplicated `InMemory` suites.
3. Zero new SQLite migrations, zero raw color literals outside `src/theme/`, and zero removed `BRD-001 v1.4.0` concepts across domain, data, store, and screens.
