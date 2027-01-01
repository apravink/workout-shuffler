# Specification: Exercise Library & Vendored SVG Media (`01-exercise-library`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec ID** | `01-exercise-library` |
| **Phase** | `P0` Core Data & Media Module (Unblocks specs `03`, `04`, `05`, `06a`) |
| **Status** | Ready for Implementation |
| **Authoring Date** | `2027-01-01` |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.4.0`) |
| **Architecture ADR** | [`docs/architecture/ADR-002-exercise-catalog-media-pipeline.md`](../../docs/architecture/ADR-002-exercise-catalog-media-pipeline.md) (`ADR-002`) |
| **Upstream Spec** | [`specs/00-foundation-platform/spec.md`](../00-foundation-platform/spec.md) (`00-foundation-platform`) |
| **Design Kit & Completed Asset Gates** | [`docs/design/design-spec.md`](../../docs/design/design-spec.md) · [`docs/design/tokens.json`](../../docs/design/tokens.json) (`DES-001` Theme Kit `v1.2.0`, `exerciseMuscleHighlight` role) · `DES-003` (**COMPLETE**) · `DES-004` (**COMPLETE**) |
| **Research Inputs** | [`docs/research/starter-routines-catalog.md`](../../docs/research/starter-routines-catalog.md) (`RES-001`, `OC-01`–`OC-06`) · [`docs/research/dynamicism-metric-design.md`](../../docs/research/dynamicism-metric-design.md) (`RES-003`, `EquivalenceFactors`, `OD-05`) |
| **Covered Requirements** | `FR-LIB-001`, `FR-LIB-002`, `NFR-PERF-005` *(plus supporting `NFR-PERF-004`, `NFR-REL-001`, `NFR-REL-002`, `NFR-SAFE-002`, `NFR-A11Y-001`–`004`, `NFR-PLAT-002`, `NFR-PLAT-004`, `EVAL-NOV-001`)* |
| **Test Plan** | [`test-plan.md`](test-plan.md) |

### Post-Wave A Media Baseline (`DES-003` & `DES-004` COMPLETE)

Following completion of Wave A, the vendored exercise asset baseline under `assets/exercises/` is fully uniform and ready for bundling:

- **`97 / 97` covered `P0` exercises** (`U_MVP = 64` + `S_swap = 33`, `0` missing slugs).
- **`287` transparent `.svg` files** (`83 × 3` `workout_guide` + `4 × 2` `everkinetic` + `10 × 3` `DES-003` authored SVGs) and **`0` `.webp` files** (temporary `RepDB` WebP fills fully retired; zero `RepDB` runtime credit or tile-containment fallback remains active).
- Every SVG wraps its base silhouette inside `<g id="silhouette" fill="currentColor">` (with hardcoded `#fff` stripped) **after** the semantic highlight group `<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight" fill="var(--exercise-muscle-accent, currentColor)">` so primary muscles render cleanly beneath silhouette linework (painter's order).
- [`docs/design/tokens.json`](../../docs/design/tokens.json) (`$schemaVersion: "1.2.0"`) authorizes `"exerciseMuscleHighlight"` as the 8th `accentBudget.allowedAccentRoles` entry, and `src/theme/tokens.ts` exports it on `AccentRole`.
- [`package.json`](../../package.json) already enforces `check:assets` with `--strict-svg-only --require-muscle-layer` (`node scripts/check-assets.mjs --strict-svg-only --require-muscle-layer`) and already includes `react-native-svg` (`15.16.2`).

---

## 2. Scope, Non-Goals & Removed Concepts

### In Scope (`01-exercise-library`)

1. **Canonical `C_P0 = 97` Catalog Dataset (`src/data/catalog.p0.json`)** matching `assets/exercises/manifest.json` 1:1 with validated `RES-003` `EquivalenceFactors`, `loggingUnit`, normalized muscle tags, aliases, and `substitutionEdges[]`.
2. **Pure-TS Catalog Logic (`src/domain/catalog.ts`)** providing `validateCatalogIntegrity`, multi-facet alias `searchExercises` (`< 50 ms` on `<= 500` exercises), `getCatalogFilterOptions`, and `isNonRepExercise`.
3. **Exercise Repositories & Idempotent Seeder (`src/data/`)**: `InMemoryExerciseRepository`, `SqliteExerciseRepository` (over driver-agnostic `SqlExecutor`), and `seedCatalog.ts`.
4. **SVG Bundle Generator & Wrapper (`scripts/build-svg-bundle.mjs`, `src/data/svgFrames.json`, `src/data/svgFrames.ts`)** packaging all `287` SVGs deterministically with CI drift detection (`--check`).
5. **Reusable Motion Thumbnail Component (`src/ui/ExerciseMediaFrame.tsx`)** rendering via `react-native-svg` `SvgXml` with dynamic `currentColor` + `--exercise-muscle-accent` token binding, `2–3` frame cycling, OS `Reduce Motion` static `frame-1` hold, and tap-to-advance.

### Explicit Non-Goals (Deferred to Later Specs)

- **Custom exercise creation/editing (`FR-LIB-003`, `P2`)**: `isCustom` remains optional/false in `P0`.
- **Simplified Exercise Detail View (`FR-LIB-004`, `P1`)**: Consumes `ExerciseMediaFrame` once scheduled; screen itself is out of scope here.
- **Online CDN catalog expansion & bounded `<= 100 MB` disk LRU cache (`FR-LIB-005`, `P1`)**: `MediaFrame.format` retains `'svg' | 'webp' | 'png'` in `src/domain/types.ts` for forward compatibility, but `P0` ships local SVGs only with zero network fetches (`NFR-REL-001`).
- **Full Library browser modal/screen UI** (wired into Routine Editor / `+ Add Exercise` in specs `03` and `04`).
- **Starter template routine JSON definitions** (owned by `03-routine-management`, referencing IDs from `catalog.p0.json`).

### Zero Removed Concepts (`BRD-001 v1.4.0` Guardrail)

The catalog JSON schema, domain validators, repository contracts, SQLite persistence, and UI props MUST contain **zero** occurrences of concepts removed from `BRD-001 v1.4.0`:

| Prohibited Concept | Forbidden Keys / Symbols (Examples) |
| --- | --- |
| Equipment profiles | `EquipmentProfile`, `equipmentProfile`, `equipmentProfiles`, `gymProfiles` |
| Injury / joint-stress exclusions | `injuries`, `injuryExclusions`, `jointStress`, `contraindications`, `excludedExercises`, `avoidJoints` |
| Set-type selectors | `setType`, `setTypes`, `warmUp`, `dropSet`, `failureSet` |
| Tempo & technique-cue essays | `tempo`, `eccentricSeconds`, `concentricSeconds`, `techniqueCues`, `formCues`, `instructions` |
| Other removed `BRD` concepts | User-selected shuffle modes, per-pair rationale prose, routine archive/restore, BYOK API keys, cardio/GPS fields |

*Clarification*: `Exercise.equipment` is strictly a single flat string tag used solely for search and facet filtering (`FR-LIB-002`).

---

## 3. Target Implementation File Layout

Existing `src/domain/types.ts`, `src/data/repositories.ts`, `src/data/migrations/0001_initial.ts`, `src/data/migrations/types.ts`, and `src/theme/tokens.ts` remain the authoritative upstream contracts.

```text
workout-shuffler/
├── .prettierignore                                # Add `src/data/svgFrames.json` (keep compact bundle)
├── package.json                                   # Add `build:svg-bundle` & `check:svg-bundle` scripts
├── scripts/
│   ├── build-svg-bundle.mjs                       # Zero-dep Node 22 ESM bundler + `--check` drift gate
│   └── __tests__/
│       └── build-svg-bundle.test.mjs              # Negative & drift-check fixture tests (Vitest or Node)
├── src/
│   ├── domain/
│   │   ├── catalog.ts                             # Pure-TS validator, alias search, filter helpers
│   │   ├── index.ts                               # Re-export `./catalog`
│   │   └── __tests__/
│   │       ├── catalog.validation.test.ts         # Layer 1 validator & removed-concepts tests
│   │       ├── catalog.search.test.ts             # Layer 1 alias, AND-facet, ranking, < 50ms perf test
│   │       └── catalog.property.test.ts           # Layer 2 fast-check properties (>= 1,000 runs)
│   ├── data/
│   │   ├── catalog.p0.json                        # Canonical C_P0 = 97 exercise dataset
│   │   ├── svgFrames.json                         # Generated compact 287-SVG lookup map
│   │   ├── svgFrames.ts                           # Typed XML lookup + theme color binding helper
│   │   ├── inMemoryExerciseRepository.ts          # Pure async in-memory ExerciseRepository adapter
│   │   ├── sqliteExerciseRepository.ts            # SqlExecutor-backed ExerciseRepository adapter
│   │   ├── seedCatalog.ts                         # Transactional, FK-safe, idempotent catalog seeder
│   │   ├── index.ts                               # Re-export repos, seedCatalog, svgFrames helpers
│   │   └── __tests__/
│   │       ├── catalog.p0.integrity.test.ts       # Dynamic manifest parity, RES-003 bounds, graph, no-removed-concepts
│   │       ├── sqliteExerciseRepository.test.ts   # Real node:sqlite repo + seedCatalog integration tests
│   │       ├── inMemoryExerciseRepository.test.ts # Single smoke test verifying InMemory parity
│   │       └── svgFrames.test.ts                  # Frame resolution + resolveSvgFrameColors tests
│   └── ui/
│       ├── ExerciseMediaFrame.tsx                 # react-native-svg SvgXml thumbnail & frame cycler
│       └── __tests__/
│           └── ExerciseMediaFrame.test.tsx        # Layer 4 RNTL component & a11y suite
```

*Repository alignment notes*:
- `src/data/migrations/types.ts` defines `SqlExecutor.withTransaction<T>(fn)` (use `withTransaction`, not `transaction`).
- `src/theme/tokens.ts` exports `getTheme(mode)`, `darkTheme`, `lightTheme`, and `AccentRole` (including `'exerciseMuscleHighlight'`). No `ThemeProvider` exists in `src/theme/` yet; `ExerciseMediaFrame` consumes `getTheme(themeMode)` directly with an optional `theme?: Theme` / `themeMode?: ThemeMode` prop defaulting to `'dark'`.
- `eslint.config.mjs` already enforces domain purity on `src/domain/**`, bans SQLite imports on `src/ui/**`, and applies `workout-shuffler/no-raw-color-literals` on both `src/data/**` and `src/ui/**`.

---

## 4. Canonical `C_P0 = 97` Catalog Dataset (`src/data/catalog.p0.json`)

Top-level JSON structure is a JSON array of exactly `97` `Exercise` objects conforming verbatim to `Exercise` in [`src/domain/types.ts`](../../src/domain/types.ts) (sorted lexicographically by `id` for clean git diffs and deterministic iteration).

### 4.1 Exact Manifest 1:1 Parity & Pattern Distribution

Every exercise entry MUST match [`assets/exercises/manifest.json`](../../assets/exercises/manifest.json) 1:1 on:
- **`id`** === manifest slug key (`97` total: **`U_MVP = 64`** + **`S_swap = 33`**).
- **`movementPattern`** === manifest `pattern`.
- **`mediaFrames.length`** === manifest `frames.length` (`2` frames on the `4` Everkinetic lifts; `3` frames on the `83` `workout_guide` + `10` `DES-003` lifts; total = **`287`** frames).
- **`mediaFrames[i]`** === `{ frameIndex: frame.frameIndex, uri: frame.path, format: 'svg', width, height }` (`uri` uses the exact relative POSIX path `<slug>/frame-<frameIndex>.svg`, serving identically as the `svgFrames.json` key and `exercise_media_frames.uri`). `width`/`height` are `512` for normalized `512×512` SVGs (matching the SVG `viewBox` dimensions).
- **`isBundled`**: `true` on all `97` entries; **`isCustom`**: omitted (or `false`).

**Movement Pattern Counts (Every Pattern `>= 5` for `EVAL-NOV-001`)**:

| `movementPattern` | Total | `u_mvp` | `s_swap` | Exact Canonical Slugs (`C_P0 = 97`) |
| --- | :---: | :---: | :---: | --- |
| `isolation` | `19` | `12` | `7` | `barbell_curl`, `cable_fly`, `cable_lateral_raise`, `db_curl`, `db_lateral_raise`, `db_shrug`, `hammer_curl`, `incline_db_curl`, `leg_extension`, `lying_leg_curl`, `overhead_tricep_ext`, `pec_deck`, `rear_delt_fly`, `reverse_pec_deck`, `seated_calf_raise`, `seated_leg_curl`, `skull_crusher`, `standing_calf_raise`, `tricep_rope_pushdown` |
| `hinge` | `15` | `11` | `4` | `back_extension`, `barbell_hip_thrust`, `cable_pull_through`, `conventional_deadlift`, `db_romanian_deadlift`, `deficit_deadlift`, `good_morning`, `hang_power_clean`, `kettlebell_swing`, `nordic_hamstring_curl`, `romanian_deadlift`, `single_leg_rdl`, `stiff_leg_deadlift`, `sumo_deadlift`, `trap_bar_deadlift` |
| `horizontal_push` | `12` | `10` | `2` | `barbell_bench_press`, `cable_chest_press`, `close_grip_bench`, `db_bench_press`, `dip`, `floor_press`, `incline_barbell_bench`, `incline_db_bench`, `landmine_press`, `machine_chest_press`, `pause_bench_press`, `push_up` |
| `horizontal_pull` | `10` | `7` | `3` | `band_pull_apart`, `barbell_bent_over_row`, `cable_face_pull`, `chest_supported_row`, `inverted_row`, `machine_row`, `pendlay_row`, `seated_cable_row`, `single_arm_db_row`, `t_bar_row` |
| `core` | `9` | `6` | `3` | `ab_wheel_rollout`, `cable_crunch`, `cable_woodchopper`, `dead_bug`, `hanging_leg_raise`, `med_ball_rotational_slam`, `med_ball_slam`, `pallof_press`, `plank` |
| `squat` | `8` | `6` | `2` | `barbell_back_squat`, `barbell_front_squat`, `goblet_squat`, `hack_squat`, `high_bar_pause_squat`, `leg_press`, `safety_bar_squat`, `zercher_squat` |
| `vertical_push` | `7` | `4` | `3` | `arnold_press`, `db_shoulder_press`, `half_kneeling_landmine_press`, `machine_shoulder_press`, `overhead_press`, `push_press`, `standing_db_press` |
| `vertical_pull` | `7` | `4` | `3` | `assisted_pull_up`, `chin_up`, `lat_pulldown`, `neutral_grip_pulldown`, `pull_up`, `straight_arm_pulldown`, `weighted_pull_up` |
| `lunge` | `5` | `2` | `3` | `bodyweight_reverse_lunge`, `bulgarian_split_squat`, `reverse_lunge`, `step_up`, `walking_lunge` |
| `carry` | `5` | `2` | `3` | `farmers_carry`, `kb_rack_carry`, `suitcase_carry`, `trap_bar_carry`, `zercher_carry` |
| **Total** | **`97`** | **`64`** | **`33`** | **`97/97` covered · `287` SVGs · `0` WebPs** |

### 4.2 Normalized Muscle & Equipment Taxonomies

- **`primaryMuscles[]` & `secondaryMuscles[]`**: Use lowercase `snake_case` canonical muscle identifiers (`chest`, `upper_back`, `lats`, `traps`, `lower_back`, `shoulders`, `front_delts`, `side_delts`, `rear_delts`, `biceps`, `triceps`, `forearms`, `abs`, `obliques`, `core`, `quads`, `hamstrings`, `glutes`, `adductors`, `calves`, `hip_flexors`). Each exercise MUST declare `primaryMuscles.length >= 1` aligned with its `DES-004` `<g id="primary-muscle-highlight">` layer, with **zero overlap** between `primaryMuscles` and `secondaryMuscles` and zero duplicates within either array.
- **`equipment`**: Single non-empty lowercase `snake_case` search/filter tag (e.g., `barbell`, `dumbbell`, `kettlebell`, `cable`, `machine`, `bodyweight`, `band`, `trap_bar`, `landmine`, `med_ball`, `ab_wheel`).
- **`aliases[]`**: Unique non-empty strings for common gym abbreviations and alternate names (e.g., `romanian_deadlift` → `["RDL", "Barbell RDL"]`, `overhead_press` → `["OHP", "Military Press", "Strict Press"]`, `bulgarian_split_squat` → `["BSS", "Rear-Foot-Elevated Split Squat"]`, `barbell_back_squat` → `["Back Squat", "Squat"]`, `barbell_bench_press` → `["Bench", "Flat Bench", "BP"]`).

### 4.3 `RES-003` `EquivalenceFactors` & `loggingUnit` Rules

Every entry populates all 7 fields of `EquivalenceFactors` strictly within `RES-003` §2.1–§2.3 bounds:

| Field | Valid Range / Values | Rule |
| --- | --- | --- |
| `leverageLoadFactor` | finite `[0.50, 2.20]` | Force-line / leverage ratio vs. movement-pattern anchor (`1.00` on anchors) |
| `stabilizationFactor` | finite `[0.80, 1.45]` | Trunk/scapular stabilization tax vs. pattern anchor |
| `unilateralFactor` | finite `[1.00, 1.15]` | `1.00` for `bilateral`; `1.08–1.12` for `unilateral` (never doubles reps) |
| `romWorkFactor` | finite `[0.70, 1.30]` | Normalized load displacement / ROM arc vs. pattern anchor |
| `loadMultiplier` | `1 \| 2` | `2` for per-hand bilateral DB/KB/dual-cable implements (`OD-05`); `1` otherwise |
| `bodyweightRatio` | finite `[0.00, 1.00]` | Strictly `0` for `loadType === 'external'`; `> 0` literature priors for `'bodyweight'` / `'assisted'` (e.g., push-up `0.64`, pull-up/chin-up `0.93`, dip `0.90`, inverted row `0.60`, bodyweight lunge `0.78`, plank `0.64`) |
| `loggingUnit` | `'reps' \| 'seconds' \| 'meters'` | Explicitly populated on every `catalog.p0.json` entry (`'reps'` on `91` lifts) |

**Exact Non-`'reps'` `loggingUnit` Assignments (`OC-05`, `RES-003` §2.1)**:
- **`'seconds'` (`1` exercise)**: `plank` (excluded from Epley e1RM / PRs; `repEquiv = reps / 10`).
- **`'meters'` (`5` exercises — all `carry`)**: `farmers_carry`, `kb_rack_carry`, `suitcase_carry`, `trap_bar_carry`, `zercher_carry` (excluded from Epley e1RM / PRs; `repEquiv = reps / 10`).
- **`'reps'` (`91` exercises)**: all remaining exercises in `C_P0 = 97`.

**Pattern Anchor Reference (`κ = clamp(λ × σ × ν × ρ, 0.40, 3.00) === 1.0000`)**:
- `barbell_bench_press` (`horizontal_push`), `barbell_back_squat` (`squat`), `overhead_press` (`vertical_push`), `barbell_bent_over_row` (`horizontal_pull`).

### 4.4 `substitutionEdges[]` Graph Contract

Every exercise in `catalog.p0.json` defines outbound directed edges conforming to `SubstitutionEdge`:
- **Minimum degree**: `substitutionEdges.length >= 1` for **all `97/97`** exercises (`>= 2` recommended wherever pattern candidates permit to sustain `EVAL-NOV-001` Jaccard distance `>= 0.50`).
- **Referential integrity**: Every `targetExerciseId` resolves to an existing `id` in `C_P0 = 97`.
- **No self-loops**: `edge.targetExerciseId !== exercise.id`.
- **No duplicates**: Unique `targetExerciseId` per source exercise.
- **Weight bounds**: `edge.similarityScore` is finite and strictly inside `[0, 1]` (calibrated higher for tight `variation` pairs, moderate for `equivalent` / `regression` / `progression`).
- **Valid relationship**: Strictly one of `'variation' | 'equivalent' | 'regression' | 'progression'`.

---

## 5. Pure-TS Catalog Domain Module (`src/domain/catalog.ts`)

Must contain **zero** React, React Native, Expo, Node built-in (`node:*`, `fs`, `path`), `src/data/*`, `src/theme/*`, or `src/ui/*` imports (`NFR-PLAT-002`) and **zero** calls to `Math.random()` or `Date.now()` (`NFR-SAFE-002`). Re-exported from `src/domain/index.ts`.

### 5.1 Public API Contract

```ts
export type CatalogValidationErrorCode =
  | 'DUPLICATE_ID'
  | 'MISSING_FIELD'
  | 'INVALID_ENUM'
  | 'EMPTY_PRIMARY_MUSCLES'
  | 'OVERLAPPING_MUSCLES'
  | 'DUPLICATE_MUSCLE'
  | 'INVALID_MEDIA_FRAMES'
  | 'INVALID_EQUIVALENCE_FACTORS'
  | 'INVALID_LOGGING_UNIT'
  | 'EMPTY_SUBSTITUTION_EDGES'
  | 'SELF_LOOP_EDGE'
  | 'DUPLICATE_EDGE'
  | 'BROKEN_EDGE'
  | 'INVALID_SIMILARITY'
  | 'PATTERN_UNDERREPRESENTED'
  | 'MANIFEST_PARITY_MISMATCH'
  | 'FORBIDDEN_CONCEPT';

export interface CatalogValidationError {
  readonly code: CatalogValidationErrorCode;
  readonly exerciseId: string | null;
  readonly field?: string;
  readonly message: string;
}

export interface CatalogManifestParity {
  readonly slugs: readonly string[];
  readonly patternsBySlug: Readonly<Record<string, MovementPattern>>;
  readonly frameCountsBySlug: Readonly<Record<string, number>>;
}

export interface ValidateCatalogOptions {
  readonly minPerPattern?: number; // default: 0 (pass 5 for full P0 catalog validation)
  readonly minMediaFrames?: number; // default: 2
  readonly requiredMediaFormat?: MediaFormat; // pass 'svg' for P0 strict gate
  readonly manifest?: CatalogManifestParity;
}

export interface CatalogStats {
  readonly totalExercises: number;
  readonly totalMediaFrames: number;
  readonly totalSubstitutionEdges: number;
  readonly countsByPattern: Readonly<Record<MovementPattern, number>>;
}

export interface CatalogValidationResult {
  readonly valid: boolean;
  readonly errors: readonly CatalogValidationError[];
  readonly stats: CatalogStats;
}

export interface CatalogSearchFilter {
  readonly text?: string;
  readonly primaryMuscle?: string;
  readonly movementPattern?: MovementPattern;
  readonly equipment?: string;
  readonly mechanics?: Mechanics;
}

export interface CatalogFilterOptions {
  readonly primaryMuscles: readonly string[];
  readonly movementPatterns: readonly MovementPattern[];
  readonly equipmentTags: readonly string[];
  readonly mechanics: readonly Mechanics[];
}

export function validateCatalogIntegrity(
  exercises: readonly Exercise[],
  options?: ValidateCatalogOptions,
): CatalogValidationResult;

export function searchExercises(
  exercises: readonly Exercise[],
  query?: CatalogSearchFilter,
): readonly Exercise[];

export function getCatalogFilterOptions(
  exercises: readonly Exercise[],
): CatalogFilterOptions;

export function isNonRepExercise(exercise: Exercise): boolean;
```

### 5.2 Validation Behavior (`validateCatalogIntegrity`)

- Never throws on malformed data entries; collects **all** violations deterministically and returns `{ valid: errors.length === 0, errors, stats }`.
- Checks: unique non-empty `id` and `name`; valid enum memberships (`MovementPattern`, `Mechanics`, `Laterality`, `LoadType`, `MediaFormat`, `SubstitutionRelationship`, `LoggingUnit`); non-empty `primaryMuscles` with zero duplicates and zero overlap with `secondaryMuscles`; `mediaFrames.length >= minMediaFrames` (`2` default), valid unique ascending `frameIndex`, non-empty `uri`, optional `requiredMediaFormat` check (`'svg'` for `P0`); exact `RES-003` `EquivalenceFactors` bounds and `bodyweightRatio === 0` when `loadType === 'external'` (and `> 0` when `'bodyweight'` or `'assisted'`); `substitutionEdges.length >= 1`, no self-loops, no duplicate targets, zero dangling targets, finite `similarityScore ∈ [0, 1]`; `FORBIDDEN_CONCEPT` scan rejecting any own property matching the removed-concept denylist (case-insensitive check on exercise object & nested objects); optional `minPerPattern` check (`>= 5` on `C_P0`); optional `manifest` 1:1 parity check (pure DTO input — zero `fs` dependency).
- Note: `searchExercises` accepts `CatalogSearchFilter`, which is structurally identical to `ExerciseSearchQuery` in `src/data/repositories.ts` (avoiding any `src/domain` → `src/data` import per `NFR-PLAT-002`).

### 5.3 Search, Facet Filtering & Determinism (`searchExercises`)

- **Text normalization**: `raw.toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim()`.
- **Multi-token substring + alias matching**: Split normalized `query.text` on spaces into tokens. An exercise matches iff **every** token appears as a substring in either the normalized `name` OR at least one normalized entry of `aliases[]` (or the full concatenated normalized `name + ' ' + aliases.join(' ')`? Match per-field so `"barbell rdl"` matches when tokens match across `name` and `aliases`, checking tokens against the normalized searchable text formed from `[name, ...aliases].join(' ')`, while ranking inspects exact/prefix matches on individual `name` and `aliases[]` strings!).
- **Facet filtering (`AND` semantics)**:
  - `primaryMuscle`: exact lowercase match in `exercise.primaryMuscles`.
  - `movementPattern`: exact equality on `exercise.movementPattern`.
  - `equipment`: exact lowercase match on `exercise.equipment`.
  - `mechanics`: exact equality on `exercise.mechanics`.
  - Empty/whitespace-only facet strings or `undefined` are ignored.
- **Deterministic ranking tiers** (when normalized `query.text` is non-empty):
  1. `0` — Exact match on normalized `name`.
  2. `1` — Exact match on any normalized alias (e.g., `"rdl"` → `romanian_deadlift`, `"ohp"` → `overhead_press`).
  3. `2` — Prefix match on normalized `name`.
  4. `3` — Prefix match on any normalized alias.
  5. `4` — Substring match of full normalized query in `name`.
  6. `5` — Substring match of full normalized query in any alias.
  7. `6` — Multi-token match across `name` / `aliases`.
- **Cross-engine tie-break (`NFR-SAFE-002`)**: Sort by `(rank asc, asciiCompare(a.name.toLowerCase(), b.name.toLowerCase()), asciiCompare(a.id, b.id))` using strict `<` / `>` UTF-16 code-unit comparison (never `localeCompare`). When `text` is absent, sort deterministically by lowercase `name` then `id`.
- **Performance SLA (`FR-LIB-002`, `NFR-PERF-004`)**: Single-pass `O(N)` filter/score + `O(M log M)` sort executes in **`< 50 ms`** (typically `< 2 ms`) for catalogs up to `500` exercises without allocating regexes per row.
- **`isNonRepExercise(exercise)`**: Returns `(exercise.equivalenceFactors.loggingUnit ?? 'reps') !== 'reps'`.
- **`getCatalogFilterOptions(exercises)`**: Returns deduplicated, deterministically sorted arrays for UI filter chips and 1-tap reset.

---

## 6. Repositories & Idempotent Catalog Seeder (`src/data/`)

All classes implement `ExerciseRepository` from [`src/data/repositories.ts`](../../src/data/repositories.ts) without importing `expo-sqlite`, React, or HTTP clients (`NFR-PLAT-004`):

- `getById(id: string): Promise<Exercise | null>`
- `getManyByIds(ids: readonly string[]): Promise<readonly Exercise[]>`
- `search(query: ExerciseSearchQuery): Promise<readonly Exercise[]>`
- `listAll(): Promise<readonly Exercise[]>`

### 6.1 `InMemoryExerciseRepository` (`src/data/inMemoryExerciseRepository.ts`)

- Constructed via `new InMemoryExerciseRepository(exercises: readonly Exercise[] = catalogP0)`.
- Indexes exercises in a `Map<string, Exercise>` using deep-frozen/defensive copies so caller mutations cannot corrupt repository state.
- `getManyByIds(ids)` returns found exercises in the **caller's requested order**, skipping unknown IDs and deduplicating repeated IDs (preserving first occurrence).
- `search(query)` delegates directly to `searchExercises(this.allExercises, query)`.
- `listAll()` returns all exercises sorted by lowercase `name` then `id`.

### 6.2 `SqliteExerciseRepository` (`src/data/sqliteExerciseRepository.ts`)

- Constructed via `new SqliteExerciseRepository(executor: SqlExecutor)` using `SqlExecutor` from [`src/data/migrations/types.ts`](../../src/data/migrations/types.ts).
- Queries the normalized `0001_initial.ts` tables: `exercises`, `exercise_media_frames` (`ORDER BY exercise_id, frame_index ASC`), and `exercise_substitution_edges` (`ORDER BY source_exercise_id, similarity_score DESC, target_exercise_id ASC`).
- **Schema mapping**:
  - `aliases_json`, `primary_muscles_json`, `secondary_muscles_json`, `equivalence_factors_json` parsed via `JSON.parse`.
  - **`logging_unit` ↔ `equivalenceFactors.loggingUnit` sync**: Always override `equivalenceFactors.loggingUnit` from the canonical `exercises.logging_unit` column on read (default `'reps'`).
  - `is_bundled === 1` → `isBundled: boolean`; `is_custom === 1` → omit if `false` or set `isCustom: true` when `1`.
  - Optional nullable `width` / `height` on `exercise_media_frames` omitted when `null` to preserve exact JSON DTO parity with `InMemoryExerciseRepository`.
- **`getManyByIds(ids)`**: Deduplicates IDs preserving first occurrence; queries with parameterized `IN (?, ...)` placeholders (returning `[]` immediately when `ids.length === 0`); returns matching exercises in caller's requested order.
- **`search(query)`**: Loads normalized exercise rows (with frames and edges) via `listAll()` (or optional invalidatable in-memory cache cleared on re-seed) and delegates filtering/alias ranking directly to `searchExercises(...)`. This guarantees **100% identical ranking, alias matching, and determinism** between `InMemoryExerciseRepository` and `SqliteExerciseRepository` while comfortably clearing `< 50 ms` for `<= 500` exercises.

### 6.3 Idempotent Catalog Seeder (`src/data/seedCatalog.ts`)

```ts
export interface SeedCatalogResult {
  readonly insertedCount: number;
  readonly updatedCount: number;
  readonly totalBundled: number;
}

export async function seedCatalog(
  executor: SqlExecutor,
  exercises?: readonly Exercise[], // defaults to src/data/catalog.p0.json
  options?: { readonly minPerPattern?: number; readonly requiredMediaFormat?: MediaFormat },
): Promise<SeedCatalogResult>;
```

- **Pre-flight validation**: Runs `validateCatalogIntegrity(exercises, { minPerPattern: 5, minMediaFrames: 2, requiredMediaFormat: 'svg' })` when using default `catalog.p0.json` (or caller-supplied options for smaller test fixtures) **before** opening a transaction; throws descriptive error listing violation codes if invalid.
- **Atomic two-pass FK-safe transaction (`executor.withTransaction`)**:
  1. Queries existing bundled IDs (`SELECT id FROM exercises WHERE is_bundled = 1`) to classify `insertedCount` vs. `updatedCount`.
  2. **Pass 1 (`exercises` + `exercise_media_frames`)**: Upserts every exercise row via `INSERT ... ON CONFLICT(id) DO UPDATE`, writing both `logging_unit` (`ex.equivalenceFactors.loggingUnit ?? 'reps'`) and `equivalence_factors_json` consistently, and replaces its `exercise_media_frames` (`DELETE FROM exercise_media_frames WHERE exercise_id = ?` then batch `INSERT`). Never deletes `exercises` rows referenced by `routine_exercises` or `session_exercises`, and **never modifies `is_custom = 1` rows** (`P2`).
  3. **Pass 2 (`exercise_substitution_edges`)**: After **all** exercise IDs exist (satisfying FK `target_exercise_id REFERENCES exercises(id)`), replaces outbound edges (`DELETE FROM exercise_substitution_edges WHERE source_exercise_id = ?` then `INSERT` every edge).
- **Idempotency**: Running `seedCatalog` `N >= 2` times on the same DB yields zero duplicate rows, zero FK errors, identical row counts, and `insertedCount === 0` on subsequent runs.
- **Cold-start safety (`NFR-PERF-001`)**: `97` exercises + `287` frames + edges inside one SQLite transaction completes rapidly with zero network dependency (`NFR-REL-001`).

### 6.4 Repository Verification Strategy (`test-plan.md`)

Per the lean-test policy, repository behavioral verification runs thoroughly against real `node:sqlite` (`0001_initial` + `seedCatalog` + `SqliteExerciseRepository`) in `src/data/__tests__/sqliteExerciseRepository.test.ts`, paired with a single concise parity smoke test for `InMemoryExerciseRepository` (`inMemoryExerciseRepository.test.ts`) rather than duplicated full suites.

---

## 7. SVG Bundle Pipeline (`scripts/build-svg-bundle.mjs` & `src/data/svgFrames.ts`)

### 7.1 Generator Script (`scripts/build-svg-bundle.mjs`)

Zero-dependency Node.js `22` ESM script (matching `scripts/check-assets.mjs` conventions).

- **Inputs**: `assets/exercises/manifest.json` + all referenced `.svg` files under `assets/exercises/`.
- **Flags**:
  - Default: writes compact JSON to `src/data/svgFrames.json`.
  - `--out <path>`: writes to a custom output path (for isolated tests).
  - `--check`: generates in memory and compares byte-for-byte with existing `src/data/svgFrames.json`; exits non-zero with a clear diff message on missing file or stale bundle.
- **Pre-bundle assertions**:
  - `manifest.missingCount === 0`, zero `.webp` / non-`svg` frames, exact disk byte equality with `manifest.json`.
  - Every SVG passes XML hygiene: `<svg` root, `<g id="primary-muscle-highlight"` present, zero `<script>`, zero `data:image/`, zero inline `on<event>=` attributes.
  - Total raw media size `<= 10,000,000 B` (`NFR-PERF-005`).
- **Deterministic compact JSON output (`src/data/svgFrames.json`)**:
  - Keys sorted strictly by UTF-16 slug ascending, then `frameIndex` ascending.
  - No pretty-print indentation (keeps bundle bytes lean; add `src/data/svgFrames.json` to `.prettierignore` so `prettier --check .` preserves compact output).
  - Schema:
    ```json
    {
      "schemaVersion": "1.0.0",
      "exerciseCount": 97,
      "frameCount": 287,
      "frames": {
        "ab_wheel_rollout/frame-1.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" ...>...</svg>"
      }
    }
    ```
- **`package.json` scripts**:
  - `"build:svg-bundle": "node scripts/build-svg-bundle.mjs"`
  - `"check:svg-bundle": "node scripts/build-svg-bundle.mjs --check"`
  - Wire `pnpm run check:svg-bundle` into `ci` (or execute alongside `check:assets`).
- **Size budget (`NFR-PERF-005`)**: Total raw SVG bytes remain well under `10 MB` decimal (`<= 10,000,000 B`), keeping total `P0` install size (`~38–63 MB` Expo/Hermes runtime + JS/SVG bundle) comfortably below the `150 MB` cap. Because `assets/exercises/` holds adapted `CC BY-SA 4.0` SVGs, bundling embeds zero extraction DRM/TPM and preserves [`assets/exercises/ATTRIBUTION.md`](../../assets/exercises/ATTRIBUTION.md) and [`assets/exercises/LICENSE-ASSETS.md`](../../assets/exercises/LICENSE-ASSETS.md).

### 7.2 Typed Runtime Wrapper (`src/data/svgFrames.ts`)

Pure module with zero `node:fs` imports and zero raw color literals (passes Metro, Hermes, Web, Node, and ESLint):

```ts
export interface SvgBundleMeta {
  readonly schemaVersion: string;
  readonly exerciseCount: number;
  readonly frameCount: number;
}

export const SVG_BUNDLE_META: SvgBundleMeta;

export function hasSvgFrame(uri: string): boolean;
export function getSvgFrameXml(uri: string): string | null;
export function resolveSvgFrameColors(
  xml: string,
  silhouetteColor: string,
  muscleAccentColor: string,
): string;
```

- **`getSvgFrameXml(uri)`**: O(1) lookup via `Object.prototype.hasOwnProperty.call(frames, uri)` (protects against prototype keys like `__proto__` / `toString`). Returns `null` when absent.
- **`resolveSvgFrameColors(xml, silhouetteColor, muscleAccentColor)`**:
  - Because `react-native-svg` (`15.16.2`) does not consistently resolve CSS custom properties (`var(--exercise-muscle-accent, currentColor)`) on native iOS/Android `SvgXml`, deterministically replaces:
    1. `var(--exercise-muscle-accent, currentColor)` and `var(--exercise-muscle-accent)` → `muscleAccentColor`.
    2. Remaining `currentColor` tokens inside attributes (e.g., `fill="currentColor"` / `stroke="currentColor"`) → `silhouetteColor`.
  - Input `silhouetteColor` and `muscleAccentColor` MUST come from typed `src/theme` tokens (never raw hex literals).
  - Pure string transform with zero XML mutations to `<path>` geometry or painter's order.

---

## 8. Reusable UI Component (`src/ui/ExerciseMediaFrame.tsx`)

Single authoritative renderer for exercise motion artwork across Routine Editor (`48×48 pt`), Exercise Library rows (`48×48 pt`), and future `P1` Exercise Detail View (`120–256 pt`).

### 8.1 Props Contract

```ts
export interface ExerciseMediaFrameProps {
  readonly frames: readonly MediaFrame[];
  readonly exerciseName: string;
  readonly size?: number;                  // default: 48 (pt)
  readonly autoPlay?: boolean;             // default: true
  readonly frameIntervalMs?: number;       // default: 850 (ms)
  readonly showFrameDots?: boolean;        // default: true when frames.length > 1
  readonly highlightPrimaryMuscle?: boolean; // default: true (exerciseMuscleHighlight role)
  readonly themeMode?: ThemeMode;          // default: 'dark' (DES-001 default)
  readonly testID?: string;
}
```

### 8.2 Theme Token Bindings (`DES-001` Theme Kit `v1.2.0` — Zero Raw Hexes)

All styling consumes `const theme = getTheme(themeMode)`:

| Visual Element | Token Path | Dark Mode | Light Mode | Contrast / Role |
| --- | --- | --- | --- | --- |
| Container background | `theme.colors.bg.surfaceElevated` | `#181B21` | `#ECEFF4` | Base tile |
| Container border | `theme.colors.border.hairline` (`borderWidth.hairline`) | `#23272E` (`1px`) | `#DCE1E8` (`1px`) | Structural border |
| Container radius | `theme.radius.sm` | `8` | `8` | Matches `03-routine-editor.png` |
| Silhouette (`currentColor`) | `theme.colors.text.primary` | `#FFFFFF` | `#0B0D11` | `17.25:1` Dark / `16.87:1` Light |
| Primary muscle (`--exercise-muscle-accent`) | `theme.colors.accent.primary` (or silhouette when `highlightPrimaryMuscle === false`) | `#22C55E` | `#147538` | `7.57:1` Dark / `5.02:1` Light (`exerciseMuscleHighlight`) |
| Active frame dot | `theme.colors.text.primary` | `#FFFFFF` | `#0B0D11` | Monochrome (saves emerald budget) |
| Inactive frame dot | `theme.colors.icon.muted` | `#6B7280` | `#7A8596` | `>= 3.0:1` UI contrast |
| Fallback placeholder glyph | `theme.colors.icon.muted` | `#6B7280` | `#7A8596` | Shown only when frame XML missing |

- **95/5 Accent Budget (`DES-001`)**: Only `<g id="primary-muscle-highlight">` receives `accent.primary`; frame indicator dots, borders, and placeholder glyphs stay strictly monochrome so screens with multiple `48×48` thumbnails stay `<= 10%` chromatic coverage.
- **No `RepDB` Tile Logic**: With `DES-003` complete (`0` `.webp` assets), all `P0` frames render transparently via `<SvgXml xml={themedXml} width={svgSize} height={svgSize} color={silhouetteColor} />` (preserving `viewBox` aspect ratio uniformly, including the `4` Everkinetic SVGs).

### 8.3 Playback, `Reduce Motion`, Accessibility & Fallback

- **Frame Cycling**:
  - Sorts/uses `frames` ordered by `frameIndex` ascending; computes frame key signature (`frames.map(f => f.uri).join('|')`) and resets `activeIndex` to `0` (`frame-1`) whenever the signature changes.
  - When `autoPlay && !isReduceMotionEnabled && frames.length > 1`, advances `(prev + 1) % frames.length` via `setInterval(frameIntervalMs)` and clears the timer cleanly on unmount or state change.
- **OS `Reduce Motion` (`NFR-A11Y-004`)**:
  - Calls `AccessibilityInfo.isReduceMotionEnabled()` on mount (guarding unmounted state updates) and subscribes to `AccessibilityInfo.addEventListener('reduceMotionChanged', handler)` with `.remove()` cleanup on unmount.
  - When enabled, **auto-cycling halts and holds `frame-1` (index `0`) statically**.
- **Tap-to-Advance**:
  - Whenever `frames.length > 1`, wraps the container in `Pressable` so tapping cycles `(prev + 1) % frames.length` manually (works both when `Reduce Motion` is enabled and when `autoPlay === false`).
  - Ensures touch target floor (`>= 44×44 pt` iOS / `>= 48×48 dp` Android, `NFR-A11Y-001`): applies `hitSlop` automatically whenever `size < 48`.
- **Accessibility Attributes (`NFR-A11Y-003`)**:
  - `accessibilityRole`: `'button'` when `frames.length > 1`, `'image'` when `frames.length <= 1`.
  - `accessibilityLabel`: `"${exerciseName}, frame ${activeIndex + 1} of ${frames.length}"` (or `"${exerciseName}, illustration unavailable"` on empty/missing frame).
  - `accessibilityHint`: `'Tap to view next movement frame'` when `frames.length > 1`.
  - `testID`: defaults to `'exercise-media-frame'` (or caller-provided `testID`).
- **Missing / Empty Frame Fallback**:
  - If `frames.length === 0` or `getSvgFrameXml(currentFrame.uri)` returns `null`, renders a minimal monochrome vector placeholder (inline `<Svg>` dumbbell/frame icon using `theme.colors.icon.muted`) inside the exact same rounded bordered container — zero crashes, zero broken-image icons.
- **Performance (`NFR-PERF-004`)**:
  - Exported with `React.memo` and memoizes `resolveSvgFrameColors(rawXml, silhouetteColor, muscleAccentColor)` via `useMemo` to prevent unnecessary string/XML work during virtualized `>= 60 fps` list scrolling.

---

## 9. CI Integration & Exit Gate

All PRs touching `01-exercise-library` MUST pass:
1. `pnpm run ci`: `typecheck`, `lint` (including domain purity, SQLite boundary, and `no-raw-color-literals`), `format:check`, `test` (`>= 90%` branch coverage on `src/domain/**`), `check:assets` (`--strict-svg-only --require-muscle-layer`), and `eval`.
2. `pnpm run check:svg-bundle`: confirms committed `src/data/svgFrames.json` matches `assets/exercises/` byte-for-byte with zero drift.
3. Zero removed concepts in `src/data/catalog.p0.json`, `src/domain/catalog.ts`, repositories, or `ExerciseMediaFrame.tsx`.
