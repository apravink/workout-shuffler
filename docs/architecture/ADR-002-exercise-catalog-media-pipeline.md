# ADR-002: Exercise Catalog, Starter Templates & Vendored Media Pipeline

| Field | Value |
| --- | --- |
| **ADR ID** | `ADR-002` |
| **Status** | **Accepted** |
| **Date** | `2027-01-01` |
| **Resolves** | `OD-01` (Exercise catalog & media asset pipeline), `OD-02` (Starter template selection — `RES-001` `OC-01`–`OC-06` locked) |
| **Governs / Links** | `FR-LIB-001`, `FR-LIB-002`, `FR-LIB-005`, `FR-RTN-001`, `NFR-PERF-005` (`<= 150 MB`), `DES-001` (Theme Kit `v1.1.0`), `DES-003` (Open `P0`), `DES-004` (Open `P0`), `EVAL-NOV-001` |
| **Upstream Evidence** | [`docs/research/starter-routines-catalog.md`](../research/starter-routines-catalog.md) (`RES-001`), [`assets/exercises/manifest.json`](../../assets/exercises/manifest.json), [`assets/exercises/ATTRIBUTION.md`](../../assets/exercises/ATTRIBUTION.md), [`assets/exercises/LICENSE-ASSETS.md`](../../assets/exercises/LICENSE-ASSETS.md) |
| **Related ADRs** | [`ADR-001`](./ADR-001-platform-navigation-storage-backend-seam.md) (`ExerciseRepository` seam, `src/theme/` lint rules), [`ADR-003`](./ADR-003-dynamicism-engine-and-prng.md) (`loggingUnit`, `OD-05` e1RM exclusions) |

---

## 1. Context & Drivers

1. **Install-Size Ceiling (`NFR-PERF-005`)**: Naive bundling of `120` exercises × `3–4` unoptimized `1,000 KB` JPEGs adds `360–480 MB` of media alone, failing the **`<= 150 MB`** total `P0` install-size cap (comparable to Strong `~156 MB`, well below JEFIT `~319 MB` and Hevy `~337 MB`, and safely inside Google Play's `200 MB` base-app limit).
2. **Offline-First `P0` MVP (`FR-RTN-001`, `FR-LIB-001`)**: `v1.0.0` MUST ship ready-to-run starter templates (`~20` offline days) and a balanced local exercise catalog with `>= 2` instructional frames per exercise (`svg`/`webp`), clean substitution graph coverage across all movement patterns, and zero mandatory network calls in gyms.
3. **Strict Legal & Commercial Provenance**: Many popular GitHub exercise image repos redistribute scraped commercial photos without copyright clearance or rely on copyleft application licenses. Every vendored asset MUST carry verifiable licensing, transparent attribution, and zero ambiguity for commercial distribution.
4. **Stealth Monochrome Aesthetics (`DES-001`)**: Under **B1 — Stealth + Surgical Emerald**, exercise artwork MUST adapt cleanly to both **Dark Mode** (AMOLED `#000000` canvas / `#111317` card / `#181B21` elevated surface) and **Light Mode** (`#FFFFFF` / `#F5F7FA` / `#ECEFF4`) without glaring rectangular white or saturated backgrounds.
5. **Fast Unblocking vs. Launch Polish**: Waiting for bespoke illustration of all `97` exercises would stall `00-foundation-platform` scaffolding and `ADR-001`–`004` implementation. A clean vendored working baseline unblocks engineering immediately while isolating remaining media polish behind explicit `P0` launch gates (`DES-003`, `DES-004`).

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
  - **`OC-04` (Frame Count)**: **`2–3` frames/exercise** (`WG`: `3f`, `EK`: `2f`, temporary `RepDB`: `1–2f`; `DES-003` authors `3f` for the `10` `WG ∪ EK`-missing lifts).
  - **`OC-05` (Holds & Carries)**: Isometric holds (`sec-as-reps`) and loaded carries (`m-as-reps`) remain inside the uniform `LoggedSet.reps` schema with `unitHint` / `loggingUnit` (`'reps' | 'seconds' | 'meters'`), **strictly excluded from Epley e1RM and strength PRs** (see [`ADR-003`](./ADR-003-dynamicism-engine-and-prng.md) `OD-05`).
  - **`OC-06` (Default Lock State)**: **All slots unlocked by default** on starter templates (`isLockedByDefault = false`), so a user's first tap on **Shuffle** produces a visible whole-workout diff while preserving explicit per-slot locking inside Routine Editor and Shuffle Diff Preview (`FR-SHF-003`).
- **Scope Integrity (Zero Removed Concepts)**: `Exercise.equipment` serves solely as a search/filter tag (`FR-LIB-002`). The catalog schema contains **zero** equipment profiles, set-type selectors, tempo cues, injury/joint-stress exclusions, BYOK model flags, or cardio/GPS fields.

### 2.3 Vendored Hybrid `95/97` Working Baseline (`OD-01`, `OC-03`)

The approved **Hybrid Option C** media pack is vendored directly inside `assets/exercises/` (`schemaVersion: "1.0.0"`), indexed by [`manifest.json`](../../assets/exercises/manifest.json), with **zero `U_MVP` gaps**:

| Source (`manifest.json`) | License | Exercises (`U_MVP / S_swap`) | Media Files & Format | Exact Bytes (`MB` dec.) | Frame Stats (`min / med / mean / max`) | `modified` | Notes |
| --- | --- | :---: | :---: | ---: | :---: | :---: | --- |
| **`workout_guide`** (`bryllim/workout-guide`) | CC BY-SA 4.0 | **`83`** (`58 / 25`) | **`249`** `.svg` (`3f` each) | **`6,773,144 B`** (`6.773 MB`) | `8,159 / 17,842 / 27,201 / 117,877 B` | `false` | Unmodified upstream `512×512` transparent single-`<path>` SVGs; max file: `sumo_deadlift/frame-3.svg` (`117.88 KB` dec.) |
| **`everkinetic`** (`everkinetic/data`) | CC BY-SA 4.0 | **`4`** (`2 / 2`) | **`8`** `.svg` (`2f` each) | **`79,438 B`** (`0.079 MB`) | `7,939 / 9,715 / 9,930 / 12,719 B` | **`true`** | `barbell_curl`, `floor_press` (`close`), `neutral_grip_pulldown`, `zercher_squat` — opaque `#FFF` Potrace rect stripped & `#333 → currentColor` |
| **`repdb`** (`RepDB/exercise-dataset` `images/flat/` ONLY) | RepDB Free Tier v1.0 | **`8`** (`4 / 4`) | **`13`** `512×512` `.webp` (`1–2f`) | **`182,806 B`** (`0.183 MB`) | `9,902 / 14,190 / 14,062 / 19,914 B` | `false` | **Temporary** fills: `cable_chest_press` (2f), `hang_power_clean` (2f), `kb_rack_carry` (1f, `close`), `med_ball_rotational_slam` (2f, `close`), `med_ball_slam` (2f), `stiff_leg_deadlift` (2f), `suitcase_carry` (1f), `zercher_carry` (1f, `close`); max: `cable_chest_press/frame-2.webp` |
| **Missing (`source: null`)** | — | **`2`** (`0 / 2`) | `0` | `0 B` | — | — | `safety_bar_squat` (`s_swap`, `squat`), `trap_bar_carry` (`s_swap`, `carry`) — queued in `DES-003` |
| **Total Vendored** | **Dual (CC BY-SA 4.0 + RepDB v1.0)** | **`95 / 97` covered** (`64/64` `U_MVP`, `31/33` `S_swap`) | **`270`** (`257` `.svg` + `13` `.webp`) | **`7,035,388 B`** (`7.035 MB` / `6.709 MiB`) | `matchQuality`: `86` `exact`, `9` `close`, `2` `missing` | `4` `true` | **`2.965 MB` margin** under `<= 10 MB` CI gate; **`45.04–70.04 MB`** est. total `P0` install (`80–105 MB` headroom vs `150 MB`) |

*Combined `WG ∪ EK` baseline: `87` exercises (`60` `U_MVP` / `27` `S_swap`), `257` SVGs, `6,852,582 B` (`6.853 MB` decimal). Note on shared temporary `RepDB` asset: `med_ball_rotational_slam` and `med_ball_slam` temporarily share upstream ID `medicine-ball-slam`; `DES-003` replaces both with distinct `3f` biomechanically accurate SVGs.*

**Projected `P0` App Install Footprint (`NFR-PERF-005 <= 150 MB`)**:
- `38–63 MB` Expo / React Native Hermes runtime + JS bytecode + fonts + catalog/template JSON seed (`~156 KB` JSON)
- `+ 7.035 MB` vendored `assets/exercises/`
- **`= 45.04–70.04 MB`** total projected install size (`~98.0%–98.5%` smaller media than naive `360–480 MB` JPEG bundles).

### 2.4 Licensing, Attribution & Legal Guardrails

Both [`assets/exercises/ATTRIBUTION.md`](../../assets/exercises/ATTRIBUTION.md) and [`assets/exercises/LICENSE-ASSETS.md`](../../assets/exercises/LICENSE-ASSETS.md) MUST stay bundled inside `assets/exercises/` and remain strictly synced with [`manifest.json`](../../assets/exercises/manifest.json).

1. **CC BY-SA 4.0 Vector Pack (`257` `.svg` files: `83` `workout_guide` + `4` `everkinetic`)**:
   - **Attribution**: Credit **Bryl Lim** (`bryllim.com` / `github.com/bryllim/workout-guide`) and **Everkinetic** (`github.com/everkinetic/data`), link to CC BY-SA 4.0, retain the upstream derivation notice covering the `76` first-pose `workout-guide` traces derived from Everkinetic, and document all modifications (`modified: true` on the `4` normalized Everkinetic entries).
   - **Share-Alike Scope**: Adapted SVG artwork remains under **CC BY-SA 4.0**. **Application source code remains independent** from the CC BY-SA 4.0 visual asset compilation and is NOT required to be licensed under CC BY-SA 4.0.
   - **No DRM / TPM**: Zero extraction locks or technological protection measures may block recipients from accessing or extracting adapted CC BY-SA 4.0 SVG files.
2. **RepDB Free Tier License v1.0 (`13` `.webp` files, temporary until `DES-003` completes)**:
   - **Mandatory Visible Attribution (Term 2)**: Display **`"Exercise data by RepDB (repdb.co)"`** visibly in **(a) the app's About / Credits screen** AND **(b) the repository root `README.md`** (`rel="nofollow"` permitted).
   - **Strict Inclusions / Exclusions**: Strictly the `13` flat `images/flat/` `.webp` files are vendored. **Zero RepDB dataset JSON**, **zero `premium-samples/`** preview animations (evaluation-only per Term 6), and **zero dataset redistribution / API repackaging** (Term 3).
   - **Zero Generative-AI Derivation (Term 5)**: RepDB images MUST **NEVER** be used as input, reference, style conditioning, image-to-image restyling, tracing source, or training material for any generative model or artist derivative.

### 2.5 Runtime Rendering, Theme Tinting & Fallbacks (`DES-001`)

All exercise media rendering routes through a single reusable UI component (`ExerciseMediaFrame`) consuming typed theme tokens from `src/theme/` (zero raw hex literals inside UI components per `DES-001` & `ADR-001` ESLint enforcement):

- **SVG Dynamic Theme Tinting (`react-native-svg`)**:
  - Render `257` vendored SVGs (`97/97` after `DES-003`) via **`react-native-svg`** so `currentColor` resolves dynamically from the active theme token (no duplicate Light/Dark asset files required):
    - **Dark Mode** (default): crisp off-white foreground **`#E5E7EB`** (`16.96:1` on AMOLED `#000000`, `15.02:1` on `bg.surface` `#111317`, `13.93:1` on `bg.surfaceElevated` `#181B21`).
    - **Light Mode**: obsidian foreground **`#0B0D11`** (`text.primary`: `19.45:1` on `#FFFFFF`, `18.12:1` on `#F5F7FA`, `16.87:1` on `#ECEFF4`).
  - Once `DES-004` lands, the semantic `<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight">` layer injects **`accent.primary`** (`#22C55E` Dark `7.57:1` on `#181B21` / `#147538` Light `5.02:1` on `#ECEFF4`).
- **Temporary WebP Fallback Framing**: Because the `8` temporary `RepDB` flat WebPs carry opaque `#D6F1FD` RGB backgrounds (no alpha channel), render them clipped inside **`radius.sm` (`8 px`)** containers with a **`1px border.hairline`** frame on AMOLED `#000000` / `#111317` (Dark) or `#FFFFFF` / `#F5F7FA` (Light) so they present as intentional, contained tiles rather than bleeding hard rectangles.
- **Missing `S_swap` Placeholder (`2/97` until `DES-003`)**: `safety_bar_squat` and `trap_bar_carry` resolve cleanly to a crisp monochrome fallback glyph inside the same `48×48` / detail container — zero crashes, zero broken-image icons.
- **Playback & Accessibility (`NFR-A11Y-001`, `NFR-A11Y-004`)**: Multi-frame cycling (`48×48 pt` Routine Editor thumbnail; large Exercise Detail view in `P1`) displays subtle frame-indicator dots and respects **OS `Reduce Motion`** by holding `frame-1` statically with optional tap-to-advance.

### 2.6 Automated CI Asset Gate (`scripts/check-assets.mjs`) & Optional SVGO Pass

Run inside `pnpm run ci` (`pnpm run check:assets`) on every PR (`NFR-PERF-005`, `NFR-PLAT-003`). Fails non-zero on any violation:

1. **Directory Size Budget**: Total `assets/exercises/` media byte sum **`<= 10,000,000 B` (`10 MB` decimal)** (current: `7,035,388 B`, **`2.965 MB` margin**).
2. **100% 1:1 `manifest.json` ↔ Disk Bijection**: Every media file on disk exists in `manifest.json`, every `manifest.json` frame exists on disk, per-file byte counts match **exactly**, and top-level `totalMediaFiles`, `totalBytes`, `coveredCount`, `missingCount`, and `missingSlugs` sum consistently.
3. **SVG XML & Security Validation**: Every `.svg` parses as well-formed XML with **`0` `<script>`** tags, **`0` base64 `<image>`** / `data:` URIs, and **`0` opaque white backdrop `<rect>` / `<g fill="#FFF">`** regressions.
4. **WebP Binary Header & Size Check**: Every `.webp` starts with valid **`RIFF....WEBP`** magic bytes (`bytes[0..3] === "RIFF"`, `bytes[8..11] === "WEBP"`) and remains `<= 40,000 B`/frame (current max: `19,914 B`).
5. **Banned Formats**: **`0` `.jpg`, `.jpeg`, or `.gif`** files anywhere under `assets/exercises/`.
6. **Legal Metadata Presence**: `ATTRIBUTION.md` and `LICENSE-ASSETS.md` MUST exist, be non-empty, and contain `"CC BY-SA 4.0"` — plus `"Exercise data by RepDB (repdb.co)"` for as long as any entry in `manifest.json` carries `"source": "repdb"`.
7. **Catalog Graph Integrity** (wired with `01-exercise-library` seed): Zero broken `substitutionEdges` and valid enum values across `src/data/catalog.p0.json`.

**Optional SVGO Optimization Pass**: Unminified `bryllim/workout-guide` Potrace SVGs (`249` files) range up to **`117,877 B` (`117.88 KB` decimal)** on `sumo_deadlift/frame-3.svg` (mean `27.20 KB`). Because total media is already `7.035 MB` (`< 10 MB`), SVGO is **optional** for `00-foundation-platform`. If a later pass targets `<= 20 KB/frame` (e.g., to offset path growth from `DES-004` muscle layers), it MUST verify zero visual silhouette regression at `48×48` & `256×256`, mark affected entries **`modified: true`** in `manifest.json`, and document the optimization step in `ATTRIBUTION.md` per CC BY-SA 4.0.

### 2.7 Queued `P0` Launch-Gate Media Tasks (Non-Blocking for Scaffolding)

The vendored Hybrid `95/97` pack unblocks `ADR-001`–`004` and `00-foundation-platform` today. Two sequential **`P0`** tasks MUST close prior to **`v1.0.0` launch (`01-exercise-library` final media gate)**:

```mermaid
flowchart LR
    B["Working Baseline\nHybrid 95/97\n257 SVG + 13 RepDB WebP\n7.035 MB"] --> D3["DES-003 (Open P0)\nOption 1A: 10 clean 3f SVGs\nRetire 8 RepDB WebPs (13 files)\n97/97 Uniform SVGs (287 files)"]
    D3 --> D4["DES-004 (Open P0)\nSurgical Emerald primary-muscle\n<g id='primary-muscle-highlight'>\nAll 97 SVGs + DES-001 token sync"]
    D4 --> L["v1.0.0 Launch Gate\n01-exercise-library\ncheck-assets.mjs <= 10 MB"]
```

1. **[`DES-003`](../design/svg-missing-exercises-task.md) — Complete `97/97` Clean SVG Suite (`Option 1A`)**:
   - Author **`3`-frame `512×512` transparent SVGs (`30` new files)** for the exact **`10` `WG ∪ EK`-missing lifts**:
     - `u_mvp` (`4`): `cable_chest_press`, `hang_power_clean`, `med_ball_rotational_slam` (distinct rotational silhouette vs. `med_ball_slam`), `suitcase_carry`.
     - `s_swap` (`6`): `kb_rack_carry`, `med_ball_slam`, `safety_bar_squat`, `stiff_leg_deadlift`, `trap_bar_carry`, `zercher_carry`.
   - **Strict Clean Provenance (`RepDB` Term 5)**: Use written biomechanical descriptions, original/CC0 poses, or MIT-licensed 3D kinematic pose models rendered offline strictly for silhouette projection ([`cihataykas/talktofit-3d-exercises`](https://github.com/cihataykas/talktofit-3d-exercises), [`devteamdrew/gym3d`](https://github.com/devteamdrew/gym3d)). **Zero `RepDB` images as AI input, reference, tracing source, or conditioning.**
   - **Retirement**: Delete all `8` temporary `RepDB` WebP lifts (`13` files) once QC passes → **`97/97` covered, `0` missing, `287` uniform transparent SVGs** (`249 WG + 8 EK + 30 authored`, `0` `.webp`). Remove the `RepDB` Free Tier credit requirement from `ATTRIBUTION.md`, `LICENSE-ASSETS.md`, root `README.md`, and About/Credits.
2. **[`DES-004`](../design/svg-muscle-highlights-task.md) — Surgical Emerald Primary-Muscle Highlights**:
   - Runs **after `DES-003`** across all **`97` `P0` SVGs (`287` files**, or `291` if the `4` EK lifts are optionally harmonized to `3f`).
   - Add `<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight">` covering **strictly `Exercise.primaryMuscles[]`** (no secondary stabilizers, no multi-hue heatmaps), dynamically bound to **`accent.primary`** (`#22C55E` Dark / `#147538` Light — zero hardcoded hexes).
   - Set **`modified: true`** on all `87` adapted `WG ∪ EK` entries in `manifest.json`, document the highlight layer in `ATTRIBUTION.md` (CC BY-SA 4.0), add **`"exerciseMuscleHighlight"`** to `DES-001` `tokens.json` `allowedAccentRoles` (plus `design-spec.md` & `GEMINI.md`), and verify **`<= 10%`** chromatic screen coverage across Routine Editor (`03`) and Exercise Library (`01`).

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
| **Pure `WG ∪ EK` only (no temporary `RepDB`)** | Leaves **`10` gaps including `4` `U_MVP` template lifts** (`cable_chest_press`, `hang_power_clean`, `med_ball_rotational_slam`, `suitcase_carry`), degrading MVP starter templates until `DES-003` finishes. |
| **All-`RepDB` Free Tier WebPs (`94/97`)** | Smallest bundle (`3.25 MB` proj97) and `0` `U_MVP` gaps, **but** opaque `#D6F1FD` flat-color raster tiles conflict with `DES-001` B1 stealth monochrome aesthetics and permanently tie the core UI to third-party raster attribution / no-AI-derivation terms. |
| **Custom-generate all `97` SVGs from scratch initially** | Introduces substantial design latency, anatomical QA cost, and style drift when `87/97` clean CC BY-SA 4.0 SVGs + `8` temporary fills unlock engineering immediately; custom authoring is cleanly scoped to just **`10` lifts** in `DES-003`. |

---

## 4. Consequences, Risks & Verification Gates

### Positive Consequences
- Unblocks `ADR-001`–`004` and `00-foundation-platform` with real, legally vetted multi-frame assets (`7.035 MB`, `~80–105 MB` install headroom).
- Uniform `react-native-svg` theme tinting eliminates duplicate Dark/Light asset packs and keeps the monochrome `95/5` ratio intact.
- `scripts/check-assets.mjs` enforces byte budgets, XML safety, license files, and manifest bijection continuously on every PR.
- `P1` expansion (`R02`, `R04`, `R07`, `R12` with `0` new media; `120–150+` exercises via CDN + `<= 100 MB` LRU) scales with zero app-binary bloat.

### Risks & Mitigations
- **Visual Seam from Temporary `RepDB` Tiles**: Mitigated via rounded `border.hairline` containment tiles in `P0` scaffolds and complete retirement under `DES-003` before `v1.0.0` launch.
- **Accidental `RepDB` Term 5 Violation**: Enforced via explicit `CAUTION` guardrails in `ATTRIBUTION.md`, `LICENSE-ASSETS.md`, `DES-003`, and PR review checklist verifying clean provenance (`talktofit-3d-exercises`, `gym3d`, CC0, or written biomechanics) for every authored `DES-003` SVG.
- **Forgotten `RepDB` Credit Prior to `DES-003`**: Mitigated by `scripts/check-assets.mjs` asserting `"Exercise data by RepDB (repdb.co)"` in `ATTRIBUTION.md` and checking root `README.md` + About/Credits checklist in `00-foundation-platform`.
- **CC BY-SA 4.0 Share-Alike Drift After `DES-004` / SVGO**: Mitigated by requiring `modified: true` in `manifest.json`, updating `ATTRIBUTION.md`, keeping zero extraction DRM/TPM, and isolating app source code outside `assets/exercises/`.
- **Emerald Coverage Creep After `DES-004`**: Mitigated by `DES-004` visual pixel-coverage audit (`<= 10%` screen coverage on `03-routine-editor` and `01-exercise-library`) and updating `DES-001` `tokens.json` `allowedAccentRoles` simultaneously.
- **Unminified Potrace SVG Parse Overhead**: Mean `27.20 KB` (`max 117.88 KB` on `sumo_deadlift/frame-3.svg`) parses comfortably for a handful of visible `48×48` cards; optional SVGO pass + `react-native-svg` memoization/recycling remain ready if profiling reveals jank on low-end Android devices (`NFR-PERF-004`).

### Verification Gates
- `pnpm run check:assets` (`scripts/check-assets.mjs`) passes on every PR (`<= 10 MB`, bijection, XML hygiene, `RIFF....WEBP`, `0` `.jpg`/`.jpeg`/`.gif`, legal docs).
- `00-foundation-platform`: root `README.md` includes `"Exercise data by RepDB (repdb.co)"` and CC BY-SA 4.0 credits.
- `01-exercise-library` `v1.0.0` final media gate: `DES-003` (`97/97` pure SVGs, `0` `.webp`, RepDB retired) + `DES-004` (Surgical Emerald muscle highlights + `DES-001` `<= 10%` audit) signed off.

---

## 5. References

- [`docs/BRD.md`](../BRD.md) (`v1.4.0` — `FR-LIB-001/002/005`, `FR-RTN-001`, `NFR-PERF-005`, `OD-01`, `OD-02`, `DES-001`–`004`)
- [`docs/research/starter-routines-catalog.md`](../research/starter-routines-catalog.md) (`RES-001` — `18` programs, `OC-01`–`OC-06`, §6.5 live library audit)
- [`assets/exercises/manifest.json`](../../assets/exercises/manifest.json), [`ATTRIBUTION.md`](../../assets/exercises/ATTRIBUTION.md), [`LICENSE-ASSETS.md`](../../assets/exercises/LICENSE-ASSETS.md)
- [`docs/design/design-spec.md`](../design/design-spec.md), [`docs/design/tokens.json`](../design/tokens.json) (`DES-001` Theme Kit `v1.1.0`)
- [`docs/design/svg-missing-exercises-task.md`](../design/svg-missing-exercises-task.md) (`DES-003`) & [`docs/design/svg-muscle-highlights-task.md`](../design/svg-muscle-highlights-task.md) (`DES-004`)
- Clean MIT 3D kinematic reference repos for `DES-003`: [`cihataykas/talktofit-3d-exercises`](https://github.com/cihataykas/talktofit-3d-exercises), [`devteamdrew/gym3d`](https://github.com/devteamdrew/gym3d)
