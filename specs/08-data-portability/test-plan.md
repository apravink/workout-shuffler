# Test Plan: Local Data Portability & Lossless Units (`08-data-portability`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec Reference** | [`spec.md`](spec.md) (`08-data-portability`) |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.4.0` §8.3 Test Pyramid) |
| **ADRs** | [`ADR-001`](../../docs/architecture/ADR-001-platform-navigation-storage-backend-seam.md) · [`ADR-003`](../../docs/architecture/ADR-003-dynamicism-engine-and-prng.md) (`OD-05`) |
| **Design Kit** | [`docs/design/tokens.json`](../../docs/design/tokens.json) (`DES-001` `v1.2.0`) · [`docs/design/design-spec.md`](../../docs/design/design-spec.md) |
| **Covered Requirements** | `FR-DAT-001`, `FR-DAT-002` *(plus `FR-DAT-004` backup schema readiness, `FR-DAT-003` secret-free export, `NFR-REL-001`, `NFR-REL-002`, `NFR-SAFE-001`, `NFR-SAFE-002`, `NFR-SEC-001`, `NFR-SEC-002`, `NFR-PLAT-001`–`004`, `NFR-A11Y-001`–`004`)* |
| **Authoring Date** | `2027-01-01` |

**Guiding Principle (PO Lean-Test Rule `#163`)**: Keep automated tests crisp at **`8` high-signal behavioral and invariant tests** — zero constant/static-literal tests, zero duplicated `InMemory` vs `Sqlite` suites (full persistence coverage on real `node:sqlite` + `1` focused `InMemory` smoke test).

---

## 2. Lean Test Matrix (`8` High-Signal Behavioral Tests)

| # | Test File | Layer | Behavioral / Invariant Check | Covered IDs |
| :---: | --- | --- | --- | --- |
| 1 | [`src/domain/__tests__/backup.test.ts`](../../src/domain/__tests__/backup.test.ts) | Layer 1 (Unit) | **Deterministic serialization & round-trip**: `serializeBackup` emits recursively key-sorted 2-space JSON with trailing `\n`; `parseAndValidateBackup` round-trips a valid payload (preferences, routines, sessions, retained metrics) with `ok: true` and exact `BackupDryRunSummary` counts. | `FR-DAT-001`, `NFR-SAFE-002`, `NFR-PLAT-002` |
| 2 | [`src/domain/__tests__/backup.test.ts`](../../src/domain/__tests__/backup.test.ts) | Layer 1 (Unit) | **Malformed, incompatible & referential rejection**: rejects malformed JSON, non-object root, unsupported `schemaVersion`, negative weights/reps/volumes, duplicate IDs (`routines`, `slotId`, `sessions`, `session.exercises`, `sets`, `retainedMetrics`), and dangling `exerciseId` references when `validExerciseIds` is supplied (reporting `missingExerciseIds`). | `FR-DAT-001`, `NFR-SAFE-001` |
| 3 | [`src/domain/__tests__/backup.test.ts`](../../src/domain/__tests__/backup.test.ts) | Layer 1 (Unit) | **Removed-concept key rejection**: rejects payloads containing `equipmentProfiles`, `jointStressTags`, `setType`, or `tempo` at any nesting depth. | `FR-DAT-001`, `NFR-SEC-001` |
| 4 | [`src/domain/__tests__/backup.test.ts`](../../src/domain/__tests__/backup.test.ts) | Layer 1 / Round-Trip | **Lossless `10×` `kg ↔ lb` preservation across export/import**: toggling `unitSystem` between `'kg'` and `'lb'` across 10 cycles and running `serializeBackup` → `parseAndValidateBackup` preserves canonical `weightKg` / `weightGrams` with zero cumulative drift. | `FR-DAT-002`, `NFR-PLAT-002` |
| 5 | [`src/data/__tests__/backupService.test.ts`](../../src/data/__tests__/backupService.test.ts) | Layer 3 (`node:sqlite`) | **SQLite `export → wipe / replace_all` round-trip**: verifies exact recovery of preferences (`onboarding_completed`, `theme_mode`, `reference_bodyweight_grams`), user routines (`is_template = 0`), sessions/sets (`weight_grams`, `dynamicism_score_bps`), and `retained_routine_metrics`, while preserving bundled `exercises` catalog and `is_template = 1` starter templates untouched. | `FR-DAT-001`, `FR-DAT-002`, `FR-DAT-004`, `NFR-REL-002` |
| 6 | [`src/data/__tests__/backupService.test.ts`](../../src/data/__tests__/backupService.test.ts) | Layer 3 (`node:sqlite`) | **SQLite `merge` idempotency**: importing the same backup twice in `'merge'` mode yields identical row counts and values while preserving extra pre-existing user routines and sessions absent from the backup. | `FR-DAT-001`, `NFR-REL-002` |
| 7 | [`src/data/__tests__/backupService.test.ts`](../../src/data/__tests__/backupService.test.ts) | Layer 3 (`node:sqlite`) | **SQLite atomic rollback on mid-import fault**: throwing halfway through `replace_all` inside `withTransaction` rolls back all deletes and partial inserts cleanly, leaving 100% of pre-existing rows intact. | `FR-DAT-001`, `NFR-REL-002` |
| 8 | [`src/data/__tests__/backupService.test.ts`](../../src/data/__tests__/backupService.test.ts) | Layer 3 (`InMemory` smoke) | **`InMemory` container smoke test**: runs `exportJson` → `dryRunImport` → `importJson` (`merge` / `replace_all`) against `InMemory*Repository` instances, confirming retained metrics and starter templates behave consistently with Web fallback mode. | `FR-DAT-001`, `NFR-PLAT-004`, `NFR-REL-001` |

*SQLite test harness follows [`src/data/__tests__/sessionRepository.test.ts`](../../src/data/__tests__/sessionRepository.test.ts) using `DatabaseSync(':memory:')` from `node:sqlite` with `PRAGMA foreign_keys = ON;` and `runMigrations`.*

---

## 3. CI Gates, Visual & Accessibility Spot-Check, and Deferred E2E

- **`pnpm run ci`**: executes `tsc --noEmit`, `eslint .` (enforcing pure-TS domain boundaries in `src/domain/backup.ts`, zero `Math.random`/`Date.now`, zero `expo-sqlite` in `app/` or `src/store/`, and `workout-shuffler/no-raw-color-literals`), `prettier --check .`, `vitest run`, `check:assets`, and `eval`.
- **Visual & Accessibility Spot-Check (`DES-001`, `NFR-A11Y-001`–`004`)**:
  - Settings `Data & Backup` card (`settings-data-backup-card`) renders cleanly above `About & Credits` in Dark (default) and Light themes with zero raw color literals and `>= 48 dp` / `>= 44 pt` touch targets.
  - `Export JSON` modal (`backup-export-modal`) displays schema version, UTF-8 byte count, `tabular-nums` counts, selectable read-only `backup-export-json-input`, and guarded web-only Blob download (`backup-export-download-button`).
  - `Import JSON` modal (`backup-import-modal`) clears stale preview/confirmation when input changes, surfaces `tabular-nums` dry-run counts on `ok: true` or validation errors + `missingExerciseIds` on `ok: false`, and renders `status.destructive` strictly on destructive `Replace All` confirmation controls (`backup-import-replace-button`, `backup-replace-confirm-button`).
  - Dynamic Type wraps/scrolls cleanly up to `150%`; every interactive control declares `accessibilityRole`, `accessibilityLabel`, and `testID`.
- **Deferred Layer 4/5 (RNTL / Maestro E2E)**: Export JSON in Settings → validate corrupted JSON verifying inline errors & preserved data → paste valid JSON → `Validate Preview` → `Merge` verifying updated Dashboard/Routines/History → `Replace All` verifying inline destructive confirm panel and clean store hydration.

---

## 4. Exit Criteria

1. `pnpm run ci` exits `0` with all `8` lean behavioral tests passing (zero skipped tests, zero constant tests).
2. Zero new SQLite migrations, zero new native packages in `package.json`, zero raw color literals outside `src/theme/`, and zero removed-concept or secret fields accepted or emitted in backup JSON.
3. `BackupService` preserves bundled `exercises` and `is_template = 1` starter templates across `replace_all`, rolls back SQLite cleanly on mid-import failure inside `withTransaction`, and `Settings` refreshes hydrated stores immediately post-import (with remaining `useActiveWorkoutStore` / `useShuffleStore` refresh tracked in [`spec.md`](spec.md) §7).
