# ADR-001 — Platform, Navigation, Local Storage & Backend-Pivot Seam

| Field | Value |
| --- | --- |
| **ADR ID** | `ADR-001` |
| **Title** | Platform, Navigation, Local Storage & Backend-Pivot Seam |
| **Status** | `Accepted` |
| **Date** | `2027-01-01` |
| **Resolves** | `OD-06` ([`docs/BRD.md`](../BRD.md) §10.2) |
| **Governs** | `NFR-PLAT-001`, `NFR-PLAT-002`, `NFR-PLAT-003`, `NFR-PLAT-004`, `NFR-REL-001`, `NFR-REL-002`, `NFR-SEC-001`, `NFR-A11Y-001`, `NFR-A11Y-002`, `NFR-A11Y-003`, `NFR-A11Y-004`, `NFR-PERF-001`, `NFR-PERF-004`, `DES-001`, `DES-002` (Option B) |
| **Related Docs** | [`docs/BRD.md`](../BRD.md) (`v1.4.0`) · [`docs/design/design-spec.md`](../design/design-spec.md) · [`docs/design/tokens.json`](../design/tokens.json) (`v1.1.0`) · [`docs/design/pr-animations-task.md`](../design/pr-animations-task.md) · [`ADR-002`](ADR-002-exercise-catalog-media-pipeline.md) · [`ADR-003`](ADR-003-dynamicism-engine-and-prng.md) · [`ADR-004`](ADR-004-shuffle-engine-and-advisor-boundary.md) · [`specs/00-foundation-platform/spec.md`](../../specs/00-foundation-platform/spec.md) · [`specs/00-foundation-platform/test-plan.md`](../../specs/00-foundation-platform/test-plan.md) |
| **Deciders** | Product Owner, Architecture |

---

## 1. Context & Architectural Drivers

Workout Shuffler (`BRD-001 v1.4.0`) requires a single foundation architecture that satisfies five simultaneous constraints without premature infrastructure overhead:

1. **Cross-Platform Parity (`NFR-PLAT-001`)**: Ship one codebase with full feature parity across **iOS `>= 15.0`** and **Android `>= API 26` (8.0 Oreo)**, avoiding platform-exclusive `P0` features unless paired with a defined cross-platform fallback.
2. **Local, Zero-Login MVP (`v1.0.0`, `NFR-REL-001`, `NFR-SEC-001`)**: Launch directly into a responsive, gym-floor-ready workspace with **zero** login walls, **zero** required network calls, **zero** third-party ad/analytics/tracking SDKs, cold start `<= 2.0 s` (`NFR-PERF-001`), interaction/search feedback `<= 50 ms`, and `>= 60 fps` list scrolling (`NFR-PERF-004`), all within a `<= 150 MB` install budget (`NFR-PERF-005`).
3. **Seamless Post-MVP Backend Pivot (`v2.0`, `NFR-PLAT-002`, `NFR-PLAT-004`)**: Transition routines, workout logging, Dynamicism scoring, shuffle execution, and expanded catalogs to a dedicated remote backend in `v2.0` **without rewriting UI screens, state stores, or core domain math**.
4. **Headless Node CI Testability for Autonomous Agents (`NFR-PLAT-003`)**: Linux CI runners execute PR verification without Xcode or Android emulators. Domain logic, property-based fuzzers (`fast-check`), golden eval suites (`evals/`), SQL migrations, and repository contract tests MUST run deterministically inside Node.js (`pnpm run ci`).
5. **Visual & Accessibility Discipline (`DES-001`, `DES-002` Option B, `NFR-A11Y-001..004`)**: Enforce the **B1 — Stealth + Surgical Emerald** `95/5` monochrome system (Dark default + Light AA pair), `DES-002` **Option B** PR celebration target, `>= 44×44 pt` (iOS) / `>= 48×48 dp` (Android) primary touch targets, WCAG 2.1 AA contrast, stable `accessibilityLabel`/`accessibilityRole`/`testID` attributes, and Dynamic Type up to `150%` plus OS `Reduce Motion` static fallbacks.

---

## 2. Decision

### 2.1 Layered Architecture Overview

```mermaid
flowchart TB
  subgraph UI["Presentation Layer (React Native + Expo Router)"]
    APP["app/ (File-based routes)"]
    FEAT["src/features/ (Feature screens & flows)"]
    UIC["src/ui/ (Shared primitives & a11y)"]
    THEME["src/theme/ (Typed tokens from docs/design/tokens.json)"]
  end

  STORE["src/store/ (Zustand client state)"]

  subgraph SEAM["Transport-Agnostic Seam (src/data/)"]
    REPOS["repositories.ts (Async DTO interfaces)"]
    SVCS["services.ts (ShuffleService, DynamicismService)"]
    DI["container.ts (Composition root)"]
  end

  subgraph ADAPTERS_V1["v1.0 Local Adapters"]
    SQL["src/data/sqlite/ (expo-sqlite + MigrationRunner)"]
    LOCAL_SVC["Local Shuffle & Dynamicism adapters"]
  end

  subgraph ADAPTERS_V2["v2.0 Remote Adapters (Zero UI Rewrite)"]
    HTTP["src/data/remote/ (REST / tRPC client + offline cache)"]
  end

  DOMAIN["src/domain/ (Pure TypeScript — zero RN/Expo/SQLite/Node imports)"]

  APP --> FEAT
  FEAT --> UIC
  FEAT --> STORE
  APP --> THEME
  FEAT --> THEME
  UIC --> THEME
  STORE --> REPOS
  STORE --> SVCS
  DI --> REPOS
  DI --> SVCS
  DI --> ADAPTERS_V1
  DI -. "v2.0 swap" .-> ADAPTERS_V2
  SQL --> DOMAIN
  LOCAL_SVC --> DOMAIN
  ADAPTERS_V2 --> DOMAIN
```

**Core dependency rule**: Arrows point strictly downward. Neither `app/`, `src/features/`, `src/ui/`, nor `src/store/` may bypass `src/data/repositories.ts` or `src/data/services.ts` to reach SQLite or embedded domain storage internals.

### 2.2 Application Stack & Navigation

- **Single Codebase**: **React Native + Expo + TypeScript (`strict: true`)**, compiled with `noUncheckedIndexedAccess: true` and `exactOptionalPropertyTypes: true` targeting Hermes on iOS `>= 15.0` and Android `>= API 26`. Continuous Native Generation (`app.config.ts`) manages native configuration cleanly for `expo-sqlite`, `react-native-svg`, `react-native-reanimated`, `expo-haptics`, and the `DES-002` Option B animation runtime. Zero third-party advertising, analytics, or telemetry SDKs are bundled (`NFR-SEC-001`).
- **Navigation**: **Expo Router** file-based routing under `app/` with `experiments.typedRoutes: true` enabled. Route modules stay thin — wiring params, screen chrome, and injected feature components with zero business logic or direct DB calls:
  - `app/_layout.tsx` — root composition root (`DataProvider`, `ThemeProvider`, startup `MigrationRunner` gate, OS `Reduce Motion` observer).
  - `app/(tabs)/_layout.tsx` — edge-to-edge monochrome bottom tab bar (`Dashboard | Routines | History | Settings`; no emerald highlight on tab icons per `DES-001`).
  - `app/(tabs)/index.tsx` — Dashboard (`01-dashboard.png`, `FR-DYN-001`).
  - `app/(tabs)/routines.tsx` — Routines, user routines only (`02-routines.png`, `FR-RTN-004`).
  - `app/(tabs)/history.tsx` — Chronological History browser (`06-summary-history.png` lower flow, `FR-DYN-005`).
  - `app/(tabs)/settings.tsx` — Minimal preferences (`unitSystem`, `defaultRestSeconds`, `defaultShuffleIntensity`, optional `referenceBodyweightKg` per `ADR-003`), JSON export/import (`FR-DAT-001`), About/Credits (`"Exercise data by RepDB (repdb.co)"` + CC BY-SA 4.0 per `ADR-002`), and non-medical disclaimer (`NFR-SAFE-003`).
  - `app/onboarding.tsx` — Skippable `<= 2`-screen zero-login setup (`FR-PRF-001`).
  - `app/routines/new.tsx` — Dedicated `New Routine` screen housing `Create Blank Routine` and bundled Starter Templates (`02b-starter-templates.png`, `FR-RTN-001`).
  - `app/routines/[id].tsx` — Routine Editor (`03-routine-editor.png`, `FR-RTN-002`, `FR-RTN-005`).
  - `app/shuffle/[routineId].tsx` — Whole-Workout Shuffle Diff Preview modal/screen (`04-shuffle-diff.png`, `FR-SHF-001..006`).
  - `app/workout/active.tsx` — Active Workout Logger with sticky bottom `REST` + `PAUSE`/`FINISH` dock (`05-active-workout.png`, `FR-LOG-001..006`).
  - `app/workout/summary/[sessionId].tsx` — Workout Completion Summary with PR Spotlight Card (`06-summary-history.png`, `FR-LOG-005`).

### 2.3 Client State Management (`Zustand`)

- **Zustand** (`src/store/`) provides minimal, slice-scoped client state: active session draft mirror, preferences snapshot, rest-timer wall-clock `targetEndAtMs` (`NFR-REL-003`), cached dashboard/routine summaries, and ephemeral Shuffle Diff preview state (`proposal`, preview `lockedSlotIds`).
- **Strict Repository Mediation**: Every persistent read or mutation inside Zustand actions MUST call the injected async repository/service interfaces (`src/data/repositories.ts`, `src/data/services.ts`). **Zero** `expo-sqlite` or `../data/sqlite/*` imports are allowed in `src/store/`.
- **Crash-Safe Write-Through (`FR-LOG-004`)**: Active workout mutations (set edits, check-off, `+ Add Set`, `+ Add Exercise`, rest-timer target updates) invoke atomic `SessionRepository` transactions immediately and never wait behind animation callbacks (`DES-002` Option B).
- **Render Performance (`NFR-PERF-004`)**: Fine-grained selector hooks with shallow comparison prevent full-list re-renders when checking off a single set, paired with virtualized list rendering (`FlashList` or tuned `FlatList` with `keyExtractor` and memoized row items) for catalogs (`>= 120` exercises) and history (`>= 1,000` sessions).

### 2.4 Local Persistence (`v1.0`): `expo-sqlite` + Versioned Typed SQL DDL

- **Engine**: **`expo-sqlite`** configured on device with `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;`.
- **Portable `SqlExecutor` Port**: All SQL execution routes through a minimal async `SqlExecutor` interface (`exec`, `run`, `getFirst`, `getAll`, `withTransaction`, `snapshotTo`). On iOS/Android, `expo-sqlite` implements `SqlExecutor`; in headless Node CI (Layer 3 integration tests), a Node SQLite driver (e.g., `better-sqlite3` or `node:sqlite`) implements the exact same interface so **identical migration DDL and repository contract tests run on Linux CI**.
- **Versioned Typed SQL DDL (`src/data/migrations/`)**:
  - Migrations are immutable, monotonically numbered TypeScript modules (`0001_initial.ts`, `0002_<slug>.ts`, ...) exporting `{ version, name, checksum, upSql }`.
  - Applied versions and checksums are recorded in `_schema_migrations`. Modifying an already-released migration fails CI checksum verification.
  - Core tables mirror `BRD.md` §5.1 (`exercises`, `preferences`, `routines`, `routine_exercises`, `workout_sessions`, `session_exercises`, `logged_sets`, `dynamicism_records`, plus `retained_routine_metrics` for `P1` `FR-DAT-004`). Primary keys are client-generated UUID v4 `TEXT` strings; timestamps are ISO-8601 UTC `TEXT`; weights use canonical `weight_kg` (`REAL`, converted strictly at UI boundaries per `FR-DAT-002` / `ADR-003`); Dynamicism rollups store exact integer hundredths (`score_bps`, `0..10000`, per `ADR-003`).
- **`MigrationRunner` & Rollback-Safe Pre-Migration Snapshot (`NFR-REL-002`)**:
  1. On cold start, read current applied version vs. bundled latest version. If current `===` latest, exit immediately (keeping `NFR-PERF-001 <= 2.0 s` intact).
  2. When pending migrations exist on an existing database (`currentVersion > 0`), checkpoint WAL (`PRAGMA wal_checkpoint(TRUNCATE)`), write a pre-migration snapshot (`VACUUM INTO '<db>.pre-v<N>.bak'` / `expo-sqlite` backup copy), and verify `PRAGMA integrity_check === 'ok'`.
  3. Apply each pending migration sequentially inside an exclusive transaction (`BEGIN IMMEDIATE ... COMMIT`), updating `_schema_migrations` inside the same transaction.
  4. On any failure, issue `ROLLBACK`, restore the verified pre-migration snapshot before reopening the connection, log locally without outbound telemetry (`NFR-SEC-001`), and present a non-destructive recovery screen offering retry or raw export.
  5. After all migrations succeed and post-migration `PRAGMA integrity_check` passes, retain only the latest verified backup snapshot and remove stale `.bak` files.
  6. CI forward-tests every prior schema version fixture (`v0 -> latest`, `v1 -> latest`, ..., `v(k-1) -> latest`).
- **Atomic Multi-Record Transactions**: Session completion (status + `total_volume_kg` + `dynamicism_score` + `DynamicismRecord`), JSON `Merge` / `Replace All` import (`FR-DAT-001`), routine duplication/deletion, and `P1` `RetainedRoutineMetrics` rollup + session pruning (`FR-DAT-004`) execute strictly inside `withTransaction(...)`.

### 2.5 Pure TypeScript Domain Layer (`src/domain/`, `NFR-PLAT-002`)

`src/domain/` MUST contain **zero** imports from React, React Native, Expo, `expo-sqlite`, `src/data/**`, `src/store/**`, `src/features/**`, `src/ui/**`, `src/theme/**`, `app/**`, or Node-native built-ins (`fs`, `path`, `crypto`, `os`, `node:*`).

- Houses: canonical DTO types (`types.ts`), cross-engine deterministic PRNG (`fnv1a32` + `mulberry32`, `ADR-003`), lossless `kg`/`lb` conversion (`LB_TO_KG = 0.45359237`, `FR-DAT-002`), working volume & Epley e1RM (`1..15` reps + endurance taper, skipping non-rep `seconds`/`meters` sets), Dynamicism calculation (`ADR-003`), deterministic shuffle engine + shared `ConstraintValidator` (`ADR-004`), catalog & JSON backup schema validators, and wall-clock rest-timer calculators.
- Reused unmodified across **(a)** the React Native client, **(b)** headless Node CI (`vitest`, `fast-check`, `evals/`), and **(c)** a future `v2.0` TypeScript/Node backend (`NFR-SAFE-002`).

### 2.6 Async Transport-Agnostic Repository & Service Seam (`NFR-PLAT-004`)

All persistence and intelligence operations sit behind async TypeScript interfaces in `src/data/repositories.ts` and `src/data/services.ts`. Every input and output is a **plain JSON-serializable DTO** (no class instances, `Date` objects, `Map`, `Set`, `BigInt`, or SQLite cursors), identified by **client-generated UUID v4 strings** and **ISO-8601 UTC string timestamps** (`YYYY-MM-DDTHH:mm:ss.sssZ`).

```ts
// Implements: NFR-PLAT-004 (src/data/repositories.ts & src/data/services.ts)

export interface RoutineRepository {
  list(): Promise<RoutineDto[]>;
  getById(id: string): Promise<RoutineDto | null>;
  save(routine: RoutineDto): Promise<void>;
  duplicate(id: string, newId: string, nowIso: string): Promise<RoutineDto>;
  delete(id: string, options?: { pruneSessions?: boolean }): Promise<void>;
}

export interface SessionRepository {
  getInProgress(): Promise<WorkoutSessionDto | null>;
  getById(id: string): Promise<WorkoutSessionDto | null>;
  listCompleted(query?: SessionListQueryDto): Promise<WorkoutSessionDto[]>;
  upsert(session: WorkoutSessionDto): Promise<void>;
  complete(command: CompleteSessionCommandDto): Promise<WorkoutSessionDto>;
  delete(id: string): Promise<void>;
  getRetainedMetrics(): Promise<RetainedRoutineMetricsDto[]>; // P1 (FR-DAT-004)
}

export interface ExerciseRepository {
  list(filter?: ExerciseFilterDto): Promise<ExerciseDto[]>;
  getById(id: string): Promise<ExerciseDto | null>;
  search(query: string, filter?: ExerciseFilterDto): Promise<ExerciseDto[]>;
}

export interface PreferencesRepository {
  get(): Promise<UserPreferencesDto>;
  save(preferences: UserPreferencesDto): Promise<void>;
}

export interface ShuffleService {
  propose(request: ShuffleRequestDto): Promise<ShuffleProposalDto>;
}

export interface DynamicismService {
  scoreSession(input: ScoreSessionInputDto): Promise<DynamicismRecordDto>;
  computeDashboardSummary(
    input: DashboardSummaryInputDto,
  ): Promise<DashboardSummaryDto>;
}
```

- **Composition Root (`src/data/container.ts`)**: Instantiates the concrete adapter bundle once and exposes it via React Context (`DataProvider`) and Zustand store injection. In `v1.0`, `container.ts` wires `Sqlite*Repository` adapters + local pure-TS `ShuffleService` (plus `ShuffleAdvisor` boundary from `ADR-004`) and `DynamicismService`.
- **Client-Generated UUID v4 & Offline Idempotency**: Generating IDs on the client enables idempotent `PUT`/upsert retries when `v2.0` introduces network calls or offline write-queue synchronization.
- **`v2.0` Backend-Pivot Mapping (Zero UI Rewrites)**:

| Contract | `v1.0` Adapter (Local) | `v2.0` Adapter (Dedicated Backend) |
| --- | --- | --- |
| `RoutineRepository` | `SqliteRoutineRepository` | `RemoteRoutineRepository` (+ local cache) |
| `SessionRepository` | `SqliteSessionRepository` | `RemoteSessionRepository` (+ offline write buffer per `NFR-REL-001`) |
| `ExerciseRepository` | Bundled manifest/SQLite (`ADR-002`) | Hybrid CDN/API client + `<= 100 MB` disk LRU cache (`FR-LIB-005`) |
| `PreferencesRepository` | `SqlitePreferencesRepository` | `RemotePreferencesRepository` (+ local fallback) |
| `ShuffleService` | Pure-TS `src/domain/` engine (`ADR-004`) | Hosted backend endpoint (or local fallback when offline) |
| `DynamicismService` | Pure-TS `src/domain/` engine (`ADR-003`) | Shared `src/domain/` on backend (or local cache) |

A shared **repository contract test suite** runs against the SQLite adapters in `v1.0` and will run unmodified against remote adapters in `v2.0`.

### 2.7 Theme, Design System & Motion Enforcement (`DES-001`, `DES-002` Option B)

- **Typed Theme Wrapper (`src/theme/`)**: Generated/validated directly from [`docs/design/tokens.json`](../design/tokens.json) (`v1.1.0`, **B1 — Stealth + Surgical Emerald**). Exposes `getTheme(mode)` (Dark default, Light AA pair) and `getDynamicismColor(score, mode)` (`>= 50` → `accent.primary`, `< 50` → `status.caution`). All typography readouts enable `fontVariant: ["tabular-nums"]`.
- **Mock Alignment (`DES-001` v2)**: Screen implementations align with the 7 approved v2 static PNG mocks under `docs/design/mocks/` (including real vendored `assets/exercises/*.svg` artwork embedded in `03-routine-editor.png`, `04-shuffle-diff.png`, `05-active-workout.png`, and `06-summary-history.png`). Open `P0` asset tasks [`DES-003`](../design/svg-missing-exercises-task.md) and [`DES-004`](../design/svg-muscle-highlights-task.md) run non-blockingly ahead of the `v1.0.0` `01-exercise-library` final media gate (`ADR-002`).
- **PR Celebration Direction (`DES-002` Option B / Sub-variant B2)**: Product-Owner locked (`2027-01-01`; PO directive: `"Prefer skia. Lets use hardware acceleration where possible."`) on **Option B — Trophy Stamp + Particle / Confetti Micro-Burst** powered by **`@shopify/react-native-skia` (Sub-variant B2)** (implementation pending in `04-workout-logging` for `FR-LOG-002`, `FR-LOG-005`). Implementation enforces:
  - Strictly B1 palette (`accent.primary` + monochrome `text.primary` / `text.muted`; zero neon/rainbow/gold particles; peak coverage within `<= 10%` `accentBudget`).
  - Hardware-accelerated runtime budget inside `NFR-PERF-005` (`<= 150 MB`): `@shopify/react-native-skia` (`0 KB` external JSON assets, `~3–6 MB` native runtime delta; replaces superseded Lottie B1 option).
  - Particle caps (`<= 24` Track A, `<= 60` Track B) maintaining `>= 60 fps` on mid-tier/API 26 hardware (`NFR-PERF-004`).
  - Graceful platform/runtime fallbacks: **Expo Web** ships a platform-split `.web.tsx` `react-native-reanimated` + `react-native-svg` fallback (avoiding CanvasKit WASM bundle overhead), and **Expo Go** (or any runtime where the native Skia module is absent) degrades safely via a capability check to `react-native-reanimated` + `react-native-svg` without crashing at import time.
  - Cross-platform `expo-haptics` helper (progressive `<= 3`-pulse crescendo, `< 300 ms`) that silently no-ops in Jest/Node CI, when disabled, or on unsupported hardware.
  - Mandatory OS **`Reduce Motion`** static fallback (`useReducedMotion()` / `AccessibilityInfo.isReduceMotionEnabled()`) rendering static `★ PR` badge and full PR Spotlight Card immediately at `opacity: 1` (`NFR-A11Y-004`).
- **Accessibility Primitives (`src/ui/`)**: Shared interactive components enforce minimum hit targets (`>= 44×44 pt` iOS / `>= 48×48 dp` Android via height or `hitSlop`, `NFR-A11Y-001`), required `accessibilityLabel`/`accessibilityRole`/`testID` (`NFR-A11Y-003`), and wrapping layouts tested up to `150%` OS Dynamic Type (`NFR-A11Y-004`).

### 2.8 Automated ESLint Flat Config (`eslint.config.mjs`) Boundary Gates

All architectural boundaries are enforced mechanically on every PR via ESLint Flat Config (`NFR-PLAT-002`, `NFR-PLAT-003`, `NFR-PLAT-004`, `DES-001`):

1. **Domain Purity (`src/domain/**`)**: Bans `react`, `react-native`, `react-native-*`, `expo`, `expo-*`, `@expo/*`, Node built-ins (`node:*`, `fs`, `path`, `crypto`, `os`), and app layers (`src/data/**`, `src/store/**`, `src/features/**`, `src/ui/**`, `src/theme/**`, `app/**`).
2. **Storage Encapsulation (`app/**`, `src/features/**`, `src/ui/**`, `src/store/**`)**: Bans `expo-sqlite`, `better-sqlite3`, `node:sqlite`, `../data/sqlite/*`, `**/data/sqlite/**`, and `**/data/migrations/**`. Only `src/data/sqlite/**` and `src/data/container.ts` may reference SQLite adapters.
3. **Custom `no-raw-color-literals` Rule (outside `src/theme/**`)**: Local AST plugin rejecting any string literal matching raw `#hex` (`#RGB`, `#RRGGBB`, `#RRGGBBAA`), `rgb(...)`, or `rgba(...)` inside `app/**`, `src/features/**`, and `src/ui/**`.

```js
// Illustrative eslint.config.mjs boundary blocks (NFR-PLAT-002, NFR-PLAT-004, DES-001)
export default [
  {
    files: ["src/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [
          { group: ["react", "react-native", "react-native-*", "expo", "expo-*", "@expo/*"],
            message: "NFR-PLAT-002: src/domain must stay pure TypeScript." },
          { group: ["node:*", "fs", "path", "crypto", "os", "better-sqlite3"],
            message: "NFR-PLAT-002: Node-native modules are banned in src/domain." },
          { group: ["**/data/**", "**/store/**", "**/features/**", "**/ui/**", "**/theme/**", "**/app/**"],
            message: "NFR-PLAT-002: src/domain cannot import outer app layers." },
        ],
      }],
    },
  },
  {
    files: ["app/**/*.{ts,tsx}", "src/features/**/*.{ts,tsx}", "src/ui/**/*.{ts,tsx}", "src/store/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [
          { group: ["expo-sqlite", "better-sqlite3", "node:sqlite", "../data/sqlite/*", "**/data/sqlite/**", "**/data/migrations/**"],
            message: "NFR-PLAT-004: Use async repository/service interfaces in src/data/." },
        ],
      }],
    },
  },
  {
    files: ["app/**/*.{ts,tsx}", "src/features/**/*.{ts,tsx}", "src/ui/**/*.{ts,tsx}"],
    ignores: ["src/theme/**"],
    plugins: { local: localDesignRules },
    rules: {
      "local/no-raw-color-literals": "error", // bans #hex, rgb(, rgba(
    },
  },
];
```

*(Companion rule/test checks enforce `accessibilityLabel`/`accessibilityRole`/`testID` on interactive controls per `NFR-A11Y-003`.)*

---

## 3. Alternatives Considered & Trade-offs

| Decision Area | Chosen | Alternatives Considered | Why Rejected / Trade-off |
| --- | --- | --- | --- |
| **Cross-Platform Framework** | **React Native + Expo + TypeScript (`strict: true`)** | **Flutter (Dart)** · **Kotlin Multiplatform (KMP)** | **Flutter**: Strong UI rendering, but Dart prevents sharing `src/domain/` directly with a future Node/TypeScript backend and splits ecosystem tooling/autonomous-agent familiarity. **KMP**: Excellent native performance, yet higher iOS/Compose UI duplication cost and slower headless JS/Vitest/`fast-check` agent velocity compared with single-language TS. |
| **Local Database** | **`expo-sqlite`** | **Realm** · **WatermelonDB** · **AsyncStorage** | **Realm**: Heavy native binary footprint, vendor lock-in / Atlas deprecation risk, awkward relational SQL migration testing in Node CI. **WatermelonDB**: Built for complex sync-first observables with decorator boilerplate unnecessary for `v1.0`, extra JSI setup, and tighter model coupling than plain JSON DTOs. **AsyncStorage**: Unstructured key/value store lacking relational queries, indexing (`1,000+` sessions), or atomic multi-record transactions (`NFR-REL-002`). |
| **SQL Schema & Query Layer** | **Versioned Typed SQL DDL + hand-written mappers** | **Drizzle ORM** | **Drizzle ORM**: Nice typed query builder, but introduces extra ORM runtime/codegen version lockstep against `expo-sqlite` SDK upgrades and diverges between device drivers and Node CI drivers. Hand-written typed SQL DDL for ~9 tables is small, auditable, gives direct control over `VACUUM INTO`, `PRAGMA integrity_check`, and transactions, and stays trivially portable across `SqlExecutor` implementations. |
| **Client State** | **Zustand** | **Redux Toolkit (RTK)** | **RTK**: Robust for large multi-team apps, but slices/thunks/boilerplate slow iteration for a focused local-first client where persistence lives behind async repositories. **Zustand** is ~1 KB, requires no nested provider pyramid, handles async repository calls cleanly, and supports direct headless store unit tests. |
| **`v2.0` Backend Transport** | **Deferred interface seam (transport-agnostic DTOs)** | Lock **REST/OpenAPI** vs. **tRPC** today | Locking wire transport before `v2.0` adds premature complexity. Keeping `src/data/` strictly async + JSON-DTO-serializable preserves both options: **tRPC** excels for end-to-end TS typing in a monorepo importing `src/domain/`, while **REST/OpenAPI** excels for HTTP/CDN caching (`FR-LIB-005`), third-party clients, and gateway tooling. Likely `v2.0` mix: OpenAPI REST for cacheable catalog + tRPC or OpenAPI REST for authenticated mutations (finalized in a future `ADR-005` at `v2.0` kickoff). |

---

## 4. Consequences, Risks & Verification Gates

### 4.1 Positive & Negative Consequences

- **Positive**:
  - One TypeScript language across client UI, pure `domain`, headless Node CI (`vitest` / `fast-check` / `evals/`), and future `v2.0` Node backend.
  - Zero UI rewrites or SQLite leaks when pivoting to a remote backend (`NFR-PLAT-004`).
  - Auditable, snapshot-backed migrations with deterministic crash recovery (`NFR-REL-002`).
  - Automated CI guards catch layering leaks and B1 color drift before code review.
- **Negative / Trade-offs**:
  - Hand-written SQL row mappers require disciplined unit/contract test coverage whenever columns evolve.
  - Expo SDK major upgrades require coordinating native modules (`expo-sqlite`, `react-native-reanimated`, `react-native-svg`, `@shopify/react-native-skia`).
  - Pre-migration snapshots consume temporary disk space equal to ~1× DB size during upgrade (typically `< 5–20 MB` for years of logs; pruned post-verification).

### 4.2 Risks & Mitigations

| Risk | Mitigation |
| --- | --- |
| Migration failure corrupts on-device workout history | `WAL` checkpoint + verified pre-migration snapshot + exclusive transaction + automatic rollback/restore + forward-test fixtures from every prior version (`NFR-REL-002`). |
| Native dependency pushes binary over `<= 150 MB` | Automated build-size CI check (`NFR-PERF-005`); locked `DES-002` Option B / Sub-variant B2 (`@shopify/react-native-skia`, `~3–6 MB` native delta, `0 KB` JSON) with Expo Web (`.web.tsx`) & Expo Go absent-native-Skia Reanimated/SVG fallback avoids CanvasKit WASM bloat; media kept `<= 10 MB` (`ADR-002`). |
| Cold-start lag from eager hydration or migrations | No-op migration fast path when schema is current; lazy-load secondary screens/history; measure median cold start `<= 2.0 s` on release builds (`NFR-PERF-001`). |
| Particle burst drops frames on older API 26 Android GPUs | Cap Track A `<= 24` / Track B `<= 60` particles, UI-thread animations only, OS `Reduce Motion` static fallback (`NFR-PERF-004`, `NFR-A11Y-004`). |
| Silent `v2.0` sync conflicts when going online | Client-generated UUID v4 IDs and ISO-8601 UTC timestamps are mandated on Day 1; auth, conflict resolution, and offline write-queue replay are scoped explicitly to `ADR-005` at `v2.0` kickoff. |
| ESLint boundary bypass via dynamic `require()` or re-exports | Pair `no-restricted-imports` with `no-restricted-syntax` checks against `require("expo-sqlite")` and verify negative boundary cases in foundation test plan. |

### 4.3 Automated Verification Gates (`pnpm run ci`)

Every PR MUST pass the unified headless CI command specified in [`specs/00-foundation-platform/spec.md`](../../specs/00-foundation-platform/spec.md):

| Gate | Command / Suite | Enforced Requirement |
| --- | --- | --- |
| **Type Safety** | `tsc --noEmit` (`strict: true`) | `NFR-PLAT-001`, `NFR-PLAT-003` |
| **Lint & Boundaries** | `eslint .` (`eslint.config.mjs`: domain purity, no SQLite in UI/store, `no-raw-color-literals`) | `NFR-PLAT-002`, `NFR-PLAT-004`, `DES-001`, `NFR-A11Y-003` |
| **Formatting** | `prettier --check .` | `NFR-PLAT-003` |
| **Unit, Property & Migration Tests** | `vitest run` (`>= 90%` branch coverage on `src/domain/`, `fast-check >= 1,000` runs, Node SQLite `MigrationRunner` + rollback + forward-migration tests, repository contract tests, `tokens.contrast.test.ts`) | `NFR-REL-002`, `NFR-A11Y-002`, `NFR-PLAT-002`, `NFR-PLAT-003`, `NFR-PLAT-004` |
| **Asset Integrity & Budget** | `node scripts/check-assets.mjs` (`<= 10 MB` `assets/exercises/`, manifest bijection, XML/WebP safety, attributions) | `NFR-PERF-005`, `ADR-002` |
| **Eval Harness** | `pnpm run eval` (`evals/run-evals.ts` — foundation smoke gates in `00`, full `EVAL-*` gates in `05`/`06a`) | `NFR-SAFE-002`, `NFR-PLAT-003` |
| **Release & Device Gates** | Binary size check (`<= 150 MB`), cold-start timing (`<= 2.0 s`), `>= 60 fps` & `<= 50 ms` profiling, Maestro E2E on iOS/Android simulators, `150%` Dynamic Type & `Reduce Motion` visual checks | `NFR-PERF-001`, `NFR-PERF-004`, `NFR-PERF-005`, `NFR-REL-001`, `NFR-A11Y-001`, `NFR-A11Y-004` |

### 4.4 Exit Trigger for `ADR-005` (`v2.0` Backend Pivot)

Revisit and author `ADR-005` when multi-device sync, user accounts, or server-hosted intelligence/catalog orchestration move onto the active release roadmap. `ADR-005` will finalize wire transport (REST/OpenAPI vs. tRPC), authentication, offline write-queue conflict resolution, and remote adapter caching without altering `src/domain/`, `app/`, or `src/features/`.
