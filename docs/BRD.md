# Business Requirements Document (BRD) — Workout Shuffler

---

## 1. Document Control & Conventions

### 1.1 Document Metadata

| Field | Value |
| --- | --- |
| **Product Name** | Workout Shuffler (working title) |
| **Document ID** | `BRD-001` |
| **Version** | `1.6.0` |
| **Status** | Approved Baseline — Ready for Pre-Implementation Research & Design |
| **Target Release** | MVP (`v1.0.0` — `P0` scope first, followed by `P1` fast-follow and `P2` post-MVP) |
| **Target Platforms** | iOS `>= 15.0`, Android `>= API 26` (8.0 Oreo) via React Native + Expo + TypeScript |
| **Data & Deployment Model** | Local on-device storage for MVP (`v1.0`, zero login) behind backend-pivot-ready async repository/service boundaries for planned post-MVP dedicated backend migration (`v2.0`) |
| **Intelligence Model** | Deterministic rules engine (`P0` baseline) + system-configured pluggable advisor layer (`P1+`, architecture TBD via `RES-002` evaluating deterministic rules, calibrated decision classifiers like **Jev**, embedding/ML rankers, on-device SLMs, cloud LLMs, and hybrids) |
| **Core Differentiators** | (1) One-tap **Manual Shuffle** with in-preview locking & whole-workout diff; (2) **Dynamicism** metric tracking cross-shuffle effort equivalence & progression |
| **Development Methodology** | Spec-Driven Development (SDD) + Pre-Decision Research + Static UI Design Mocks + Automated Multi-Layer Tests + Golden Eval Harness |
| **Authoring Date** | 2027-01-01 |
| **Repository Location** | `docs/BRD.md` |

### 1.2 Revision History

| Version | Date | Summary of Changes |
| --- | --- | --- |
| `1.0.0-draft` | 2026-12-31 | Initial comprehensive BRD draft. |
| `1.1.0-draft` | 2026-12-31 | Incorporated Sections 1–3 review: simplified shuffle diff UX, model-agnostic advisor pending evaluation (`RES-002`), backend-pivot readiness (`NFR-PLAT-004`), and multi-dimensional starter routine research (`RES-001`). |
| `1.2.0-draft` | 2026-12-31 | Incorporated all 29 follow-up comments: added the **Dynamicism** metric (`FR-DYN-002`–`004`), rudimentary **Dashboard** (`FR-DYN-001`), and `RES-003` research doc unifying stagnation/plateau detection under Dynamicism; removed equipment profiles, injury/exercise exclusions, third persona, user-selected shuffle modes, per-pair rationales, tempo/technique cues, set-type selectors, and routine archive/restore; added multi-frame exercise media (`mediaFrames`), lean `P0` local catalog + `P1` online CDN catalog (`FR-LIB-005`) with install-size budget (`NFR-PERF-005`); simplified exercise detail view; demoted custom exercises and per-slot re-roll/revert to `P2`; added in-preview lock + reshuffle (`FR-SHF-003`, `FR-SHF-006`); deferred template-overwrite/save-as-new apply scopes to `P1` (`FR-SHF-007`); added mid-session `+ Add Exercise` / `+ Add Set` (`FR-LOG-006`); updated supersets (`FR-RTN-003`), silent fallback (`FR-SHF-010`), routine-deletion metric retention (`FR-DAT-004`), system-configured model advisor (`FR-SHF-009`, `FR-DAT-003`), and post-MVP circuit training scope (keeping pure cardio/GPS out of scope). |
| `1.3.0` | 2026-12-31 | Loosened `NFR-PERF-005` install size budget to `<= 150 MB`; added pre-implementation UI design deliverable **`DES-001`** (user provides design inspiration → agent creates static PNG mocks of key `P0` screens for approval before UI implementation). |
| `1.4.0` | 2027-01-01 | Incorporated all 7 `DES-001` mock review updates (Theme Kit `v1.1.0` + 7 revised PNG mocks): Dashboard Weekly Streak card (`M–S`) + compact stats tray rolling in numeric-only Avg Dynamicism (emerald `>= 50`, caution orange `< 50`) + full `Routines` list (`FR-DYN-001`); simplified Routines screen (user routines only, recency + Dynamicism) + dedicated `+ New` Starter Templates screen (`FR-RTN-001`, `FR-RTN-004`, `02-routines.png`, `02b-starter-templates.png`); Routine Editor exercise frame thumbnails, consecutive unshuffled session counts, and emerald/monochrome lock icons (`FR-RTN-002`); Shuffle Diff semantic red strikethrough on replaced exercises, emerald/monochrome lock states, and emerald-bordered `Shuffle` / `Shuffle Again` pills across screens (`FR-SHF-006`); Active Workout 5-column `SET \| BEST \| LB \| REPS \| ✓` grid + in-session PR animation cue (`FR-LOG-002`) + sticky bottom rest timer adjacent to `Pause`/`Finish` (`FR-LOG-003`); prominent PR spotlight on Summary (`FR-LOG-005`); **`DES-002`** (`docs/design/pr-animations-task.md`, `OD-08`) **locked to Option B / Sub-variant B2** (trophy stamp + strict-B1 `@shopify/react-native-skia` hardware-accelerated micro-burst, `.web.tsx`/Expo Go Reanimated+SVG fallback). Synced **`RES-001`–`003` PO review decisions**: **`OD-01` locked** — initially vendored Hybrid `95/97` (`WG ∪ EK` + `8` temporary `RepDB` fills, `270` files, `7.035 MB`), superseded same-day upon completion of **`DES-003`** and **`DES-004`** (`97/97` pure SVG, `287` `.svg` files, `0` `.webp`, `7,189,390 B` / `7.189 MB`; all `13` temporary `RepDB` WebPs retired), **`OD-02` approved** (`RES-001` `OC-01`–`OC-06` locked: `8` programs / `20` MVP days, `R17` in `P0`, `2–3f`, `sec/m-as-reps` e1RM exclusion, starter slots unlocked), on-device SLMs & generative cloud LLMs rejected with `P1` advisor upgrade `TBD` post-`P0` (`FR-SHF-009`, `OD-04`), silent `75.0 kg` default in `P0` + skippable Bodyweight onboarding in `P1` (`FR-PRF-001`, `OD-05`), and understated low-effort neutral badge copy (`FR-DYN-004`). **`DES-003`** (Option 1A clean-room SVGs for `10` missing lifts, zero `RepDB` AI reference) and **`DES-004`** (Surgical Emerald primary-muscle highlights across all `97` SVGs) **COMPLETE (`2027-01-01`)**. **`DES-001` v2 approved with real vendored `assets/exercises/*.svg` embedded** in `03`/`04`/`05`/`06` — **ready for `ADR-001`–`004` and `00-foundation-platform`.** |
| `1.5.0` | 2027-01-01 | Deferred `FR-SHF-007` (Additional Shuffle Apply Scopes) from `P1` to `P2` per product review (summary counts updated to `25` P0, `9` P1, `4` P2); relocated Routines card `Edit` action into the `•••` tooltip dropdown alongside `Rename` and `Delete` (leaving `Shuffle` and `Start` side-by-side); kicked off `P1` execution with `01a-exercise-detail` (`FR-LIB-004`, Simplified Exercise Detail View). |
| `1.6.0` | 2027-01-01 | Kicked off `P1` implementation for `05b-dynamicism-freshness-trends` (`FR-DYN-003`, `FR-DYN-004`, `FR-DYN-006`, `OD-05` skippable Bodyweight onboarding defaulting to `75.0 kg`) and `03b-supersets` (`FR-RTN-003`); updated Section 9 Traceability Matrix target spec modules accordingly. |

### 1.3 Requirement ID Taxonomy

All normative requirements, research/design deliverables, and evaluation criteria use stable, immutable identifiers to support autonomous agent traceability across specs, code, tests, and evals:

| Prefix | Scope | Format | Example |
| --- | --- | --- | --- |
| `FR` | Functional Requirement | `FR-<DOMAIN>-NNN` | `FR-SHF-004` |
| `NFR` | Non-Functional Requirement | `NFR-<CATEGORY>-NNN` | `NFR-PLAT-004` |
| `EVAL` | Automated Evaluation Metric & Gate | `EVAL-<CATEGORY>-NNN` | `EVAL-DYN-001` |
| `RES` | Pre-Decision Research / Evaluation Deliverable | `RES-NNN` | `RES-003` |
| `DES` | Pre-Implementation UI Design Deliverable | `DES-NNN` | `DES-001` |

Domain codes: `PRF` (Onboarding & Preferences), `LIB` (Exercise Library & Media), `RTN` (Routine Management), `SHF` (One-Tap Shuffle Engine), `LOG` (Active Workout Logging), `DYN` (Dashboard, History & Dynamicism), `DAT` (Data Portability, Privacy & Storage).

Category codes: `PERF` (Performance & Size), `REL` (Connectivity & Reliability), `SAFE` (Safety & Determinism), `SEC` (Security & Privacy), `A11Y` (Usability & Accessibility), `PLAT` (Cross-Platform, Maintainability & Backend Portability), `BAL` (Volume Balance), `NOV` (Novelty), `ORD` (Ordering), `DYN` (Dynamicism), `LAT` (Latency & Fault Fallback).

### 1.4 Priority Definitions

| Priority | Meaning | Release Gate |
| --- | --- | --- |
| `P0` | MVP Launch Blocker | MUST be implemented, tested, and pass all `P0` CI/eval gates before `v1.0.0` |
| `P1` | MVP Fast-Follow / Should-Have | Targeted for `v1.1.0` (or `v1.0.x` after `P0` ships); MUST NOT block `P0` launch |
| `P2` | Post-MVP / Future | Explicitly excluded from `v1.0.0` and `v1.1.0`; tracked for roadmap alignment |

### 1.5 Normative Language (RFC 2119)

The key words **MUST**, **MUST NOT**, **REQUIRED**, **SHALL**, **SHALL NOT**, **SHOULD**, **SHOULD NOT**, **RECOMMENDED**, **MAY**, and **OPTIONAL** in this document are to be interpreted as described in RFC 2119.

---

## 2. Executive Summary, Product Vision & Principles

### 2.1 Problem Statement

Regular strength trainees consistently encounter two failure modes with static workout trackers:

1. **Psychological Boredom & Program-Hopping** (*Primary `P0` target*): Repeating identical routines session after session erodes adherence. When lifters swap exercises ad hoc, they risk dropping muscle-group balance, losing continuity in their progress tracking, or abandoning their split altogether.
2. **Broken Progress Tracking & Stagnation Across Variations** (*Core metric in `P0`, automated freshness alerts in `P1`*): Standard trackers only measure raw weight × reps on the *exact same* exercise. The moment you shuffle Incline Bench Press (`1,000 lb` total volume) to Landmine Press (`500 lb` total volume), naive graphs look like a regression—and apps fail to distinguish a healthy adaptation dip right after a shuffle from a true 3-month rut on an unshuffled routine.

### 2.2 Product Vision & Value Proposition

Workout Shuffler is a cross-platform lifting app combining a lean, fast routine builder and workout logger with two signature differentiators:

1. **One-Tap Manual Shuffle**: Pick from curated starter templates (selected via `RES-001`) or build your own routines. Tap **Shuffle** to view a clean **whole-workout before/after diff**—with muscle-group volume balance and zero clutter. Lock any exercises you want to keep right inside the preview and press **Shuffle Again** to remix only the rest. Tap **Accept** to use the shuffled plan for today's workout without overwriting your saved routine.
2. **Dynamicism**: A proprietary effort-equivalence and freshness metric that tracks real training effort and progress **across shuffled exercises** (`P0`), surfaced on a clean **Dashboard** alongside Total Volume Lifted and Total Completed Sessions. In `P1`, Dynamicism unifies stagnation detection: stalling on an unshuffled workout for 3 months pushes Dynamicism **low** (surfacing an actionable nudge to shuffle), whereas stalling a week after shuffling keeps Dynamicism **high** while accessory muscles adapt.

As fast-follow (`P1`) phases mature, the app also adds online expandable exercise catalogs/media (`FR-LIB-005`), supersets that shuffling can creatively introduce (`FR-RTN-003`), system-configured model-assisted shuffling (architecture selected via `RES-002`), and compact metric retention when deleting routines (`FR-DAT-004`).

### 2.3 Core Product Principles

1. **Fast, Low-Friction Gym UX (Backend-Pivot Ready)**: MVP (`v1.0`) avoids login walls and keeps local storage for snappy gym responsiveness, without over-coupling business logic to on-device-only execution. Routines, workout logging, Dynamicism scoring, and shuffling MUST sit behind async repository/service interfaces (`NFR-PLAT-004`) so any or all can move to a dedicated backend post-MVP (`v2.0`).
2. **Simple, Safe & Zero-Blocker Shuffle**: One **Shuffle** button (no user-selected modes, no per-pair rationale essays, no complex exclusion rules—users simply delete or remove exercises they do not want to perform). Deterministic rules enforce catalog validity, zero duplicates, locked slots, volume balance, and ordering through a shared `ConstraintValidator`, silently retaining an original exercise if no substitute fits (`FR-SHF-010`).
3. **Track Progress Even When You Vary Your Workouts**: The **Dynamicism** metric ensures variety does not destroy measurement. Every completed session yields a Dynamicism score (`P0`), and `P1` freshness curves replace rigid standalone plateau flags so users know *when* to stay the course and *when* to shuffle.
4. **Right-Sized App Footprint & Autonomy-Ready Specs**: Exercise imagery uses lean SVG/WebP assets (`NFR-PERF-005`) plus an online CDN path (`FR-LIB-005`) instead of bloating the install bundle with raw JPEGs. Requirements, pre-decision research deliverables (`RES-001`–`RES-003`), tests, and evals enable autonomous agent implementation and headless CI verification.

---

## 3. Target Personas & Primary User Journeys

### 3.1 Target Personas

| Persona | Tier | Profile | Core Pain Point | Primary Value |
| --- | --- | --- | --- | --- |
| **P2 — Boredom-Prone Regular** | **Primary (`P0`)** | Trains 3–4x/week for general strength, hypertrophy, or conditioning; struggles with routine monotony. | Gets tired of identical sessions and quits or hops to unbalanced workouts. | One-tap **Shuffle** with whole-workout diff, in-preview locking, and **Dashboard** Dynamicism tracking |
| **P1 — Structured Progressive Lifter** | **Primary (`P0` logging & Dynamicism / `P1` freshness nudges)** | Trains 4–5x/week on structured splits; tracks sets, reps, weight, and overall effort closely. | Needs dependable routine building, fast logging, and cross-variation progress tracking (`P0`), plus low-Dynamicism nudges when unshuffled workouts stall (`P1`). | **Dynamicism** cross-shuffle scoring (`P0`), Low-Dynamicism badges (`P1`), and model-assisted shuffle (`P1`) |

### 3.2 Primary End-to-End User Journeys

1. **First-Run & Multi-Template Routine Setup (`P0`)**: Launch app with zero login → pick unit (`kg`/`lb`) → choose a curated bundled starter template filtered by read-only **Experience** (`Beginner`, `Intermediate`, `Advanced`) and **Specialization** (`Strength`, `Hypertrophy`, `Endurance`, `Sport-Specific` — finalized via `RES-001`) or start blank → optionally add/remove/reorder exercises and adjust sets, reps, and rest times (no manual difficulty/specialization tags required on user routines).
2. **Workout Logging & Mid-Session Flexibility (`P0`)**: Start a routine → live elapsed timer runs from `startedAt` → log weight, reps, and optional RPE/RIR (no set-type selector needed) → use **`+ Add Set`** beneath any exercise or **`+ Add Exercise`** at the bottom of the session as desired → auto-triggered background-resilient rest timer → finish session and view duration, total volume, completed sets, PRs, and **Session Dynamicism Score**.
3. **One-Tap Shuffle & Dashboard Tracking (`P0`)**: Tap **Shuffle** on a routine → inspect the **whole-workout before/after diff** with muscle-group volume delta (no per-pair rationale clutter) → optionally lock favorite exercises directly inside the preview and tap **Shuffle Again** to remix only unlocked slots → tap **Accept** to run the shuffled workout for today only (without altering the saved routine), or **Cancel** → check the rudimentary **Dashboard** showing **Total Volume Lifted**, **Total Completed Sessions**, and **Average Workout Dynamicism**.
4. **History-Aware Dynamicism & Model-Assisted Shuffle (`P1`)**: After completed sessions accumulate, Dynamicism reflects both progression and freshness: stalling on an unshuffled routine for 3 months drives Dynamicism **low** and shows a **Low Dynamicism** badge prompting a shuffle; stalling 1 week after shuffling keeps Dynamicism **high** during accessory ramp-up. Under the hood, a system-configured advisor selected via `RES-002` and an online expandable exercise catalog (`FR-LIB-005`) elevate variety and swap quality.

---

## 4. Scope & Release Roadmap

### 4.1 MVP Launch (`P0`) vs. Fast-Follow (`P1`) Scope

| Capability Area | Included in `P0` Launch (`v1.0.0`) | Deferred to `P1` Fast-Follow (`v1.1.0`) |
| --- | --- | --- |
| Onboarding & Preferences | Zero-login start, `kg`/`lb` units, optional starter template pick (`FR-PRF-001`) | — |
| Exercise Library & Media | Lean, size-budgeted local catalog covering `~20` bundled starter routines + swap candidates using SVG/WebP multi-frame assets (`FR-LIB-001`), multi-facet search/filter (`FR-LIB-002`) | Simplified Exercise Detail View: name, image frames & personal history (`FR-LIB-004`); online/CDN expandable full catalog (`120+` exercises) & cached media (`FR-LIB-005`) |
| Routine Management | Blank + curated starter templates via `RES-001` (`FR-RTN-001`), edit exercises/sets/reps/rest & reorder (`FR-RTN-002`), rename/duplicate/delete preserving logs (`FR-RTN-004`), live muscle-group volume (`FR-RTN-005`) | Supersets — shuffle need not preserve & may replace a single lift with a superset at comparable effort (`FR-RTN-003`) |
| One-Tap Shuffle Engine | Unified **Shuffle** button (`FR-SHF-001`), intensity control (`FR-SHF-002`), exercise locking in editor & preview (`FR-SHF-003`), core `ConstraintValidator` invariants (`FR-SHF-004`), history-aware anti-repetition & deterministic seed (`FR-SHF-005`), whole-workout diff with `Accept` (one-time) / Lock + `Shuffle Again` / `Cancel` (`FR-SHF-006`), silent retention when no substitute exists (`FR-SHF-010`) | System-configured model-assisted advisor TBD via `RES-002` (`FR-SHF-009`) |
| Active Workout Logging | Start routine/shuffled/blank session (`FR-LOG-001`), fast weight/reps/optional RPE logging with no set-type selector (`FR-LOG-002`), background-resilient rest timer (`FR-LOG-003`), crash-safe persistence (`FR-LOG-004`), summary with elapsed time & Session Dynamicism Score (`FR-LOG-005`), mid-session **`+ Add Exercise`** & **`+ Add Set`** (`FR-LOG-006`) | — |
| Dashboard, History & Dynamicism | Rudimentary **Dashboard**: Total Volume Lifted, Total Completed Sessions, Average Workout Dynamicism (`FR-DYN-001`); cross-shuffle Dynamicism scoring (`FR-DYN-002`); Workout History Browser & Editor (`FR-DYN-005`) | History-aware Dynamicism freshness & stagnation tracking (`FR-DYN-003`), actionable **Low Dynamicism** badges (`FR-DYN-004`), Exercise Progress Trends (`FR-DYN-006`) |
| Data Portability, Privacy & Storage | Versioned JSON export/import (`FR-DAT-001`), lossless `kg`/`lb` switching (`FR-DAT-002`) | System model privacy disclosure & backend secret hygiene (`FR-DAT-003`), compact metric retention & session pruning on routine deletion (`FR-DAT-004`) |
| Pre-Decision Research | `RES-001` (`starter-routines-catalog.md`) before `FR-RTN-001`; **`RES-003` (`dynamicism-metric-design.md`)** before `FR-DYN-002` | `RES-002` (`model-architecture-eval.md`) before `ADR-004` / `FR-SHF-009`; `RES-003` adaptation-window decay validation for `FR-DYN-003` |
| Pre-Implementation Design | **`DES-001`** (`docs/design/tokens.json` v1.1.0, `docs/design/design-spec.md`, **7** approved v2 `P0` static PNG mocks w/ real vendored `assets/exercises/*.svg` artwork embedded in `03`/`04`/`05`/`06`); **`DES-002`** (**Approved — Option B / Sub-variant B2**, `docs/design/pr-animations-task.md`, `OD-08` PR animations: trophy stamp + strict-B1 `@shopify/react-native-skia` hardware-accelerated micro-burst, `.web.tsx`/Expo Go Reanimated+SVG fallback; pending implementation in `04-workout-logging`); **`DES-003`** (**COMPLETE `2027-01-01`**, `docs/design/svg-missing-exercises-task.md` — `10` clean-room `original_clean` SVGs, `13` temporary `RepDB` WebPs retired); **`DES-004`** (**COMPLETE `2027-01-01`**, `docs/design/svg-muscle-highlights-task.md` — Surgical Emerald primary-muscle layers on all `97` exercises / `287` SVGs) | Incremental static PNG mocks for `P1` screens (Low-Dynamicism badges, Exercise Detail View, Progress Trends) as needed |

### 4.2 Post-MVP / Out of Scope (`P2` / `v2+`)

| Capability | Target Phase | Rationale |
| --- | --- | --- |
| Custom Exercise Creation & Editing (`FR-LIB-003`) | `P2` | Lean bundled + online expandable catalog covers MVP lifting needs |
| Additional Shuffle Apply Scopes (One-Time Only / Save as New Routine) (`FR-SHF-007`) | `P2` | Default shuffle accept updates the routine directly; multi-scope apply options deferred post-P1 |
| Mid-Workout Single-Exercise Quick Swap (`FR-SHF-008`) | `P2` | Users can already use `+ Add Exercise` (`FR-LOG-006`) in `P0` |
| Per-Slot Re-roll & Individual Slot Revert (`FR-SHF-011`) | `P2` | In-preview Lock + `Shuffle Again` (`FR-SHF-003`, `FR-SHF-006`) handles `P0` control cleanly |
| **Circuit Training** (e.g., boxing conditioning, kettlebell circuits, timed rounds) | `P2` / `v2.x` | Natural expansion after core lifting & Dynamicism model are validated |
| **Dedicated Backend Migration** (routines, logging, Dynamicism engine, shuffle engine, CDN media catalog, hosted model inference, accounts & sync) | `v2.0` | Prepared architecturally via `NFR-PLAT-002` and `NFR-PLAT-004` |
| Social feeds, routine sharing links & marketplace | `v2.x` | Not required to validate core shuffle & Dynamicism retention loop |
| Apple Health, Health Connect & wearable apps | `v2.x` | Native wearable integrations add platform overhead post-MVP |
| Multi-week mesocycle auto-periodization | `v2.x` | Builds atop validated Dynamicism and shuffle primitives |
| Pure cardio & GPS running tracking | Out of scope | App stays laser-focused on lifting / resistance training (and `P2` circuits) |
| Nutrition, macros & body-composition tracking | Out of scope | Distracts from core workout planning, shuffling, and Dynamicism |

---

## 5. Domain Model & Ubiquitous Language

All persisted and transferred entities MUST use **client-generated UUID v4 strings**, **ISO-8601 UTC timestamps**, and **JSON-serializable DTOs** (`NFR-PLAT-004`) to enable seamless migration from local SQLite to a remote backend API.

### 5.1 Core Entities

| Entity | Definition | Key Attributes |
| --- | --- | --- |
| `Exercise` | A discrete lifting/resistance movement available for routines, logging, and shuffle substitution. | `id` (UUID/slug), `name`, `aliases[]`, `primaryMuscles[]`, `secondaryMuscles[]`, `movementPattern` (`squat`, `hinge`, `horizontal_push`, `horizontal_pull`, `vertical_push`, `vertical_pull`, `lunge`, `carry`, `core`, `isolation`), `equipment` (simple tag for search/filter), `mechanics` (`compound \| isolation`), `laterality` (`bilateral \| unilateral`), `loadType` (`external \| bodyweight \| assisted`), `mediaFrames[]` (`{ frameIndex, uri, format: 'svg' \| 'webp' \| 'png', width?, height? }` — typically 2–4 instructional frames per exercise), `isBundled`, `isCustom` *(P2)*, `equivalenceFactors` (inputs for cross-shuffle Dynamicism normalization, schema finalized in `RES-003`), `substitutionEdges[]` (`{ targetExerciseId, similarityScore, relationship: 'variation' \| 'equivalent' \| 'regression' \| 'progression' }`) |
| `UserPreferences` | Global user settings (zero equipment profiles, zero injury/exclusion lists, zero end-user model toggles). | `unitSystem` (`kg \| lb`), `defaultRestSeconds`, `defaultShuffleIntensity` (`conservative \| balanced \| adventurous`) |
| `Routine` | A reusable workout template representing one training session plan. | `id`, `name`, `description`, `items: RoutineExercise[]`, `templateMetadata` (*optional, **read-only on pre-created bundled templates only**; never entered on user-created routines*: `{ experienceLevel: 'beginner' \| 'intermediate' \| 'advanced', specialization: 'strength' \| 'hypertrophy' \| 'endurance' \| 'sport_specific', sportTag?: string, programGroupId?: string }`), `createdAt`, `updatedAt` |
| `RoutineExercise` | An ordered slot within a `Routine` describing the target sets, reps, and rest. | `slotId`, `exerciseId`, `orderIndex`, `targetSets`, `repRangeMin`, `repRangeMax`, `restSeconds`, `targetRpe` (optional, `1–10`), `targetRir` (optional, `0–5`), `supersetGroupId` (optional, *P1*), `isLockedByDefault`, `notes` |
| `WorkoutSession` | An actual performed (or in-progress) workout instance capturing an immutable snapshot of its starting plan and live duration. | `id`, `sourceRoutineId` (nullable for ad-hoc), `status` (`in_progress \| completed \| abandoned`), `startedAt` (ISO-8601 UTC — tracks live elapsed duration), `completedAt`, `exercises: SessionExercise[]`, `totalVolumeKg`, `dynamicismScore` (numeric score computed on completion, see `RES-003`), `dynamicismBreakdown` (optional structured factors), `shuffleMetadata` (nullable: `intensity`, `seed`, `engineSource`, `appliedScope`, `changes[]`), `notes` |
| `LoggedSet` | A single recorded set performed during a `WorkoutSession` (uniform structure — no set-type classification). | `id`, `sessionExerciseId`, `setIndex`, `weightKg` (canonical decimal/grams), `reps`, `rpe` (optional), `rir` (optional), `completed`, `completedAt`, `notes` |
| `DynamicismRecord` | Computed cross-shuffle effort equivalence & progression metric (`P0` session score; `P1` rolling freshness/stagnation band unifying plateau tracking). | `id`, `scope` (`session \| exercise \| routine`), `targetId`, `score` (normalized numeric value per `RES-003`), `effortEquivalentVolumeKg` (optional normalized comparison value), `noveltyComponent` *(P1)*, `progressionComponent` *(P1)*, `freshnessBand` *(P1: `high \| normal \| low`)*, `sessionsSinceLastShuffle` *(P1)*, `computedAt` |
| `RetainedRoutineMetrics` *(P1)* | Compact historical rollup preserved when a user deletes a routine so dashboard totals stay accurate without retaining all raw session rows. | `id`, `deletedRoutineName`, `totalSessions`, `totalVolumeKg`, `dynamicismScoreSum`, `dynamicismScoreCount`, `bestE1rmByExercise` (compact map), `periodStart`, `periodEnd`, `prunedAt` |
| `ShuffleRequest` | Transport-agnostic input contract for the unified Shuffle button (no user-selected mode). | `routineSnapshot`, `historyWindow`, `dynamicismSignals` *(optional P1)*, `intensity` (`conservative \| balanced \| adventurous`), `lockedSlotIds[]`, `seed` (string/uint32), `avoidProposalFingerprints[]` |
| `ShuffleProposal` | Transport-agnostic output contract produced by the deterministic engine (and optionally refined by a `P1` system-configured `ShuffleAdvisor` + validator). | `proposalId`, `requestSeed`, `engineSource` (`deterministic \| model_assisted \| deterministic_fallback`), `advisorModelId` (optional), `fallbackReason` (optional), `proposedItems: RoutineExercise[]`, `changes: SlotChange[]` (`slotId`, `originalExerciseId`, `proposedExerciseId`, `changeType: 'kept' \| 'locked' \| 'swapped' \| 'reordered' \| 'superset_swap'`), `muscleVolumeBefore`, `muscleVolumeAfter`, `estimatedEffortDeltaPct`, `safetyReport` (`passed`, `violations[]`, `warnings[]`), `proposalFingerprint` |

### 5.2 Key Domain Formulas

**1. Working Volume & Estimated One-Rep Max (e1RM)**

Session working volume sums `weightKg * reps` across all completed sets (`completed == true`). For internal progress tracking and Personal Record detection, Epley e1RM applies to completed sets with `1 <= reps <= 15`:

$$\text{e1RM}(w, r) = \begin{cases} w & r = 1 \\ w \cdot \left(1 + \frac{r}{30}\right) & 2 \le r \le 15 \end{cases}$$

Handling of `bodyweight` and `unilateral` load conventions is tracked in `OD-05` (Section 10.2).

**2. Dynamicism Metric (Conceptual Specification — Exact Formula TBD via `RES-003`)**

The **Dynamicism** metric solves two problems simultaneously:

- **`P0` Cross-Shuffle Effort Equivalence (`FR-DYN-002`)**: Maps raw volume lifted across different shuffled exercises onto a comparable normalized effort scale. For example, if a user lifts `1,000 lb` total volume on Incline Bench Press and later shuffles to Landmine Press lifting `500 lb` total volume, Dynamicism converts both sessions using multi-dimensional exercise attributes (e.g., leverage/biomechanical load ratio, stabilization demand, primary/secondary muscle recruitment, movement pattern, relative intensity/reps, and optional RPE) so the user can compare true effort honestly across shuffles.
- **`P1` Adaptation-Window Freshness & Stagnation Factor (`FR-DYN-003`)**: Adjusts Dynamicism using progression trend *conditioned on time since last shuffle*:
  - Flat/stalled performance on an **unshuffled** exercise/routine kept static for ~3 months → Dynamicism decays to **low** (signaling diminishing returns and prompting a shuffle).
  - Flat/stalled performance **1 week after shuffling** into a new variation → Dynamicism remains **high** (giving accessory/stabilizer muscles a grace/adaptation window before penalizing stagnation).

The exact mathematical formulation, calibration parameters, cold-start normalization, bounds (e.g., `0–100` index vs. ratio), and validation tests MUST be delivered and reviewed in **`RES-003` (`docs/research/dynamicism-metric-design.md`)** before finalizing `FR-DYN-002` implementation.

---

## 6. Functional Requirements (`FR-*`)

### 6.1 Onboarding & Preferences

#### `FR-PRF-001` — Zero-Login Start & Quick Setup
- **Priority**: `P0`
- **Description**: In MVP (`v1.0`), the app MUST launch directly into a usable state without requiring account creation, email, login, or network connectivity. On first launch, the user SHOULD be offered a skippable quick setup (`<= 2` screens) to choose unit system (`kg` or `lb`) and optionally pick a starter template (selected from `RES-001`). Per the **`RES-003` Product-Owner decision (`OD-05`)**, **`P0` uses a silent `75.0 kg` bodyweight default** (`REF_BODYWEIGHT_KG`, editable optionally in Settings) for zero onboarding friction; **`P1`** adds a lightweight, skippable **Bodyweight onboarding screen** for optional Dynamicism personalization.
- **Acceptance Criteria**:
  1. Given a fresh install with no network connectivity, when the user opens the app, then the Dashboard / Routines workspace is reachable in `<= 2` taps with no sign-in prompt or network error.
  2. Skipping quick setup applies valid defaults (`lb` for US locale or `kg` otherwise, `defaultShuffleIntensity = 'balanced'`, silent `75.0 kg` reference bodyweight in `P0`) and persists them via `PreferencesRepository`.
  3. In `P1`, the added Bodyweight onboarding screen is skippable in 1 tap (retaining `75.0 kg` fallback when skipped) and editable later in Settings.
- **Verification**: `Component`, `E2E`

---

### 6.2 Exercise Library & Media

#### `FR-LIB-001` — Size-Budgeted Bundled Local Exercise Catalog
- **Priority**: `P0`
- **Description**: To prevent excessive app install size (naive `120 × 3–4` unoptimized JPEGs would bloat the bundle by `~360–480 MB`), `P0` MUST ship a **lean, size-budgeted local catalog** containing the exercises required for up to `~20` bundled offline starter routines (selected via `RES-001`) plus enough biomechanically equivalent alternatives for meaningful shuffling. Each exercise MUST carry `2–4` instructional `mediaFrames` stored in compact vector **SVG** or compressed **WebP** format (`NFR-PERF-005`) and validated biomechanical tags / `substitutionEdges`.
- **Acceptance Criteria**:
  1. Automated catalog integrity test confirms zero broken `substitutionEdges`, valid enum values for all tags, `mediaFrames.length >= 2` (or documented placeholder during scaffold) in `svg`/`webp` format, and total bundled media directory size strictly within the `NFR-PERF-005` budget.
  2. Every exercise referenced by bundled starter routines works offline on cold start with zero network fetches.
- **Verification**: `Unit`, `Integration` (catalog & asset-budget check)

#### `FR-LIB-002` — Fast Multi-Facet Search & Filtering
- **Priority**: `P0`
- **Description**: Users MUST be able to search exercises by name or common alias (e.g., "RDL" → Romanian Deadlift, "OHP" → Overhead Press) and combine filters for primary muscle group, movement pattern, equipment tag, and mechanics (`compound`/`isolation`).
- **Acceptance Criteria**:
  1. Case-insensitive substring/alias search returns matching results within `<= 50ms` for catalogs up to 500 exercises.
  2. Combining filters applies logical AND across facets and supports 1-tap filter clear.
  3. Empty result states display a helpful prompt offering to clear filters.
- **Verification**: `Unit`, `Component`

#### `FR-LIB-003` — Custom Exercise Creation & Editing
- **Priority**: `P2` *(deferred from `P0` per review)*
- **Description**: In a future release, users MAY create, edit, and remove custom exercises with name, muscle tags, movement pattern, equipment tag, and mechanics so they can participate in routines, logging, and shuffling.
- **Acceptance Criteria**:
  1. Custom exercise form validates required biomechanical tags and persists via `ExerciseRepository`.
  2. Deleting a custom exercise does not corrupt historical logs referencing it.
- **Verification**: `Unit`, `Integration`, `Component`

#### `FR-LIB-004` — Simplified Exercise Detail View
- **Priority**: `P1`
- **Description**: Selecting an exercise in the library, routine editor, or active workout SHOULD open a minimal detail view containing **only**: (1) **exercise name**, (2) **instructional image frames** (swipeable or auto-cycling 2–4 frames), and (3) **personal workout history** for that exercise (chronological past sessions with weight × reps). No extra tag walls, cues clutter, or exclusion toggles.
- **Acceptance Criteria**:
  1. Detail view displays name, playable/swipeable image frames, and past logged sets accurately ordered newest-first.
  2. Empty history shows a simple `"No workouts logged yet"` message without broken layout.
- **Verification**: `Component`, `Integration`

#### `FR-LIB-005` — Online Expandable Exercise Catalog & Cached Media
- **Priority**: `P1`
- **Description**: Building on the lean local `P0` catalog (`FR-LIB-001`), `P1` SHOULD fetch the expanded full catalog (`120+` exercises) and their WebP/SVG `mediaFrames` on demand from a remote API/CDN via `ExerciseRepository`, caching viewed assets locally under a bounded disk LRU cache (e.g., `<= 100 MB`) so install size stays small while library breadth scales cleanly.
- **Acceptance Criteria**:
  1. Newly fetched exercises integrate transparently into search (`FR-LIB-002`) and shuffle candidate pools (`FR-SHF-001`).
  2. Offline or failed CDN requests fall back gracefully to the local `P0` catalog and already-cached media with zero crashes.
- **Verification**: `Integration`, `Component`

---

### 6.3 Routine Management

#### `FR-RTN-001` — Create Routine from Blank or Pre-Created Starter Templates
- **Priority**: `P0`
- **Description**: Users MUST be able to create a new routine either from scratch or from **up to ~20 curated bundled starter templates** (exact lineup finalized via **`RES-001`**). Starter Templates MUST live on a **dedicated screen opened only when tapping `+ New`** on the Routines screen (alongside **`Create Blank Routine`** — per `02b-starter-templates.png`), **NOT** as a tab or inline section on the main Routines screen (`02-routines.png`). Pre-created starter templates carry **read-only discovery tags** across two dimensions:
  1. **Experience**: `Beginner`, `Intermediate`, `Advanced`
  2. **Specialization**: `Strength`, `Hypertrophy`, `Endurance`, `Sport-Specific` (e.g., Wrestling/Grappling, Field/Court Athletics — resistance/strength-conditioning movements compatible with sets/reps/load logging)

  User-created custom routines MUST NOT require or display manual Experience or Specialization input fields.
- **Acceptance Criteria**:
  1. The main Routines screen displays zero `Templates` tab and zero inline Starter Templates section; tapping `+ New` opens the dedicated `New Routine` screen housing both `Create Blank Routine` and the Starter Templates gallery.
  2. The dedicated Starter Templates screen supports browsing and filtering pre-created starter templates by Experience and Specialization.
  3. Creating a routine from a template copies all exercises, sets, reps, and rest times into an independent editable routine without mutating the template.
  4. Creating a blank routine requires only a non-empty name (zero Experience/Specialization form fields).
- **Verification**: `Unit`, `Integration`, `Component`, `E2E`

#### `FR-RTN-002` — Edit Routine Exercises, Sets, Reps, Rest & Ordering
- **Priority**: `P0`
- **Description**: Users MUST be able to add, remove, reorder (drag or move up/down), and edit any exercise slot in a routine: target sets (`1–20`), rep range (`min <= max`, `1–100`), rest seconds (`0–600`), optional `targetRpe`/`targetRir`, default lock state (`isLockedByDefault`), and notes. Each exercise card in the Routine Editor (`03-routine-editor.png`) MUST display:
  - A **multi-frame exercise thumbnail/animation** positioned on the left immediately right of the reorder drag handle (consuming `mediaFrames[]` from `FR-LIB-001`).
  - The **consecutive unshuffled session count** for that exercise (e.g., `12 consecutive sessions · unshuffled` or `1 session since shuffle`).
  - A trailing lock toggle rendered as a **filled Surgical Emerald (`accent.primary`) closed lock icon** when locked and a **monochrome open lock outline** when unlocked (`lockedExerciseIcon`).
  *(No tempo or technique-cue fields.)*
- **Acceptance Criteria**:
  1. Invalid inputs (e.g., `repRangeMin > repRangeMax`, `targetSets < 1`, `targetRpe` outside `1–10`) are rejected inline with clear error messages and never persisted.
  2. Reordering persists across app restarts in exact `orderIndex` sequence.
  3. Each exercise card renders its `mediaFrames[]` thumbnail immediately right of the drag handle, accurate consecutive unshuffled session count derived from `WorkoutSession` history, and filled `accent.primary` vs. monochrome open lock icon state.
- **Verification**: `Unit`, `Integration`, `Component`, `E2E`

#### `FR-RTN-003` — Superset / Paired Exercise Grouping
- **Priority**: `P1`
- **Description**: Users SHOULD be able to link 2 or more consecutive routine slots into a superset group (`supersetGroupId`). **Shuffling is NOT required to preserve existing supersets**, and **shuffling MAY replace a single exercise with a superset (or vice versa)** provided the resulting workout's overall effort / Dynamicism and primary muscle volume remain comparable (`FR-SHF-004`).
- **Acceptance Criteria**:
  1. Users can group/ungroup adjacent exercises in the routine editor; grouped exercises render with a visual connector in editor and active workout views.
  2. Shuffle tests verify the engine may legally break a superset or introduce a superset replacing a single lift while keeping estimated effort / Dynamicism delta within tolerance.
- **Verification**: `Unit`, `Property`, `Component`

#### `FR-RTN-004` — Routine Lifecycle Management (Rename, Duplicate, Delete)
- **Priority**: `P0`
- **Description**: The main **Routines** screen (`02-routines.png`) MUST list **existing user routines only** (no Starter Templates tab or inline gallery; `+ New` opens `FR-RTN-001`'s dedicated screen). Each routine card MUST surface **time since last session**, **time since last shuffle**, and its **Dynamicism score** (rendered in Surgical Emerald `accent.primary` when `>= 50` and Caution Orange `status.caution` when `< 50`), plus emerald-bordered `Shuffle` (`shuffleButtonBorder`) and primary `Start` pills. Users MUST be able to rename, duplicate, and permanently delete routines (with confirmation). **Routine archive/restore is excluded from scope.**
  - **Duplicate** copies *only* the routine's exercises, target sets, reps, and rest times (never workout history or how often the routine was performed).
  - **Delete (`P0`)** removes the routine from the routine list while leaving completed historical `WorkoutSession` records intact. *(In `P1`, `FR-DAT-004` adds compact metric retention and raw-session pruning to prevent device storage bloat.)*
- **Acceptance Criteria**:
  1. Each card on the main Routines screen displays time since last session (or `"Never"` if unperformed), time since last shuffle (or `"Never"`), and Dynamicism score colored `accent.primary` (`>= 50`) or `status.caution` (`< 50`).
  2. Duplicating a routine with 10 completed sessions creates a copy with identical exercises/sets/reps/rest, `" (Copy)"` appended to the name, and `0` linked sessions.
  3. Deleting a routine after confirmation removes it from the list while preserving completed sessions in `P0`.
- **Verification**: `Integration`, `Component`, `E2E`

#### `FR-RTN-005` — Live Muscle-Group Volume Summary
- **Priority**: `P0`
- **Description**: Both the Routine Editor and the Shuffle Diff Preview MUST display a summary of planned working sets per primary muscle group (secondary muscle sets MAY be shown distinctly as fractional/secondary).
- **Acceptance Criteria**:
  1. Adding, removing, or changing `targetSets` on a routine slot updates the primary muscle-group set totals synchronously.
  2. In Shuffle Diff Preview, the summary shows before-vs-after deltas (e.g., `Chest: 8 → 8 sets (0)`, `Back: 10 → 9 sets (-1)`) matching the actual `proposedItems` array.
- **Verification**: `Unit`, `Component`

---

### 6.4 One-Tap Shuffle Engine (Core Differentiator)

#### `FR-SHF-001` — One-Tap Manual Shuffle (Unified Button)
- **Priority**: `P0`
- **Description**: `P0` MUST ship with a single prominent **Shuffle** button (no user-selected modes). Tapping **Shuffle** invokes `ShuffleService.propose(...)` to remix unlocked exercises with biomechanically compatible alternatives while preserving muscle-group volume balance and comparable effort. *(In `P1`, the engine automatically weights low-Dynamicism/stagnant lifts higher using `FR-DYN-003` signals—still with one unified button.)*
- **Acceptance Criteria**:
  1. Tapping **Shuffle** on any routine generates a valid `ShuffleProposal` immediately with zero mode picker and zero prerequisite workout history.
  2. With sufficient catalog candidates, unlocked exercises are replaced with biomechanically compatible alternatives prioritizing novelty against recent history.
- **Verification**: `Unit`, `Property`, `Eval`, `E2E`

#### `FR-SHF-002` — Shuffle Intensity Control
- **Priority**: `P0`
- **Description**: Users MUST be able to select a shuffle intensity level (`Conservative`, `Balanced`, `Adventurous`) governing quantified change budgets across unlocked slots:
  - **`Conservative`**: Swap `<= 35%` of unlocked slots (min 1 when unlocked slots `>= 1` and feasible); prefer `variation` edges (tight biomechanics); rep-range shift `<= ±2` reps; keep overall exercise ordering.
  - **`Balanced`** (default): Swap `40%–70%` of unlocked slots; allow `variation` and `equivalent` edges; rep-range shift `<= ±4` reps; allow minor same-tier ordering shifts.
  - **`Adventurous`**: Swap `70%–100%` of unlocked slots; allow broader equivalents matching primary muscles; rep-range shifts up to `±6` reps; allow ordering variance (and `P1` superset swaps per `FR-RTN-003`).
- **Acceptance Criteria**:
  1. Unit and property tests verify that `Conservative`, `Balanced`, and `Adventurous` respect their declared slot-change budgets (accounting for feasible candidate availability and small-routine rounding of 1–3 slots).
  2. Intensity selector defaults to `Balanced` and persists via `PreferencesRepository`.
- **Verification**: `Unit`, `Property`, `Eval`

#### `FR-SHF-003` — Exercise Locking / Pinning (Editor & In-Preview)
- **Priority**: `P0`
- **Description**: Users MUST be able to lock/pin exercises both (a) in the Routine Editor (`isLockedByDefault`) and (b) **directly inside the current Shuffle Diff Preview** before tapping **Shuffle Again**. Locked slots MUST NOT be swapped, removed, or modified by any shuffle call—only unlocked slots change.
- **Acceptance Criteria**:
  1. Property-based tests over `>= 1,000` fuzzed inputs prove `0` mutations (exercise ID, sets, reps, or rest) to any slot listed in `lockedSlotIds`.
  2. Locking exercise `X` inside the Shuffle Diff Preview and tapping **Shuffle Again** keeps `X` strictly fixed in the next diff while changing only unlocked slots.
- **Verification**: `Unit`, `Property`, `Component`, `E2E`, `Eval`

#### `FR-SHF-004` — Core Shuffle Integrity & Programming Invariants
- **Priority**: `P0`
- **Description**: Every `ShuffleProposal` (deterministic or `P1` model-assisted) MUST pass a single shared deterministic `ConstraintValidator` enforcing:
  1. **Catalog Validity**: Every `proposedExerciseId` exists in the active catalog (local `P0` or local+online `P1`).
  2. **Zero Duplicates**: No exercise ID appears more than once in the proposed routine (unless intentionally duplicated in locked slots).
  3. **Locked Slot Integrity**: Zero mutations to any slot in `lockedSlotIds` (`FR-SHF-003`).
  4. **Primary Muscle Set Volume Preservation**: Each original primary muscle group stays within `±20%` OR `±1` working set (whichever is wider) whenever valid candidates exist.
  5. **Comparable Effort / Dynamicism**: Overall proposed workout effort / Dynamicism estimate stays comparable to the original (especially when `P1` replaces a single lift with a superset per `FR-RTN-003`).
  6. **Ordering Heuristic**: `compound` exercises are ordered before `isolation` exercises unless locked by the user.
- **Acceptance Criteria**:
  1. Across `>= 1,000` property-based fuzz cases and 100% of golden eval scenarios, hard invariants (1–3) achieve strictly `100%` pass rate; invariants (4–6) emit internal structured `warnings[]` only when candidates make exact satisfaction impossible.
  2. Deterministic and `P1` model-assisted code paths invoke the exact same `ConstraintValidator` module.
- **Verification**: `Unit`, `Property`, `Integration`, `Eval`

#### `FR-SHF-005` — History-Aware Anti-Repetition & Deterministic Reproducibility
- **Priority**: `P0`
- **Description**: The deterministic candidate ranker MUST incorporate the user's rolling workout history (default last 6 weeks / 12 sessions) to penalize recently performed exercises for novelty while prioritizing biomechanical similarity. Once `FR-DYN-003` (`P1`) is active, low-Dynamicism / long-unshuffled lifts are automatically weighted higher for swapping. Given identical `(routineSnapshot, historyWindow, dynamicismSignals, intensity, lockedSlotIds, seed)`, the deterministic engine MUST produce byte-identical output across platforms and runs.
- **Acceptance Criteria**:
  1. Running `shuffle(request)` twice with the same `seed` yields deeply equal `ShuffleProposal` objects (identical IDs, order, targets, and `proposalFingerprint`).
  2. Exercise `A` performed in the last 2 sessions ranks strictly below equivalent unused exercise `B` when biomechanics scores are tied.
  3. No `Math.random()`, wall-clock `Date.now()`, or nondeterministic iteration order leaks inside the pure domain shuffle module.
- **Verification**: `Unit`, `Property`, `Eval`

#### `FR-SHF-006` — Whole-Workout Diff Preview (`Accept` / Lock + `Shuffle Again` / `Cancel`)
- **Priority**: `P0`
- **Description**: Tapping **Shuffle** MUST display a clean **whole-workout before/after diff** before starting the workout. The `P0` preview MUST include:
  - Before-vs-after exercise list clearly marking `Changed`, `Locked`, and `Kept` rows (with a simple lock toggle on each row so the user can pin exercises mid-preview before reshuffling per `FR-SHF-003`):
    - Replaced (`Changed`) rows render the struck-off original exercise name in **semantic red (`status.destructive`)** directly above the crisp proposed exercise name, with a thin Surgical Emerald (`accent.primary`) left stripe and `Swapped` marker dot.
    - Lock toggles render as a **filled Surgical Emerald (`accent.primary`) closed lock icon** when locked and a **monochrome open lock outline** when unlocked.
    - **`Shuffle` / `Shuffle Again` action pills** carry a dark/surface fill with a crisp Surgical Emerald border (`shuffleButtonBorder` — never solid green fill) consistently across **Dashboard**, **Routines**, **Routine Editor**, and **Shuffle Diff Preview** (`DES-001`).
  - Muscle-group volume summary delta (`FR-RTN-005`).
  - **No per-exercise-pair rationale text** (keeps the diff scannable and avoids complexity).
  - Three primary actions:
    1. **`Accept`**: Uses the shuffled plan **one-time-only for today's workout session** (launches `WorkoutSession` with `shuffleMetadata`; saved `Routine` stays untouched).
    2. **`Shuffle Again`**: Derives a new seed passing `avoidProposalFingerprints` and current preview `lockedSlotIds` to produce a fresh diff keeping locked exercises fixed.
    3. **`Cancel`**: Discards the proposal with zero mutations.
  - *(Note: per-slot re-roll/revert are deferred to `FR-SHF-011` [`P2`]; additional template-overwrite / save-as-new apply scopes are deferred to `FR-SHF-007` [`P2`].)*
- **Acceptance Criteria**:
  1. `P0` preview displays zero per-pair rationale blurbs and zero per-slot re-roll/revert controls.
  2. Replaced rows display the struck-off original name in `status.destructive`, locked rows display the filled `accent.primary` lock icon (unlocked rows monochrome), and `Shuffle` / `Shuffle Again` pills share consistent emerald-bordered styling across Dashboard, Routines, Routine Editor, and Shuffle Diff Preview.
  3. Locking a row in preview and pressing `Shuffle Again` keeps that row identical while producing a distinct `proposalFingerprint` for unlocked rows whenever alternatives remain.
  4. Tapping `Accept` starts a shuffled `WorkoutSession` without modifying the saved `Routine`; tapping `Cancel` leaves everything untouched.
- **Verification**: `Unit`, `Component`, `E2E`, `Eval`

#### `FR-SHF-007` — Additional Apply Scopes (`Update Routine` & `Save as New`)
- **Priority**: `P2` *(deferred from `P1` per product review)*
- **Description**: Building on `P0`'s default one-time-only **Accept** (`FR-SHF-006`), `P2` MAY offer two optional apply choices:
  1. **`Update Routine Template`**: Overwrites the routine's exercises/sets/reps/rest after brief confirmation with a single-step Undo banner.
  2. **`Save as New Routine`**: Saves `proposedItems` as a new routine leaving the original untouched.
- **Acceptance Criteria**:
  1. Updating a routine and tapping Undo restores the pre-shuffle slots identically.
  2. Saving as a new routine creates an independent routine with zero copied workout history.
- **Verification**: `Integration`, `Component`, `E2E`

#### `FR-SHF-008` — Mid-Workout Single-Exercise Quick Swap
- **Priority**: `P2`
- **Description**: In a future release, during an active `WorkoutSession`, users MAY tap a Quick Swap action on an exercise to pick from the top 3–5 ranked valid substitutes without losing already logged sets. *(In `P0`, users can use `+ Add Exercise` via `FR-LOG-006`.)*
- **Acceptance Criteria**:
  1. Quick Swap displays `3–5` ranked valid substitutes (or fewer if exhausted).
  2. Already logged sets are preserved cleanly when swapping mid-session.
- **Verification**: `Unit`, `Integration`, `Component`, `E2E`

#### `FR-SHF-009` — System-Configured Model-Assisted Shuffle Advisor *(P1 Upgrade `TBD` Post-`P0` via `RES-002`)*
- **Priority**: `P1` *(engineering/system architecture choice — NOT an end-user toggle)*
- **Description**: Define a pluggable server/runtime-configured `ShuffleAdvisor` interface behind the shared candidate allowlist and `ConstraintValidator`. **Product-Owner Sign-Off (`RES-002`)**: On-device SLMs and generative cloud LLMs are **ruled out** to keep the app lean and focus on strong deterministic substitutions first (`P0` Paradigm 1). Any `P1` model/paradigm upgrade is explicitly **`TBD` pending post-`P0` substitution quality evaluation** (e.g., real `Accept` vs. *Shuffle Again* data); **Paradigm 6 (Hybrid + TypeSafe `jev-1.16.0` LTSafe)** remains the shortlisted candidate if an upgrade is later justified. Whether invoked on-device or via a future backend, the advisor is **configured by the app/backend deployment (e.g., feature flag / rollout config), NOT turned on/off manually by end users**. Any model output MUST operate strictly over pre-filtered candidate allowlists, pass strict schema/type validation + shared `ConstraintValidator`, and fall back silently to `deterministic_fallback` on timeout, error, or invariant violation.
- **Acceptance Criteria**:
  1. In `P0` builds, the deterministic adapter is active with `0` model inference or outbound network calls.
  2. Fault-injection integration tests (timeout, HTTP 5xx, malformed output, prompt-injected text, out-of-allowlist ID, constraint violation) ALL silently fall back to `engineSource = 'deterministic_fallback'`.
  3. Valid responses from the configured advisor pass schema + `ConstraintValidator` and record `engineSource = 'model_assisted'` and `advisorModelId`.
- **Verification**: `Integration`, `Eval`

#### `FR-SHF-010` — Silent Retention When No Valid Substitute Exists
- **Priority**: `P0` *(simplified per review — no flags or guidance banners)*
- **Description**: If an unlocked slot has zero valid substitutes available in the active catalog (e.g., all compatible alternatives are already present or locked in the routine), the engine MUST never crash, loop infinitely, or duplicate another exercise. It MUST silently retain the original exercise in that slot without displaying warning flags or troubleshooting banners.
- **Acceptance Criteria**:
  1. Fuzzing with adversarial tiny catalogs or all-alternatives-locked routines returns a valid `ShuffleProposal` retaining original exercises with zero unhandled exceptions and zero UI warning clutter.
- **Verification**: `Unit`, `Property`, `Component`, `Eval`

#### `FR-SHF-011` — Per-Slot Re-roll & Individual Slot Revert
- **Priority**: `P2` *(deferred to `P2` per review)*
- **Description**: In a future release, Shuffle Preview MAY add optional per-slot **Re-roll** (cycling to the next ranked substitute for one slot) and per-slot **Revert** (restoring one slot to the original exercise).
- **Acceptance Criteria**:
  1. Re-rolling slot `i` modifies only slot `i` and re-runs `ConstraintValidator`.
  2. Reverting all slots restores the original routine with `0` volume delta.
- **Verification**: `Unit`, `Component`, `E2E`

---

### 6.5 Active Workout Session & Logging

#### `FR-LOG-001` — Start Session from Routine, Shuffled Proposal, or Blank
- **Priority**: `P0`
- **Description**: Users MUST be able to launch an active `WorkoutSession` from (a) any saved `Routine`, (b) an accepted `ShuffleProposal`, or (c) an ad-hoc blank session. Only one `in_progress` session may exist at a time; starting another while one is active MUST prompt to resume or discard the existing session.
- **Acceptance Criteria**:
  1. Starting from a routine creates an independent snapshot in `WorkoutSession` so editing the routine later never alters the in-progress session.
  2. Starting from a shuffled proposal attaches `shuffleMetadata` to the session.
- **Verification**: `Integration`, `Component`, `E2E`

#### `FR-LOG-002` — Gym-Optimized Set Logging
- **Priority**: `P0`
- **Description**: The active workout screen MUST optimize for one-handed, mid-gym logging using a 5-column tabular set grid (`SET | BEST | LB | REPS | ✓`, displaying `KG` when `unitSystem = 'kg'`): set index, read-only **`BEST`** reference cell (previous best weight × reps for the same exercise, or a subtle starting cue when newly shuffled in with no prior history), numeric weight and reps inputs, optional RPE/RIR toggle, 1-tap set completion checkbox (Checkbox-Only Highlight — zero full-row tint fill), delete-set action, and live elapsed session timer driven by `startedAt`. Checking off a set that strictly beats `BEST` triggers an **in-session PR hit micro-animation** (exact motion/haptic direction & `Reduce Motion` fallback tracked in **`DES-002`**, `OD-08`). *(No set-type selector.)*
- **Acceptance Criteria**:
  1. `BEST` column and pre-filled placeholder values reflect the user's prior best / previous session's logged values for the same exercise (converted to active `unitSystem`, compared canonically on `weightKg` per `FR-DAT-002`).
  2. Newly shuffled exercises without prior history show a neutral starting cue (e.g., `"New exercise — start conservative"`).
  3. Set check-off persists immediately and updates the live session progress indicator; checking off a qualifying set triggers the `DES-002` PR cue without blocking inputs or filling the row background; elapsed timer reflects `now - startedAt`.
- **Verification**: `Unit`, `Integration`, `Component`, `E2E`

#### `FR-LOG-003` — Background-Resilient Rest Timer
- **Priority**: `P0`
- **Description**: Completing a set SHOULD auto-start a configurable countdown rest timer (per-exercise `restSeconds` falling back to `defaultRestSeconds`). The timer MUST compute remaining time from a persisted **wall-clock target timestamp** (`targetEndAtMs`) rather than tick counters so backgrounding or locking the phone causes zero drift. The active rest timer (`-15s`, `+15s`, and `Skip` controls) MUST be **docked sticky at the bottom directly adjacent to the `Pause` / `Finish` action bar** (per `05-active-workout.png`), with optional local notification and haptic cue on completion.
- **Acceptance Criteria**:
  1. Backgrounding the app for 5 minutes (or advancing mocked system clock) and returning yields remaining time within `±1s` of true elapsed wall-clock time (`NFR-REL-003`).
  2. Notification permission denial gracefully degrades to in-app visual + haptic cue without blocking timer functionality.
  3. Scrolling through exercises keeps the `-15s` / `+15s` / `Skip` rest bar pinned sticky at the bottom alongside `Pause` / `Finish` without overlapping the final scrollable card or shrinking touch targets (`NFR-A11Y-001`).
- **Verification**: `Unit`, `Integration`, `Component`, `E2E`

#### `FR-LOG-004` — Crash-Safe Atomic Persistence
- **Priority**: `P0`
- **Description**: Every mutation during an active workout (set edit, check-off, added set/exercise, reorder, note edit, active rest timer target) MUST write atomically through `SessionRepository` immediately (SQLite transaction in MVP; local buffer with sync queue if/when backed by a remote server post-MVP). Reopening after an OS kill or crash MUST restore the exact in-progress session state including `startedAt`.
- **Acceptance Criteria**:
  1. Force-killing the app immediately after checking off set 3 of 4 and reopening restores the session with sets 1–3 checked, exact entered weights/reps, and accurate elapsed session duration.
- **Verification**: `Integration`, `E2E`

#### `FR-LOG-005` — Workout Completion Summary
- **Priority**: `P0`
- **Description**: Finishing a session MUST validate completion (prompting if unchecked sets remain—discard unchecked or mark complete), record `completedAt`, compute the session's **Dynamicism Score** (`FR-DYN-002`), and present a summary containing: **elapsed duration** (`completedAt - startedAt`), **total volume lifted**, **completed sets**, **prominently surfaced Personal Records** (weight, rep, or e1RM PR showcased in a highlighted PR spotlight card with celebratory animations — exact motion/haptic direction & `Reduce Motion` fallback tracked in **`DES-002`**, `OD-08`), **Session Dynamicism Score**, a shuffle badge (if shuffled), and an optional prompt to update the source routine if the user modified exercises mid-session.
- **Acceptance Criteria**:
  1. Session summary totals match the sum of all completed sets in the session.
  2. Sessions with `>= 1` earned PRs display the prominent PR spotlight card above the primary `Done` CTA (never blocking `Done`) and celebrate via the approved `DES-002` option; sessions with `0` PRs omit the empty spotlight cleanly.
  3. Completed session immediately updates the **Dashboard** (`FR-DYN-001`) and **History** (`FR-DYN-005`) views without manual refresh.
- **Verification**: `Unit`, `Integration`, `Component`, `E2E`

#### `FR-LOG-006` — Mid-Session `+ Add Exercise` & `+ Add Set`
- **Priority**: `P0` *(added per review)*
- **Description**: During any active `WorkoutSession`, users MUST be able to:
  1. Tap a **`+ Add Set`** button beneath any exercise to immediately append another set row (allowing as many sets as desired).
  2. Tap a **`+ Add Exercise`** button at the bottom of the active session to browse/search the catalog, select any exercise, and log arbitrary sets and reps directly into the current session.
- **Acceptance Criteria**:
  1. Tapping `+ Add Set` appends a new blank (or last-set-prefilled) set row persisted via `SessionRepository` and included in volume/Dynamicism totals once completed.
  2. Tapping `+ Add Exercise`, choosing an exercise from the catalog, and logging 3 sets records that exercise and its 3 sets strictly on the active `WorkoutSession` (without altering the saved `Routine`).
- **Verification**: `Integration`, `Component`, `E2E`

---

### 6.6 Dashboard, History & Dynamicism

#### `FR-DYN-001` — Rudimentary Dashboard View
- **Priority**: `P0` *(added per review; layout refined via `DES-001`)*
- **Description**: The app MUST provide a clean, expandable **Dashboard** landing/tab view summarizing the user's lifting at a glance. For `P0`, the Dashboard MUST render in top-to-bottom order:
  1. **Weekly Streak Card** (topmost): Labelled days of the week (`M–S`) indicating completed workout days in the current week using `progressFill` (`accent.primary`) plus weekly workout count.
  2. **Compact 3-Column Stats Tray**: Rolling in **Total Volume Lifted** (all completed sets, converted to active `unitSystem`), **Total Completed Sessions**, and **numeric-only Average Workout Dynamicism** (mean of completed sessions' Dynamicism scores, `FR-DYN-002`; NO full-width Dynamicism status-bar card). The Dynamicism numeral/icon renders in Surgical Emerald (`accent.primary`) when `>= 50` and shifts to Caution Orange (`status.caution`) when `< 50`.
  3. **`Routines` Section** (replacing "Up Next"): Lists **all** user routines, each card offering an emerald-bordered dark/surface `Shuffle` pill (`shuffleButtonBorder` — never solid green fill) and a stark primary `Start` pill (`cta.primaryBg` / `cta.primaryText`).
- **Acceptance Criteria**:
  1. Completing a new workout or editing/deleting a historical session updates the Weekly Streak card and all three stats-tray metrics synchronously on next render.
  2. Average Workout Dynamicism renders in `accent.primary` when `>= 50` and `status.caution` when `< 50`, with zero full-width status-bar hero card.
  3. Cold-start state with `0` completed sessions displays empty `M–S` streak circles, `0` volume, `0` sessions, and a clean `"—"` / empty prompt for Average Dynamicism, while the `Routines` section lists any created routines (or a CTA to add one).
- **Verification**: `Unit`, `Integration`, `Component`, `E2E`

#### `FR-DYN-002` — Cross-Shuffle Dynamicism Score Calculation
- **Priority**: `P0` *(core differentiator — exact formula finalized via `RES-003`)*
- **Description**: The pure domain engine MUST compute a **Dynamicism Score** for every completed workout session that normalizes effort and progress **across shuffled exercises** (for example, comparing `500 lb` total volume on Landmine Press against `1,000 lb` total volume on Incline Bench Press across biomechanical/leverage/stabilization/recruitment dimensions defined in **`RES-003`**). This metric enables honest apples-to-apples progress tracking even when exercises change frequently.
- **Acceptance Criteria**:
  1. Computation is deterministic, pure TypeScript (`NFR-PLAT-002`), and executes in `<= 25ms` per session.
  2. Golden test cases derived from `RES-003` (including cross-exercise pairs such as Incline Bench Press vs. Landmine Press) produce scores within approved calibration tolerances (`EVAL-DYN-001`).
- **Verification**: `Unit`, `Property`, `Eval`

#### `FR-DYN-003` — History-Aware Dynamicism Freshness & Stagnation Tracking
- **Priority**: `P1` *(replaces standalone plateau detector per review)*
- **Description**: Building on `FR-DYN-002`, the domain engine (deployable on-device or in a future backend service) SHOULD factor **progression trend AND time/sessions since last shuffle** into Dynamicism, assigning a freshness band (`high`, `normal`, `low`):
  - **Stalling on an unshuffled workout/exercise** (e.g., flat e1RM/volume for ~3 months with zero shuffle variation) drives Dynamicism **low**, signaling stagnation.
  - **Stalling shortly after shuffling** (e.g., 1 week after swapping Incline Bench → Landmine Press) keeps Dynamicism **high**, reflecting a healthy neuromuscular/accessory adaptation window.
  Exact decay curves, grace-window duration, and band thresholds are defined in **`RES-003`**.
- **Acceptance Criteria**:
  1. Golden fixture testing proves an exercise flat for 12 weeks unshuffled scores strictly **lower** (`low` band) than the same flat performance recorded 1 week after shuffling into a new variation (`high` band).
  2. Editing or deleting a historical session recomputes affected `DynamicismRecord` values deterministically.
- **Verification**: `Unit`, `Property`, `Eval`

#### `FR-DYN-004` — Actionable Low-Dynamicism Badges
- **Priority**: `P1`
- **Description**: Routines and post-workout summaries exhibiting a `low` Dynamicism band (`FR-DYN-003`) SHOULD display a subtle **Low Dynamicism** badge with a 1-tap CTA launching **Shuffle** (`FR-SHF-001`). Badge copy MUST use an **approved understated, low-effort neutral tone** (e.g., `"Lighter than usual"`, `"Steady for a while · Try a shuffle"`, or `"Slightly off recent pace"` per `RES-003`) and render as a **neutral monochrome pill** per `DES-001` — **NEVER destructive red** (`status.destructive` is reserved strictly for delete confirmations and struck-off replaced Shuffle Diff names; numeric Dynamicism `< 50` uses `status.caution` orange).
- **Acceptance Criteria**:
  1. Tapping a Low Dynamicism badge opens Shuffle Diff Preview (`FR-SHF-006`) for that routine immediately.
  2. Badge uses neutral monochrome pill styling (zero destructive red) and understated non-judgmental copy aligned with `RES-003`.
  3. After completing a shuffled workout for that routine, the badge clears / updates to `high` immediately upon recomputation.
- **Verification**: `Component`, `E2E`

#### `FR-DYN-005` — Workout History Browser & Editor
- **Priority**: `P0`
- **Description**: Users MUST be able to browse completed `WorkoutSession` logs chronologically, filter by routine or exercise, inspect set-by-set details (including elapsed duration, total volume, Session Dynamicism Score, and whether the session was shuffled), edit historical logged values, or delete erroneous sessions. Editing or deleting recalculates Dashboard aggregates (`FR-DYN-001`) and Dynamicism scores (`FR-DYN-002`; plus `FR-DYN-003` in `P1`).
- **Acceptance Criteria**:
  1. Editing a weight typo or deleting an erroneous session immediately updates Dashboard metrics, PRs, and Dynamicism scores.
  2. Chronological list uses virtualized rendering for smooth scrolling across `1,000+` sessions.
- **Verification**: `Integration`, `Component`, `E2E`

#### `FR-DYN-006` — Exercise Progress Trends
- **Priority**: `P1`
- **Description**: For any exercise or routine with `>= 2` completed sessions, the app SHOULD display a progress trend chart of Dynamicism score, best e1RM, and total volume over time, visually marking shuffle transition points.
- **Acceptance Criteria**:
  1. Chart renders cleanly with sparse (`2` sessions) and dense (`100+` sessions) data in Dark and Light themes without clipping axis labels.
- **Verification**: `Component`

---

### 6.7 Local Data Portability, Privacy & Storage

#### `FR-DAT-001` — Versioned JSON Export & Validated Atomic Import
- **Priority**: `P0`
- **Description**: Because MVP (`v1.0`) uses local storage without mandatory accounts, users MUST be able to export all user data (preferences, routines, workout sessions, logged sets, Dynamicism records, and `P1` retained routine metrics when present) to a versioned JSON file (`schemaVersion`) via the OS share/save sheet, and import a previously exported JSON file with dry-run preview, schema validation, and choice of `Merge` or `Replace All`. (Also serves as a clean bridge for future `v2.0` backend account import.)
- **Acceptance Criteria**:
  1. Round-trip test (`Export → Reset DB → Import`) yields bit-equivalent logical records with zero dropped fields or unit drift.
  2. Importing a corrupted, truncated, or incompatible-schema JSON file fails gracefully before mutating the database, preserving 100% of existing records atomically via transaction rollback.
- **Verification**: `Unit`, `Integration`, `Component`, `E2E`

#### `FR-DAT-002` — Lossless Unit System Switching
- **Priority**: `P0`
- **Description**: Users MUST be able to switch display units between kilograms (`kg`) and pounds (`lb`) at any time. All weights MUST be stored internally in a single canonical unit (kilograms as exact decimal or integer grams) and converted solely at the presentation/input boundary with consistent rounding so repeated toggling never introduces cumulative rounding drift.
- **Acceptance Criteria**:
  1. Toggling `kg → lb → kg → lb → kg` 10 times produces zero change to stored `weightKg` values and restores the exact original displayed weight.
  2. Dashboard volume, PRs, e1RM, and Dynamicism scores remain consistent across unit switches.
- **Verification**: `Unit`, `Property`, `Integration`

#### `FR-DAT-003` — System Model Privacy Disclosure & Secret Hygiene
- **Priority**: `P1`
- **Description**: When `P1` deploys a cloud-hosted model advisor (e.g., **Jev** API or LLM behind a backend proxy selected via `RES-002`), Settings SHOULD disclose what structured workout context leaves the device (routine exercise IDs, candidate allowlist, summary Dynamicism/history stats — zero personal identifiers). No API keys or end-user BYOK fields are exposed to users; service credentials live strictly server-side (`NFR-SEC-002`).
- **Acceptance Criteria**:
  1. Settings contains zero raw API-key input fields.
  2. Static/integration tests assert zero secret tokens are embedded in the client bundle, SQLite, logs, or JSON exports.
- **Verification**: `Integration`, `Component`, `Static/CI`

#### `FR-DAT-004` — Compact Metric Retention & Session Pruning on Routine Deletion
- **Priority**: `P1` *(added per review)*
- **Description**: When a user deletes a routine that has completed historical sessions, `P1` SHOULD avoid unbounded device storage growth by extracting and storing a compact **`RetainedRoutineMetrics`** rollup (total sessions, total volume lifted, Dynamicism score sum/count, and exercise PRs) so **Dashboard** totals and lifetime stats stay accurate while optionally pruning raw per-session/per-set rows belonging to that deleted routine.
- **Acceptance Criteria**:
  1. Given a routine with 50 completed sessions, deleting it with pruning enabled preserves exact Dashboard Total Volume, Total Sessions, and Average Dynamicism while removing the 50 raw session/set rows inside a single atomic transaction.
  2. Export/import (`FR-DAT-001`) includes `RetainedRoutineMetrics` so Dashboard totals remain lossless across backup/restore.
- **Verification**: `Unit`, `Integration`, `Component`

---

## 7. Non-Functional Requirements (`NFR-*`)

| ID | Category | Priority | Requirement & Quantified Target | Verification Gate |
| --- | --- | --- | --- | --- |
| `NFR-PERF-001` | Performance | `P0` | Cold app start to interactive Dashboard / Routine list MUST complete in `<= 2.0s` (median on mid-tier Android & iOS reference devices, release build). | Profiling / `E2E` smoke timing |
| `NFR-PERF-002` | Performance | `P0` | Deterministic shuffle generation MUST complete in `<= 150ms` p95 for a 15-exercise routine, 1,000 historical sessions, and 500-exercise catalog without dropping UI frames or blocking gestures. | Benchmark / `Eval` (`EVAL-LAT-001`) |
| `NFR-PERF-003` | Performance | `P1` | System-configured `P1` model-assisted advisor calls (whether on-device SLM/classifier or remote Jev/LLM/backend endpoint) MUST enforce a hard latency budget/timeout (target `<= 1.0s` for decision classifiers like Jev, `<= 6.0s` for generative SLMs/LLMs) with silent deterministic fallback on timeout/failure. Final SLA numbers are locked in `ADR-004` after `RES-002`. | `Integration` / `Eval` |
| `NFR-PERF-004` | Performance | `P0` | Active workout set check-off, `+ Add Set`, numeric input feedback, and filter search MUST respond in `<= 50ms`, and scrollable lists (`>= 120` exercises, `>= 1,000` sessions) MUST maintain `>= 60fps` using virtualized rendering. | Profiling / `Component` |
| `NFR-PERF-005` | Performance & Size | `P0` | Total `P0` app install size MUST remain **`<= 150 MB`** on iOS and Android (comparable to Strong ~156 MB, well below JEFIT ~319 MB and Hevy ~337 MB, and safely under Google Play's 200 MB base-app cap). Bundled exercise frames MUST use SVG or compressed WebP rather than raw JPEGs; `P1` full-catalog media uses bounded LRU caching (`<= 100 MB`). | Build-size CI check |
| `NFR-REL-001` | Connectivity & Reliability | `P0` | MVP `P0` workflows (onboarding, local catalog, routine CRUD, manual deterministic shuffle, workout logging, timer, Dashboard, history, JSON export/import) MUST execute reliably with zero required network calls or login walls. When `P1+` online catalogs, remote models, or a future `v2.0` backend are active, poor gym reception MUST degrade gracefully via local session buffering, cached media, and silent deterministic fallback. | `E2E` / `Integration` |
| `NFR-REL-002` | Connectivity & Reliability | `P0` | All multi-record local writes (session completion, metric rollup + session pruning, import) MUST use atomic SQLite transactions. Database schema migrations MUST be strictly versioned, forward-tested from every prior schema version, and capture a rollback-safe pre-migration snapshot. | `Integration` (migration tests) |
| `NFR-REL-003` | Connectivity & Reliability | `P0` | Rest timer accuracy MUST drift by `<= ±1s` across 5 minutes of OS backgrounding or device lock by deriving remaining duration from a persisted wall-clock timestamp. | `Unit` / `E2E` |
| `NFR-SAFE-001` | Safety & Determinism | `P0` | Core invariants (catalog validity, zero duplicates, locked slot integrity) MUST achieve `100%` compliance across deterministic and `P1` model-assisted proposals by routing all outputs through a single shared `ConstraintValidator`. | `Property` / `Eval` (`EVAL-SAFE-001`) |
| `NFR-SAFE-002` | Safety & Determinism | `P0` | Deterministic shuffle and Dynamicism calculation engines MUST be byte-identical / deeply equal reproducible for identical input snapshots across Node CI, iOS Hermes, Android Hermes, and a future TypeScript/Node backend. | `Unit` / `Property` |
| `NFR-SAFE-003` | Safety & Determinism | `P0` | App settings and first-time Shuffle Preview MUST include a concise non-medical disclaimer stating that exercise recommendations are informational and users should consult a qualified professional for pain or medical conditions. | `Component` |
| `NFR-SEC-001` | Security & Privacy | `P0` | In MVP (`v1.0`), user data resides locally by default. MVP MUST bundle zero third-party advertising, analytics, or tracking SDKs and send zero unrequested telemetry. | Static audit / dependency review |
| `NFR-SEC-002` | Security & Privacy | `P1` | API keys or credentials for any cloud-hosted `P1` model advisor MUST reside strictly on backend infrastructure (never hardcoded in the mobile client bundle, SQLite, logs, or JSON exports). | `Integration` / static audit |
| `NFR-SEC-003` | Security & Privacy | `P1` | Any `P1` model-assisted advisor MUST sanitize/delimit user-authored strings (routine names, notes) to resist prompt injection, and outputs MUST be rejected unless they match a strict runtime schema/type contract and pre-filtered candidate ID allowlist. | `Integration` / `Eval` |
| `NFR-A11Y-001` | Usability & Accessibility | `P0` | Primary interactive controls during active workout logging and shuffle preview (set checkboxes, `+ Add Set`, `+ Add Exercise`, `+15s/-15s/Skip`, Lock, `Shuffle`, `Accept`, `Shuffle Again`, `Cancel`) MUST provide touch targets of `>= 44×44 pt` (iOS) / `>= 48×48 dp` (Android). | `Component` / Maestro visual check |
| `NFR-A11Y-002` | Usability & Accessibility | `P0` | UI MUST support both Dark and Light themes (Dark mode default for gym lighting), maintaining WCAG 2.1 AA contrast (`>= 4.5:1` body text, `>= 3:1` large text and essential UI controls). | Static token check / `Component` |
| `NFR-A11Y-003` | Usability & Accessibility | `P0` | Every interactive control MUST declare meaningful `accessibilityLabel`, `accessibilityRole`, and stable `testID` attributes for VoiceOver/TalkBack and deterministic Maestro E2E automation. | `Component` / ESLint rule |
| `NFR-A11Y-004` | Usability & Accessibility | `P1` | Screens MUST adapt cleanly to OS Dynamic Type / font scaling up to `150%` without clipping primary values (weights, reps, timer, Dynamicism score, shuffle diffs) or hiding action buttons. | `Component` / visual check |
| `NFR-PLAT-001` | Cross-Platform & Maintainability | `P0` | Single codebase built with **React Native (Expo) + TypeScript (`strict: true`)** achieving feature parity across iOS `>= 15.0` and Android `>= API 26`. No platform-exclusive `P0` features without a defined cross-platform fallback. | `Static/CI` / `E2E` |
| `NFR-PLAT-002` | Cross-Platform & Maintainability | `P0` | The core `domain` package (catalog validation, e1RM/volume math, Dynamicism engine, deterministic shuffle engine, `ConstraintValidator`, JSON backup validator, unit conversion) MUST be pure TypeScript with **zero** React Native, Expo, or native module dependencies so all unit tests, `fast-check` fuzzers, and evals execute headlessly in Node.js CI **and** the same package can be imported directly by a future TypeScript/Node backend (`v2.0`). | `Static/CI` (import boundary lint rule) |
| `NFR-PLAT-003` | Cross-Platform & Maintainability | `P0` | Every pull request MUST pass automated CI gates: `tsc --noEmit`, ESLint (including domain & repository boundary rules), Prettier check, unit + property tests with coverage threshold, integration tests, asset-size check, and active-phase eval gates. | `Static/CI` |
| `NFR-PLAT-004` | Backend Portability | `P0` | UI screens and state stores MUST NOT import `expo-sqlite` or embed domain/shuffle/Dynamicism logic directly. All persistence (`RoutineRepository`, `SessionRepository`, `ExerciseRepository`, `PreferencesRepository`) and core intelligence (`ShuffleService`, `DynamicismService`) MUST sit behind **async, transport-agnostic TypeScript interfaces** using JSON-serializable DTOs, client-generated UUIDs, and ISO-8601 UTC timestamps so swapping local adapters for REST/RPC backend adapters in `v2.0` requires zero UI rewrites. | `Static/CI` (import boundary lint rule) / `Integration` (contract tests) |

---

## 8. Spec-Driven Development, Pre-Decision Research, UI Design, Automated Testing & Eval Architecture

### 8.1 Pre-Decision Research & UI Design Deliverables (`RES-*`, `DES-*`)

Three dedicated research documents in `docs/research/` and four pre-implementation UI design & asset deliverables in `docs/design/` gate major product, design, asset, and architectural decisions:

| ID | Deliverable Path | Timing Gate | Scope & Required Outputs |
| --- | --- | --- | --- |
| `RES-001` | `docs/research/starter-routines-catalog.md` | Before `FR-RTN-001` (`03-routine-management`) & `FR-LIB-001` | Survey **10–20 of the most popular workout routines** mapped across read-only template labels: **(1) Experience** (`Beginner`, `Intermediate`, `Advanced`) and **(2) Specialization** (`Strength`, `Hypertrophy`, `Endurance`, `Sport-Specific` — e.g., Wrestling/Grappling, Field/Court Athletics). Document days/week, exercises, set/rep structure, compatibility with the lifting logger, and resulting local `P0` exercise count & SVG/WebP asset footprint estimate. |
| `RES-002` | `docs/research/model-architecture-eval.md` | Before finalizing `ADR-004` & `FR-SHF-009` (`07-model-intelligence-layer`) | Empirical + architectural evaluation comparing candidate approaches for `P1+` intelligent shuffling and variation selection: **(a)** Deterministic rules & weighted graph (`P0` baseline), **(b)** Calibrated zero-shot decision/classification **"System One" models** — specifically **Jev** (TypeSafe AI; typed `Choice`/`Score`/`Noul` probabilities, no text generation) and open equivalents (e.g., `JevForDecision` / NLI decision heads), **(c)** Lightweight embedding / ML classifiers & rerankers (e.g., `JevEmbed`, ONNX/CoreML embedding similarity or trained rankers), **(d)** On-device Small Language Models (1B–4B quantized SLMs via ExecuTorch/llama.cpp/MediaPipe, or OS-native Apple Foundation Models / Gemini Nano), **(e)** Cloud LLMs (mini & frontier via backend), and **(f)** Hybrid stacks. Compare decision quality, calibration, latency, offline vs. backend hosting, cost per 1,000 shuffles, mobile RAM/binary footprint, privacy, and maintenance complexity. |
| `RES-003` | `docs/research/dynamicism-metric-design.md` | Before finalizing `FR-DYN-002` (`P0`) & `FR-DYN-003` (`P1`) | Deep sports-science & mathematical design of the **Dynamicism** metric: **(1) Cross-Shuffle Effort Equivalence (`P0`)** — how to normalize raw volume across biomechanically different lifts (e.g., `1,000 lb` Incline Bench Press vs. `500 lb` Landmine Press) across leverage, stabilization, muscle recruitment, laterality, bodyweight vs. external load, and relative intensity/reps; **(2) Adaptation-Window Freshness & Stagnation Curve (`P1`)** — exact decay function separating a 3-month unshuffled stall (`low` Dynamicism) from a 1-week post-shuffle adaptation dip (`high` Dynamicism); **(3) Validation Scenarios** — concrete synthetic lifter trajectories, sensitivity analysis, scale/bounds (e.g., `0–100`), cold-start behavior, and dashboard aggregation rules (`Average Workout Dynamicism`). |
| `DES-001` | `docs/design/mocks/*.png`, `docs/design/tokens.json` & `docs/design/design-spec.md` | Approved baseline (`P0` frontend specs) | Theme Kit `v1.1.0` (`B1 — Stealth + Surgical Emerald`, Dark default + Light AA pair) and **7 approved v2 static PNG screen mocks** covering core `P0` screens — with **real vendored `assets/exercises/*.svg` artwork embedded** in `03`, `04`, `05`, and `06`: (1) `01-dashboard.png` (**Dashboard**: Weekly Streak card, compact 3-col tray w/ Avg Dynamicism, full Routines list), (2) `02-routines.png` (**Routines**: existing user routines only, recency + Dynamicism score, `+ New` pill), (3) `02b-starter-templates.png` (**Starter Templates**: dedicated `+ New` screen w/ blank routine + read-only filtered templates), (4) `03-routine-editor.png` (**Routine Editor**: real SVG thumbnails, consecutive unshuffled counts, emerald/monochrome lock icons), (5) `04-shuffle-diff.png` (**Shuffle Diff Preview**: real SVG thumbnails, red strikethrough replaced names, emerald/monochrome locks, emerald-bordered `Shuffle Again`, muscle-volume delta, `Accept` / `Cancel`), (6) `05-active-workout.png` (**Active Workout Logger**: real SVG thumbnail, `SET \| BEST \| LB \| REPS \| ✓`, PR cue, `+ Add Set` / `+ Add Exercise`, unified sticky bottom `REST` + `PAUSE`/`FINISH` dock), and (7) `06-summary-history.png` (**Workout Completion Summary & History**: prominent PR spotlight card w/ real SVG thumbnails, `Done`, recent history). |
| `DES-002` | `docs/design/pr-animations-task.md` | Approved (`2027-01-01`) — pending implementation in `04-workout-logging` (`OD-08`) | **Approved — Option B / Sub-variant B2 (Trophy Stamp + Particle/Confetti Micro-Burst, `@shopify/react-native-skia`)** across Track A (`FR-LOG-002` in-session PR hit) and Track B (`FR-LOG-005` completion summary PR spotlight): strict B1 palette (Surgical Emerald `#22C55E`/`#147538` + monochrome silver/white particles only — zero neon/rainbow/gold confetti; `<= 10%` accent screen coverage), hardware-accelerated `@shopify/react-native-skia` GPU particles (`0 KB` JSON assets, `~3–6 MB` native runtime delta within `NFR-PERF-005 <= 150 MB`; particle caps `<= 24` Track A, `<= 60` Track B), `>= 60fps` budget (`NFR-PERF-004`), graceful Expo Web (`.web.tsx` Reanimated/SVG) and Expo Go (absent native Skia) fallbacks, `expo-haptics` progressive crescendo (`<= 3` pulses), and OS `Reduce Motion` static fallback (`accessibilityLiveRegion`). |
| `DES-003` | `docs/design/svg-missing-exercises-task.md` | **COMPLETE (`2027-01-01`)** — `P0` launch gate satisfied | Completed `P0` asset task: authored `3`-frame `512×512` transparent clean-room SVGs (`source: "original_clean"`, `30` files, `228,117 B`) matching `bryllim/workout-guide` silhouette clarity for all `10` exercises missing from `WG ∪ EK` (`cable_chest_press`, `hang_power_clean`, `kb_rack_carry`, `med_ball_rotational_slam`, `med_ball_slam`, `safety_bar_squat`, `stiff_leg_deadlift`, `suitcase_carry`, `trap_bar_carry`, `zercher_carry`). **Option 1A / Term 5 compliance**: authored strictly from written biomechanical cues with **zero `RepDB` image access, reference, tracing, or AI conditioning**. Deleted all `8` temporary `RepDB` WebPs (`13` files; `0` `RepDB` assets remain) → `97/97` uniform transparent SVGs (`287` files, `7,189,390 B` / `7.189 MB <= 10 MB`). |
| `DES-004` | `docs/design/svg-muscle-highlights-task.md` | **COMPLETE (`2027-01-01`)** — `P0` launch gate satisfied | Completed `P0` asset task: added a dedicated theme-bound **Surgical Emerald primary-muscle highlight layer** (`<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight" fill="var(--exercise-muscle-accent, currentColor)">`, strictly `Exercise.primaryMuscles[]`, `accent.primary`: `#22C55E` Dark / `#147538` Light) across all **`97` `P0` exercises (`287` SVGs)**: `83` `workout-guide` (`249` files, `modified: true`) + `4` `everkinetic` (`8` files, `modified: true`) + `10` `original_clean` (`30` files, `modified: false`). `CC BY-SA 4.0` modifications documented in `ATTRIBUTION.md` & `LICENSE-ASSETS.md`, `DES-001` `tokens.json` (`v1.2.0`) / `design-spec.md` / `GEMINI.md` synced with `exerciseMuscleHighlight`, `<= 10%` screen coverage verified (`0.276%`/`0.274%` Routine Editor, `0.091%`/`0.091%` Exercise Library), `7.189 MB <= 10 MB` (`NFR-PERF-005`), and `check-assets.mjs --strict-svg-only --require-muscle-layer` PASS. |

### 8.2 SDD Artifact Lifecycle & Autonomous Agent Definition of Done (DoD)

Autonomous coding agents MUST follow this strict document-to-code chain:

```text
docs/BRD.md (What & Why — source of truth for FR/NFR/EVAL/RES/DES IDs)
  ├── docs/research/RES-*.md (Empirical evidence: starter routines, models, Dynamicism math)
  ├── docs/design/ (DES-001..004: Theme Kit tokens, 7 static PNG mocks & open P0 design/asset trackers)
  └── docs/architecture/ADR-*.md (How — stack, asset pipeline, repository seam, shuffle, advisor)
        └── specs/<NN>-<slug>/
              ├── spec.md       (Contracts, state machines, edge cases, exact FR/NFR IDs)
              └── test-plan.md  (Unit, property, integration, component, E2E & eval mapping)
                    └── Implementation (src/domain, src/data [local + future remote], src/features)
                          └── CI Gates (typecheck + lint/boundaries + asset size + tests + evals)
```

**Traceability Convention**: Every feature spec header, test suite description, and eval dataset case MUST reference covered `FR-*`, `NFR-*`, `EVAL-*`, `RES-*`, or `DES-*` IDs (e.g., `// Implements: FR-SHF-004, NFR-SAFE-001`).

**6-Point Autonomous Agent Definition of Done (DoD)**:
1. Relevant `RES-*` decisions (if gated), approved `DES-001` v2 static PNG mocks (`DES-002` Option B approved for `04-workout-logging`; `DES-003` & `DES-004` completed `2027-01-01`), and `specs/<NN>-<slug>/spec.md` + `test-plan.md` exist and cite every targeted `FR-*`/`NFR-*` ID before implementation begins.
2. Pure domain logic lives exclusively inside the React Native-free `domain` layer (`NFR-PLAT-002`), and all persistence/intelligence calls go through async transport-agnostic interfaces (`NFR-PLAT-004`).
3. Required unit, property, integration, component, and (where applicable) Maestro E2E tests are written alongside the implementation and pass cleanly.
4. No regressions in existing CI checks (`tsc --noEmit`, ESLint incl. boundary rules, Prettier, coverage threshold, asset-size budget).
5. Any change touching exercise catalog, Dynamicism math, shuffle logic, or model advisors passes the active-phase Eval Harness (`EVAL-*`) with zero hard-gate regressions.
6. Code diff stays scoped to the spec; no new `TODO`s, skipped tests, or disabled lint rules introduced without documented approval.

### 8.3 Five-Layer Automated Test Pyramid

| Layer | Scope & Purpose | Tooling (Recommended) | Target & CI Trigger |
| --- | --- | --- | --- |
| **1. Unit Tests** | Pure domain math (Epley e1RM, volume, unit conversion, Dynamicism formula), catalog & asset-size integrity, search scoring, rest timer target calculation, JSON schema validation. | Vitest (or Jest in Node) | `>= 90%` branch coverage on `domain` package; every PR |
| **2. Property-Based & Invariant Tests** | Fuzzed routine shapes, locked slots, duplicate avoidance, determinism, unit round-trip idempotency, Dynamicism monotonicity bounds, `P1` superset swap effort preservation. | `fast-check` | `>= 1,000` generated runs per invariant property; every PR |
| **3. Persistence & Adapter Integration Tests** | SQLite schema migrations, async repository contract tests (reusable later against HTTP backend adapters), atomic transaction rollback, crash-recovery hydration, JSON export/import round-trip, `P1` routine-deletion rollup + pruning (`FR-DAT-004`), and `P1` mocked advisor fault injection. | Node SQLite driver / mock HTTP server | 100% migration paths & fault scenarios; every PR |
| **4. Component & Navigation Tests** | Dashboard rendering, starter template filtering, whole-workout Shuffle Diff (`Accept` / in-preview Lock + `Shuffle Again` / `Cancel`), `+ Add Exercise` / `+ Add Set`, muscle-volume live updates, accessibility labels/roles/touch targets. | React Native Testing Library | All `P0` interactive flows; every PR |
| **5. End-to-End (E2E) Flows** | Core `P0` journeys targeting stable `testID`s: fresh launch → pick starter template → log workout + `+ Add Set` + `+ Add Exercise` + timer → view Dashboard Dynamicism → lock lift in Shuffle Preview → `Shuffle Again` → one-time `Accept` → JSON export/import. Expanded in `P1` for Low-Dynamicism badges & online catalog. | Maestro YAML flows on iOS/Android simulator | Core smoke pack on main/release; full pack nightly |

### 8.4 Shuffle & Dynamicism Eval Harness (`EVAL-*`)

The evaluation suite lives under `evals/` and runs deterministically in Node CI against the real `domain` engine (plus optional recorded/live advisor replay suites once `RES-002` selects a `P1` model class).

**Golden Benchmark Dataset (`evals/datasets/`, `>= 45` curated scenarios tagged by phase)**:
- `12` Anti-boredom / manual Shuffle scenarios (`P0`) across `Conservative`, `Balanced`, `Adventurous`, in-preview locking, and consecutive *Shuffle Again* sequences.
- `12` Dynamicism calibration scenarios (`P0` cross-shuffle equivalence pairs like Incline Bench `1,000 lb` vs. Landmine Press `500 lb` + `P1` 3-month unshuffled stall vs. 1-week post-shuffle adaptation dip).
- `10` Adversarial / edge-case scenarios (`P0` deterministic: 1-exercise routine, 15-exercise routine, empty history cold start, all-slots-locked, tiny catalog silent retention + `P1` malformed/unsafe/prompt-injected advisor mocks).
- `11` `P1` Superset-swap & Low-Dynamicism intervention scenarios (replacing single lift with superset at comparable effort, Low-Dynamicism prioritization under the hood).

**Evaluation Metrics & CI Gate Thresholds**:

| Eval ID | Phase | Metric | Formula / Method | Gate Threshold | Enforcement |
| --- | --- | --- | --- | --- | --- |
| `EVAL-SAFE-001` | `P0` | **Hard Invariant Compliance** | `%` of proposals satisfying catalog validity, zero duplicates, and locked slot integrity (including in-preview locks). | **`100%`** (zero tolerance) | Hard CI Blocker |
| `EVAL-BAL-001` | `P0` | **Muscle-Group Volume Preservation** | `%` of feasible scenarios where every original primary muscle group stays within `±20%` or `±1` working set after shuffle. | **`>= 95%`** | Hard CI Blocker |
| `EVAL-NOV-001` | `P0` | **Anti-Boredom / Novelty Score** | At `Balanced`/`Adventurous`, `%` of unlocked feasible slots swapped to exercises absent from the previous 2 sessions; plus pairwise Jaccard distance across 3 consecutive *Shuffle Again* calls. | **`>= 90%`** novel slots; mean Jaccard distance `>= 0.50` across consecutive shuffles | Hard CI Blocker |
| `EVAL-ORD-001` | `P0` | **Ordering & Biomechanical Coherence** | `%` of shuffled routines placing compound movements before isolation movements (excluding locked order overrides). | **`>= 95%`** | Hard CI Blocker |
| `EVAL-DYN-001` | `P0` *(+`P1` freshness)* | **Dynamicism Equivalence & Freshness Accuracy** | `P0`: `%` of curated cross-shuffle effort-equivalence pairs scoring within the calibrated tolerance band finalized in `RES-003`. `P1`: `%` of unshuffled-stall vs. post-shuffle-dip golden trajectories correctly classified into `low` vs. `high` freshness bands. | `P0` calibration: **`>= 95%`**; `P1` freshness Precision/Recall: **`>= 95%` / `>= 95%`** | Hard CI Blocker |
| `EVAL-LAT-001` | `P0` *(+`P1` fallback)* | **Performance & Fault-Fallback Reliability** | Benchmark p95 runtime on 15-exercise / 1,000-session / 500-exercise synthetic fixture (`P0`) + fault-injection silent fallback rate across timeout, HTTP error, malformed output, and unsafe-ID advisor mocks (`P1`). | Deterministic p95 **`<= 150ms`**; Fault Fallback **`100%`** | Hard CI Blocker |

---

## 9. Requirement Traceability Matrix

Every `FR-*` and `NFR-*` requirement defined in Sections 6 and 7 maps to a target specification module and automated verification layers:

| Req ID | Priority | Target Spec Module | Verification Layers |
| --- | --- | --- | --- |
| `FR-PRF-001` | `P0` | `02-onboarding-preferences` | Component, E2E |
| `FR-LIB-001` | `P0` | `01-exercise-library` | Unit, Integration |
| `FR-LIB-002` | `P0` | `01-exercise-library` | Unit, Component |
| `FR-LIB-003` | `P2` | `01b-custom-exercises` | Unit, Integration, Component |
| `FR-LIB-004` | `P1` | `01a-exercise-detail` | Component, Integration |
| `FR-LIB-005` | `P1` | `01c-online-catalog-media` | Integration, Component |
| `FR-RTN-001` | `P0` | `03-routine-management` | Unit, Integration, Component, E2E |
| `FR-RTN-002` | `P0` | `03-routine-management` | Unit, Integration, Component, E2E |
| `FR-RTN-003` | `P1` | `03b-supersets` | Unit, Property, Component |
| `FR-RTN-004` | `P0` | `03-routine-management` | Integration, Component, E2E |
| `FR-RTN-005` | `P0` | `03-routine-management` | Unit, Component |
| `FR-SHF-001` | `P0` | `06a-manual-shuffle` | Unit, Property, Eval, E2E |
| `FR-SHF-002` | `P0` | `06a-manual-shuffle` | Unit, Property, Eval |
| `FR-SHF-003` | `P0` | `06a-manual-shuffle` | Unit, Property, Component, E2E, Eval |
| `FR-SHF-004` | `P0` | `06a-manual-shuffle` | Unit, Property, Integration, Eval |
| `FR-SHF-005` | `P0` | `06a-manual-shuffle` | Unit, Property, Eval |
| `FR-SHF-006` | `P0` | `06a-manual-shuffle` | Unit, Component, E2E, Eval |
| `FR-SHF-007` | `P2` | `09-post-mvp-shuffle-scopes` | Integration, Component, E2E |
| `FR-SHF-008` | `P2` | `09-post-mvp-quick-swap` | Unit, Integration, Component, E2E |
| `FR-SHF-009` | `P1` | `07-model-intelligence-layer` | Integration, Eval |
| `FR-SHF-010` | `P0` | `06a-manual-shuffle` | Unit, Property, Component, Eval |
| `FR-SHF-011` | `P2` | `09-post-mvp-per-slot-controls` | Unit, Component, E2E |
| `FR-LOG-001` | `P0` | `04-workout-logging` | Integration, Component, E2E |
| `FR-LOG-002` | `P0` | `04-workout-logging` | Unit, Integration, Component, E2E |
| `FR-LOG-003` | `P0` | `04-workout-logging` | Unit, Integration, Component, E2E |
| `FR-LOG-004` | `P0` | `04-workout-logging` | Integration, E2E |
| `FR-LOG-005` | `P0` | `04-workout-logging` | Unit, Integration, Component, E2E |
| `FR-LOG-006` | `P0` | `04-workout-logging` | Integration, Component, E2E |
| `FR-DYN-001` | `P0` | `05-dashboard-dynamicism` | Unit, Integration, Component, E2E |
| `FR-DYN-002` | `P0` | `05-dashboard-dynamicism` | Unit, Property, Eval |
| `FR-DYN-003` | `P1` | `05b-dynamicism-freshness-trends` | Unit, Property, Eval |
| `FR-DYN-004` | `P1` | `05b-dynamicism-freshness-trends` | Component, E2E |
| `FR-DYN-005` | `P0` | `05-dashboard-dynamicism` | Integration, Component, E2E |
| `FR-DYN-006` | `P1` | `05b-dynamicism-freshness-trends` | Component |
| `FR-DAT-001` | `P0` | `08-data-portability` | Unit, Integration, Component, E2E |
| `FR-DAT-002` | `P0` | `08-data-portability` | Unit, Property, Integration |
| `FR-DAT-003` | `P1` | `07-model-intelligence-layer` | Integration, Component, Static/CI |
| `FR-DAT-004` | `P1` | `08-data-portability` | Unit, Integration, Component |
| `NFR-PERF-001` | `P0` | `00-foundation-platform` | E2E |
| `NFR-PERF-002` | `P0` | `06a-manual-shuffle` | Eval |
| `NFR-PERF-003` | `P1` | `07-model-intelligence-layer` | Integration, Eval |
| `NFR-PERF-004` | `P0` | `04-workout-logging` | Component |
| `NFR-PERF-005` | `P0` | `01-exercise-library` | Static/CI (build size check) |
| `NFR-REL-001` | `P0` | `00-foundation-platform` | Integration, E2E |
| `NFR-REL-002` | `P0` | `00-foundation-platform` | Integration |
| `NFR-REL-003` | `P0` | `04-workout-logging` | Unit, E2E |
| `NFR-SAFE-001` | `P0` | `06a-manual-shuffle` | Property, Eval |
| `NFR-SAFE-002` | `P0` | `06a-manual-shuffle` | Unit, Property |
| `NFR-SAFE-003` | `P0` | `02-onboarding-preferences` | Component |
| `NFR-SEC-001` | `P0` | `00-foundation-platform` | Static/CI |
| `NFR-SEC-002` | `P1` | `07-model-intelligence-layer` | Integration, Static/CI |
| `NFR-SEC-003` | `P1` | `07-model-intelligence-layer` | Integration, Eval |
| `NFR-A11Y-001` | `P0` | `00-foundation-platform` | Component, E2E |
| `NFR-A11Y-002` | `P0` | `00-foundation-platform` | Static/CI, Component |
| `NFR-A11Y-003` | `P0` | `00-foundation-platform` | Static/CI, Component |
| `NFR-A11Y-004` | `P1` | `00-foundation-platform` | Component |
| `NFR-PLAT-001` | `P0` | `00-foundation-platform` | Static/CI, E2E |
| `NFR-PLAT-002` | `P0` | `00-foundation-platform` | Static/CI |
| `NFR-PLAT-003` | `P0` | `00-foundation-platform` | Static/CI |
| `NFR-PLAT-004` | `P0` | `00-foundation-platform` | Static/CI, Integration |

*Summary counts: 38 Functional Requirements (`25` P0, `9` P1, `4` P2), 22 Non-Functional Requirements (`18` P0, `4` P1, `0` P2), 6 Evaluation Gates (`EVAL-*`), 3 Pre-Decision Research Deliverables (`RES-*`), 4 Pre-Implementation Design Deliverables (`DES-*`).*

---

## 10. Risks, Mitigations, Open Decisions & Next Steps

### 10.1 Key Risks & Mitigations

| Risk | Severity | Impact | Mitigation |
| --- | --- | --- | --- |
| **Dynamicism formula feels arbitrary or gameable** | High | Users lose trust if shuffling to a lighter/easier lift spikes or crashes their score unfairly. | Deliver **`RES-003`** first with rigorous biomechanical normalization and synthetic lifter trajectories; validate via **`EVAL-DYN-001`** before shipping. |
| **Exercise image/media bundle bloat** | High | Naive multi-frame JPEGs (`120 × 4` ≈ `360–480 MB`) blow past store limits and hurt install conversion. | Enforce **`NFR-PERF-005`** (`<= 150 MB` install size), use SVG/compressed WebP for the lean `P0` local catalog (`~20` starter routines + swaps), and fetch the expanded `120+` catalog over CDN with LRU caching in `P1` (`FR-LIB-005`). |
| **Exercise catalog & substitution graph quality** | High | Poor or biomechanically odd swaps undermine trust in Shuffle immediately. | Require schema review of catalog equivalence factors and similarity tiers (`variation` vs. `equivalent`), graph-integrity tests, and golden eval fixtures. |
| **Premature model lock-in (LLM vs. Jev/classifiers vs. on-device SLM)** | High | Choosing a slow/expensive cloud LLM—or a heavy on-device SLM with poor mobile RAM fit—wastes effort and degrades gym UX. | Keep deterministic rules as `P0`; isolate `P1` behind system-configured `ShuffleAdvisor`; run **`RES-002`** before deciding in `ADR-004`. |
| **Client-to-backend pivot friction (`v2.0`)** | Medium | Tight coupling between React Native UI and `expo-sqlite` would force a rewrite when moving logic to a backend. | Enforce `NFR-PLAT-002` (pure TS `domain` reusable on Node backend) and `NFR-PLAT-004` (async JSON-serializable repository/service interfaces, UUIDs, ISO-8601 UTC timestamps). |
| **Storage growth from deleted routines' history** | Low–Medium | Retaining raw logs forever for deleted routines gradually bloats on-device SQLite. | Implement **`FR-DAT-004`** (`P1`) extracting compact `RetainedRoutineMetrics` rollups while pruning raw deleted-routine session rows. |
| **OS background killing of rest timer notifications** | Medium | Users miss rest intervals when phone locks or app switches. | Persist `targetEndAtMs` wall-clock timestamps (`FR-LOG-003`, `NFR-REL-003`) and schedule OS-level local notifications with visual/haptic fallback. |
| **Headless CI testability of native SQLite / Expo APIs** | Medium | Autonomous agents in Linux CI cannot run Xcode/Android emulators on every edit. | Zero RN/Expo imports in `domain`, Node SQLite driver sharing migration SQL for repository contract tests, and Maestro for smoke/nightly E2E. |

### 10.2 Open Decisions (To Resolve via Research & ADRs)

| ID | Decision Topic | Options / Inputs | Gate / Target ADR |
| --- | --- | --- | --- |
| `OD-01` | Exercise catalog & media asset pipeline | **COMPLETE (`2027-01-01` — `DES-003` & `DES-004` satisfied)**: Finalized **`97/97` pure-SVG catalog (`287` `.svg` files, `0` `.webp`, `7,189,390 B` / `7.189 MB` decimal / `6.856 MiB`, `2.811 MB` margin under `<= 10 MB` cap)** indexed in `assets/exercises/manifest.json` (`schemaVersion: "1.1.0"`) with `ATTRIBUTION.md` and `LICENSE-ASSETS.md`: **`83` `workout_guide`** (`249` SVGs, `6.879 MB`, `modified: true`) + **`4` `everkinetic`** (`8` SVGs, `0.082 MB`, `modified: true`) under **CC BY-SA 4.0**, plus **`10` `original_clean`** (`30` SVGs, `0.228 MB`, `modified: false`, authored strictly from written biomechanical cues with zero `RepDB` reference). All `8` temporary `RepDB` WebP fills (`13` `.webp` files) from the initial Hybrid `95/97` scaffolding baseline were deleted (`0` `RepDB` assets remain; no active `RepDB` credit obligation applies). All `287` SVGs carry `<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight">` and pass `check-assets.mjs --strict-svg-only --require-muscle-layer`; optional SVGO pass tracked in `ADR-002`. | `ADR-002`, `DES-003`, `DES-004` *(complete)* |
| `OD-02` | Starter template selection | **Approved (`RES-001` `OC-01`–`OC-06` locked, `2027-01-01`)**: `8` MVP programs = `20` offline days (`R01`, `R03`, `R05`, `R06`, `R08`, `R11`, `R16`, `R17`; `R17` Field & Court Power in `P0`, `R18` in `P1`), `2–3` frames/exercise, `sec/m-as-reps` excluded from Epley e1RM, and all starter template slots unlocked by default | **`RES-001`** → `ADR-002` / `03-routine-management` *(locked)* |
| `OD-03` | **Dynamicism** mathematical model & bands | Cross-exercise equivalence dimensions, scale (`0–100` vs. normalized load index), and `P1` adaptation-window decay curve (1-week post-shuffle vs. 3-month unshuffled stall) | **`RES-003`** → `ADR-003` |
| `OD-04` | `P1` system-configured model architecture | **PO Sign-Off (`RES-002`)**: On-device SLMs and generative cloud LLMs **rejected** to keep app lean and prioritize deterministic substitutions first (`P0` Paradigm 1). Any `P1` upgrade is **`TBD` pending post-`P0` substitution-quality evaluation**, with **Paradigm 6 (Hybrid + TypeSafe `jev-1.16.0` LTSafe)** shortlisted if needed | **`RES-002`** → `ADR-004` |
| `OD-05` | Bodyweight & unilateral volume/e1RM convention | **PO Decision (`RES-003`)**: `P0` uses silent `75.0 kg` default bodyweight (`REF_BODYWEIGHT_KG`, plus optional Settings field) for zero onboarding friction; **`P1`** adds a lightweight, skippable **Bodyweight onboarding screen**. Unilateral/per-hand DB convention finalized in `RES-003` | `ADR-003` (informed by `RES-003`) |
| `OD-06` | App navigation, local DB & backend-pivot transport stack | Expo Router + `expo-sqlite` (Drizzle vs. typed SQL) + state store; REST vs. tRPC/gRPC contract shape for `v2.0` backend | `ADR-001` |
| `OD-07` | Seeded PRNG implementation | `mulberry32` / `sfc32` over FNV-1a hashed string seed for 100% cross-engine determinism (Node V8 vs. iOS/Android Hermes) | `ADR-003` |
| `OD-08` | PR hit & completion celebration animation | **Approved — Option B / Sub-variant B2 (`@shopify/react-native-skia`, `2027-01-01`)** *(Trophy Stamp + Particle/Confetti Micro-Burst; PO: `"Prefer skia. Lets use hardware acceleration where possible."` — pending implementation in `04-workout-logging`)*: strict B1 palette (Surgical Emerald `#22C55E`/`#147538` + monochrome silver/white particles only — zero neon/rainbow/gold confetti; `<= 10%` accent screen coverage), hardware-accelerated `@shopify/react-native-skia` GPU particles (`0 KB` JSON assets, `~3–6 MB` native runtime delta within `<= 150 MB` `NFR-PERF-005`; particle caps `<= 24` Track A, `<= 60` Track B), `>= 60fps` budget (`NFR-PERF-004`), graceful Expo Web (`.web.tsx` Reanimated/SVG) and Expo Go (absent native Skia) fallbacks, `expo-haptics` progressive crescendo (`<= 3` pulses), and OS `Reduce Motion` static fallback (`accessibilityLiveRegion`) | **`DES-002`** → `04-workout-logging` *(locked)* |

### 10.3 Next-Phase Roadmap

1. **BRD Baseline Committed (`v1.4.0`)**: Requirements, `P0` / `P1` / `P2` scope split, `<= 150 MB` install-size budget, and `DES-001` mock review refinements locked as baseline in `docs/BRD.md`.
2. **Execute Pre-Decision Research Deliverables**:
   - **`RES-001`** (`docs/research/starter-routines-catalog.md`): 10–20 popular routines across Experience × Specialization + local asset count estimate.
   - **`RES-002`** (`docs/research/model-architecture-eval.md`): Deterministic rules vs. **Jev** / calibrated classifiers vs. embeddings/ML rankers vs. on-device SLMs vs. cloud LLMs vs. hybrids.
   - **`RES-003`** (`docs/research/dynamicism-metric-design.md`): Deep mathematical & sports-science specification for the **Dynamicism** metric (cross-shuffle equivalence + adaptation-window decay).
3. **Pre-Implementation Visual Design & `P0` Asset Tasks (`DES-001`–`004`)**: **`DES-001`** v2 baseline approved (Theme Kit `v1.1.0` + **7** static PNG mocks with real vendored `assets/exercises/*.svg` artwork embedded in `03`/`04`/`05`/`06`) and **`DES-002`** locked to **Option B** (`docs/design/pr-animations-task.md`, `OD-08`); **`DES-003`** (`docs/design/svg-missing-exercises-task.md` — `10` clean-room `original_clean` SVGs, `13` temporary `RepDB` WebPs retired) and **`DES-004`** (`docs/design/svg-muscle-highlights-task.md` — Surgical Emerald primary-muscle layers on all `97` exercises / `287` SVGs) **COMPLETE (`2027-01-01`)**.
4. **Write Architecture Decision Records (`ADR-001`–`004`)**: Lock down Expo structure, async repository/backend seam (`NFR-PLAT-004`), SVG/WebP + CDN asset strategy (`OD-01`), Dynamicism & shuffle math (`OD-03`, `OD-05`, `OD-07`), and `P1` advisor decision (`OD-04`).
5. **Scaffold & Phased Autonomous Spec-Driven Build**:
   - **Foundation (`00`)**: Repo scaffold, pure TS `domain`, ESLint boundary rules, Vitest + `fast-check`, asset-size CI check, `evals/` harness, GitHub Actions CI.
   - **Phase `P0` (Launch MVP)**: `01-exercise-library` → `02-onboarding-preferences` → `03-routine-management` → `04-workout-logging` → `05-dashboard-dynamicism` (`FR-DYN-001`, `002`, `005`) → `06a-manual-shuffle` → `08-data-portability` (`FR-DAT-001`, `002`).
   - **Phase `P1` (Fast-Follow)**: `01a-exercise-detail` (`FR-LIB-004`), `01c-online-catalog-media` (`FR-LIB-005`), `03-routine-management` (`FR-RTN-003`), `05-dashboard-dynamicism` (`FR-DYN-003`, `004`, `006`), `07-model-intelligence-layer` (`FR-SHF-009`, `FR-DAT-003`), `08-data-portability` (`FR-DAT-004`).
   - **Phase `P2` / `v2.0`**: Custom exercises (`01b`), Quick Swap (`09`), Per-Slot Re-roll/Revert (`09`), Additional Shuffle Apply Scopes (`09`, `FR-SHF-007`), Circuit Training (boxing/kettlebell), and dedicated backend migration / accounts / sync.
