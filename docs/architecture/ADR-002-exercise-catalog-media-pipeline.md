# ADR-002: Exercise Catalog, Starter Templates & Vendored Media Pipeline

| Field | Value |
| --- | --- |
| **ADR ID** | `ADR-002` |
| **Status** | **Accepted** |
| **Date** | `2027-01-01` |
| **Resolves** | `OD-01` (Exercise catalog & media asset pipeline), `OD-02` (Starter template selection — `RES-001` `OC-01`–`OC-06` locked) |
| **Governs / Links** | `FR-LIB-001`, `FR-LIB-002`, `FR-LIB-005`, `FR-RTN-001`, `NFR-PERF-005` (`<= 150 MB`), `DES-001` (Theme Kit `v1.2.0`), `DES-003` (Complete `2027-01-01`), `DES-004` (Complete `2027-01-01`), `EVAL-NOV-001` |
| **Upstream Evidence** | [`docs/research/starter-routines-catalog.md`](../research/starter-routines-catalog.md) (`RES-001`), [`assets/exercises/manifest.json`](../../assets/exercises/manifest.json), [`assets/exercises/ATTRIBUTION.md`](../../assets/exercises/ATTRIBUTION.md), [`assets/exercises/LICENSE-ASSETS.md`](../../assets/exercises/LICENSE-ASSETS.md) |
| **Related ADRs** | [`ADR-001`](./ADR-001-platform-navigation-storage-backend-seam.md) (`ExerciseRepository` seam, `src/theme/` lint rules), [`ADR-003`](./ADR-003-dynamicism-engine-and-prng.md) (`loggingUnit`, `OD-05` e1RM exclusions) |

---

## 1. Context & Drivers

1. **Install-Size Ceiling (`NFR-PERF-005`)**: Naive bundling of `120` exercises × `3–4` unoptimized `1,000 KB` JPEGs adds `360–480 MB` of media alone, failing the **`<= 150 MB`** total `P0` install-size cap (comparable to Strong `~156 MB`, well below JEFIT `~319 MB` and Hevy `~337 MB`, and safely inside Google Play's `200 MB` base-app limit).
2. **Offline-First `P0` MVP (`FR-RTN-001`, `FR-LIB-001`)**: `v1.0.0` MUST ship ready-to-run starter templates (`~20` offline days) and a balanced local exercise catalog with `>= 2` instructional frames per exercise (`svg`/`webp`), clean substitution graph coverage across all movement patterns, and zero mandatory network calls in gyms.
3. **Strict Legal & Commercial Provenance**: Many popular GitHub exercise image repos redistribute scraped commercial photos without copyright clearance or rely on copyleft application licenses. Every vendored asset MUST carry verifiable licensing, transparent attribution, and zero ambiguity for commercial distribution.
4. **Stealth Monochrome Aesthetics (`DES-001`)**: Under **B1 — Stealth + Surgical Emerald**, exercise artwork MUST adapt cleanly to both **Dark Mode** (AMOLED `#000000` canvas / `#111317` card / `#181B21` elevated surface) and **Light Mode** (`#FFFFFF` / `#F5F7FA` / `#ECEFF4`) without glaring rectangular white or saturated backgrounds.
5. **Fast Unblocking vs. Launch Polish**: Waiting for bespoke illustration of all `97` exercises would stall `00-foundation-platform` scaffolding and `ADR-001`–`004` implementation. A clean vendored working baseline unblocked engineering immediately while isolating remaining media polish behind explicit `P0` launch gates (`DES-003`, `DES-004` — both **completed `2027-01-01`**).

**Decimal Size Convention**: Throughout this ADR and CI gates, `1 KB = 1,000 B` and `1 MB = 1,000,000 B` (decimal store reporting), with binary `MiB` noted explicitly where helpful.

---

## 2. Decision

### 2.1 Bundled Offline Starter Templates (`OD-02`, `FR-RTN-001`)

- **Approved MVP Bundle (`OC-01` Option A & `OC-02`)**: Ship **8 complete programs = `20` offline `Routine` template days** spanning all `3/3` Experience levels (`Beginner`: 6d, `Intermediate`: 11d, `Advanced`: 3d) and all `4/4` Specializations (`Strength`: 9d, `Hypertrophy`: 5d, `Endurance`: 2d, `Sport-Specific`: 4d):

| Program ID | Program Archetype | Read-Only Tags (`Experience × Specialization`) | Template Days |
| :---: | --- | --- | :---: |
| **`R01`** | Novice 5×5 Barbell Foundations | `Beginner × Strength` | `2` (A, B) |
| **`R03`** | Four-Lift Submaximal Wave | `Intermediate × Strength` | `4` (S / B / D / O) |
| **`R05`** | Powerlifting Block 3-Day | `Advanced × Strength` | `3` (D1–D3) |
| **`R06`** | Full-Body Hypertrophy Starter | `Beginner × Hypertrophy` | `2` (A, B) |
| **`R08`** | Push / Pull / Legs Hypertrophy | `Intermediate × Hypertrophy` | `3` (P / P / L) |
| **`R11`** | Full-Body Muscular Endurance | `Beginner × Endurance` | `2` (Endure A, B) |
| **`R16`** | Wrestling & Grappling Strength | `Intermediate × Sport-Specific` (`wrestling_grappling`) | `2` (A, B) |
| **`R17`** | Field & Court Explosive Power | `Intermediate × Sport-Specific` (`field_court_power`) | `2` (Lower, Upper) |
| **Total `P0`** | **8 Complete Programs** | **3/3 Exp · 4/4 Spec** | **`20` offline days** |

- **Deferred `P1` Online Programs**: The remaining **10 surveyed programs (`38` days)** — `R02`, `R04`, `R07`, `R09`, `R10`, `R12`, `R13`, `R14`, `R15`, and `R18` (Combat/Boxing rotational strength, bridging toward `P2` Circuit Training) — ship post-MVP via `FR-LIB-005`. Notably, **`R02`, `R04`, `R07`, and `R12` (`15` extra template days)** require **zero additional exercises** beyond `C_P0 = 97` (`~30 KB` template JSON).
- **Read-Only Taxonomy Guardrail (`FR-RTN-001`)**: `templateMetadata` (`experienceLevel`, `specialization`, optional `sportTag`, optional `programGroupId`) exists **strictly as read-only discovery metadata on bundled templates** (`02b-starter-templates.png`). User-created custom routines MUST NOT prompt for, require, or display Experience/Specialization inputs.

### 2.2 Canonical `P0` Exercise Catalog (`C_P0 = 97`) & Locked Content Rules

- **Exact Catalog Split**: **`C_P0 = 97` unique exercises** = **`U_MVP = 64`** (union across all `20` MVP template days) + **`S_swap = 33`** (bundled swap-only candidates ensuring `>= 5` exercises per movement pattern for `EVAL-NOV-001`).
- **Pattern Coverage (verified against `manifest.json`)**: `isolation` (`19`), `hinge` (`15`), `horizontal_push` (`12`), `horizontal_pull` (`10`), `core` (`9`), `squat` (`8`), `vertical_push` (`7`), `vertical_pull` (`7`), `lunge` (`5`), `carry` (`5`) — sum = **`97`**.
- **Locked `RES-001` Content Decisions**:
  - **`OC-04` (Frame Count)**: **`2–3` frames/exercise** (`WG`: `3f`, `EK`: `2f`, `original_clean`: `3f`; temporary `1–2f` `RepDB` WebP fills were retired `2027-01-01`).
  - **`OC-05` (Holds & Carries)**: Isometric holds (`sec-as-reps`) and loaded carries (`m-as-reps`) remain inside the uniform `LoggedSet.reps` schema with `unitHint` / `loggingUnit` (`'reps' | 'seconds' | 'meters'`), **strictly excluded from Epley e1RM and strength PRs** (see [`ADR-003`](./ADR-003-dynamicism-engine-and-prng.md) `OD-05`).
  - **`OC-06` (Default Lock State)**: **All slots unlocked by default** on starter templates (`isLockedByDefault = false`), so a user's first tap on **Shuffle** produces a visible whole-workout diff while preserving explicit per-slot locking inside Routine Editor and Shuffle Diff Preview (`FR-SHF-003`).
- **Scope Integrity (Zero Removed Concepts)**: `Exercise.equipment` serves solely as a search/filter tag (`FR-LIB-002`). The catalog schema contains **zero** equipment profiles, set-type selectors, tempo cues, injury/joint-stress exclusions, BYOK model flags, or cardio/GPS fields.

### 2.3 Finalized `97/97` Pure-SVG Catalog (`OD-01`, `DES-003`, `DES-004` — Complete `2027-01-01`)

All `97` `P0` exercises are now shipped as transparent, theme-bindable SVGs inside `assets/exercises/` (`schemaVersion: "1.1.0"`), indexed by [`manifest.json`](../../assets/exercises/manifest.json), with **`0` missing slugs**, **`0` `.webp` files**, and `node scripts/check-assets.mjs --strict-svg-only --require-muscle-layer` passing:

| Source (`manifest.json`) | License | Exercises (`U_MVP / S_swap`) | Media Files & Format | Exact Bytes (`MB` dec.) | Frame Stats (`min / med / mean / max`) | `modified` | Notes |
| --- | --- | :---: | :---: | ---: | :---: | :---: | --- |
| **`workout_guide`** (`bryllim/workout-guide`) | CC BY-SA 4.0 | **`83`** (`58 / 25`) | **`249`** `.svg` (`3f` each) | **`6,878,804 B`** (`6.879 MB`) | `8,455 / 18,191 / 27,626 / 118,664 B` | **`true`** | `fill="#fff"` stripped & wrapped in `<g id="silhouette" fill="currentColor">`; `<g id="primary-muscle-highlight">` added; max: `sumo_deadlift/frame-3.svg` (`118.66 KB` dec.) |
| **`everkinetic`** (`everkinetic/data`) | CC BY-SA 4.0 | **`4`** (`2 / 2`) | **`8`** `.svg` (`2f` each) | **`82,469 B`** (`0.082 MB`) | `8,222 / 10,167 / 10,309 / 13,019 B` | **`true`** | `barbell_curl`, `floor_press` (`close`), `neutral_grip_pulldown`, `zercher_squat` — `#FFF` backdrop removed, `#333 → currentColor` inside `<g id="silhouette">`, `<g id="primary-muscle-highlight">` added |
| **`original_clean`** (Workout Shuffler, `DES-003` Option 1A) | Original (Workout Shuffler) | **`10`** (`4 / 6`) | **`30`** `.svg` (`3f` each) | **`228,117 B`** (`0.228 MB`) | `4,071 / 7,691 / 7,604 / 10,621 B` | `false` | `cable_chest_press`, `hang_power_clean`, `kb_rack_carry`, `med_ball_rotational_slam`, `med_ball_slam`, `safety_bar_squat`, `stiff_leg_deadlift`, `suitcase_carry`, `trap_bar_carry`, `zercher_carry` — clean-room from written biomechanical cues (`0` `RepDB` reference); max: `hang_power_clean/frame-3.svg` |
| **Total Finalized** | **CC BY-SA 4.0 + Original** | **`97 / 97` covered** (`64/64` `U_MVP`, `33/33` `S_swap`) | **`287`** (`287` `.svg`, `0` `.webp`) | **`7,189,390 B`** (`7.189 MB` / `6.856 MiB`) | `matchQuality`: `91` `exact`, `6` `close`, `0` `missing` | `87` `true` | **`2.811 MB` margin** under `<= 10 MB` CI gate; **`45.19–70.19 MB`** est. total `P0` install (`79.81–104.81 MB` headroom vs `150 MB`) |

*Historical note: The initial Hybrid `95/97` working baseline (`257` `.svg` + `13` temporary `RepDB` flat `.webp` files, `7,035,388 B` / `7.035 MB`) unblocked scaffolding; all `8` temporary `RepDB` lifts (`13` `.webp` files) were deleted on `2027-01-01` upon `DES-003` completion, leaving `0` `RepDB` assets in the repository.*

**Projected `P0` App Install Footprint (`NFR-PERF-005 <= 150 MB`)**:
- `38–63 MB` Expo / React Native Hermes runtime + JS bytecode + fonts + catalog/template JSON seed (`~156 KB` JSON)
- `+ 7.189 MB` vendored `assets/exercises/`
- **`= 45.19–70.19 MB`** total projected install size (`~98.0%–98.5%` smaller media than naive `360–480 MB` JPEG bundles).

### 2.4 Licensing, Attribution & Legal Guardrails

Both [`assets/exercises/ATTRIBUTION.md`](../../assets/exercises/ATTRIBUTION.md) and [`assets/exercises/LICENSE-ASSETS.md`](../../assets/exercises/LICENSE-ASSETS.md) MUST stay bundled inside `assets/exercises/` and remain strictly synced with [`manifest.json`](../../assets/exercises/manifest.json).

1. **CC BY-SA 4.0 Adapted Vector Pack (`257` `.svg` files: `83` `workout_guide` + `4` `everkinetic`, all `modified: true`)**:
   - **Attribution**: Credit **Bryl Lim** (`bryllim.com` / `github.com/bryllim/workout-guide`) and **Everkinetic** (`github.com/everkinetic/data`), link to CC BY-SA 4.0, retain the upstream derivation notice covering the `76` first-pose `workout-guide` traces derived from Everkinetic, and document all modifications (`modified: true` on all `87` entries: `fill="#fff"` stripped / `#FFF` backdrop removed, `currentColor` `<g id="silhouette">` normalization, and `<g id="primary-muscle-highlight">` primary-muscle highlight layers).
   - **Share-Alike Scope**: Adapted SVG artwork remains under **CC BY-SA 4.0**. **Application source code remains independent** from the CC BY-SA 4.0 visual asset compilation and is NOT required to be licensed under CC BY-SA 4.0.
   - **No DRM / TPM**: Zero extraction locks or technological protection measures may block recipients from accessing or extracting adapted CC BY-SA 4.0 SVG files.
2. **Original Clean-Room Vector Pack (`30` `.svg` files: `10` `original_clean`, `modified: false`)**:
   - **Provenance (`DES-003` Option 1A)**: Licensed as **`Original (Workout Shuffler)`**; authored strictly from written biomechanical cues with **zero** `RepDB` image access, reference, tracing, or AI conditioning (`upstreamId: null`).
3. **Retired `RepDB` Assets (`0` files remaining)**:
   - All `8` temporary `RepDB` flat WebP fills (`13` `.webp` files) were deleted on `2027-01-01` upon `DES-003` completion; zero `RepDB` assets remain and no active `RepDB` attribution requirement applies in `ATTRIBUTION.md`, `LICENSE-ASSETS.md`, root `README.md`, or the app's About/Credits screen.

### 2.5 Runtime Rendering, Theme Tinting & Fallbacks (`DES-001`)

All exercise media rendering routes through a single reusable UI component (`ExerciseMediaFrame`) consuming typed theme tokens from `src/theme/` (zero raw hex literals inside UI components per `DES-001` & `ADR-001` ESLint enforcement):

- **SVG Dynamic Theme Tinting (`react-native-svg`)**:
  - Render all **`287` bundled SVGs (`97/97` exercises)** via **`react-native-svg`** so `currentColor` resolves dynamically from the active theme token (no duplicate Light/Dark asset files required):
    - **Dark Mode** (default): crisp off-white foreground **`#E5E7EB`** (`16.96:1` on AMOLED `#000000`, `15.02:1` on `bg.surface` `#111317`, `13.93:1` on `bg.surfaceElevated` `#181B21`).
    - **Light Mode**: obsidian foreground **`#0B0D11`** (`text.primary`: `19.45:1` on `#FFFFFF`, `18.12:1` on `#F5F7FA`, `16.87:1` on `#ECEFF4`).
  - Across all `287` SVGs (`DES-004` complete `2027-01-01`), `<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight" fill="var(--exercise-muscle-accent, currentColor)">` resolves to **`accent.primary`** (`#22C55E` Dark `7.57:1` on `#181B21` / `#147538` Light `5.02:1` on `#ECEFF4`), strictly for `Exercise.primaryMuscles[]`.
- **Retired WebP & Missing-Frame Fallbacks**: Temporary opaque-background `#D6F1FD` WebP framing and missing-`S_swap` placeholder paths are no longer exercised by the bundled `P0` catalog (`0` `.webp`, `0` missing after `DES-003` completion); `ExerciseMediaFrame` retains a monochrome fallback glyph defensively for unexpected/remote missing URIs.
- **Playback & Accessibility (`NFR-A11Y-001`, `NFR-A11Y-004`)**: Multi-frame cycling (`48×48 pt` Routine Editor thumbnail; large Exercise Detail view in `P1`) displays subtle frame-indicator dots and respects **OS `Reduce Motion`** by holding `frame-1` statically with optional tap-to-advance.

### 2.6 Automated CI Asset Gate (`scripts/check-assets.mjs`) & Optional SVGO Pass

Run inside `pnpm run ci` (`pnpm run check:assets`) on every PR (`NFR-PERF-005`, `NFR-PLAT-003`), supporting `--strict-svg-only --require-muscle-layer` (PASS as of `2027-01-01`). Fails non-zero on any violation:

1. **Directory Size Budget**: Total `assets/exercises/` media byte sum **`<= 10,000,000 B` (`10 MB` decimal)** (current: `7,189,390 B`, **`2.811 MB` margin**).
2. **100% 1:1 `manifest.json` ↔ Disk Bijection**: Every media file on disk exists in `manifest.json`, every `manifest.json` frame exists on disk, per-file byte counts match **exactly**, and top-level `totalMediaFiles`, `totalBytes`, `coveredCount`, `missingCount`, and `missingSlugs` sum consistently.
3. **SVG XML & Security Validation**: Every `.svg` parses as well-formed XML with **`0` `<script>`** tags, **`0` base64 `<image>`** / `data:` URIs, **`0` opaque white backdrop `<rect>` / `<g fill="#FFF">`** regressions, and (under `--require-muscle-layer`) **`<g id="primary-muscle-highlight">`** present on every frame.
4. **WebP Binary Header & Size Check**: If any `.webp` exists (currently **`0`**; disallowed under `--strict-svg-only`), validates **`RIFF....WEBP`** magic bytes and `<= 40,000 B`/frame.
5. **Banned Formats**: **`0` `.jpg`, `.jpeg`, `.gif`, or `.png`** files anywhere under `assets/exercises/`.
6. **Legal Metadata Presence**: `ATTRIBUTION.md` and `LICENSE-ASSETS.md` MUST exist, be non-empty, and contain `"CC BY-SA 4.0"` — the `RepDB` credit check applies only if any entry in `manifest.json` carries `"source": "repdb"` (currently **`0`**).
7. **Catalog Graph Integrity** (wired with `01-exercise-library` seed): Zero broken `substitutionEdges` and valid enum values across `src/data/catalog.p0.json`.

**Optional SVGO Optimization Pass**: Unminified `bryllim/workout-guide` Potrace SVGs (`249` files) range up to **`118,664 B` (`118.66 KB` decimal)** on `sumo_deadlift/frame-3.svg` (WG mean `27.63 KB`; overall mean `25.05 KB`; `100` files `> 20 KB`). Because total media is already `7.189 MB` (`< 10 MB`), SVGO remains **optional**. If a later pass targets `<= 20 KB/frame`, it MUST verify zero visual silhouette or highlight regression at `48×48` & `256×256` and document the optimization step in `ATTRIBUTION.md` (`modified: true` is already set on all `87` `WG ∪ EK` entries).

### 2.7 Completed `P0` Launch-Gate Media Tasks (`2027-01-01`)

Both sequential **`P0`** media launch-gate tasks are now **`COMPLETE (2027-01-01)`**:

```mermaid
flowchart LR
    B["Initial Baseline\nHybrid 95/97\n257 SVG + 13 RepDB WebP\n7.035 MB"] --> D3["DES-003 (COMPLETE 2027-01-01)\nOption 1A: 10 clean 3f SVGs\n13 RepDB WebPs deleted\n97/97 Uniform SVGs (287 files)"]
    D3 --> D4["DES-004 (COMPLETE 2027-01-01)\nSurgical Emerald primary-muscle\n<g id='primary-muscle-highlight'>\nAll 287 SVGs (7.189 MB)"]
    D4 --> L["v1.0.0 Media Gate\ncheck-assets.mjs --strict-svg-only\n--require-muscle-layer PASS"]
```

1. **[`DES-003`](../design/svg-missing-exercises-task.md) — Complete `97/97` Clean SVG Suite (`Option 1A`) — `COMPLETE (2027-01-01)`**:
   - Authored **`3`-frame `512×512` transparent SVGs (`30` new files, `228,117 B`, `source: "original_clean"`)** strictly from written biomechanical cues (zero `RepDB` image access, reference, tracing, or AI conditioning) for all **`10` `WG ∪ EK`-missing lifts**:
     - `u_mvp` (`4`): `cable_chest_press`, `hang_power_clean`, `med_ball_rotational_slam`, `suitcase_carry`.
     - `s_swap` (`6`): `kb_rack_carry`, `med_ball_slam`, `safety_bar_squat`, `stiff_leg_deadlift`, `trap_bar_carry`, `zercher_carry`.
   - **Retired**: Deleted all `8` temporary `RepDB` WebP lifts (`13` `.webp` files) → **`97/97` covered, `0` missing, `287` uniform transparent SVGs** (`249 WG + 8 EK + 30 original_clean`, `0` `.webp`). Removed the active `RepDB` credit requirement from `ATTRIBUTION.md`, `LICENSE-ASSETS.md`, and root `README.md`.
2. **[`DES-004`](../design/svg-muscle-highlights-task.md) — Surgical Emerald Primary-Muscle Highlights — `COMPLETE (2027-01-01)`**:
   - Applied `<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight" fill="var(--exercise-muscle-accent, currentColor)">` strictly for `Exercise.primaryMuscles[]` across all **`97` `P0` exercises (`287` SVGs)** with base paths wrapped in `<g id="silhouette" fill="currentColor">` (`0` raw hex colors across all `287` files).
   - Marked **`modified: true`** on all `87` adapted `WG ∪ EK` entries in `manifest.json` (`schemaVersion: "1.1.0"`), updated `ATTRIBUTION.md` and `LICENSE-ASSETS.md` for `CC BY-SA 4.0`, and synced **`"exerciseMuscleHighlight"`** in `DES-001` `tokens.json` (`v1.2.0`), `design-spec.md`, and `GEMINI.md`. Verified `<= 10.0%` emerald screen coverage (`03-routine-editor`: `0.276%` Dark / `0.274%` Light; `01-exercise-library`: `0.091%` Dark / `0.091%` Light).

### 2.8 `P1` Online Catalog Expansion & Bounded LRU Cache (`FR-LIB-005`)

- Beyond `P0`, `ExerciseRepository` (`ADR-001`, `NFR-PLAT-004`) fetches the expanded online catalog (**`120–150+` exercises** plus the `10` `P1` starter programs = `38` days) from a versioned API/CDN manifest.
- Viewed `svg`/`webp` `mediaFrames` are cached on disk under a **bounded LRU cache `<= 100 MB`**. Even caching all `150` exercises at `3f` takes only `2.25–5.40 MB` (minified SVG), `~12.1 MB` (unminified Potrace SVG), or `5.10–12.60 MB` (`512×512` WebP) — leaving **`> 83%` headroom** under the `100 MB` cap (and `> 58%` headroom even at `500+` exercises in `v2.0`).
- Offline behavior MUST degrade gracefully: local `C_P0` (`97` exercises) and any previously LRU-cached `P1` entries remain 100% browsable, loggable, and shuffle-eligible with zero network errors blocking workouts (`NFR-REL-001`).

---

## 3. Alternatives Considered & Trade-offs

| Alternative | Why Rejected (or Deferred) |
| --- | --- |
| **Naive bundled JPEG photos** (`120 × 3–4` @ `1,000 KB` = `360–480 MB`) | **Fails `NFR-PERF-005 <= 150 MB`** (`+179` to `+301 MB` over cap even at `97 × 3–4f`); opaque backgrounds clash with Dark AMOLED surfaces. |
| **`yuhonas/free-exercise-db` & `Cawlumm/open-exercise-db` JPGs** | **Legal rejection**: upstream `wrkout/exercises.json` photographs lack verified copyright clearance for commercial bundling (Issue `#13`). |
| **`wger-project/wger` media library** | **Coverage & license rejection**: `< 45%` coverage, inconsistent mixed PNG/JPG/GIF styles, and AGPL-3.0 code copyleft overhead across mixed per-asset CC licenses. |
| **`AlexMollard/Open-Exercise-Art` standalone** | **Multi-frame failure**: `562` live SVGs are **`1f` stills only** (violates `FR-LIB-001 >= 2f`), and still misses the same `10` `WG ∪ EK` gaps plus `farmers_carry`. |
| **Pure `WG ∪ EK` only (no temporary `RepDB`)** | Left **`10` gaps including `4` `U_MVP` template lifts** during initial scaffolding; resolved permanently on `2027-01-01` via `10` `original_clean` SVGs (`DES-003`). |
| **All-`RepDB` Free Tier WebPs (`94/97`)** | Smallest bundle (`3.25 MB` proj97) and `0` `U_MVP` gaps, **but** opaque `#D6F1FD` flat-color raster tiles conflict with `DES-001` B1 stealth monochrome aesthetics and permanently tie the core UI to third-party raster attribution / no-AI-derivation terms. |
| **Custom-generate all `97` SVGs from scratch initially** | Introduces substantial design latency, anatomical QA cost, and style drift when `87/97` clean CC BY-SA 4.0 SVGs already cover the core library; custom clean-room authoring was scoped to just **`10` lifts** in `DES-003` (complete `2027-01-01`). |

---

## 4. Consequences, Risks & Verification Gates

### Positive Consequences
- Full **`97/97` pure-SVG catalog (`287` `.svg` files, `0` `.webp`, `7.189 MB`, `79.81–104.81 MB` install headroom)** with zero third-party `RepDB` dependency or raster tile seams.
- Uniform `react-native-svg` theme tinting (`currentColor` + `var(--exercise-muscle-accent, currentColor)`) eliminates duplicate Dark/Light asset packs and keeps the monochrome `95/5` ratio intact.
- `scripts/check-assets.mjs --strict-svg-only --require-muscle-layer` enforces byte budgets, XML safety, primary-muscle layers, license files, and manifest bijection continuously on every PR.
- `P1` expansion (`R02`, `R04`, `R07`, `R12` with `0` new media; `120–150+` exercises via CDN + `<= 100 MB` LRU) scales with zero app-binary bloat.

### Risks & Mitigations
- **Historical `RepDB` Retirement**: Closed `2027-01-01` — all `13` `.webp` files deleted (`0` remain), all `10` `original_clean` SVGs authored from written biomechanical cues with zero `RepDB` image access/reference/tracing/conditioning, and active `RepDB` credit removed from `ATTRIBUTION.md`, `LICENSE-ASSETS.md`, and `README.md`.
- **CC BY-SA 4.0 Share-Alike Compliance (`DES-004` / future SVGO)**: Mitigated by `modified: true` on all `87` `WG ∪ EK` entries in `manifest.json`, explicit modification documentation in `ATTRIBUTION.md` and `LICENSE-ASSETS.md`, zero extraction DRM/TPM, and isolating app source code outside `assets/exercises/`.
- **Emerald Coverage Creep After `DES-004`**: Mitigated by `DES-001` `tokens.json` (`v1.2.0`) `exerciseMuscleHighlight` role governance and `<= 10%` screen coverage check across `03-routine-editor` and `01-exercise-library` (tracked in `DES-004`).
- **Unminified Potrace SVG Parse Overhead**: Overall mean `25.05 KB` (`WG` mean `27.63 KB`, `max 118.66 KB` on `sumo_deadlift/frame-3.svg`) parses comfortably for visible `48×48` cards; optional SVGO pass + `react-native-svg` memoization/recycling remain ready if profiling reveals jank on low-end Android devices (`NFR-PERF-004`).

### Verification Gates
- `node scripts/check-assets.mjs --strict-svg-only --require-muscle-layer` passes (`PASS: assets: covered=97/97 mediaFiles=287 (287 svg, 0 webp) totalBytes=7189390 (7.189 MB / 10.000 MB) maxSvg=118.66 KB (sumo_deadlift/frame-3.svg) maxWebp=0.00 KB (none)`).
- `00-foundation-platform` & `01-exercise-library`: root `README.md`, `ATTRIBUTION.md`, and `LICENSE-ASSETS.md` retain CC BY-SA 4.0 modified-artwork credits plus `original_clean` provenance (`0` active `RepDB` credit required).
- `DES-003` (`97/97` pure SVGs, `0` `.webp`, `RepDB` retired) and `DES-004` (Surgical Emerald primary-muscle layers on all `287` SVGs): **COMPLETE (`2027-01-01`)**.

---

## 5. References

- [`docs/BRD.md`](../BRD.md) (`v1.4.0` — `FR-LIB-001/002/005`, `FR-RTN-001`, `NFR-PERF-005`, `OD-01`, `OD-02`, `DES-001`–`004`)
- [`docs/research/starter-routines-catalog.md`](../research/starter-routines-catalog.md) (`RES-001` — `18` programs, `OC-01`–`OC-06`, §6.5 live library audit)
- [`assets/exercises/manifest.json`](../../assets/exercises/manifest.json) (`schemaVersion: "1.1.0"`), [`ATTRIBUTION.md`](../../assets/exercises/ATTRIBUTION.md), [`LICENSE-ASSETS.md`](../../assets/exercises/LICENSE-ASSETS.md)
- [`docs/design/design-spec.md`](../design/design-spec.md), [`docs/design/tokens.json`](../design/tokens.json) (`DES-001` Theme Kit `v1.2.0`)
- [`docs/design/svg-missing-exercises-task.md`](../design/svg-missing-exercises-task.md) (`DES-003`, **Complete `2027-01-01`**) & [`docs/design/svg-muscle-highlights-task.md`](../design/svg-muscle-highlights-task.md) (`DES-004`, **Complete `2027-01-01`**)
