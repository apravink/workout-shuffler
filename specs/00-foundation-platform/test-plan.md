# Test Plan: Foundation & Platform Scaffold (`00-foundation-platform`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec Reference** | [`spec.md`](spec.md) (`00-foundation-platform`) |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.4.0` §8.3 Five-Layer Test Pyramid & §8.4 Eval Harness) |
| **Design Kit** | [`docs/design/tokens.json`](../../docs/design/tokens.json) (`$schemaVersion: "1.1.0"`) · [`docs/design/design-spec.md`](../../docs/design/design-spec.md) (`DES-001`) |
| **Covered Requirements** | `NFR-PERF-001`, `NFR-PERF-005`, `NFR-REL-001`, `NFR-REL-002`, `NFR-SEC-001`, `NFR-A11Y-001`, `NFR-A11Y-002`, `NFR-A11Y-003`, `NFR-A11Y-004`, `NFR-PLAT-001`, `NFR-PLAT-002`, `NFR-PLAT-003`, `NFR-PLAT-004`, `FR-DAT-002` |
| **Authoring Date** | `2027-01-01` |

**Guiding Principle**: Every test suite for `src/domain/`, `src/data/`, `src/theme/`, `scripts/`, and `evals/` executes **headlessly in Node.js `22` CI** with zero Xcode, Android emulator, or network dependency (`NFR-PLAT-002`, `NFR-PLAT-003`).

---

## 2. Requirement-to-Test Traceability Matrix

| Requirement / Contract | Priority | Test Layer(s) | Exact Suite / Gate | Pass Criteria |
| --- | :---: | --- | --- | --- |
| `FR-DAT-002` / `src/domain/units.ts` (Lossless `kg ↔ lb`) | `P0` | Layer 1 + Layer 2 | `src/domain/__tests__/units.test.ts` · `units.property.test.ts` | `10×` toggle yields `0` drift in integer grams; exact `LB_TO_KG = 0.45359237`; `>= 1,000` `fast-check` runs |
| `src/domain/prng.ts` (`OD-07`) | `P0` | Layer 1 + Layer 2 + Eval | `src/domain/__tests__/prng.test.ts` · `prng.property.test.ts` · `evals/run-evals.ts` | Golden `fnv1a32` vectors match; identical seeds yield identical sequences; all samples strictly in `[0, 1)` |
| `src/domain/e1rm.ts` (`BRD` §5.2, `OC-05`) | `P0` | Layer 1 + Layer 2 + Eval | `src/domain/__tests__/e1rm.test.ts` · `e1rm.property.test.ts` · `evals/run-evals.ts` | Epley `1..15`, taper `16..30+` capped at `30`, `loggingUnit !== 'reps'` returns `null`; monotonic in weight/reps |
| `src/domain/types.ts` (`BRD` §5.1) | `P0` | Layer 1 + Static | `src/domain/__tests__/types.contract.test.ts` · `tsc --noEmit` | All 11 core entities JSON-round-trip cleanly; zero removed concepts; `REF_BODYWEIGHT_KG === 75.0` |
| `NFR-PERF-001` (Cold start `<= 2.0s`) | `P0` | Smoke / Release Gate | App shell static audit + Maestro/release smoke timing (full screen timing in `04`/`05`) | Zero blocking network/catalog loads in `app/_layout.tsx`; release cold start `<= 2.0s` target tracked post-scaffold |
| `NFR-PERF-005` (`<= 150 MB` install; `<= 10 MB` media) | `P0` | Static / CI | `node scripts/check-assets.mjs` | `assets/exercises/` 1:1 bijection, `totalBytes <= 10,000,000` (`7,035,388 B` baseline), `0` `.jpg`/`.gif`, SVG XML + WebP magic valid |
| `NFR-REL-001` (Offline-first zero login) | `P0` | Static / Integration / Shell | `app/_layout.tsx` audit + `evals/run-evals.ts` + offline CI execution | Zero required outbound requests or auth gates in `00-foundation-platform` |
| `NFR-REL-002` (Atomic SQLite & migrations) | `P0` | Layer 3 Integration | `src/data/__tests__/migrationRunner.test.ts` · `initialSchema.test.ts` | Idempotent re-run, ascending order, snapshot-before-DDL, abort-on-snapshot-fail, rollback on mid-migration failure, FK/CHECK integrity |
| `NFR-SEC-001` (Zero tracking/ad SDKs) | `P0` | Static / CI | Dependency allowlist audit (`package.json` + `app.json`) | Zero ads, analytics, tracking, telemetry, or client-side AI/ML SDKs present |
| `NFR-A11Y-001` (`>= 44pt` / `48dp` targets) | `P0` | Unit + Shell Check | `src/theme/__tests__/tokens.contrast.test.ts` (token floor) + tab bar check | `minTouchTargetPt >= 44`, `minTouchTargetDp >= 48`; shell tab items meet floor (feature controls verified in `01`–`08`) |
| `NFR-A11Y-002` (Dark/Light WCAG 2.1 AA) | `P0` | Static / Unit | `src/theme/__tests__/tokens.contrast.test.ts` | 100% Dark & Light token pairs pass AA (`>= 4.5:1` text, `>= 3.0:1` UI icons) on all 3 surfaces + `49.99`/`50.00` threshold |
| `NFR-A11Y-003` (Labels, roles, `testID`) | `P0` | Static / Component | ESLint check + shell tab check | Every interactive tab control in `app/(tabs)/_layout.tsx` defines `accessibilityLabel`, `accessibilityRole`, and `testID` |
| `NFR-A11Y-004` (`150%` Dynamic Type + Reduce Motion) | `P1` | Unit + Shell Check | `src/theme/__tests__/tokens.contrast.test.ts` + `ThemeProvider` check | `maxFontScaleSupport >= 1.5`; `ThemeProvider` exposes `isReduceMotionEnabled` (full screen wrapping verified in `01`–`08`) |
| `NFR-PLAT-001` (iOS `>= 15.0`, Android API `>= 26`) | `P0` | Static / CI | `app.json` config check + `tsc --noEmit` | Both platform floors declared; zero platform-only `P0` imports |
| `NFR-PLAT-002` (Pure TS `src/domain/`) | `P0` | Static / CI | `eslint .` + boundary smoke tests | Zero RN/Expo/Node/data/theme/app imports and zero `Math.random()` / `Date.now()` in `src/domain/**` |
| `NFR-PLAT-003` (PR CI Gate) | `P0` | CI Workflow | `.github/workflows/ci.yml` (`pnpm run ci`) | `typecheck && lint && format:check && test && check:assets && eval` green on clean checkout |
| `NFR-PLAT-004` (Async repo/service seam) | `P0` | Static / CI + Layer 3 | `eslint .` + `src/data/__tests__/contracts.type.test.ts` | Zero `expo-sqlite`/driver imports in `app/**`, `src/features/**`, `src/components/**`, `src/theme/**`; all interfaces async & JSON-serializable |

---

## 3. Layer 1 — Unit Tests (`Vitest`, `>= 90%` Branch Coverage on `src/domain/**`)

### 3.1 `src/domain/__tests__/prng.test.ts`
- **`fnv1a32` golden vectors**: Empty string `""` → `0x811c9dc5`, `"a"` → `0xe40c292c`, `"foobar"` → `0xbf9cf968`, plus multi-byte UTF-8 input (accented Latin & emoji surrogate pair) verifying deterministic unsigned 32-bit output (`0 <= h <= 0xffffffff`).
- **`normalizeSeed`**: Identical string hashes consistently; finite numbers coerce identically via `>>> 0`; `NaN`, `Infinity`, and `-Infinity` throw `RangeError`.
- **`mulberry32` determinism**: Two instances seeded identically emit byte-identical sequences over `100` calls; distinct seeds diverge on first call.
- **`nextInt(rng, maxExclusive)`**: Boundary values `maxExclusive = 1` always returns `0`; `maxExclusive <= 0`, `NaN`, or non-integer throws `RangeError`.

### 3.2 `src/domain/__tests__/units.test.ts` (`FR-DAT-002`)
- Constant exactness: `LB_TO_KG === 0.45359237` and `KG_TO_LB === 1 / 0.45359237`.
- Known conversions: `100 lb → 45359 g` (`45.359 kg`), `45 lb → 20412 g`, `20 kg → 20000 g`, `75 kg → 75000 g` (`REF_BODYWEIGHT_KG`), `0 kg → 0 g`.
- **10-toggle zero-drift check (`FR-DAT-002` AC #1)**: Starting from canonical `weightGrams` values (`[20412, 45359, 60000, 102058]`), alternating display conversion `kg → lb → kg` `10` times leaves stored `weightGrams` strictly unchanged (`delta === 0`) and restores identical displayed values.
- Invalid input handling: Negative weights, `NaN`, `Infinity`, and `-Infinity` throw `RangeError`.

### 3.3 `src/domain/__tests__/e1rm.test.ts` (`BRD` §5.2, `RES-003` §2.1, `OC-05`)
- **PR Epley exact checks (`computePrE1rm`)**:
  - `100 kg × 1 rep` → `100.0` (identity rule).
  - `100 kg × 5 reps` → `116.6667` (`±1e-4`).
  - `100 kg × 10 reps` → `133.3333` (`±1e-4`).
  - `100 kg × 15 reps` → `150.0`.
  - `100 kg × 16 reps` → `null` (outside `1..15` PR window).
  - `reps <= 0`, `weightKg <= 0`, `NaN`, `Infinity` → `null`.
- **Endurance taper checks (`computeEffectiveE1rm` & `repMultiplier`)**:
  - `1 → 1.0000`, `5 → 1.1667`, `10 → 1.3333`, `15 → 1.5000`, `20 → 1.5833`, `25 → 1.6667`, `30 → 1.7500`, `40 → 1.7500`, `100 → 1.7500` (capped flat beyond `30`).
- **Non-reps exclusion (`OC-05`, `RES-003` §2.1)**:
  - `computePrE1rm(75, 60, 'seconds') === null`, `computeEffectiveE1rm(75, 60, 'seconds') === null`.
  - `computePrE1rm(50, 40, 'meters') === null`, `computeEffectiveE1rm(50, 40, 'meters') === null`.
  - `computeRepEquivalent(60, 'seconds') === 6.0`, `computeRepEquivalent(40, 'meters') === 4.0`, `computeRepEquivalent(10, 'reps') === 10`.

### 3.4 `src/domain/__tests__/types.contract.test.ts`
- Instantiates minimal valid fixtures for all 11 core `BRD` §5.1 entities (`Exercise`, `UserPreferences`, `Routine`, `RoutineExercise`, `SessionExercise`, `WorkoutSession`, `LoggedSet`, `DynamicismRecord`, `RetainedRoutineMetrics`, `ShuffleRequest`, `ShuffleProposal`) and verifies `JSON.parse(JSON.stringify(entity))` deep equality.
- Asserts `REF_BODYWEIGHT_KG === 75.0` and `DYNAMICISM_CAUTION_THRESHOLD === 50`.

---

## 4. Layer 2 — Property-Based Tests (`fast-check`, `>= 1,000` Runs Each)

Every `fc.assert(..., { numRuns: 1000 })` property runs on every PR in CI.

| File | Property | Invariant Asserted |
| --- | --- | --- |
| `src/domain/__tests__/prng.property.test.ts` | `fnv1a32` range | For arbitrary UTF-16 strings (incl. unicode): result is an integer in `[0, 0xffffffff]` and repeatable across 2 calls |
| `src/domain/__tests__/prng.property.test.ts` | `mulberry32` reproducibility & range | For arbitrary uint32 seed: 20 sequential draws are strictly in `[0, 1)`, finite, and identical across twin instances |
| `src/domain/__tests__/prng.property.test.ts` | `nextInt` bounds | For arbitrary seed & `maxExclusive ∈ [1, 10_000]`: result is an integer in `[0, maxExclusive - 1]` |
| `src/domain/__tests__/units.property.test.ts` | Canonical gram idempotency | For `g ∈ [0, 2_000_000]` integer grams: `kgToGrams(gramsToKg(g)) === g` exactly |
| `src/domain/__tests__/units.property.test.ts` | `lb` round-trip bounded error | For `lb ∈ [0, 2_000]` (0.1 increments): `abs(gramsToLb(lbToGrams(lb)) - lb) <= 0.002` (within `0.5 g`) and `lbToGrams` is non-decreasing |
| `src/domain/__tests__/units.property.test.ts` | Toggle drift invariance | Storing `g = fromInputWeight(w, unit)` and toggling display `unit` `10×` never alters `g` (`delta === 0`) |
| `src/domain/__tests__/e1rm.property.test.ts` | Monotonicity in weight & reps | For finite `w > 0` and `1 <= r1 <= r2 <= 30`: `computeEffectiveE1rm(w, r1) <= computeEffectiveE1rm(w, r2)`; for `0 < w1 <= w2`: `computeEffectiveE1rm(w1, r) <= computeEffectiveE1rm(w2, r)` |
| `src/domain/__tests__/e1rm.property.test.ts` | Flat cap above 30 reps | For `r ∈ [30, 500]` and `w > 0`: `computeEffectiveE1rm(w, r) === w * 1.75` exactly |
| `src/domain/__tests__/e1rm.property.test.ts` | Non-reps exclusion | For any `w`, `r`, and `u ∈ {'seconds', 'meters'}`: both `computePrE1rm(w, r, u)` and `computeEffectiveE1rm(w, r, u)` equal `null` |
| `src/domain/__tests__/e1rm.property.test.ts` | Continuity at `r = 15` | `computePrE1rm(w, 15) === computeEffectiveE1rm(w, 15)` exactly for all `w > 0` |

---

## 5. Layer 3 — Migration & Schema Integration Tests (In-Memory SQLite)

Uses an in-memory Node SQLite driver (e.g., built-in `node:sqlite` or `better-sqlite3` `:memory:` devDependency, wrapped behind `SqlExecutor` — zero mocks of SQL semantics!).

### 5.1 `src/data/__tests__/migrationRunner.test.ts` (`NFR-REL-002`)
1. **Fresh DB migration**: Running `runMigrations(exec, [0001_initial])` returns `{ previousVersion: 0, appliedVersions: [1], currentVersion: 1, snapshotId: 'snap-1' }`, creates `schema_migrations` row `1`, and invokes `preMigrationSnapshot` exactly once before DDL executes (assert call order array `['snapshot', 'ddl-1']`).
2. **Idempotency**: Re-running `runMigrations(exec, [0001_initial])` immediately returns `{ previousVersion: 1, appliedVersions: [], currentVersion: 1, snapshotId: null }` and does **not** invoke `preMigrationSnapshot` again.
3. **Strict ascending ordering**: Unsorted `[v2, v1]` or duplicate `[v1, v1]` or non-positive `[v0]` migration arrays reject **before** calling `preMigrationSnapshot` or modifying any table.
4. **Incremental upgrade (`v1 → v2 → v3`)**: Starting on a DB already at `v1`, running `[v1, v2, v3]` skips `v1`, passes `{ currentVersion: 1, targetVersion: 3, pendingVersions: [2, 3] }` to `preMigrationSnapshot`, and applies `v2` then `v3` in exact ascending order.
5. **Snapshot-failure abort**: When `preMigrationSnapshot` rejects, zero DDL runs and `schema_migrations` remains at `previousVersion`.
6. **Atomic rollback on mid-migration failure**: Supplying a `v2` migration that creates `temp_table` and then executes invalid SQL (or throws) rolls back `temp_table` completely, leaves `schema_migrations` at `v1`, preserves all `v1` rows untouched, and rethrows an error identifying version `2` and its migration name.

### 5.2 `src/data/__tests__/initialSchema.test.ts`
- Confirms all 11 domain tables + `schema_migrations` and all 5 named indexes exist after `0001_initial`.
- **Foreign keys active**: Inserting a `routine_exercises` row referencing a missing `exercise_id` fails with FK constraint error.
- **Routine deletion preserves history (`FR-RTN-004` `P0`)**: Inserting a `routine` + linked `workout_session`, then deleting the `routine`, sets `workout_sessions.source_routine_id = NULL` while preserving the completed session, `session_exercises`, and `logged_sets` rows.
- **`CHECK` constraint enforcement**: Rejects invalid `unit_system` (`'stones'`), invalid `rep_range_min > rep_range_max`, `target_sets = 21`, `score_bps = 10001`, negative `weight_grams`, and `id = 2` in `user_preferences`.
- **Cascade integrity**: Deleting a `workout_session` cascades cleanly to `session_exercises` and `logged_sets`.

### 5.3 `src/data/__tests__/contracts.type.test.ts` (`NFR-PLAT-004`)
- Type-level test confirming mock in-memory implementations satisfy `RoutineRepository`, `SessionRepository`, `ExerciseRepository`, `PreferencesRepository`, `ShuffleService`, `DynamicismService`, and `ShuffleAdvisor` without importing `expo-sqlite` or any HTTP library.

---

## 6. Theme Contrast & Threshold Suite (`src/theme/__tests__/tokens.contrast.test.ts`)

Loads [`docs/design/tokens.json`](../../docs/design/tokens.json) directly (single source of truth; zero hardcoded expected hex copies except threshold assertions) and implements the exact WCAG 2.1 sRGB relative luminance & contrast ratio formula:

1. **Schema & Governance (`DES-001`, `NFR-A11Y-001`, `NFR-A11Y-004`)**:
   - `tokens.$schemaVersion === '1.1.0'` and `tokens.defaultMode === 'dark'`.
   - `tokens.accentBudget.maxChromaticAccents === 1` and `tokens.accentBudget.maxAccentScreenCoveragePct <= 10`.
   - `tokens.accessibility.minTouchTargetPt >= 44`, `minTouchTargetDp >= 48`, `minBodyContrast >= 4.5`, `minUiContrast >= 3.0`, `maxFontScaleSupport >= 1.5`.
   - All numeral styles (`heroTimer`, `heroMetric`, `tableValue`) declare `tabularNums: true`.
2. **100% WCAG 2.1 AA Matrix Across Dark & Light (`NFR-A11Y-002`)**:
   For both `mode ∈ {'dark', 'light'}` and **all 3 surfaces** (`bg.canvas`, `bg.surface`, `bg.surfaceElevated`):
   - `text.primary`, `text.secondary`, `text.muted` → **`>= 4.5:1`**
   - `icon.default` → **`>= 4.5:1`**; `icon.muted` → **`>= 3.0:1`**
   - `accent.primary`, `status.caution`, `status.destructive` → **`>= 4.5:1`** (enforces AA even for small numeric Dynamicism & struck-off Shuffle Diff labels on `surfaceElevated`)
   - Foreground/background button & badge pairs:
     - `cta.primaryText` on `cta.primaryBg` → **`>= 4.5:1`**
     - `accent.onPrimary` on `accent.primary` → **`>= 4.5:1`**
     - `status.onCaution` on `status.caution` → **`>= 4.5:1`**
3. **Dynamicism Color Threshold Boundary (`DES-001` `v1.1.0`)**:
   For both `mode ∈ {'dark', 'light'}`:
   - `getDynamicismColor(0, mode) === getTheme(mode).colors.status.caution`
   - `getDynamicismColor(49.99, mode) === getTheme(mode).colors.status.caution`
   - `getDynamicismColor(50.0, mode) === getTheme(mode).colors.accent.primary`
   - `getDynamicismColor(100, mode) === getTheme(mode).colors.accent.primary`
   - Never returns `status.destructive`.
4. **Default Theme Check**: Calling `getTheme()` with no arguments returns the Dark theme.

---

## 7. Static & Automated CI Gates (`pnpm run ci`)

Every PR runs the exact sequence defined in [`spec.md`](spec.md) §5:

| Order | Command | Gate Purpose & Covered IDs | Expected Result |
| :---: | --- | --- | --- |
| 1 | `pnpm run typecheck` (`tsc --noEmit`) | Strict TS validation across `app/`, `src/`, `evals/`, path aliases (`NFR-PLAT-001`, `NFR-PLAT-003`) | Exit `0`, zero errors |
| 2 | `pnpm run lint` (`eslint .`) | Domain purity (`NFR-PLAT-002`), no SQLite in UI (`NFR-PLAT-004`), custom `no-raw-color-literals` (`DES-001`), `NFR-A11Y-003` hints | Exit `0`, zero errors |
| 3 | `pnpm run format:check` (`prettier --check .`) | Consistent formatting across all TS/TSX/JS/MJS/JSON/MD files (`NFR-PLAT-003`) | Exit `0`, zero diffs |
| 4 | `pnpm run test` (`vitest run --coverage`) | Layers 1–3 + Theme WCAG AA suite; **`>= 90%` branch coverage** on `src/domain/**` | Exit `0`, threshold met |
| 5 | `pnpm run check:assets` (`node scripts/check-assets.mjs`) | 1:1 `manifest.json` disk/byte bijection (`7,035,388 B` baseline `<= 10 MB`), SVG XML (`0` `<script>`, `0` base64 `<image>`), WebP `RIFF....WEBP` (`<= 40 KB`), `0` `.jpg`/`.gif`, `ATTRIBUTION.md` + `LICENSE-ASSETS.md` + verbatim `"Exercise data by RepDB (repdb.co)"` in `README.md` (`NFR-PERF-005`) | Exit `0` |
| 6 | `pnpm run eval` (`tsx evals/run-evals.ts`) | Foundation smoke gates (`PRNG`, `units`, `e1rm`) outputting JSON report (`NFR-PLAT-003`, `NFR-SAFE-002`) | Exit `0`, `passed: true` |

**Additional Static Audit Checks (Verified at PR / Spec Completion)**:
- `NFR-SEC-001`: Inspect `package.json` `dependencies` and `app.json` `plugins` confirming zero ads, analytics, tracking, telemetry, or client-side AI/ML packages.
- `NFR-PLAT-001`: Confirm `app.json` pins iOS `>= 15.0` and Android `minSdkVersion >= 26`.
- `README.md`: Confirm mandatory `Exercise data by RepDB (repdb.co)` and CC BY-SA 4.0 credits (Bryl Lim + Everkinetic + 4 modified SVGs) match `assets/exercises/ATTRIBUTION.md`.

---

## 8. Negative Boundary Smoke Checks

To prove architectural guardrails actively reject violations (rather than silently passing via misconfigured globs), run automated ESLint `RuleTester` / programmatic lint checks (`scripts/__tests__/eslint-boundaries.test.ts` inside `pnpm run test`) **plus** verify once manually during PR review that all 5 synthetic snippets fail `eslint`:

| # | Violation Target File (Virtual/Temp) | Injected Snippet | Expected ESLint Error Rule | Covered ID |
| :---: | --- | --- | --- | --- |
| 1 | `src/domain/__smoke_rn.ts` | `import { View } from 'react-native';` | `no-restricted-imports` | `NFR-PLAT-002` |
| 2 | `src/domain/__smoke_rng.ts` | `export const x = Math.random(); export const t = Date.now();` | `no-restricted-properties` | `NFR-SAFE-002` |
| 3 | `app/__smoke_db.ts` | `import * as SQLite from 'expo-sqlite';` | `no-restricted-imports` | `NFR-PLAT-004` |
| 4 | `src/features/demo/__smoke_db.ts` | `import { runMigrations } from '../../data/migrations/runner';` | `no-restricted-imports` | `NFR-PLAT-004` |
| 5 | `app/__smoke_color.tsx` | `const c = '#22C55E'; const bg = 'rgba(0,0,0,0.5)';` | `workout-shuffler/no-raw-color-literals` | `DES-001` |

*Positive control*: Confirm `src/theme/getTheme.ts` and `src/theme/tokens.ts` pass `eslint` with zero errors (color literals permitted solely inside `src/theme/**`).

---

## 9. Asset Validator Negative Tests (`scripts/__tests__/check-assets.test.mjs`)

Run against tiny temporary fixture directories (`os.tmpdir()`, cleaned up in `afterEach`) to prove `scripts/check-assets.mjs` catches every corruption class before relying on it in CI:

1. Valid minimal fixture (`1` SVG + `1` WebP + matching `manifest.json` + `ATTRIBUTION.md` + `LICENSE-ASSETS.md` + `README.md`) → exit `0`.
2. Byte mismatch (`manifest.json` `bytes` off by `1`) → non-zero exit mentioning slug and byte mismatch.
3. Unlisted orphan file on disk → non-zero exit.
4. Forbidden `.jpg` or `.gif` file → non-zero exit.
5. Total bytes `> 10,000,000` → non-zero exit (`NFR-PERF-005`).
6. SVG containing `<script>alert(1)</script>` or `xlink:href="data:image/png;base64,..."` → non-zero exit.
7. Malformed SVG XML (unclosed `<path>`) → non-zero exit.
8. Fake `.webp` lacking `RIFF....WEBP` header → non-zero exit.
9. Missing `"Exercise data by RepDB (repdb.co)"` in `README.md` while a `source: "repdb"` entry exists → non-zero exit.

---

## 10. Deferred / Device-Level Verification Hand-Off

| Requirement | Foundation Check (Spec `00`) | Full Runtime Check (Later Spec) |
| --- | --- | --- |
| `NFR-PERF-001` (`<= 2.0s` cold start) | Static audit: zero blocking network/catalog I/O on `app/_layout.tsx` mount | Spec `05` / release profile timing on mid-tier iOS & Android |
| `NFR-REL-001` (Offline gym execution) | CI suite + `evals/run-evals.ts` run 100% offline | Spec `04`/`05`/`06a` Maestro airplane-mode E2E pack |
| `NFR-A11Y-001` / `003` / `004` | Token floors + shell tab props + `ThemeProvider` Reduce Motion hook | Specs `01`–`08` RNTL component tests + `150%` font-scale screenshots |
| `DES-003` & `DES-004` media gates | Baseline `95/97` verified by `check-assets.mjs` | Before `v1.0.0` (`01-exercise-library`): enable `--strict-svg-only` & `--require-muscle-layer` |

---

## 11. Exit Criteria for `00-foundation-platform`

1. `pnpm run ci` exits `0` on clean checkout and in GitHub Actions (`.github/workflows/ci.yml`).
2. `src/domain/**` branch coverage `>= 90%` across Layers 1–2 (`>= 1,000` `fast-check` runs per property).
3. All negative ESLint boundary checks (§8) and asset-validator fixture checks (§9) pass.
4. Zero `TODO`s, skipped tests, disabled lint rules, raw hex literals outside `src/theme/**`, or unauthorized tracking/ad dependencies (`BRD.md` §8.2 DoD).
5. `README.md` contains verbatim `Exercise data by RepDB (repdb.co)` and CC BY-SA 4.0 credits linking to `assets/exercises/ATTRIBUTION.md` and `assets/exercises/LICENSE-ASSETS.md`.
