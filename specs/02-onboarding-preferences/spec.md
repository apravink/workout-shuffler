# Specification: Onboarding, Preferences & App Shell (`02-onboarding-preferences`)

## 1. Document Control & Traceability

| Field | Value |
| --- | --- |
| **Spec ID** | `02-onboarding-preferences` |
| **Phase** | `P0` App Shell, Preferences & Onboarding (Unblocks feature screens in specs `03`–`08`) |
| **Status** | Ready for Implementation |
| **Authoring Date** | `2027-01-01` |
| **BRD Baseline** | [`docs/BRD.md`](../../docs/BRD.md) (`BRD-001 v1.4.0` — `FR-PRF-001`, `NFR-SAFE-003`) |
| **Architecture ADR** | [`docs/architecture/ADR-001-platform-navigation-storage-backend-seam.md`](../../docs/architecture/ADR-001-platform-navigation-storage-backend-seam.md) (`ADR-001`) |
| **Upstream Specs** | [`specs/00-foundation-platform/spec.md`](../00-foundation-platform/spec.md) (`00-foundation-platform`) · [`specs/01-exercise-library/spec.md`](../01-exercise-library/spec.md) (`01-exercise-library`) |
| **Design Kit** | [`docs/design/design-spec.md`](../../docs/design/design-spec.md) · [`docs/design/tokens.json`](../../docs/design/tokens.json) (`DES-001` Theme Kit `v1.2.0`, **B1 — Stealth + Surgical Emerald**) |
| **Asset Attributions** | [`assets/exercises/ATTRIBUTION.md`](../../assets/exercises/ATTRIBUTION.md) (`97/97` pure SVG, `CC BY-SA 4.0` + `original_clean`; **`0` `RepDB` assets remain**) |
| **Covered Requirements** | `FR-PRF-001`, `NFR-SAFE-003` *(plus supporting `FR-DAT-002`, `NFR-REL-001`, `NFR-REL-002`, `NFR-A11Y-001`–`004`, `NFR-PLAT-001`, `NFR-PLAT-004`, `NFR-SEC-001`, `DES-001`)* |
| **Test Plan** | [`test-plan.md`](test-plan.md) |

### Repository Alignment Notes

This spec aligns strictly with the live repository state rather than repeating superseded draft names:

- **Immutable `0001_initial.ts`**: The v1 schema defines singleton table `user_preferences` (`id = 1`) with `reference_bodyweight_grams` (integer grams). `0001_initial.ts` MUST NOT be edited; new columns land strictly in migration `0002_onboarding_flag.ts`.
- **Unmodified `src/domain/types.ts` & `src/data/repositories.ts`**: Existing `UserPreferences` and `PreferencesRepository` (`get`, `update`) remain intact. `02-onboarding-preferences` layers `AppPreferences` (adding `onboardingCompleted` and `themeMode`) and `ExtendedPreferencesRepository` (`getAppPreferences`, `updateAppPreferences`) in `src/data/` so downstream domain code stays untouched.
- **Retired `RepDB` Attribution**: `ADR-001` §2.2 was drafted before `DES-003` completed on `2027-01-01`. All `8` temporary `RepDB` WebP fills (`13` files) are deleted and `0` `RepDB` assets remain (`assets/exercises/ATTRIBUTION.md`). Settings **About & Credits** MUST NOT display a `RepDB` credit.
- **Deferred Cross-Spec Handoffs**:
  - Starter-template picker during/after onboarding (`FR-PRF-001` optional template step) connects to `app/routines/new.tsx` owned by `03-routine-management`.
  - First-time Shuffle Diff Preview non-medical disclaimer (`NFR-SAFE-003`) is owned by `06a-manual-shuffle` (`app/shuffle/[routineId].tsx`); this spec delivers the disclaimers in Onboarding and Settings.
  - Real Dashboard analytics/streaks, Routines CRUD, and History browsing replace the B1 tab placeholders in `03-routine-management` and `05-dashboard-dynamicism`.
  - JSON export/import controls (`FR-DAT-001`) are added to Settings in `08-data-portability`.
  - Shared OS `Reduce Motion` context elevation (currently handled inside `ExerciseMediaFrame.tsx`) may be hoisted into `ThemeProvider` in `04-workout-logging` for `DES-002` Option B PR celebrations.

---

## 2. Scope, Non-Goals & Removed Concepts

### In Scope (`02-onboarding-preferences`)

1. **Migration v2 (`src/data/migrations/0002_onboarding_flag.ts`)**: Immutable forward-only SQLite migration adding `onboarding_completed` and `theme_mode` to `user_preferences`, registered in `MIGRATIONS` (`src/data/migrations/index.ts`).
2. **Preferences Repositories & Composition Root (`src/data/`)**:
   - `expoSqlExecutor.ts` (`expo-sqlite` adapter implementing driver-agnostic `SqlExecutor`, loaded lazily on native so headless Node Vitest never imports `expo-sqlite`).
   - `SqlitePreferencesRepository` (persisting singleton row `id = 1` over `SqlExecutor`).
   - `InMemoryPreferencesRepository` (Expo Web and init-failure fallback).
   - `AppDataContainer`, `DataProvider`, and `useAppData()` (`src/data/container.tsx`).
3. **Runtime Theme Context (`src/theme/ThemeProvider.tsx`)**: React context defaulting to `'dark'` (`DES-001`), switchable to `'light'`, exporting `ThemeProvider`, `useTheme`, and `ThemeContextValue`.
4. **Zustand Preferences Store (`src/store/usePreferencesStore.ts`)**: Strictly repository-mediated client store exposing hydration and preference update actions.
5. **Shared B1 UI Primitives (`src/ui/`)**: `PrimaryButton`, `ShuffleButton`, `SecondaryButton`, `SurfaceCard`, `MetricReadout`, and `ScreenHeader` consuming `useTheme()` with zero raw color literals.
6. **Navigation Shell, Onboarding & Settings (`app/`)**:
   - `app/_layout.tsx` (root provider composition, hydration bootstrapper, guarded redirect to `/onboarding`, dynamic `StatusBar`).
   - `app/(tabs)/_layout.tsx` (edge-to-edge monochrome bottom tabs: `Dashboard | Routines | History | Settings`).
   - `app/(tabs)/index.tsx`, `app/(tabs)/routines.tsx`, `app/(tabs)/history.tsx` (clean B1 placeholders; removes superseded `app/index.tsx`).
   - `app/onboarding.tsx` (skippable `<= 2`-screen zero-login setup covering weight unit `LB`/`KG` and `NFR-SAFE-003` non-medical disclaimer).
   - `app/(tabs)/settings.tsx` (`unitSystem`, `defaultRestSeconds`, `defaultShuffleIntensity`, optional `referenceBodyweightKg` with silent `75.0 kg` fallback, Dark/Light appearance toggle, optional re-open onboarding action, About & Credits with `CC BY-SA 4.0`, and `NFR-SAFE-003` non-medical disclaimer).
7. **Expo Native Config (`app.json`, `package.json`)**: Adds `expo-sqlite` plugin in `app.json` and `expo-sqlite`, `expo-haptics`, and `zustand` dependencies in `package.json`.

### Explicit Non-Goals

- Editing `src/data/migrations/0001_initial.ts`, `src/domain/types.ts`, or `src/data/repositories.ts`.
- Any network call, login flow, account creation, telemetry, or analytics SDK (`NFR-REL-001`, `NFR-SEC-001`).
- Bodyweight onboarding screen (`OD-05`: deferred to `P1`; `P0` keeps silent `75.0 kg` default editable optionally in Settings).
- System-model privacy disclosure (`FR-DAT-003`, `P1`).
- JSON backup export/import UI (`FR-DAT-001`, owned by `08-data-portability`).
- Active workout logging, routine editing, shuffle preview, or Dynamicism scoring (`03`–`06a`).

### Zero Removed Concepts (`BRD-001 v1.4.0` Guardrail)

Migrations, DTOs, stores, primitives, onboarding, and Settings MUST contain **zero** references to concepts removed from `BRD-001 v1.4.0`:

| Prohibited Concept | Rule |
| --- | --- |
| Equipment profiles (`EquipmentProfile`, gym profiles) | Excluded from DB, store, and Settings |
| Injury / joint-stress exclusions | Excluded from onboarding and Settings |
| BYOK / API key inputs | Zero API-key fields anywhere in Settings or storage |
| Login walls / accounts / email sign-in | Zero auth screens, tokens, or network gates (`FR-PRF-001`) |
| Set-type selectors, tempo cues, shuffle mode pickers, routine archive | Excluded |
| Active `RepDB` attribution credit | Retired on `2027-01-01` (`0` assets remain); MUST NOT appear in About & Credits |

---

## 3. Target File Layout

```text
workout-shuffler/
├── app.json                                          # Add "expo-sqlite" plugin
├── package.json                                      # Add expo-sqlite, expo-haptics, zustand
├── app/
│   ├── _layout.tsx                                   # SafeAreaProvider -> DataProvider -> Bootstrapper -> ThemeProvider -> Stack
│   ├── onboarding.tsx                                # Skippable <= 2-screen zero-login setup (unit + disclaimer)
│   └── (tabs)/
│       ├── _layout.tsx                               # Edge-to-edge monochrome bottom tabs: Dashboard | Routines | History | Settings
│       ├── index.tsx                                 # B1 Dashboard placeholder (replaces deleted app/index.tsx)
│       ├── routines.tsx                              # B1 Routines placeholder (spec 03 upgrades)
│       ├── history.tsx                               # B1 History placeholder (spec 05 upgrades)
│       └── settings.tsx                              # Full P0 Settings + About & Credits + disclaimer
├── src/
│   ├── data/
│   │   ├── index.ts                                  # Re-export preferences repos, types, DEFAULT_APP_PREFERENCES, container
│   │   ├── container.tsx                             # AppDataContainer, DataProvider, useAppData (native SQLite + web/error Memory fallback)
│   │   ├── migrations/
│   │   │   ├── 0001_initial.ts                       # IMMUTABLE — never edit
│   │   │   ├── 0002_onboarding_flag.ts               # NEW v2 migration (onboarding_completed, theme_mode)
│   │   │   └── index.ts                              # Register [initialMigration, onboardingFlagMigration]
│   │   ├── memory/
│   │   │   └── InMemoryPreferencesRepository.ts      # Web / fallback async preferences store
│   │   ├── sqlite/
│   │   │   ├── expoSqlExecutor.ts                    # expo-sqlite implementation of SqlExecutor (lazy-loaded on native)
│   │   │   └── SqlitePreferencesRepository.ts        # SqlExecutor-backed ExtendedPreferencesRepository + AppPreferences types
│   │   └── __tests__/
│   │       ├── migrations.test.ts                    # Extended with v0->v2 and v1->v2 forward-upgrade assertions
│   │       └── preferencesRepository.test.ts         # Lean node:sqlite + 1 InMemory smoke test
│   ├── store/
│   │   ├── index.ts                                  # Barrel export
│   │   ├── usePreferencesStore.ts                    # Zustand store (repository-mediated only)
│   │   └── __tests__/
│   │       └── usePreferencesStore.test.ts           # Lean store hydration & mediation test
│   ├── theme/
│   │   ├── ThemeProvider.tsx                         # ThemeContextValue, ThemeProvider (dark default), useTheme
│   │   └── index.ts                                  # Re-export ThemeProvider, useTheme, ThemeContextValue
│   └── ui/
│       ├── index.ts                                  # Export B1 primitives (preserve ExerciseMediaFrame export)
│       ├── PrimaryButton.tsx                         # Stark cta.primaryBg / cta.primaryText pill (minHeight 48)
│       ├── ShuffleButton.tsx                         # Surface fill + 1.5px accent.primary border pill (never solid green)
│       ├── SecondaryButton.tsx                       # Outlined default / destructive-only pill (minHeight 48)
│       ├── SurfaceCard.tsx                           # bg.surface / surfaceElevated + 1px hairline + radius.card
│       ├── MetricReadout.tsx                         # Tracked microLabel + tabular-nums numeral
│       └── ScreenHeader.tsx                          # screenTitle header with left/right slots
└── specs/
    └── 02-onboarding-preferences/
        ├── spec.md                                   # This document
        └── test-plan.md                              # Lean behavioral verification plan
```

*Deleted file*: `app/index.tsx` is deleted so `app/(tabs)/index.tsx` unambiguously owns `/`.

*ESLint hardening note*: `eslint.config.mjs` already bans raw color literals across `src/**/*.{ts,tsx}` and `app/**/*.{ts,tsx}` (outside `src/theme/**`) and bans SQLite imports across `src/features/**`, `src/ui/**`, `src/theme/**`, and `app/**`. Extending that SQLite-ban glob to include `src/store/**/*.{ts,tsx}` aligns directly with `ADR-001` §2.8; in all cases `src/store/` MUST contain zero `expo-sqlite`, `node:sqlite`, `better-sqlite3`, `data/sqlite`, or `data/migrations` imports.

---

## 4. Database Migration `0002_onboarding_flag.ts`

`0001_initial.ts` is strictly immutable (`NFR-REL-002`). Migration v2 (`version: 2`, `name: '0002_onboarding_flag'`) appends two columns to singleton table `user_preferences`:

```sql
ALTER TABLE user_preferences ADD COLUMN onboarding_completed INTEGER NOT NULL DEFAULT 0 CHECK (onboarding_completed IN (0, 1));
ALTER TABLE user_preferences ADD COLUMN theme_mode TEXT NOT NULL DEFAULT 'dark' CHECK (theme_mode IN ('dark', 'light'));
```

### Invariants

1. **Non-Destructive Forward Upgrade (`v1 → v2`)**: Existing `user_preferences` rows preserve `id`, `unit_system`, `default_rest_seconds`, `default_shuffle_intensity`, `reference_bodyweight_grams`, and `updated_at`, receiving safe defaults `onboarding_completed = 0` and `theme_mode = 'dark'`.
2. **Constraint Enforcement**: SQLite rejects `onboarding_completed` outside `{0, 1}` and `theme_mode` outside `{'dark', 'light'}` via `CHECK` constraints.
3. **Registry Order & Atomicity**: `MIGRATIONS` in `src/data/migrations/index.ts` exports `[initialMigration, onboardingFlagMigration]`. `runMigrations` runs each migration inside `withTransaction` and triggers `preMigrationSnapshot` when pending migrations exist.

---

## 5. Preferences Contracts, Repositories & Composition Root

### 5.1 Types & Defaults

Defined alongside the preferences repository (without modifying `src/domain/types.ts` or `src/data/repositories.ts`):

```ts
export interface AppPreferences extends UserPreferences {
  readonly onboardingCompleted: boolean;
  readonly themeMode: 'dark' | 'light';
}

export interface ExtendedPreferencesRepository extends PreferencesRepository {
  getAppPreferences(): Promise<AppPreferences>;
  updateAppPreferences(patch: Partial<AppPreferences>): Promise<AppPreferences>;
}

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  unitSystem: 'lb',
  defaultRestSeconds: 90,
  defaultShuffleIntensity: 'balanced',
  referenceBodyweightKg: REF_BODYWEIGHT_KG, // 75.0 kg silent P0 default (OD-05)
  onboardingCompleted: false,
  themeMode: 'dark',
};
```

- `unitSystem` defaults to `'lb'` to match approved `DES-001` static mocks (`LB | REPS`); users can switch seamlessly to `'kg'` in Onboarding Step 1 or Settings (`FR-DAT-002`).
- `referenceBodyweightKg` is stored in SQLite as integer grams via `kgToGrams(kg)` (`75.0 kg → 75000`) and converted back via `gramsToKg(grams)` so repeated unit toggles produce zero cumulative drift.

### 5.2 Validation & Persistence Rules

Both `SqlitePreferencesRepository` and `InMemoryPreferencesRepository` implement identical semantics:

1. **Empty Table / Cold Start**: `getAppPreferences()` returns a cloned copy of `DEFAULT_APP_PREFERENCES` when singleton row `id = 1` does not yet exist (does not throw; does not require seeding a row before first write).
2. **Base Interface Parity**:
   - `get()` returns only the `UserPreferences` fields (`unitSystem`, `defaultRestSeconds`, `defaultShuffleIntensity`, `referenceBodyweightKg`).
   - `update(patch)` delegates to `updateAppPreferences(patch)` and returns the `UserPreferences` projection, preserving `onboardingCompleted` and `themeMode` intact.
3. **Partial Patching**: `updateAppPreferences(patch)` merges defined fields in `patch` over the current persisted record (explicitly leaving omitted fields unchanged) and upserts `id = 1` with an ISO-8601 UTC `updated_at` timestamp (atomic `INSERT ... ON CONFLICT(id) DO UPDATE`).
4. **Input Validation**: Before writing, reject invalid values cleanly (without corrupting existing state):
   - `defaultRestSeconds`: integer in `[0, 600]`.
   - `referenceBodyweightKg`: finite positive number `> 0` (omitted/`undefined` retains existing value; resetting to default passes `REF_BODYWEIGHT_KG`).
   - `unitSystem`: `'kg' | 'lb'`.
   - `defaultShuffleIntensity`: `'conservative' | 'balanced' | 'adventurous'`.
   - `themeMode`: `'dark' | 'light'`.
   - `onboardingCompleted`: `boolean` (mapped to `1` / `0` in SQLite).
5. **Cloning / Immutability**: `InMemoryPreferencesRepository` returns shallow/frozen clones so external caller mutations cannot corrupt internal state.

### 5.3 `expoSqlExecutor.ts` & `AppDataContainer` (`src/data/container.tsx`)

```ts
export interface AppDataContainer {
  readonly mode: 'sqlite' | 'memory';
  readonly exercises: ExerciseRepository;
  readonly preferences: ExtendedPreferencesRepository;
  readonly resetForTests?: () => void;
}
```

- **`expoSqlExecutor.ts`**: Adapts an `expo-sqlite` async database handle to `SqlExecutor` (`exec`, `getAll`, `run`, `withTransaction`). Enables `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;`. Must NOT be imported at module top level in Node test environments.
- **`DataProvider({ children })`**:
  1. Initializes asynchronously once on mount with zero network calls (`NFR-REL-001`):
     - On native (`Platform.OS !== 'web'`): dynamically imports `expo-sqlite` and `./sqlite/expoSqlExecutor`, opens the local database, calls `runMigrations(executor, MIGRATIONS)`, runs `seedCatalog(executor, catalogP0)`, and constructs `SqliteExerciseRepository` + `SqlitePreferencesRepository` (`mode: 'sqlite'`).
     - On Expo Web (`Platform.OS === 'web'`) **or** if native SQLite initialization throws: falls back gracefully to `InMemoryExerciseRepository` (default `catalog.p0.json`) + `InMemoryPreferencesRepository` (`mode: 'memory'`) so Expo Web previews and degraded environments remain usable without crashing.
  2. While initializing, renders a minimal `bg.canvas` view derived strictly from `getTheme('dark')` (zero raw color literals, zero login/spinner clutter).
  3. Exposes the container via React Context consumed by `useAppData()` (throws a clear contextual error if called outside `DataProvider`).

---

## 6. ThemeProvider & B1 Shared UI Primitives

### 6.1 `src/theme/ThemeProvider.tsx`

```ts
export interface ThemeContextValue {
  readonly theme: Theme;
  readonly mode: ThemeMode;
  readonly setMode: (mode: ThemeMode) => void;
  readonly toggleMode: () => void;
}

export interface ThemeProviderProps {
  readonly initialMode?: ThemeMode;
  readonly mode?: ThemeMode;
  readonly onModeChange?: (mode: ThemeMode) => void;
  readonly children: ReactNode;
}
```

- Supports both uncontrolled state (`initialMode`, defaulting to `'dark'`) and controlled mode (`mode` + `onModeChange`, used by `app/_layout.tsx` bound to `usePreferencesStore`).
- Resolves `theme = getTheme(activeMode)` memoized by `activeMode` (`docs/design/tokens.json` `$schemaVersion: "1.2.0"`).
- `useTheme()` returns the active `ThemeContextValue` (falling back safely to dark `getTheme('dark')` with no-op mutators if rendered standalone outside a provider in isolated previews/tests).
- Re-exported cleanly from `src/theme/index.ts` alongside all existing token exports.

### 6.2 Shared B1 Primitives (`src/ui/`)

All primitives read colors, spacing, radii, typography, and accessibility bounds strictly from `useTheme()` — **zero raw `#hex` / `rgb()` / `rgba()` literals**, **minimum `48` hit height** (`NFR-A11Y-001`), **`maxFontSizeMultiplier={1.5}`** (`NFR-A11Y-004`), and explicit `accessibilityRole`, `accessibilityLabel`, and `testID` props (`NFR-A11Y-003`):

| Component | Key Props | B1 Visual Contract (`DES-001`) |
| --- | --- | --- |
| `PrimaryButton` | `label`, `onPress`, `disabled?`, `testID?`, `accessibilityLabel?`, `style?`, `fullWidth?` | Stark `cta.primaryBg` fill (`#FFFFFF` Dark / `#0B0D11` Light), `cta.primaryText` label, `radius.pill`, `minHeight: 48` (never emerald) |
| `ShuffleButton` | `label?` (`'Shuffle'`), `onPress`, `disabled?`, `testID?`, `accessibilityLabel?`, `style?`, `fullWidth?` | `bg.surface` / `bg.surfaceElevated` fill + `1.5px` `accent.primary` border (`shuffleButtonBorder`), `text.primary` label, `radius.pill`, `minHeight: 48` (never solid green fill) |
| `SecondaryButton` | `label`, `onPress`, `variant?: 'default' \| 'destructive'`, `disabled?`, `testID?`, `accessibilityLabel?`, `style?`, `fullWidth?` | `bg.surface` fill + `1px` `border.strong` outline (`status.destructive` strictly for `'destructive'` delete confirmations), `radius.pill`, `minHeight: 48` |
| `SurfaceCard` | `children`, `elevated?`, `style?`, `testID?` | `bg.surface` (or `bg.surfaceElevated`), `1px` `border.hairline`, `radius.card`, `padding: spacing.layout.cardPadding` |
| `MetricReadout` | `label`, `value`, `valueColor?`, `size?: 'hero' \| 'compact'`, `testID?` | Uppercase tracked `microLabel` above `tabular-nums` numeral (`text.primary` by default; callers pass `getDynamicismColor(...)` only for Dynamicism) |
| `ScreenHeader` | `title`, `subtitle?`, `left?`, `right?`, `testID?` | `screenTitle` (`accessibilityRole="header"`), optional monochrome subtitle, left/right action slots wrapping cleanly at `150%` font scale |

`src/ui/index.ts` exports all six primitives and keeps the existing `ExerciseMediaFrame` export untouched.

---

## 7. Zustand Preferences Store (`src/store/usePreferencesStore.ts`)

Strictly repository-mediated — **zero** direct SQLite or migration imports (`NFR-PLAT-004`).

```ts
export interface PreferencesStoreState {
  readonly preferences: AppPreferences;
  readonly hydrated: boolean;
  readonly repo: ExtendedPreferencesRepository | null;
  hydrate(repo: ExtendedPreferencesRepository): Promise<AppPreferences>;
  updatePreferences(patch: Partial<AppPreferences>): Promise<AppPreferences>;
  completeOnboarding(patch?: Partial<AppPreferences>): Promise<AppPreferences>;
  setThemeMode(mode: ThemeMode): Promise<AppPreferences>;
  setUnitSystem(unit: UnitSystem): Promise<AppPreferences>;
}
```

### Behavioral Guarantees

1. **Initial State**: `preferences = DEFAULT_APP_PREFERENCES`, `hydrated = false`, `repo = null`.
2. **`hydrate(repo)`**: Binds `repo`, fetches `await repo.getAppPreferences()`, writes result into `preferences`, sets `hydrated = true`, and returns the loaded record.
3. **`updatePreferences(patch)`**: Snapshots previous `preferences`, applies optimistic update locally, and if `repo !== null`, persists via `await repo.updateAppPreferences(patch)` and reconciles state with the canonical returned record. If `repo.updateAppPreferences(patch)` rejects, **rolls back** `preferences` to the pre-mutation snapshot and rethrows so UI and storage never diverge.
4. **Convenience Actions**:
   - `completeOnboarding(patch)` calls `updatePreferences({ ...patch, onboardingCompleted: true })`.
   - `setThemeMode(mode)` calls `updatePreferences({ themeMode: mode })`.
   - `setUnitSystem(unit)` calls `updatePreferences({ unitSystem: unit })`.

---

## 8. Screens & Navigation Flows (`app/`)

### 8.1 Root Layout & Onboarding Gate (`app/_layout.tsx`)

Provider hierarchy:

```text
SafeAreaProvider
  -> DataProvider (SQLite on native + InMemory fallback on web/error)
       -> PreferencesBootstrapper
            -> ThemeProvider (controlled mode = preferences.themeMode)
                 -> StatusBar (light on dark, dark on light)
                 -> Stack (headerShown: false, contentStyle bg.canvas)
```

- `PreferencesBootstrapper` runs `hydrate(data.preferences)` once `DataProvider` is ready.
- **Non-blocking onboarding redirect**: Inside a guarded `useEffect`, once `hydrated === true` and `preferences.onboardingCompleted === false`, navigates via `router.replace('/onboarding')` if not already on `/onboarding`. Zero login prompts, zero network checks (`FR-PRF-001`, `NFR-REL-001`).

### 8.2 Monochrome Bottom Tab Bar (`app/(tabs)/_layout.tsx`)

- Four tabs in exact order: **`Dashboard` (`index`) | `Routines` (`routines`) | `History` (`history`) | `Settings` (`settings`)**.
- Edge-to-edge dock (`bg.surface` / `bg.surfaceElevated`, `1px` `border.hairline` top border).
- **Strict B1 Monochrome Rule (`DES-001`)**: Active tab label/icon uses `text.primary`; inactive tabs use `text.muted`. **Zero Surgical Emerald highlights on tab icons or labels.**
- Minimal inline `react-native-svg` icons (or clean geometric strokes) bound to active/inactive theme colors; explicit `tabBarAccessibilityLabel`, `tabBarButtonTestID`, and `>= 48` vertical touch target.

### 8.3 Tab Placeholders (`app/(tabs)/index.tsx`, `routines.tsx`, `history.tsx`)

- **`Dashboard` (`index.tsx`)**: Clean B1 placeholder showing `Weekly Streak` summary shell, compact 3-column `TOTAL VOLUME` / `SESSIONS` / `AVG DYNAMICISM` tray (`0`, `0`, `—` on cold start), and navigation pills (`View Routines`) using `SurfaceCard`, `MetricReadout`, `PrimaryButton`, and `ShuffleButton` preview chrome. Upgraded in `05-dashboard-dynamicism`.
- **`Routines` (`routines.tsx`)**: Clean B1 placeholder ready for `03-routine-management`.
- **`History` (`history.tsx`)**: Clean B1 placeholder ready for `05-dashboard-dynamicism`.
- `app/index.tsx` is deleted so `app/(tabs)/index.tsx` owns `/`.

### 8.4 Skippable Onboarding Flow (`app/onboarding.tsx`, `FR-PRF-001`, `NFR-SAFE-003`)

Zero-login, strictly **`<= 2` screens**, offline-ready, skippable in **`1` tap**:

- **Persistent Top Bar**: Step indicator (`1 / 2` or `2 / 2` monochrome) and top-right **`Skip`** control (`minHeight: 48`, `testID="onboarding-skip"`). Tapping `Skip` on either step calls `completeOnboarding()` (persisting current/default values + `onboardingCompleted: true`) and navigates via `router.replace('/(tabs)')`.
- **Step 1 — Weight Unit Selection (`<= 1` tap to pick)**:
  - Concise app intro (`Workout Shuffler` — local-first lifting & one-tap shuffle, zero account required).
  - Segmented unit pills: **`LB`** and **`KG`** (`minHeight: 48`, `accessibilityRole="radio"`, selected state stark monochrome / `cta.primaryBg` or `border.strong` highlight — zero solid emerald fill). Selecting immediately updates draft unit (or store unit).
  - Stark primary pill **`Continue`** (`PrimaryButton`) advances to Step 2.
- **Step 2 — Non-Medical Disclaimer (`NFR-SAFE-003`)**:
  - Clean `SurfaceCard` containing concise non-medical disclaimer copy: exercise recommendations, shuffling, and metrics are informational only and do not constitute medical or coaching advice; users should consult a qualified healthcare or fitness professional if experiencing pain, injury, or medical conditions.
  - Stark primary pill **`Get Started`** (`PrimaryButton`) calls `completeOnboarding({ unitSystem: selectedUnit })` and navigates via `router.replace('/(tabs)')`.
  - Optional monochrome `Back` link returns to Step 1 without losing selection.
- **No Removed Concepts**: Zero sign-in forms, zero equipment profile pickers, zero injury-exclusion checklists, zero bodyweight prompt (deferred to `P1` per `OD-05`).

### 8.5 Settings Screen (`app/(tabs)/settings.tsx`)

Scrollable single-column B1 layout using `ScreenHeader`, `SurfaceCard`, and `minHeight: 48` interactive controls supporting Dynamic Type up to `150%`:

1. **Units (`FR-DAT-002`)**: Segmented **`LB` | `KG`** pills calling `setUnitSystem(...)`. Does not mutate stored gram values anywhere; updates displayed bodyweight field losslessly.
2. **Default Rest Timer**: Segmented preset pills **`60s` | `90s` | `120s` | `180s`** calling `updatePreferences({ defaultRestSeconds })`.
3. **Default Shuffle Intensity**: Segmented pills **`Conservative` | `Balanced` | `Adventurous`** calling `updatePreferences({ defaultShuffleIntensity })`.
4. **Reference Bodyweight *(Optional)*** (`OD-05`):
   - Single numeric `TextInput` labeled clearly as **Optional** (`bodyweight` unit matches active `unitSystem`).
   - Empty / blank input falls back silently to **`75.0 kg`** (`REF_BODYWEIGHT_KG`, displayed in active unit as placeholder/helper text, e.g., `Default: 75.0 kg` or `165.3 lb`).
   - Valid positive input saves via `fromInputWeight(value, unitSystem)` → `gramsToKg(grams)` → `updatePreferences({ referenceBodyweightKg })`. Non-numeric or `<= 0` input shows inline monochrome validation note and is never persisted.
5. **Appearance (`DES-001`, `NFR-A11Y-002`)**: Segmented **`Dark` | `Light`** pills calling `setThemeMode(...)`. Immediately updates `ThemeProvider` and `StatusBar` across all tabs.
6. **Onboarding Replay *(Optional)***: Monochrome `SecondaryButton` labeled `"View Intro"` opening `/onboarding` via `router.push('/onboarding')`.
7. **About & Credits**:
   - Concise version/offline-first note (`Zero account, zero ads, zero tracking`).
   - **Exercise Artwork Attribution (`CC BY-SA 4.0`)**:
     - **Bryl Lim (`bryllim/workout-guide`)** — **CC BY-SA 4.0** *(Modified: transparent `currentColor` silhouette + primary-muscle highlight layer, `DES-004`)*.
     - **Everkinetic (`everkinetic/data`)** — **CC BY-SA 4.0** *(Modified: white background removed, `currentColor` silhouette + primary-muscle highlight layer, `DES-004`)*.
     - **Workout Shuffler (`original_clean`)** — `10` clean-room authored SVGs (`DES-003`).
     - **NO `RepDB` credit** (all `8` temporary `RepDB` WebPs retired on `2027-01-01`).
   - **Non-Medical Disclaimer (`NFR-SAFE-003`)**: Same concise informational / consult-a-professional disclaimer surfaced in Onboarding Step 2.
8. **Zero Forbidden Controls**: No `EquipmentProfile`, no injury exclusions, no BYOK API key fields, no login/account buttons.

---

## 9. Accessibility & Design System Checklist (`DES-001`, `NFR-A11Y-001`–`004`)

- **Dark / Light WCAG 2.1 AA**: Both modes source tokens exclusively from `src/theme` (`docs/design/tokens.json` `$schemaVersion: "1.2.0"`), guaranteeing `>= 4.5:1` body text and `>= 3:1` essential UI contrast.
- **95/5 Monochrome Rule**: Settings, Onboarding, and the bottom tab bar stay strictly monochrome — primary pills use stark `cta.primaryBg`/`cta.primaryText`, selected segmented pills use monochrome high-contrast fills (`cta.primaryBg` or `border.strong`), and zero decorative emerald, orange, or red accents appear.
- **Touch Targets & Semantics**: Every segmented pill, button, `Skip`, `Back`, and tab trigger provides `>= 44×44 pt` (iOS) / `>= 48×48 dp` (Android) hit area, `accessibilityRole`, `accessibilityLabel`, `accessibilityState` (`selected` / `disabled`), and stable `testID`.
- **Dynamic Type (`150%`)**: All rows and segmented pill groups wrap cleanly (`flexWrap: 'wrap'`) with `maxFontSizeMultiplier={1.5}` and no fixed-height text containers.
