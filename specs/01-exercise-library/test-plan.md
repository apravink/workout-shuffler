# Test Plan: Exercise Library & Vendored SVG Media (`01-exercise-library`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec Reference** | [`spec.md`](spec.md) (`01-exercise-library`) |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.4.0` §8.3 Five-Layer Test Pyramid) |
| **ADR & Research** | [`ADR-002`](../../docs/architecture/ADR-002-exercise-catalog-media-pipeline.md) · [`RES-001`](../../docs/research/starter-routines-catalog.md) (`OC-01`–`OC-06`) · [`RES-003`](../../docs/research/dynamicism-metric-design.md) (`EquivalenceFactors`, `OD-05`) |
| **Design Kit & Completed Gates** | [`docs/design/tokens.json`](../../docs/design/tokens.json) (`$schemaVersion: "1.2.0"`, `exerciseMuscleHighlight`) · `DES-003` (**COMPLETE**) · `DES-004` (**COMPLETE**) |
| **Covered Requirements** | `FR-LIB-001`, `FR-LIB-002`, `NFR-PERF-005`, `NFR-PERF-004`, `NFR-REL-001`, `NFR-REL-002`, `NFR-SAFE-002`, `NFR-A11Y-001`–`004`, `NFR-PLAT-002`, `NFR-PLAT-004`, `EVAL-NOV-001` |
| **Authoring Date** | `2027-01-01` |

**Guiding Principle (PO Lean-Test Rule)**: Focus strictly on **high-signal behavioral, invariant, and integration tests** (`~14` total test cases, zero constant/literal/JSON-passthrough tests, zero duplicated `InMemory` vs. `Sqlite` suites — test real `node:sqlite` thoroughly plus `1` `InMemory` smoke test). All non-RN suites execute headlessly in Node.js `22` CI with zero emulator or network dependency.

---

## 2. Lean Test Matrix (`~14` Behavioral & Invariant Tests)

| # | Test File | Layer | Behavioral / Invariant Check | Covered IDs |
| :---: | --- | --- | --- | --- |
| 1 | `src/data/__tests__/catalog.p0.integrity.test.ts` | Layer 1 | Calls `validateCatalogIntegrity(catalogP0, { minPerPattern: 5, minMediaFrames: 2, requiredMediaFormat: 'svg', manifest })` dynamically against `assets/exercises/manifest.json` (1:1 slug/pattern/frame parity, `RES-003` bounds, `>= 1` outbound edge, zero removed concepts, and anchor `κ === 1.0000` check). | `FR-LIB-001`, `RES-001`, `RES-003`, `EVAL-NOV-001` |
| 2 | `src/domain/__tests__/catalog.validation.test.ts` | Layer 1 | **Table-driven negative validator test**: injects malformed fixtures covering `DUPLICATE_ID`, `INVALID_ENUM`, `OVERLAPPING_MUSCLES`, `INVALID_MEDIA_FRAMES`, `INVALID_EQUIVALENCE_FACTORS`, `EMPTY_SUBSTITUTION_EDGES`, `SELF_LOOP_EDGE`, `DUPLICATE_EDGE`, `BROKEN_EDGE`, `PATTERN_UNDERREPRESENTED`, `MANIFEST_PARITY_MISMATCH`, and `FORBIDDEN_CONCEPT`. | `FR-LIB-001` |
| 3 | `src/domain/__tests__/catalog.validation.test.ts` | Layer 1 | **Domain helpers**: `isNonRepExercise` returns `true` for `'seconds'` / `'meters'` and `false` for `'reps'` / `undefined`; `getCatalogFilterOptions` returns deduplicated, deterministically sorted chip values. | `OC-05`, `FR-LIB-002` |
| 4 | `src/domain/__tests__/catalog.search.test.ts` | Layer 1 | **Alias, normalization & ranking**: `"RDL"` / `"OHP"` rank exact aliases ahead of substring hits; `"pull-up"`, `"pull_up"`, and `"pull  up"` produce identical ordered IDs. | `FR-LIB-002` |
| 5 | `src/domain/__tests__/catalog.search.test.ts` | Layer 1 | **Multi-facet AND & empty states**: intersecting `text`, `primaryMuscle`, `movementPattern`, `equipment`, and `mechanics` (case-insensitive); empty query returns deterministic `(name, id)` sort; unsatisfiable combo returns `[]`. | `FR-LIB-002` |
| 6 | `src/domain/__tests__/catalog.search.test.ts` | Layer 1 Perf | **Latency SLA**: warms up once, runs mixed alias + multi-facet queries on a `500`-exercise synthetic catalog via `performance.now()`, asserts worst single query `<= 50 ms`. | `FR-LIB-002`, `NFR-PERF-004` |
| 7 | `src/domain/__tests__/catalog.property.test.ts` | Layer 2 (`fast-check`, `>= 1,000` runs) | **Search invariants**: result is always a subset satisfying every active facet; adding a facet never increases result count; case/separator changes and shuffled input order return identical ordered IDs. | `FR-LIB-002`, `NFR-SAFE-002` |
| 8 | `src/domain/__tests__/catalog.property.test.ts` | Layer 2 (`fast-check`, `>= 1,000` runs) | **Validator purity**: randomly mutated exercise clones never throw and always maintain `valid === (errors.length === 0)`. | `FR-LIB-001`, `NFR-PLAT-002` |
| 9 | `src/data/__tests__/sqliteExerciseRepository.test.ts` | Layer 3 (`node:sqlite`) | **Seeder lifecycle & atomicity**: cold-start `seedCatalog` inserts full catalog (`exercises`, `exercise_media_frames`, `exercise_substitution_edges`) with two-pass FK safety; re-run is idempotent (`insertedCount === 0`); preserves `is_custom = 1` rows and FK-linked `routine_exercises`; rejects invalid catalog pre-transaction and rolls back atomically on mid-seed SQL error. | `NFR-REL-002`, `FR-LIB-001` |
| 10 | `src/data/__tests__/sqliteExerciseRepository.test.ts` | Layer 3 (`node:sqlite`) | **`SqliteExerciseRepository` behavior**: `listAll`, `getById` hit/miss, `getManyByIds` order preservation/dedupe/partial-miss/empty, `search` alias + AND facets matching pure-TS `searchExercises`, and `logging_unit` column ↔ `equivalenceFactors.loggingUnit` sync. | `NFR-PLAT-004`, `FR-LIB-002` |
| 11 | `src/data/__tests__/inMemoryExerciseRepository.test.ts` | Layer 1 Smoke | **In-memory parity smoke**: single concise test confirming `InMemoryExerciseRepository` matches `getById`, `getManyByIds` order/dedupe, and alias+facet `search` behavior (no duplicated full suite). | `NFR-PLAT-004` |
| 12 | `src/data/__tests__/svgFrames.test.ts` | Layer 1 | **Lookup & prototype safety**: every `mediaFrames[].uri` in `catalog.p0.json` resolves to `<svg` XML containing `id="primary-muscle-highlight"`; `__proto__`, `toString`, and missing URIs return `null`. | `FR-LIB-001`, `DES-004` |
| 13 | `src/data/__tests__/svgFrames.test.ts` | Layer 1 | **Color token substitution**: `resolveSvgFrameColors` replaces `var(--exercise-muscle-accent...)` and `currentColor` cleanly (including monochrome override) while preserving `<path>` geometry and `#primary-muscle-highlight` before `#silhouette` painter's order. | `DES-001`, `DES-004` |
| 14 | `scripts/__tests__/build-svg-bundle.test.mjs` | Build / CI | **Bundler drift & guards**: live `node scripts/build-svg-bundle.mjs --check` exits `0`; temp fixture checks verify drift detection plus rejection of `missingCount > 0`, `.webp`, byte mismatch, missing `#primary-muscle-highlight`, `<script>`/`data:image/`, inline `onload=`, and `> 10 MB`. | `NFR-PERF-005`, `DES-003`, `DES-004` |

*(No standalone test assertions for static schema literals, hardcoded pattern counts, or duplicate constant tables — `catalog.p0.integrity.test.ts` derives expectations directly from `assets/exercises/manifest.json`.)*

---

## 3. Layer 4 — Component Tests (`src/ui/__tests__/ExerciseMediaFrame.test.tsx`)

*Runner setup note*: Current `vitest.config.ts` runs `src/**/*.test.ts` in Node. When implementing `01-exercise-library`, add `@testing-library/react-native` with a `.tsx` test config so these focused behavioral cases run headlessly without slowing Node-only domain tests:

1. **Theme & monochrome token binding**: Default Dark and `themeMode="light"` pass typed `text.primary` silhouette + `accent.primary` muscle colors (zero un-substituted `var(--exercise-muscle-accent`); `highlightPrimaryMuscle={false}` eliminates chromatic fill.
2. **`2–3` frame cycling & cleanup**: Fake timers advance `3f` (`1 → 2 → 3 → 1`) and `2f` (`1 → 2 → 1`) lifts; swapping `frames` resets immediately to `frame-1`; unmounting clears `setInterval`.
3. **OS `Reduce Motion` + tap-to-advance (`NFR-A11Y-004`)**: Mocking `AccessibilityInfo.isReduceMotionEnabled() → true` holds `frame-1` statically across `5,000 ms`; emitting `reduceMotionChanged(true)` mid-cycle stops playback and snaps to `frame-1`; tapping cycles frames and updates `accessibilityLabel` (`"<name>, frame N of M"`).
4. **Fallback & accessibility (`NFR-A11Y-001`, `003`)**: Empty `frames` or unknown URI renders the monochrome placeholder (`"<name>, illustration unavailable"`) without throwing; single-frame hides dots with `accessibilityRole="image"`; `size < 48` applies `hitSlop` to meet `>= 48` target floor with `testID` set.

---

## 4. Existing CI Gates & Deferred Checks

Reused directly without duplicating dedicated test files:
- **`pnpm run ci`**: enforces `tsc --noEmit`, `eslint .` (`no-restricted-imports` domain purity + SQLite UI boundary + `workout-shuffler/no-raw-color-literals`), `prettier --check .`, `vitest run --coverage` (`>= 90%` branch coverage on `src/domain/**`), `check:assets --strict-svg-only --require-muscle-layer` (`97/97`, `287` SVGs, `0` `.webp`, `<= 10 MB`), and `eval`.
- **`pnpm run check:svg-bundle`**: confirms `src/data/svgFrames.json` has zero drift vs. `assets/exercises/`.
- **Visual QC & Deferred E2E**: Sample Dark/Light render check (`48×48` & `256×256`, `<= 10%` emerald screen coverage per `DES-001`/`DES-004`, `150%` font scale wrapping) and offline Maestro flows handed off to `03-routine-management` (Routine Editor thumbnails) and `04-workout-logging` (`+ Add Exercise` alias search).

---

## 5. Exit Criteria

1. `pnpm run ci` and `pnpm run check:svg-bundle` exit `0` (`>= 90%` branch coverage on `src/domain/**`).
2. All `14` lean headless tests and `4` `ExerciseMediaFrame` behavioral tests pass with zero skipped tests, `TODO`s, or disabled lint rules.
3. Zero removed `BRD-001 v1.4.0` concepts (`EquipmentProfile`, injury/joint-stress exclusions, `setType`, `tempo`) exist in `catalog.p0.json`, `src/domain/catalog.ts`, repositories, or `ExerciseMediaFrame.tsx`.
