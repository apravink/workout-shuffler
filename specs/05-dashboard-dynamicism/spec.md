# Specification: Dashboard, Dynamicism Engine & Workout History (`05-dashboard-dynamicism`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec ID** | `05-dashboard-dynamicism` |
| **Phase** | `P0` Core Dynamicism Engine, Dashboard, Session Persistence & History Browser/Editor *(with `P1` freshness/stagnation extension points explicitly scoped)* |
| **Status** | Ready for Implementation |
| **Authoring Date** | `2027-01-01` |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.4.0`) |
| **Architecture ADRs** | [`ADR-001`](../../docs/architecture/ADR-001-platform-navigation-storage-backend-seam.md) · [`ADR-003`](../../docs/architecture/ADR-003-dynamicism-engine-and-prng.md) (`OD-03`, `OD-05`, `OD-07`) |
| **Research Input** | [`docs/research/dynamicism-metric-design.md`](../../docs/research/dynamicism-metric-design.md) (`RES-003`) |
| **Upstream Specs** | [`00-foundation-platform`](../00-foundation-platform/spec.md) · [`01-exercise-library`](../01-exercise-library/spec.md) · [`02-onboarding-preferences`](../02-onboarding-preferences/spec.md) · [`03-routine-management`](../03-routine-management/spec.md) |
| **Design Kit & Approved Mocks** | [`docs/design/design-spec.md`](../../docs/design/design-spec.md) · [`docs/design/tokens.json`](../../docs/design/tokens.json) (`DES-001` Theme Kit `v1.2.0`, **B1 — Stealth + Surgical Emerald**) · [`01-dashboard.png`](../../docs/design/mocks/01-dashboard.png) · [`06-summary-history.png`](../../docs/design/mocks/06-summary-history.png) |
| **Covered Requirements** | `FR-DYN-001`, `FR-DYN-002`, `FR-DYN-005` *(supporting `FR-DAT-002`, `FR-DAT-004` integer rollup readiness, `FR-LOG-006` bonus cap, `FR-RTN-003` superset equivalence helper, `NFR-SAFE-002`, `NFR-PERF-004`, `NFR-PLAT-002`, `NFR-PLAT-004`, `NFR-REL-001`, `NFR-REL-002`, `NFR-A11Y-001`–`004`, `DES-001`, `EVAL-DYN-001`)* |
| **Test Plan** | [`test-plan.md`](test-plan.md) |

### Repository Alignment Notes

This spec builds directly on existing immutable repository contracts without modifying prior migrations:

- **Schema (`0001_initial.ts` immutable — zero new migrations)**: Tables `workout_sessions` (`total_volume_grams`, `dynamicism_score_bps`, `dynamicism_breakdown_json`, `shuffle_metadata_json`, `source_routine_id REFERENCES routines(id) ON DELETE SET NULL`), `session_exercises`, `logged_sets` (`weight_grams`, `reps`, `rpe`, `rir`, `side`, `completed`, `completed_at`), `dynamicism_records`, and `retained_routine_metrics` (`dynamicism_score_sum_bps`, `dynamicism_score_count`, `total_volume_grams`, `best_e1rm_by_exercise_json`) already exist in [`src/data/migrations/0001_initial.ts`](../../src/data/migrations/0001_initial.ts).
- **Existing domain & theme primitives reused directly**:
  - [`src/domain/types.ts`](../../src/domain/types.ts): `REF_BODYWEIGHT_KG = 75.0`, `DYNAMICISM_CAUTION_THRESHOLD = 50`, `EquivalenceFactors`, `LoggedSet`, `SessionExercise`, `WorkoutSession`, `DynamicismBreakdown`, `DynamicismRecord`, `RetainedRoutineMetrics`.
  - [`src/domain/e1rm.ts`](../../src/domain/e1rm.ts): `estimateE1rm` (strict `1 <= reps <= 15` PR boundary), `estimateDynamicismE1rm`, `dynamicismRepMultiplier` (endurance taper flattening at `1.75` for `30+` reps, excluding `'seconds'`/`'meters'`).
  - [`src/domain/units.ts`](../../src/domain/units.ts): `LB_TO_KG = 0.45359237`, `kgToGrams`, `gramsToKg`, `kgToLb`, `lbToKg`, `formatWeightFromKg`.
  - [`src/domain/routine.ts`](../../src/domain/routine.ts): `countConsecutiveUnshuffledSessions`, `formatRelativeDaysAgo`.
  - [`src/theme/tokens.ts`](../../src/theme/tokens.ts): `getDynamicismColor(score, mode)` (already implemented and tested; returns `accent.primary` when `score >= 50` and `status.caution` when `score < 50`).
- **Existing data & service contracts implemented verbatim**: `SessionRepository` / `CompletedSessionsQuery` ([`src/data/repositories.ts`](../../src/data/repositories.ts)) and `DynamicismService` / `SessionDynamicismInput` / `RetainedRollupSlice` / `SupersetEquivalenceInput` / `SupersetEquivalenceResult` ([`src/data/services.ts`](../../src/data/services.ts)).
- **ESLint gap closed by this spec**: [`eslint.config.mjs`](../../eslint.config.mjs) currently bans `Math.random` and `Date.now` under `src/domain/**`, but does not yet ban transcendental math functions. This spec appends a `no-restricted-properties` block for `src/domain/dynamicism/**/*.ts` banning `Math.pow`, `Math.exp`, and `Math.log` (`ADR-003` §2.1.B, `NFR-SAFE-002`).
- **Catalog factor verification**: `src/data/catalog.p0.json` already ships validated `equivalenceFactors` matching `RES-003` (`incline_barbell_bench` `κ = 1.1200`, `half_kneeling_landmine_press` `κ = 2.2361`, `landmine_press` `κ = 1.8940`, `plank` `loggingUnit = 'seconds'` `bwRatio = 0.64`, `farmers_carry` `loggingUnit = 'meters'` `loadMultiplier = 2` `κ = 1.0500`, `assisted_pull_up` `loadType = 'assisted'` `bwRatio = 0.93` `κ = 0.8550`, `pull_up` `bwRatio = 0.93` `κ = 1.1000`, `push_up` `bwRatio = 0.64` `κ = 1.1200`). Note that `computeMuscleOverlap` operates uniformly on each catalog entry's `primaryMuscles` (`1.0`) and `secondaryMuscles` (`0.4`); `RES-003`'s `μ = 0.5625` example used finer-grained sub-muscle labels for illustration only.
- **Cross-spec handoffs**:
  - `04-workout-logging` owns active workout logging (`/workout/active`) and the `Workout Complete` summary view (top half of `06-summary-history.png`). Until `04-workout-logging` registers `/workout/active`, Dashboard `Start` pills route safely to `/routines/[id]`.
  - `06a-manual-shuffle` owns `/shuffle/[routineId]`. Dashboard `Shuffle` pills route to `/shuffle/[routineId]` (disabled when a routine has `0` slots).
  - `05-dashboard-dynamicism` owns the `RECENT HISTORY` chronological browser (`app/(tabs)/history.tsx`) and session detail/edit/delete screen (`app/history/[sessionId].tsx`), matching the B1 row anatomy in the lower half of `06-summary-history.png`.

---

## 2. Scope, Non-Goals & Guardrails

### In Scope (`05-dashboard-dynamicism`)

1. **Pure-TS Dynamicism `P0` Engine (`src/domain/dynamicism/`)** — zero React/Expo/Node imports, zero `Math.random`/`Date.now`, zero `Math.pow`/`Math.exp`/`Math.log` enforced by ESLint:
   - `equivalence.ts`: `O(N)` `κ_e`, `m_eff`, `repEquiv`, `φ_int`, set/exercise effort-equivalent volume (`EV`), raw effective volume, weighted Jaccard muscle overlap `μ`, and `evaluateSupersetEquivalence` (`±15%` helper for `FR-RTN-003`).
   - `scoring.ts`: rational Hill curve `100 · R² / (R² + 0.25)`, `round2`, integer `scoreBps` (`0..10000`), drift-free `computeAverageDynamicism` across live + `RetainedRollupSlice[]`, `S0`/`S1`/`S2` cold-start tiers, Tier 1/2 baseline resolution, `+15%` unmatched bonus cap, `computeSessionTotalVolumeKg`, `scoreSessionDynamicism`, and deterministic `recomputeSessionHistory`.
   - `streak.ts`: UTC-week `M–S` streak calculator (`computeWeeklyStreakDays`) and `formatDashboardVolume`.
2. **ESLint Transcendental Math Ban (`eslint.config.mjs`)**: reject `Math.pow`, `Math.exp`, and `Math.log` in `src/domain/dynamicism/**/*.ts`.
3. **Repositories, Service & DI Wiring (`src/data/`)**: `SqliteSessionRepository`, `InMemorySessionRepository`, `LocalDynamicismService`, `AppDataContainer` updates (`sessions`, `dynamicism`), and barrel exports.
4. **History & Dashboard Store (`src/store/useHistoryStore.ts`)**: repository-mediated Zustand store with atomic save/delete + chronological recomputation and pure rollup selectors.
5. **Screens (`app/`)**:
   - `app/(tabs)/index.tsx`: Dashboard matching `01-dashboard.png` (Weekly Streak `M–S` card FIRST, 3-col tray `TOTAL VOLUME | SESSIONS | AVG DYNAMICISM`, `ROUTINES` list).
   - `app/(tabs)/routines.tsx`: Live metadata wiring (`Last session`, `Last shuffle`, `DYN` score from `useHistoryStore`).
   - `app/(tabs)/history.tsx`: Virtualized chronological `FlatList` browser with routine filter chips and `06-summary-history.png` row anatomy.
   - `app/history/[sessionId].tsx`: Session detail, editable completed sets/exercises (converting UI units to canonical `weightKg`), delete confirmation (`status.destructive`), and deterministic downstream recomputation (`FR-DYN-005`).
6. **`EVAL-DYN-001` Golden Dataset & Lean Verification**: `evals/datasets/dynamicism-golden.json`, upgraded `evals/run-evals.ts`, lean `dynamicism.test.ts` + `sessionRepository.test.ts`.

### Explicit Non-Goals (Deferred)

- **`P1` Adaptation-Window Freshness & Stagnation Curve (`FR-DYN-003`)**: `B_fresh`, `P_stall`, `P_reg`, `freshnessBand`, `lowBandReason`, and `swapPriorityWeight` are reserved as optional fields on `DynamicismBreakdown` / `DynamicismRecord` (`P0` writes `score = E_score` and `breakdown.effortScore = E_score`).
- **`P1` Actionable Low-Dynamicism Badges (`FR-DYN-004`)**: Neutral monochrome understated pills (*"Steady for a while · Try a shuffle"*, *"Lighter than usual"*, *"Slightly off recent pace"*) activate alongside `FR-DYN-003`.
- **`P1` Exercise Progress Trends Charts (`FR-DYN-006`)**: Deferred.
- **`P1` Atomic Routine-Deletion Pruning (`FR-DAT-004`)**: `P0` preserves completed `workout_sessions` (`source_routine_id = NULL`), while already supporting `retained_routine_metrics` in `computeAverageDynamicism`, `SessionRepository.listRetainedMetrics()`, and `useHistoryStore` so `P1` pruning plugs in with `0` drift.
- **Active Workout Logger & Completion Summary (`04-workout-logging`)** and **Manual Shuffle (`06a-manual-shuffle`)**.

### Zero Removed Concepts (`BRD-001 v1.4.0` Guardrail)

| Prohibited Concept | Enforcement |
| --- | --- |
| `setType` selectors (warm-up, drop, failure) | Excluded from `LoggedSet`, `scoring.ts`, and `app/history/[sessionId].tsx`; light sets are auto-dampened continuously by `φ_int` |
| `EquipmentProfile` / injury / joint-stress exclusions | Excluded from domain math, repositories, store, and screens |
| Tempo / technique-cue fields | Excluded from session editor, history rows, and DTOs |
| Full-width Dynamicism status-bar hero card on Dashboard | Prohibited by `FR-DYN-001` & `DES-001`; numeric-only inside 3-column stats tray |
| Solid emerald fills on primary CTAs or `Shuffle` buttons | Prohibited; primary CTAs stay `cta.primaryBg` / `cta.primaryText`, `Shuffle` stays dark/surface fill with `accent.primary` border |
| `status.destructive` red on low Dynamicism scores | Prohibited; `< 50` uses `status.caution` orange (`#F97316` Dark / `#B9430B` Light). Red is strictly for Delete confirmations (and Shuffle Diff struck-off names) |
| `m × n` pairwise exercise lookup matrix | Prohibited; decomposed per-exercise `κ_e` scales strictly `O(N)` |
| User-selected shuffle modes / per-pair rationale prose / routine archive / BYOK API keys / cardio-GPS / login walls | Excluded |

---

## 3. Target File Layout

```text
workout-shuffler/
├── app/
│   ├── (tabs)/
│   │   ├── index.tsx                               # Dashboard matching 01-dashboard.png
│   │   ├── routines.tsx                            # Live Last session / Last shuffle / DYN wiring only
│   │   └── history.tsx                             # Virtualized FlatList browser + routine filter chips
│   └── history/
│       └── [sessionId].tsx                         # Session detail, edit sets, delete & recompute
├── src/
│   ├── domain/
│   │   ├── index.ts                                # Re-export ./dynamicism
│   │   └── dynamicism/
│   │       ├── equivalence.ts                      # O(N) kappa, m_eff, repEquiv, phi_int, EV, overlap, superset check
│   │       ├── scoring.ts                          # Hill curve, scoreBps, rollups, cold start, recompute history
│   │       ├── streak.ts                           # UTC M–S weekly streak & formatted Dashboard volume
│   │       ├── index.ts                            # Barrel exports
│   │       └── __tests__/
│   │           └── dynamicism.test.ts              # 8 lean behavioral/invariant + fast-check tests
│   ├── data/
│   │   ├── LocalDynamicismService.ts               # DynamicismService delegating to src/domain/dynamicism/
│   │   ├── container.tsx                           # Add sessions & dynamicism to AppDataContainer
│   │   ├── index.ts                                # Re-export repos and LocalDynamicismService
│   │   ├── memory/
│   │   │   └── InMemorySessionRepository.ts        # Web / fallback SessionRepository
│   │   ├── sqlite/
│   │   │   └── SqliteSessionRepository.ts          # SqlExecutor-backed transactional SessionRepository
│   │   └── __tests__/
│   │       └── sessionRepository.test.ts           # 3 node:sqlite + 1 InMemory smoke tests
│   └── store/
│       ├── useHistoryStore.ts                      # Repository-mediated Zustand history & dashboard store
│       └── index.ts                                # Keep existing exports + export useHistoryStore
├── evals/
│   ├── datasets/
│   │   └── dynamicism-golden.json                  # P0 EVAL-DYN-001 golden fixtures (DYN-G01..G12, DYN-G20)
│   └── run-evals.ts                                # Upgrade EVAL-DYN-001 to execute dynamicism-golden.json
├── eslint.config.mjs                               # Append Math.pow / Math.exp / Math.log ban for dynamicism/
└── specs/
    └── 05-dashboard-dynamicism/
        ├── spec.md                                 # This document
        └── test-plan.md                            # Lean 12-test + EVAL-DYN-001 verification plan
```

---

## 4. Pure-TS Dynamicism Engine (`src/domain/dynamicism/`)

Strictly pure TypeScript (`NFR-PLAT-002`, `NFR-SAFE-002`): zero React/Expo/Node imports, zero `Math.random()`, zero `Date.now()`, zero `Math.pow`/`Math.exp`/`Math.log` (ESLint-enforced). All timestamps are injected as ISO-8601 UTC strings.

### 4.1 ESLint Enforcement (`eslint.config.mjs`)

Append a scoped rule block for `src/domain/dynamicism/**/*.ts` (ignoring `__tests__` if desired, or keeping tests clean too) prohibiting:
- `Math.pow` — use multiplication (`r * r`)
- `Math.exp` — use rational / polynomial curves (`smoothstep(u) = 3u² - 2u³` in `P1`)
- `Math.log` — prohibited to guarantee byte-identical outputs across Node V8, iOS Hermes, and Android Hermes

### 4.2 Effort Equivalence & Mass Conventions (`equivalence.ts`)

1. **Completed-set inclusion**: Every set participates iff `set.completed === true && set.reps >= 1`. Zero `setType` filter.
2. **Decomposed `O(N)` biomechanical multiplier (`κ_e`)**:
   - `computeKappa(factors) = clamp(leverageLoadFactor * stabilizationFactor * unilateralFactor * romWorkFactor, 0.40, 3.00)`.
   - Factor bounds from `ADR-003`: `λ_lev ∈ [0.50, 2.20]`, `σ_stab ∈ [0.80, 1.45]`, `ν_uni ∈ [1.00, 1.15]`, `ρ_rom ∈ [0.70, 1.30]`.
   - Zero `m × n` pairwise matrix: every exercise stores its factors once in `catalog.p0.json`.
3. **Effective physical mass (`m_eff`, `OD-05`)**:
   - `bodyweightKg` defaults to `REF_BODYWEIGHT_KG = 75.0` when omitted or non-positive.
   - `sideFactor = 2` iff `exercise.laterality === 'unilateral' && (set.side ?? 'both') === 'both'`, else `1`.
   - `loadType === 'external'`: `baseMass = set.weightKg * exercise.equivalenceFactors.loadMultiplier` (`2` for per-hand DB/KB/dual-cable; `1` for single-implement barbell/machine/landmine).
   - `loadType === 'bodyweight'`: `baseMass = Math.max(0, bodyweightRatio * bodyweightKg + set.weightKg)`.
   - `loadType === 'assisted'`: `baseMass = Math.max(0, bodyweightRatio * bodyweightKg - set.weightKg)` (over-assistance clamps cleanly to `0.0 kg`, zero `NaN`).
   - `computeEffectiveMassKg = sideFactor * baseMass`.
   - **Unilateral limb symmetry invariant**: `left` (`sideFactor = 1`) + `right` (`sideFactor = 1`) yields bit-equivalent raw volume and `EV` to one `'both'` row (`sideFactor = 2`) at equal weight and reps.
4. **Logging units (`repEquiv`, `RES-001` §5.5 / `OC-05`)**:
   - `loggingUnit = exercise.equivalenceFactors.loggingUnit ?? 'reps'`.
   - `computeRepEquiv(exercise, set)`: `set.reps` for `'reps'`; `set.reps / 10` for `'seconds'` (holds: e.g., `60s` plank → `6.0`, `EV = 288.0 kg-eq` at `75 kg` BW) and `'meters'` (carries: e.g., `40m` farmers carry at `25 kg/hand` → `4.0`, `EV = 210.0 kg-eq`), eliminating `10×` inflation.
   - Non-rep exercises are excluded from Epley e1RM and PRs (via `estimateE1rm` / `estimateDynamicismE1rm` returning `null`).
5. **Relative intensity factor (`φ_int ∈ [0.50, 1.15]`)**:
   - **Priority 1 (`rpe` or `rir` present)**: `rpeEff = set.rpe ?? (10 - set.rir)`; `φ_int = clamp(1.0 + 0.075 * (rpeEff - 8.0), 0.55, 1.15)` (`RPE 8 === RIR 2 === 1.000`, `RPE 10 === 1.150`).
   - **Priority 2 (`loggingUnit === 'reps'` and `refE1rmKg > 0`)**: compute bilateral-equivalent `mBilat = (exercise.laterality === 'unilateral' ? 2 : 1) * baseMass`, `e1rmEff = estimateDynamicismE1rm(mBilat, set.reps, 'reps')`, then `φ_int = clamp(0.50 + 0.50 * Math.min(e1rmEff / refE1rmKg, 1.30), 0.50, 1.15)`. Warm-up sets at `50%` of baseline automatically receive `φ_int = 0.750` (`37.5%` combined EV of a working set).
   - **Fallback**: `1.00` for non-rep lifts without `rpe`/`rir` or when `refE1rmKg` is `null`.
6. **Set & Exercise Volume**:
   - `computeSetEffortVolume = 0` when `!completed || reps < 1`, else `mEffKg * repEquiv * kappa * phiInt`.
   - `computeExerciseRawVolumeKg = sum(mEffKg * reps)` over completed sets with `reps >= 1` (ensures calisthenics workouts never show `0` volume; note `reps` is used for raw display volume matching `RES-003` §2.2, while `repEquiv` is used for `EV`).
   - `computeExerciseEffortVolume = sum(computeSetEffortVolume(...))`.
7. **Muscle Overlap (`μ(a, b) ∈ [0, 1]`)**:
   - Weighted Jaccard over `primaryMuscles` (`1.0`) and `secondaryMuscles` (`0.4`, primary takes precedence if duplicated).
8. **Superset Equivalence Helper (`evaluateSupersetEquivalence`, `FR-RTN-003` readiness)**:
   - Computes `c_μ = maxPairOverlap >= 0.25 ? 0.10 : 0.05`.
   - `densityMultiplier = clamp(1.0 + c_μ * clamp((90 - intraSetRestSeconds) / 90, 0, 1), 1.0, 1.10)`.
   - `proposedEffortVolumeKg = densityMultiplier * (evB + evC)`, `deltaPct = (proposed - original) / original`, `passed = Math.abs(deltaPct) <= 0.15`. (When `original <= 0`, handles safely without `NaN`.)

### 4.3 Rational Hill Curve, Cold Start & Exact Rollups (`scoring.ts`)

1. **Pure Rational Hill Curve**:
   - `scoreFromEffortRatio(ratio)`: returns `0` if `!Number.isFinite(ratio) || ratio <= 0`, else `100 * ratio * ratio / (ratio * ratio + 0.25)`.
   - Anchors: `R = 0.00 → 0.00`, `R = 0.50 → 50.00`, `R = 1.00 → 80.00` (parity), `R = 1.50 → 90.00`, `R = 2.00 → 94.12`.
2. **Exact Integer Storage & Drift-Free Rollups (`FR-DAT-004`)**:
   - `round2(value) = Math.round(value * 100) / 100`.
   - `toScoreBps(score) = clamp(Math.round(clamp(score, 0, 100) * 100), 0, 10000)`.
   - `computeAverageDynamicism(liveScoresBps, retainedSlices = [])`:
     - Sums integer `liveScoresBps` and `retained.dynamicismScoreSumBps`; counts `N = liveScoresBps.length + sum(retained.dynamicismScoreCount)`.
     - Returns `null` when `N === 0` (Dashboard renders `"—"`), else `sumBps / (100 * N)`.
     - Verified invariant: pruning 50 sessions into `RetainedRoutineMetrics` + 5 live sessions produces `0.00` drift vs. 55 live sessions.
3. **Prior History Window & Baseline Resolution**:
   - Filters `historyWindow` strictly to `status === 'completed' && completedAt !== null && completedAt < session.completedAt` (ISO/epoch comparison), bounded to the last `90 days` or `12` matching sessions (newest first, capped at `12`).
   - **Cold-start tiers**:
     - **`S0` (`0` completed sessions overall)**: no session score; Dashboard shows `0` volume, `0` sessions, unfilled `M–S` rings, and `"—"` for `AVG DYNAMICISM`.
     - **`S1` (`0` prior completed sessions when scoring session 1)**: `coldStartTier = 1`, `isColdStartBaseline = true`, `effortScore = round2(80 * Math.min(1, totalCompletedSets / 3))` (`1 set → 26.67`, `2 sets → 53.33`, `3+ sets → 80.00`), `effortRatio = 1.0` (or `0` when `0` completed sets).
     - **`S2` (`1` prior completed session)**: `coldStartTier = 2`, `isColdStartBaseline = true`; applies calibration damping `R_damped = Math.max(0, 1.0 + 0.75 * (R_raw - 1.0))` before `scoreFromEffortRatio`.
     - **Steady State (`>= 2` prior completed sessions, `coldStartTier = 3` or per-exercise resolution)**:
       - **Tier 1 (`n_e >= 2`)**: EWMA (`α = 0.35`, newest weighted highest) of prior `EV_e` and transferred/direct reference `e1RM_ref` (`max` or EWMA bilateral-equivalent e1RM of working reps).
       - **Tier 2 (`n_e < 2`)**: If `shuffleMetadata.changes` maps `proposedExerciseId = e` from `originalExerciseId = a` with prior baseline `EV_base(a)`, transfer `EV_base(a)` (blending `0.5 * EV_e_prior + 0.5 * EV_base(a)` if `n_e === 1`) and transfer `e1RM_ref(e) = e1RM_ref(a) * (κ_a / κ_e)`; otherwise fall back to the median `EV_base` across prior exercises sharing `e.movementPattern`.
4. **Session Aggregation & `+15%` Unmatched Bonus Cap (`FR-LOG-006`)**:
   - Planned exercises (from `shuffleMetadata.changes` / session plan) remain in `EV_plan_base` even if skipped (`0` completed sets), preventing score inflation by deleting hard lifts.
   - Voluntary extras with Tier 1/2 history join both numerator and denominator.
   - Brand-new unmatched extras without history contribute `min(EV_bonus_unmatched, 0.15 * EV_plan_base)` to the numerator only.
   - `R_session = (sum_plan_and_matched_EV + min(EV_bonus_unmatched, 0.15 * EV_plan_base)) / sum_plan_and_matched_EV_base`.
   - `score = round2(scoreFromEffortRatio(R_session))`, `scoreBps = toScoreBps(score)`, with `breakdown.effortScore = score` and full `DynamicismBreakdown` telemetry (`P0` omits `P1` freshness penalty/bonus fields or keeps them undefined).
5. **Chronological Replay (`recomputeSessionHistory`)**:
   - Given `sessions`, `exercisesById`, and `bodyweightKg`, sorts completed sessions **oldest → newest** (`completedAt ASC, startedAt ASC, id ASC`), recomputes each session's `totalVolumeKg`, `dynamicismScore`, and `dynamicismBreakdown` strictly using prior recomputed sessions as its `historyWindow`, and returns updated sessions preserving deterministic ordering. Used after historical edit/delete (`FR-DYN-005`).
   - Performance target: `<= 25 ms` per session (`FR-DYN-002` AC #1).

### 4.4 Weekly Streak & Volume Formatting (`streak.ts`)

- `computeWeeklyStreakDays(completedSessions, nowIso)`:
  - Determines the **UTC Monday `[00:00:00.000Z]` through Sunday `[23:59:59.999Z]`** week containing `nowIso`.
  - Returns `{ activeDays: readonly boolean[7], completedCount: number }` with index `0 = Monday ... 6 = Sunday`. Multiple sessions on the same UTC calendar day keep that day `true` while incrementing `completedCount` for each completed session in that week.
  - Pure UTC math only — zero local-timezone drift or zero-arg `new Date()`.
- `formatDashboardVolume(totalVolumeKg, unitSystem)`:
  - Converts strictly at presentation boundary using `kgToLb` when `unitSystem === 'lb'`, rounds to nearest integer for clean tabular tray display, and inserts locale-independent thousands separators (e.g., `142,800` / `0`).

### 4.5 Public Exports (`src/domain/dynamicism/index.ts` → `src/domain/index.ts`)

- `equivalence.ts`: `clamp`, `computeKappa`, `computeEffectiveMassKg`, `computeRepEquiv`, `computeIntensityFactor`, `computeSetEffortVolume`, `computeExerciseRawVolumeKg`, `computeExerciseEffortVolume`, `computeMuscleOverlap`, `evaluateSupersetEquivalence`.
- `scoring.ts`: `scoreFromEffortRatio`, `round2`, `toScoreBps`, `computeAverageDynamicism`, `computeSessionTotalVolumeKg`, `scoreSessionDynamicism`, `recomputeSessionHistory`.
- `streak.ts`: `computeWeeklyStreakDays`, `formatDashboardVolume`.

---

## 5. Repositories, Service & DI Container (`src/data/`)

### 5.1 `SqliteSessionRepository` (`src/data/sqlite/SqliteSessionRepository.ts`)

Implements `SessionRepository` over driver-agnostic `SqlExecutor`:

- **Integer storage fidelity**: `logged_sets.weight_grams = kgToGrams(set.weightKg)` (prefers `set.weightGrams` when present and valid integer), `workout_sessions.total_volume_grams = kgToGrams(session.totalVolumeKg)`, `workout_sessions.dynamicism_score_bps = session.dynamicismScore === null ? null : toScoreBps(session.dynamicismScore)`.
- **`save(session)`**: Executes atomically inside `withTransaction`: upserts `workout_sessions`, deletes/replaces `session_exercises` and child `logged_sets` preserving `order_index` and `set_index`, and serializes optional `dynamicismBreakdown` and `shuffleMetadata` JSON columns cleanly (`NULL` when absent). When `status === 'completed'` and `dynamicismScore !== null`, writes or replaces the matching `scope = 'session'` row in `dynamicism_records` using integer `score_bps` and `effort_equivalent_volume_grams`.
- **`getById(id)`**: Hydrates `WorkoutSession` with ordered `exercises[]` and `sets[]`, omitting optional fields (`rpe`, `rir`, `side`, `dynamicismBreakdown`) when SQL columns are `NULL`.
- **`getActiveSession()`**: Returns the newest `status = 'in_progress'` session ordered `started_at DESC, id DESC`, or `null`.
- **`listCompleted(query?)`**: Queries `status = 'completed'` with optional `routineId`, `exerciseId` (`EXISTS` subquery on `session_exercises`), `limit`, and `offset`, ordered deterministically `completed_at DESC, started_at DESC, id DESC`.
- **`delete(id)`**: Deletes `workout_sessions` row (cascades `session_exercises` and `logged_sets` via `ON DELETE CASCADE`) and removes its `scope = 'session'` `dynamicism_records` row inside `withTransaction`.
- **`listRetainedMetrics()`**: Reads `retained_routine_metrics` ordered `pruned_at DESC, id ASC`, parsing `best_e1rm_by_exercise_json` and converting `total_volume_grams` via `gramsToKg`.

### 5.2 `InMemorySessionRepository` (`src/data/memory/InMemorySessionRepository.ts`)

Mirrors exact `SessionRepository` semantics for Expo Web and native SQLite fallback: defensive cloning/freezing on read & write, exact `weightGrams` / `scoreBps` round-trip fidelity, identical `completedAt DESC, startedAt DESC, id DESC` sorting, `routineId`/`exerciseId`/`limit`/`offset` filtering, and cascade cleanup.

### 5.3 `LocalDynamicismService` (`src/data/LocalDynamicismService.ts`)

Implements `DynamicismService` from `src/data/services.ts` strictly by delegating to pure domain functions:
- `computeSessionScore(input)` → `Promise.resolve(scoreSessionDynamicism(input))`
- `computeDashboardAverage(liveSessionScoresBps, retainedSlices)` → `Promise.resolve(computeAverageDynamicism(liveSessionScoresBps, retainedSlices))`
- `evaluateSupersetEquivalence(input)` → `Promise.resolve(evaluateSupersetEquivalence(input))`

### 5.4 `AppDataContainer` (`src/data/container.tsx`) & Exports (`src/data/index.ts`)

- Extend `AppDataContainer` with `readonly sessions: SessionRepository;` and `readonly dynamicism: DynamicismService;`.
- Wire `SqliteSessionRepository` + `LocalDynamicismService` on native SQLite init and `InMemorySessionRepository` + `LocalDynamicismService` on web / fallback.
- Export `SqliteSessionRepository`, `InMemorySessionRepository`, and `LocalDynamicismService` from `src/data/index.ts`.

---

## 6. Zustand Store (`src/store/useHistoryStore.ts`)

Strictly repository-mediated (zero SQLite imports, zero `react-native` runtime imports, zero raw color literals). Re-exported from `src/store/index.ts` alongside `usePreferencesStore` and `useRoutineStore`.

### State & Actions (`HistoryStoreState`)

- `completedSessions: readonly WorkoutSession[]` (newest first)
- `retainedMetrics: readonly RetainedRoutineMetrics[]`
- `hydrated: boolean`
- `sessionRepo: SessionRepository | null`
- `exerciseRepo: ExerciseRepository | null`
- `hydrate(sessionRepo, exerciseRepo)`: binds repos, loads `listCompleted()` + `listRetainedMetrics()`, sets `hydrated: true` with stale-request guard matching `usePreferencesStore` / `useRoutineStore`.
- `refresh()`: reloads `completedSessions` and `retainedMetrics` (no-op if unhydrated).
- `saveSessionAndRecompute(session, bodyweightKg?)`:
  1. Persists `session` via `sessionRepo.save(session)`.
  2. Reloads completed sessions from `sessionRepo.listCompleted()`.
  3. Loads exercise map (`exerciseRepo.listAll()`) and runs `recomputeSessionHistory(allCompleted, exercisesById, bodyweightKg)`.
  4. Persists every session whose `totalVolumeKg`, `dynamicismScore`, or `dynamicismBreakdown` changed back through `sessionRepo.save(...)`.
  5. Reloads / sets `completedSessions` (newest first) so Dashboard and History reflect exact recomputed metrics synchronously on next render.
- `deleteSessionAndRecompute(sessionId, bodyweightKg?)`:
  1. Deletes via `sessionRepo.delete(sessionId)`.
  2. Reloads remaining completed sessions, runs `recomputeSessionHistory`, persists changed downstream rows, and updates `completedSessions`.

### Pure Selectors

- `selectTotalVolumeKg(state)`: sums `session.totalVolumeKg` across `completedSessions` plus `retained.totalVolumeKg` across `retainedMetrics`.
- `selectTotalSessions(state)`: `completedSessions.length + sum(retained.totalSessions)`.
- `selectAverageDynamicism(state)`: collects `toScoreBps(s.dynamicismScore)` for every live session with non-null `dynamicismScore`, calls `computeAverageDynamicism(liveScoresBps, retainedMetrics)`, returning `number | null` (`null` on `S0`).

---

## 7. Screens & B1 Visual Hierarchy (`app/`)

All screens obey **B1 — Stealth + Surgical Emerald (`DES-001` Theme Kit `v1.2.0`)**: zero raw `#hex`/`rgb`/`rgba`/`hsl` literals, zero SQLite imports, `tabular-nums` on every metric/timer/date count, `maxFontSizeMultiplier={1.5}`, `>= 44×44 pt` (iOS) / `>= 48×48 dp` (Android) hit targets, `accessibilityRole`, `accessibilityLabel`, and `testID`.

### 7.1 Dashboard (`app/(tabs)/index.tsx` — matching `01-dashboard.png`)

1. **Header**: `Dashboard` (`screenTitle`) on the left, monochrome Settings gear icon button on the right (`router.push('/(tabs)/settings')`).
2. **Weekly Streak Card (FIRST card)**: `SurfaceCard` containing `WEEKLY STREAK` uppercase `microLabel` on left, workout count caption (`N workout` / `N workouts`, `tabular-nums`) on right, and 7 evenly spaced labelled day columns (`M T W T F S S`). Active days render filled `accent.primary` circles with `accent.onPrimary` checkmarks (`progressFill`); inactive days render `track.inactive` unfilled rings. On `S0`, shows `0 workouts` and 7 unfilled rings.
3. **Compact 3-Column Stats Tray (SECOND card)**: Single `SurfaceCard` separated by vertical `1px border.hairline` rules (NO separate full-width hero Dynamicism status-bar card!):
   - **`TOTAL VOLUME`**: monochrome dumbbell icon (`icon.default`), integer value formatted with `formatDashboardVolume(totalVolumeKg, unitSystem)` + unit suffix (`lb` or `kg`), `TOTAL VOLUME` `microLabel`.
   - **`SESSIONS`**: monochrome layers icon (`icon.default`), integer `selectTotalSessions(state)`, `SESSIONS` `microLabel`.
   - **`AVG DYNAMICISM`**: kinetic icon + numeric integer `Math.round(avg)` (or `"—"` in `text.muted` on `S0`). Color bound strictly via `getDynamicismColor(avg, mode)` → `accent.primary` (`>= 50`) or `status.caution` (`< 50`).
4. **`ROUTINES` Section**: Replaces "Up Next" — lists **all** user routines from `useRoutineStore`.
   - Empty state cleanly invites creating a routine via `+ New` (`router.push('/routines/new')`).
   - Each routine card shows routine name, exercise count, concise last-session relative age (`formatRelativeDaysAgo`), emerald-bordered dark/surface `Shuffle` pill (`ShuffleButton` → `/shuffle/[id]`, disabled when `0` slots), and stark primary `Start` pill (`PrimaryButton` → `/routines/[id]` until `04-workout-logging` connects `/workout/active`).
5. **Hydration**: Safely hydrates `useRoutineStore` and `useHistoryStore` on mount if unhydrated (`!hydrated || repo !== data.*`), passing `preferences.unitSystem` for display conversion.

### 7.2 Routines Tab Live Metadata (`app/(tabs)/routines.tsx`)

Targeted update only (preserving zero `Templates` tab / zero inline Starter Templates):
- Replace placeholder `Last session: — · Last shuffle: —` and `—` `DYN` readout using `useHistoryStore.completedSessions` filtered by `sourceRoutineId === routine.id`:
  - `Last session`: `formatRelativeDaysAgo(latestCompletedAt, nowIso)`.
  - `Last shuffle`: `formatRelativeDaysAgo(latestShuffledCompletedAt, nowIso)` (`shuffleMetadata !== null`).
  - `DYN` micro-score: latest session's integer score colored via `getDynamicismColor(score, mode)` (`accent.primary` `>= 50`, `status.caution` `< 50`), or `"—"` in `text.muted` when none exist.

### 7.3 History Browser (`app/(tabs)/history.tsx` — matching `06-summary-history.png` lower list)

- Hydrates `useHistoryStore` and `useRoutineStore` on mount cleanly.
- `ScreenHeader` `History` + horizontal routine filter chip strip (`All` + distinct routines present in completed history, including `"Deleted Routine"` for `sourceRoutineId === null` when routine-filtered or shown inline).
- **Virtualized `FlatList`** (`NFR-PERF-004` smooth scrolling for `1,000+` sessions) of completed sessions newest first.
- Each row card mirrors `06-summary-history.png` B1 anatomy:
  - Routine name (or `"Quick Session"` / `"Deleted Routine"` when `sourceRoutineId === null`) + optional neutral monochrome `Shuffled` pill when `shuffleMetadata !== null`.
  - Metadata line (`tabular-nums`): formatted date · elapsed duration (`completedAt - startedAt`) · total volume converted via `kgToLb` / `unitSystem`.
  - Trailing Dynamicism micro-score (`Math.round(score)` over `DYN` `microLabel`), colored via `getDynamicismColor(score, mode)` (`>= 50` emerald, `< 50` caution orange, `"—"` if null).
  - Tapping navigates to `/history/[sessionId]`.
- Clean `S0` empty state card when zero completed sessions exist.

### 7.4 Session Detail, Edit & Delete (`app/history/[sessionId].tsx` — `FR-DYN-005`)

- Back header with session title/date and **`Delete Session`** action opening a confirmation modal whose destructive confirm button uses `status.destructive` (`SecondaryButton variant="destructive"`). Confirming invokes `deleteSessionAndRecompute(id, bodyweightKg)` and navigates back.
- **3-Column Summary Tray**: `DURATION | VOLUME | DYNAMICISM` (colored via `getDynamicismColor`), plus neutral monochrome `Shuffled` pill when applicable.
- **Editable Completed Exercises & Sets**: Lists every `SessionExercise` and `LoggedSet` with numeric inputs for weight (displayed in active `unitSystem`, converted via `lbToKg` to canonical `weightKg` on save without mutating untouched sets!), reps (integer), optional completion toggle, and zero `setType` / `tempo` fields. `10×` UI unit toggling preserves stored `weightKg` identically (`FR-DAT-002`).
- **`Save Changes` primary pill (`PrimaryButton`)**: validates finite non-negative weights and non-negative integer reps, constructs updated `WorkoutSession`, invokes `saveSessionAndRecompute(updated, bodyweightKg)` so both the edited session and every downstream session's Dynamicism score/volume recompute deterministically, updates Dashboard & History synchronously, and shows concise confirmation or returns.
- Missing/invalid `sessionId` renders a clean B1 not-found state with back navigation.

---

## 8. `EVAL-DYN-001` Calibration Gate & `FR-DAT-002` Invariants

Per `ADR-003` §4 and `docs/BRD.md` §8.4, `evals/datasets/dynamicism-golden.json` and `evals/run-evals.ts` enforce **`>= 95%` pass rate** across `P0` golden cases (`DYN-G01..G12`, `DYN-G20`), verifying:

- **Parity & cross-shuffle equivalence**: `IBP 1,000 lb` (`80.00`), `LMP_1A 500 lb` no-RPE (`79.92`) & `RPE 8 === RIR 2` (`79.94`), under-effort `350 lb` (`58.49`), progressive `600 lb` (`87.39`), `LMP_2H 500 lb` (`70.89`) & `591 lb` (`79.97`), and `±10%` `κ` perturbation staying within `±5.0 pt` of `80.0`.
- **Unit, load & symmetry safety**: unilateral `left + right === both`, over-assisted pull-up clamping cleanly to `0.0 kg` (zero `NaN`), `10×` `kg ↔ lb` toggle yielding `0` drift in `weightKg` and `scoreBps`, `60s` plank (`repEquiv = 6.0`, `EV = 288.0 kg-eq`) and `40m` farmers carry (`repEquiv = 4.0`, `EV = 210.0 kg-eq`) excluded from Epley e1RM.
- **Cold-start, anti-padding & rollup continuity**: `S0 → null`, `S1(1) = 26.67`, `S1(3+) = 80.00`, `S2` damped within `(undamped, 80]`; skipped half-squat + `1,000 EV` unmatched curls capped at `R <= 0.650` (`score <= 63.00`); `50` pruned + `5` live `scoreBps` rollup matching `55` live with `0.00` drift.
- **Warm-up auto-dampening & endurance taper**: `50%` e1RM warm-up receives `φ_int = 0.750` (`37.5%` EV) without any `setType` tag; `30+` reps capped at `m_rep = 1.7500`.

*Note: `P1` golden cases `DYN-G13..G19` (freshness trajectories `T1`–`T8` and superset validator `±15%` runtime integration) remain documented in `ADR-003` and activate when `FR-DYN-003`/`FR-RTN-003` ship.*
