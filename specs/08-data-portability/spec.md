# Specification: Local Data Portability & Lossless Units (`08-data-portability`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec ID** | `08-data-portability` |
| **Phase** | `P0` Versioned JSON Backup/Restore & Lossless `kg`/`lb` Switching *(with `P1` `retainedRoutineMetrics` portability included)* |
| **Status** | Aligned with Implementation (`#278`, `#279`, `#280`) |
| **Authoring Date** | `2027-01-01` |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.4.0`) |
| **Architecture ADRs** | [`ADR-001`](../../docs/architecture/ADR-001-platform-navigation-storage-backend-seam.md) · [`ADR-003`](../../docs/architecture/ADR-003-dynamicism-engine-and-prng.md) (`OD-05`) |
| **Upstream Specs** | [`00-foundation-platform`](../00-foundation-platform/spec.md) · [`02-onboarding-preferences`](../02-onboarding-preferences/spec.md) · [`03-routine-management`](../03-routine-management/spec.md) · [`04-workout-logging`](../04-workout-logging/spec.md) · [`05-dashboard-dynamicism`](../05-dashboard-dynamicism/spec.md) · [`06a-manual-shuffle`](../06a-manual-shuffle/spec.md) |
| **Design Kit** | [`docs/design/design-spec.md`](../../docs/design/design-spec.md) · [`docs/design/tokens.json`](../../docs/design/tokens.json) (`DES-001` Theme Kit `v1.2.0`, **B1 — Stealth + Surgical Emerald**) |
| **Covered Requirements** | `FR-DAT-001`, `FR-DAT-002` *(plus `FR-DAT-004` backup schema readiness; supporting `FR-DAT-003` secret-free export hygiene, `NFR-REL-001`, `NFR-REL-002`, `NFR-SAFE-001`, `NFR-SAFE-002`, `NFR-SEC-001`, `NFR-SEC-002`, `NFR-PLAT-001`–`004`, `NFR-A11Y-001`–`004`)* |
| **Test Plan** | [`test-plan.md`](test-plan.md) |

### Repository Alignment Notes

This spec aligns directly with the existing schema, domain primitives, and landed `08-data-portability` modules with **zero new SQLite migrations** and **zero new native npm dependencies**:

- **SQLite tables covered ([`0001_initial.ts`](../../src/data/migrations/0001_initial.ts) & [`0002_onboarding_flag.ts`](../../src/data/migrations/0002_onboarding_flag.ts))**:
  - **Exported/imported user tables**: `user_preferences` (singleton `id = 1`, including `onboarding_completed` and `theme_mode` from `0002_onboarding_flag.ts`), `routines` (**user routines only**, `is_template = 0`), `routine_exercises`, `workout_sessions`, `session_exercises`, `logged_sets`, and `retained_routine_metrics`.
  - **Preserved read-only/internal tables (never exported, never deleted)**: `schema_migrations`, `exercises`, `exercise_media_frames`, `exercise_substitution_edges`, and bundled starter templates (`routines WHERE is_template = 1`, and their `routine_exercises`).
  - **Integer canonical columns preserved**: `reference_bodyweight_grams`, `weight_grams`, `total_volume_grams`, and `dynamicism_score_bps` (exact hundredths `0..10000`, matching [`toScoreBps`](../../src/domain/dynamicism/scoring.ts)).
- **Reused pure-TS helpers (zero duplication)**:
  - [`src/domain/types.ts`](../../src/domain/types.ts): `UserPreferences`, `Routine`, `RoutineExercise`, `LoggedSet`, `SessionExercise`, `ShuffleMetadata`, `DynamicismBreakdown`, `WorkoutSession`, `RetainedRoutineMetrics`.
  - [`src/domain/units.ts`](../../src/domain/units.ts): `LB_TO_KG`, `KG_TO_LB`, `kgToGrams`, `gramsToKg`, `kgToLb`, `lbToKg`, `roundDisplayWeight`, `formatWeightFromKg` (`FR-DAT-002`).
  - [`src/domain/dynamicism/scoring.ts`](../../src/domain/dynamicism/scoring.ts): `toScoreBps`.
- **Zero new native packages ([`package.json`](../../package.json))**: `expo-clipboard`, `expo-file-system`, and `expo-sharing` are not installed. `Export JSON` uses React Native `Modal` + selectable read-only `TextInput` (plus a guarded web-only Blob download via `globalThis`); `Import JSON` uses `Modal` + multiline paste `TextInput`.

---

## 2. Scope, Non-Goals & Guardrails

### In Scope (`08-data-portability`)

1. **Pure-TS Versioned Backup Module ([`src/domain/backup.ts`](../../src/domain/backup.ts))** — zero React/Expo/Node/SQLite/network imports (`NFR-PLAT-002`), zero `Math.random()` / `Date.now()` (`NFR-SAFE-002`):
   - `BACKUP_SCHEMA_VERSION = '1.0.0'`.
   - DTOs: `BackupPreferencesDto`, `BackupPayload`, `BackupDryRunSummary`, `ParseBackupResult`.
   - `serializeBackup(payload)`: recursively key-sorted 2-space pretty-printed JSON with trailing `\n`.
   - `parseAndValidateBackup(rawJson, validExerciseIds?)`: strict JSON/schema/version validation, recursive removed-concept rejection, numeric/range/timestamp checks, duplicate ID detection, `sessionExerciseId` parent consistency, and dangling `exerciseId` reference detection.
2. **Transport-Agnostic `BackupService` ([`src/data/BackupService.ts`](../../src/data/BackupService.ts))**:
   - Async `BackupService` class exposing `exportJson(nowIso?)`, `dryRunImport(rawJson)`, and `importJson(rawJson, mode: 'merge' | 'replace_all')`.
   - Uses `SqlExecutor.withTransaction(...)` for 100% atomic SQLite imports with rollback on any error (`NFR-REL-002`), exact integer `weight_grams` / `total_volume_grams` / `reference_bodyweight_grams` / `dynamicism_score_bps` persistence, chunked `IN` queries, and deterministic UTF-16 sorting.
   - Falls back cleanly to injected repositories (`InMemory` container on Expo Web / initialization fallback) so both storage modes share one service contract (`NFR-PLAT-004`, `NFR-REL-001`).
   - Wired onto `AppDataContainer.backup` in [`src/data/container.tsx`](../../src/data/container.tsx) and re-exported from [`src/data/index.ts`](../../src/data/index.ts).
3. **Lossless `kg` / `lb` Switching Guarantee (`FR-DAT-002`)**:
   - Canonical mass stays immutable in `weightKg` / integer `weightGrams`; UI display/input converts exclusively via [`src/domain/units.ts`](../../src/domain/units.ts). Repeated `kg ↔ lb` toggles never mutate stored mass or cause rounding drift in e1RM, volume, Dynamicism, or backup JSON.
4. **Settings UI `Data & Backup` Section ([`app/(tabs)/settings.tsx`](../../app/%28tabs%29/settings.tsx))**:
   - `Export JSON` copyable modal (selectable multiline JSON, byte & record summary, guarded web-only Blob download).
   - `Import JSON` paste modal with `Validate Preview` dry-run counts/errors, `Merge` action, destructive `Replace All` inline confirmation step using `status.destructive`, and post-import Zustand store hydration.

### Explicit Non-Goals (Deferred)

- **`P1` Routine-Deletion Rollup Pruning Logic & UI (`FR-DAT-004`)**: Pruning raw sessions into `RetainedRoutineMetrics` on routine deletion stays deferred to `P1`; `retainedMetrics` is already round-tripped losslessly in `v1.0.0` backups.
- **`P1` Model Privacy Disclosure (`FR-DAT-003`)**: Belongs to `07-model-intelligence-layer`.
- **`P2` Custom Exercises (`FR-LIB-003`)**: Bundled `exercises` stays read-only in `P0`.
- **Cloud Sync / Backend Account Migration (`v2.0`)**: Prepared architecturally via `NFR-PLAT-004` JSON/UUID/ISO-8601 DTOs.
- **OS File Picker / CSV Export**: Excluded from `P0`; selectable JSON + guarded web Blob download covers MVP with zero extra native packages.

### Zero Removed Concepts & Security Guardrail (`BRD-001 v1.4.0`)

| Prohibited Concept / Risk | Enforcement |
| --- | --- |
| Removed `BRD-001` concepts (`equipmentProfiles`, `jointStressTags`, `setType`, `tempo`) | Rejected recursively at any depth inside `parseAndValidateBackup` (`REMOVED_CONCEPT_KEYS`) |
| Bundled starter templates inside user backups | `exportJson` reads `is_template = 0` user routines only; `importJson` protects `is_template = 1` rows from deletion or ID collision |
| API keys, tokens, credentials, BYOK fields | Never emitted by `exportJson` or accepted in `user_preferences` / backup UI (`FR-DAT-003`, `NFR-SEC-001`, `NFR-SEC-002`) |
| Non-deterministic globals in `src/domain/backup.ts` | Zero `Date.now()`, `Math.random()`, React, Expo, or Node imports (`NFR-PLAT-002`, `NFR-SAFE-002`) |
| Raw color literals outside `src/theme/` | Strictly prohibited by ESLint `workout-shuffler/no-raw-color-literals` (`DES-001`) |
| Solid emerald buttons or `status.destructive` misuse | Prohibited; `status.destructive` is reserved strictly for destructive `Replace All` confirmation controls |

---

## 3. File Layout

```text
workout-shuffler/
├── app/
│   └── (tabs)/
│       └── settings.tsx                    # Data & Backup SurfaceCard, Export & Import modals, store refresh
├── src/
│   ├── domain/
│   │   ├── index.ts                        # export * from './backup'
│   │   ├── backup.ts                       # BACKUP_SCHEMA_VERSION, serializeBackup, parseAndValidateBackup
│   │   └── __tests__/
│   │       └── backup.test.ts              # 4 lean behavioral tests (#163)
│   └── data/
│       ├── index.ts                        # Exports BackupService + option/result types
│       ├── BackupService.ts                # Transactional SqlExecutor + InMemory repository fallback
│       ├── container.tsx                   # AppDataContainer.backup wired on both sqlite & memory modes
│       └── __tests__/
│           └── backupService.test.ts       # 3 node:sqlite + 1 InMemory smoke test (#163)
```

---

## 4. Pure-TS Backup Contract ([`src/domain/backup.ts`](../../src/domain/backup.ts))

### 4.1 Exact Exported Types & Constants

```ts
export const BACKUP_SCHEMA_VERSION = '1.0.0' as const;

export interface BackupPreferencesDto extends UserPreferences {
  readonly onboardingCompleted?: boolean;
  readonly themeMode?: 'dark' | 'light';
}

export interface BackupPayload {
  readonly schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  readonly exportedAt: string;
  readonly preferences: BackupPreferencesDto;
  readonly routines: readonly Routine[];
  readonly sessions: readonly WorkoutSession[];
  readonly retainedMetrics: readonly RetainedRoutineMetrics[];
}

export interface BackupDryRunSummary {
  readonly valid: boolean;
  readonly schemaVersion: string | null;
  readonly routineCount: number;
  readonly sessionCount: number;
  readonly retainedMetricCount: number;
  readonly missingExerciseIds: readonly string[];
  readonly errors: readonly string[];
}

export type ParseBackupResult =
  | {
      readonly ok: true;
      readonly payload: BackupPayload;
      readonly summary: BackupDryRunSummary;
    }
  | {
      readonly ok: false;
      readonly summary: BackupDryRunSummary;
    };

export function serializeBackup(payload: BackupPayload): string;

export function parseAndValidateBackup(
  rawJson: string,
  validExerciseIds?: ReadonlySet<string>,
): ParseBackupResult;
```

### 4.2 Lossless Canonical Mass & Score Storage (`FR-DAT-001`, `FR-DAT-002`)

1. **Mass (`weightKg` / `weightGrams`)**:
   - SQLite persists `user_preferences.reference_bodyweight_grams`, `workout_sessions.total_volume_grams`, `logged_sets.weight_grams`, and `retained_routine_metrics.total_volume_grams` as exact non-negative integers (positive for `reference_bodyweight_grams`).
   - `BackupService` exports both canonical `weightKg = gramsToKg(row.weight_grams)` and exact integer `weightGrams = row.weight_grams` on every `LoggedSet`, and writes back `set.weightGrams ?? kgToGrams(set.weightKg)` on import — guaranteeing zero float drift across `Export → Reset DB → Import`.
2. **Dynamicism (`dynamicismScore` / `scoreBps`)**:
   - SQLite persists `workout_sessions.dynamicism_score_bps` (nullable integer `0..10000`) and `retained_routine_metrics.dynamicism_score_sum_bps` / `dynamicism_score_count`.
   - `BackupService` decodes `dynamicism_score_bps / 100` to `dynamicismScore` (`[0, 100]`, 2 decimal places) and encodes back to exact integer `score_bps` on import via rounded hundredths clamped to `[0, 10000]`.
3. **Lossless Unit Switching (`FR-DAT-002`)**:
   - Switching `unitSystem` between `'kg'` and `'lb'` changes presentation/input boundary conversion only ([`src/domain/units.ts`](../../src/domain/units.ts)). Stored `weight_grams` / canonical `weightKg`, volume, PRs, e1RM, Dynamicism, and backup JSON remain completely invariant across repeated `kg ↔ lb` toggles.

### 4.3 Deterministic Serialization (`serializeBackup`)

- Recursively sorts object keys (`Object.keys(value).sort()`) and emits 2-space formatted JSON with a trailing newline (`\n`), ensuring byte-identical output for equivalent payloads (`NFR-SAFE-002`).
- Pure function — caller supplies `exportedAt` explicitly (zero `Date.now()` / `new Date()` in `src/domain/`).

### 4.4 Strict Dry-Run Validation (`parseAndValidateBackup`)

- Never throws on malformed/corrupted/incompatible strings; always returns `ParseBackupResult` containing `summary`.
- **Syntax & envelope**: rejects invalid JSON, non-plain-object root, unsupported `schemaVersion` (must equal `'1.0.0'`), invalid `exportedAt` ISO timestamp, and missing/non-array `routines`, `sessions`, or `retainedMetrics`.
- **Removed concepts**: recursively scans every object at any depth and rejects `equipmentProfiles`, `jointStressTags`, `setType`, and `tempo`.
- **Preferences**: validates `unitSystem` (`'kg' | 'lb'`), `defaultRestSeconds` (`0..600`), `defaultShuffleIntensity` (`'conservative' | 'balanced' | 'adventurous'`), optional positive finite `referenceBodyweightKg`, optional boolean `onboardingCompleted`, and optional `themeMode` (`'dark' | 'light'`).
- **Routines, sessions & retained metrics**:
  - Validates required strings, ISO timestamps, enum constraints (`experienceLevel`, `specialization`, `status`, `side`, `engineSource`, `appliedScope`, `changeType`, `freshnessBand`, `lowBandReason`), non-negative finite weights/volumes, non-negative integer reps/indices/counts, and `repRangeMax >= repRangeMin`.
  - Rejects duplicate IDs across `routines`, `routine.items` (`slotId`), `sessions`, `session.exercises`, `exercise.sets`, and `retainedMetrics`.
  - Validates `loggedSet.sessionExerciseId === parentExercise.id`.
- **Referential integrity**: when `validExerciseIds` is provided, checks every referenced `exerciseId` in `routine.items`, `session.exercises`, and `shuffleMetadata.changes`, collecting missing IDs in `summary.missingExerciseIds` and failing validation (`ok: false`).

---

## 5. Transactional `BackupService` ([`src/data/BackupService.ts`](../../src/data/BackupService.ts))

### 5.1 Contract

```ts
export type BackupImportMode = 'merge' | 'replace_all';

export interface BackupImportResult {
  readonly mode: BackupImportMode;
  readonly importedRoutines: number;
  readonly importedSessions: number;
  readonly importedRetainedMetrics: number;
}

export interface BackupServiceOptions {
  readonly exercises: ExerciseRepository;
  readonly routines: RoutineRepository;
  readonly sessions: SessionRepository;
  readonly preferences: ExtendedPreferencesRepository;
  readonly executor?: SqlExecutor;
  readonly nowIso?: () => string;
}

export interface BackupDryRunResult {
  readonly ok: boolean;
  readonly payload?: BackupPayload;
  readonly summary: BackupDryRunSummary;
}
```

Methods on `BackupService`:

- **`exportJson(nowIso?: string): Promise<string>`**:
  - Reads `user_preferences`, **user routines only** (`is_template = 0`), all sessions (`completed`, `in_progress`, `abandoned`) with child `session_exercises` and `logged_sets`, and `retained_routine_metrics` (using exact integer `*_grams` and `*_bps` columns when `executor` is present).
  - Returns `serializeBackup(payload)`.
- **`dryRunImport(rawJson: string): Promise<BackupDryRunResult>`**:
  - Loads active catalog `validExerciseIds` from `ExerciseRepository.listAll()` (or `exercises` table) and delegates to `parseAndValidateBackup(rawJson, validExerciseIds)` with zero writes.
- **`importJson(rawJson: string, mode: BackupImportMode): Promise<BackupImportResult>`**:
  - Validates payload first via `dryRunImport(rawJson)`; throws on invalid payload before mutating any state.
  - **SQLite path (`executor` supplied)**: executes inside a single `executor.withTransaction(async (tx) => { ... })`:
    - Checks for starter-template ID collisions (`is_template = 1` rows are never overwritten or deleted).
    - **`replace_all`**: deletes in FK-safe child-first order (`logged_sets` → `session_exercises` → `workout_sessions` → `retained_routine_metrics` → user `routine_exercises` → `routines WHERE is_template = 0`), **never** deleting `schema_migrations`, `exercises*`, or `routines WHERE is_template = 1`; then upserts `user_preferences` and inserts backup routines, sessions, sets, and retained metrics using exact integer grams and bps.
    - **`merge`**: upserts `user_preferences`, user `routines` (replacing each matched routine's slots), `workout_sessions` (replacing each matched session's exercises/sets), and `retained_routine_metrics` by primary key — preserving untouched local records and idempotently handling repeated imports.
    - Any error inside `withTransaction` triggers full SQLite rollback, preserving 100% of pre-import rows (`NFR-REL-002`).
  - **InMemory fallback path (`executor` omitted)**: uses injected `InMemory*Repository` instances with a private fallback map for imported `retainedMetrics` (since `InMemorySessionRepository` exposes no public write method for `retainedMetrics`), supporting `exportJson`, `dryRunImport`, `merge`, and `replace_all` on Web/fallback mode (`NFR-PLAT-004`, `NFR-REL-001`).

### 5.2 DI Container & Barrel Exports

- [`src/data/container.tsx`](../../src/data/container.tsx): `AppDataContainer` exposes `readonly backup: BackupService;`, constructed in both `createMemoryContainer` and SQLite `init()` (passing `executor`).
- [`src/data/index.ts`](../../src/data/index.ts): re-exports `BackupService`, `BackupDryRunResult`, `BackupImportMode`, `BackupImportResult`, and `BackupServiceOptions`.

---

## 6. Settings UI: `Data & Backup` ([`app/(tabs)/settings.tsx`](../../app/%28tabs%29/settings.tsx))

Obeys `DES-001` Theme Kit `v1.2.0` (**B1 — Stealth + Surgical Emerald**), WCAG 2.1 AA (`NFR-A11Y-002`), Dynamic Type up to `150%` (`NFR-A11Y-004`), `>= 48×48 dp` / `>= 44×44 pt` touch targets (`NFR-A11Y-001`), semantic `accessibilityRole` / `accessibilityLabel` / `testID` (`NFR-A11Y-003`), zero SQLite imports (`NFR-PLAT-004`), and zero raw color literals. All existing Settings sections (`Weight Unit`, `Default Rest Timer`, `Default Shuffle Intensity`, `Bodyweight (Optional)`, `Appearance`, `Setup`, `About & Credits` with `CC BY-SA 4.0`, and `NFR-SAFE-003` non-medical disclaimer) remain intact.

### 6.1 `Data & Backup` Card (`testID="settings-data-backup-card"`)

- Positioned immediately above `About & Credits`.
- Monochrome status notice (`testID="settings-backup-status"`, `accessibilityLiveRegion="polite"`).
- Action buttons:
  - `Export JSON` (`testID="settings-export-button"`).
  - `Import JSON` (`testID="settings-import-button"`).

### 6.2 `Export JSON` Modal (`testID="backup-export-modal"`)

- Calls `data.backup.exportJson(new Date().toISOString())`.
- Displays schema version, UTF-8 byte count, and hairline-divided `tabular-nums` summary (`testID="backup-export-summary"` with `backup-export-routines-count`, `backup-export-sessions-count`, `backup-export-retained-count`).
- Displays formatted JSON inside a selectable read-only multiline `TextInput` (`testID="backup-export-json-input"`, `editable={false}`, `selectTextOnFocus`).
- Offers a guarded web-only Blob download button (`testID="backup-export-download-button"`, via `globalThis` checking `document`/`Blob`/`URL.createObjectURL` with zero extra packages) and `Close` (`testID="backup-export-close-button"`).

### 6.3 `Import JSON` Modal (`testID="backup-import-modal"`)

- `KeyboardAvoidingView` + scrollable content containing multiline paste `TextInput` (`testID="backup-import-json-input"`). Editing pasted JSON clears any prior preview, error, or confirmation state.
- `Validate Preview` button (`testID="backup-import-validate-button"`) invokes `data.backup.dryRunImport(raw)`:
  - Renders `backup-import-preview` showing `tabular-nums` counts (`backup-preview-routines-count`, `backup-preview-sessions-count`, `backup-preview-retained-count`), or `backup-import-validation-errors` / `backup-import-error` plus `missingExerciseIds`.
- Import actions (available once dry-run preview passes):
  - `Merge` (`SecondaryButton`, `testID="backup-import-merge-button"`).
  - `Replace All` (`SecondaryButton variant="destructive"`, `testID="backup-import-replace-button"`, outlined in `colors.status.destructive`) opening an inline destructive confirmation panel (`testID="backup-replace-confirm-panel"`) with `Cancel` (`backup-replace-cancel-button`) and `Confirm Replace All` (`SecondaryButton variant="destructive"`, `backup-replace-confirm-button`). `status.destructive` is strictly scoped to destructive replace confirmation.
- `Close` (`testID="backup-import-close-button"`).

### 6.4 Post-Import Store Refresh

After `data.backup.importJson(importRaw, mode)` resolves:

```ts
await Promise.all([
  usePreferencesStore.getState().hydrate(data.preferences),
  useRoutineStore.getState().hydrate(data.routines),
  useHistoryStore.getState().hydrate(data.sessions, data.exercises),
]);
```

*(Displays a monochrome success summary on `settings-backup-status`. See Section 7 for recommended follow-up hardening to refresh the remaining 2 Zustand stores — `useActiveWorkoutStore` and `useShuffleStore` — so stale active/draft state cannot survive `replace_all`.)*

---

## 7. Follow-Up Hardening Notes (Non-Blocking Post-`P0` Polish)

Documented here so future maintenance closes minor gaps without expanding `08-data-portability` scope:

1. **Full 5-store post-import refresh in `settings.tsx`**: Currently refreshes `usePreferencesStore`, `useRoutineStore`, and `useHistoryStore`. On `replace_all`, also call `useActiveWorkoutStore.getState().hydrateActiveSession(data.sessions, data.dynamicism)`, `clearRest()`, `clearLastPrHit()`, `useShuffleStore.getState().cancel()`, and `useShuffleStore.getState().consumeAcceptedDraft()` so no stale active session, timer, or accepted one-time shuffle draft lingers.
2. **`dynamicism_records` table portability**: `0001_initial.ts` defines `dynamicism_records`, though `P0` currently persists session scores on `workout_sessions.dynamicism_score_bps`. Add `dynamicismRecords` to backup schema `v1.1.0` when `P1` freshness tracking (`FR-DYN-003`) begins writing standalone `exercise`/`routine` rows to `dynamicism_records`.
3. **InMemory `retainedMetrics` & rollback parity**: Extend `InMemorySessionRepository` (and `InMemory*Repository`) with snapshot/restore write methods so `BackupService` avoids its private fallback map for `retainedMetrics` and guarantees mid-apply rollback on the `InMemory` adapter too.
4. **Conflict & precision hardening in `parseAndValidateBackup`**: Consider adding explicit `dynamicismScore`/`dynamicismScoreBps` & `weightKg`/`weightGrams` cross-check rejection, `<= 1` `in_progress` session check in `merge` mode, prototype-pollution key guards (`__proto__`/`constructor`/`prototype`), and strict `YYYY-MM-DDTHH:mm:ss(.sss)?Z` calendar validation when promoting to `v1.1.0`.
