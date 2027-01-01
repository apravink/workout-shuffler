# Test Plan: Routine Management & Bundled Starter Templates (`03-routine-management`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec Reference** | [`spec.md`](spec.md) (`03-routine-management`) |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.4.0` §8.3 Five-Layer Test Pyramid) |
| **ADRs & Research** | [`ADR-001`](../../docs/architecture/ADR-001-platform-navigation-storage-backend-seam.md) · [`ADR-002`](../../docs/architecture/ADR-002-exercise-catalog-media-pipeline.md) (§2.1) · [`RES-001`](../../docs/research/starter-routines-catalog.md) (`OC-01`–`OC-06`) |
| **Design Kit & Mocks** | [`docs/design/tokens.json`](../../docs/design/tokens.json) (`DES-001` `v1.2.0`) · `02-routines.png` · `02b-starter-templates.png` · `03-routine-editor.png` |
| **Covered Requirements** | `FR-RTN-001`, `FR-RTN-002`, `FR-RTN-004`, `FR-RTN-005`, `FR-LIB-002`, `FR-SHF-003`, `NFR-REL-001`, `NFR-REL-002`, `NFR-SAFE-002`, `NFR-A11Y-001`–`004`, `NFR-PLAT-002`, `NFR-PLAT-004` |
| **Authoring Date** | `2027-01-01` |

**Guiding Principle (PO Lean-Test Rule)**: Keep this suite crisp at **`9` high-signal behavioral and invariant tests** — zero constant/static-literal tests, zero duplicated `InMemory` vs. `Sqlite` suites (verify real `node:sqlite` thoroughly plus `1` `InMemory` smoke test). Headless Node suites run in CI without emulators or network access.

---

## 2. Lean Test Matrix (`9` High-Signal Behavioral Tests)

| # | Test File | Layer | Behavioral / Invariant Check | Covered IDs |
| :---: | --- | --- | --- | --- |
| 1 | `src/domain/__tests__/routine.test.ts` | Layer 1 | **Validation bounds & error collection**: table-driven checks confirm `validateRoutine` rejects empty name, duplicate `slotId`, `targetSets` outside `1..20`, `repRangeMin`/`repRangeMax` outside `1..100`, `repRangeMin > repRangeMax`, `restSeconds` outside `0..600`, out-of-range `targetRpe`/`targetRir`, unknown `exerciseId` (when `validExerciseIds` supplied), and removed-concept keys; accepts empty blank draft (`items: []`) and inclusive boundary values (`1`, `20`, `100`, `0`, `600`). | `FR-RTN-001`, `FR-RTN-002` |
| 2 | `src/domain/__tests__/routine.test.ts` | Layer 1 | **Reorder & live muscle-group volume summary**: `reorderRoutineItems`, `moveRoutineItem`, and `removeRoutineItem` return new arrays with contiguous `orderIndex` (`0..n-1`) without mutating inputs; `computeMuscleVolumeSummary` updates `primarySets`, fractional `secondarySets` (`0.5×`), `totalWorkingSets`, and deterministically sorted `orderedPrimary` synchronously after add/remove/set edits. | `FR-RTN-002`, `FR-RTN-005`, `NFR-SAFE-002` |
| 3 | `src/domain/__tests__/routine.test.ts` | Layer 1 | **Deep-copy duplication & metadata stripping**: `duplicateRoutine` strips `templateMetadata`, allocates fresh `slotId`s via injected factory, deep-clones items without shared refs, leaves `source` untouched, appends `" (Copy)"` by default (`FR-RTN-004`), and omits `" (Copy)"` when `appendCopySuffix: false` (`FR-RTN-001` template instantiation). | `FR-RTN-001`, `FR-RTN-004`, `NFR-SAFE-002` |
| 4 | `src/domain/__tests__/routine.test.ts` | Layer 1 | **Consecutive unshuffled count & recency formatting**: evaluates newest-first completed sessions covering `N` consecutive unshuffled runs (`"N consecutive sessions · unshuffled"`), reset after a shuffle swap (`"1 session since shuffle"` / `"k sessions since shuffle"`), skipped-session streak breaks, cold start (`"No sessions yet"` / `"Never"`), and deterministic `formatRelativeAge` (`Today`, `Nd ago`, `Nw ago`) from injected `nowIso`. | `FR-RTN-002`, `FR-RTN-004`, `NFR-SAFE-002` |
| 5 | `src/data/__tests__/sqliteRoutineRepository.test.ts` | Layer 3 (`node:sqlite`) | **`seedTemplates` FK integrity & idempotency**: after `0001_initial`, `0002_onboarding_flag`, and `seedCatalog`, `seedTemplates` inserts all `20` starter template days (`8` programs: `R01, R03, R05, R06, R08, R11, R16, R17`) with valid `exercise_id` FKs, read-only `templateMetadata`, and `isLockedByDefault === false`; re-running is idempotent (`insertedCount === 0`, zero duplicates, zero mutation to user routines). | `FR-RTN-001`, `RES-001`, `ADR-002`, `NFR-REL-002` |
| 6 | `src/data/__tests__/sqliteRoutineRepository.test.ts` | Layer 3 (`node:sqlite`) | **CRUD, template immutability & session preservation on delete**: `save` creates/updates user routines with reordered `order_index`, refuses overwriting `is_template = 1`, and strips `templateMetadata`; `listUserRoutines` excludes templates; `listStarterTemplates` applies AND filters (`experienceLevel`, `specialization`, `sportTag`); `duplicate` persists an independent `is_template = 0` copy with `" (Copy)"` and `0` linked sessions; `delete` removes the user routine while preserving completed `workout_sessions` (`source_routine_id = NULL`) and rejects deleting bundled templates. | `FR-RTN-001`, `FR-RTN-002`, `FR-RTN-004`, `NFR-REL-002` |
| 7 | `src/data/__tests__/inMemoryRoutineRepository.test.ts` | Layer 1 Smoke | **`InMemoryRoutineRepository` parity smoke**: single concise test verifying template filtering, `save`, `duplicate` (strips `templateMetadata` + appends `" (Copy)"`), `listUserRoutines`, and `delete` match SQLite semantics for Expo Web/fallback (no duplicated suite). | `NFR-PLAT-004`, `NFR-REL-001` |
| 8 | `src/store/__tests__/useRoutineStore.test.ts` | Layer 1 | **Zustand mediation & rollback**: `hydrate(repo)` populates user routines and starter templates; `createBlankRoutine`, `createFromTemplate`, `saveRoutine`, `renameRoutine`, `duplicateRoutine`, and `deleteRoutine` route strictly through injected `RoutineRepository`; rejected writes roll back optimistic state and rethrow. | `FR-RTN-001`, `FR-RTN-004`, `NFR-PLAT-004` |
| 9 | `src/ui/__tests__/routines.test.tsx` | Layer 4 (RNTL*) | **Screen behavior, B1 tokens & scope guardrails**: verifies (a) `routines.tsx` renders user routines only (**zero `Templates` tab**, recency, Dynamicism emerald `>= 50` / caution orange `< 50`, `+ New` → `/routines/new`); (b) `new.tsx` shows `Create Blank Routine` (name-only modal), read-only `Experience`/`Specialization` filter chips, and empty-combo fallback; (c) `[id].tsx` renders `48×48` `ExerciseMediaFrame`, unshuffled count, emerald lock toggle, live muscle volume updates, `+ Add Exercise` alias search modal, delete confirmation (`destructive` variant), docked emerald-bordered `Shuffle` + stark primary `Start Workout`, and **zero** `Experience`/`Specialization` inputs on custom routines. | `FR-RTN-001`, `FR-RTN-002`, `FR-RTN-004`, `FR-RTN-005`, `FR-LIB-002`, `FR-SHF-003`, `DES-001`, `NFR-A11Y-001`–`004` |

*\*RNTL runner note: Current `vitest.config.ts` runs `src/**/*.test.ts` in Node. Tests `#1`–`#8` execute directly in Node Vitest; test `#9` runs once `@testing-library/react-native` is configured for `.tsx` component tests (or verified via Expo Web / Maestro smoke in the interim).*

---

## 3. Existing CI Gates & Manual / Visual Spot-Checks

Reused directly without duplicating dedicated test files:

- **`pnpm run ci`**: enforces `tsc --noEmit`, `eslint .` (domain purity, SQLite bans in `src/store/`, `src/ui/`, `app/`, and `workout-shuffler/no-raw-color-literals`), `prettier --check .`, `vitest run` (`>= 90%` branch coverage on `src/domain/**`), `check:assets --strict-svg-only --require-muscle-layer`, and `eval`.
- **Visual & Accessibility Check (`DES-001`, `NFR-A11Y-001`–`004`)**:
  - Compare Dark (default) and Light renders against `02-routines.png`, `02b-starter-templates.png`, and `03-routine-editor.png`: monochrome chrome, emerald strictly on Dynamicism `>= 50`, lock icon when locked, `Shuffle` border, and SVG primary-muscle layer (`<= 10%` coverage).
  - Verify `>= 44×44 pt` (iOS) / `>= 48×48 dp` (Android) hit targets, `OS Reduce Motion` static `frame-1` hold on Routine Editor thumbnails, and `150%` Dynamic Type wrapping without clipped labels or hidden docked CTAs.
- **Deferred E2E Smoke (Maestro)**: Fresh install offline → `Routines` (`+ New`) → filter templates → add template → reorder/lock/edit sets → live muscle volume updates → save → duplicate → delete routine.

---

## 4. Exit Criteria

1. `pnpm run ci` exits `0` with zero lint violations, zero raw color literals outside `src/theme/`, and zero new SQLite migrations.
2. Node headless tests `#1`–`#8` pass with zero skipped tests or duplicated `InMemory` suites; Layer 4 test `#9` passes with RNTL (or is explicitly tracked pending runner setup).
3. Zero removed `BRD-001 v1.4.0` concepts appear in `templates.p0.json`, `src/domain/routine.ts`, repositories, store, or screens.
