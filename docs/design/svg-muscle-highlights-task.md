# Surgical Emerald Major-Muscle Highlights Task Tracker (`DES-004`)

**Deliverable ID**: `DES-004`  
**Priority**: **`P0`** (`v1.0.0` MVP Launch Gate)  
**Status**: **`COMPLETE (2027-01-01)`** — `97/97` covered, `287` `.svg` files (`0` `.webp`), `7,189,390 B` (`7.189 MB` decimal / `6.856 MiB`, `2.811 MB` margin under `<= 10 MB` cap), `maxSvg = 118.66 KB` (`sumo_deadlift/frame-3.svg`); `node scripts/check-assets.mjs --strict-svg-only --require-muscle-layer` PASS.  
**Date Opened**: `2027-01-01`  
**Date Completed**: `2027-01-01`  
**Owner**: Design / Asset Pipeline · Frontend Engineering (`01-exercise-library`, `03-routine-management`)

---

## 1. Purpose & Linked Traceability

Adding a subtle, theme-bound **Surgical Emerald primary-muscle highlight layer** across all `97` `P0` exercise SVGs (`287` files) elevates instant visual comprehension at both Routine Editor `48×48` thumbnail scale (`FR-RTN-002`) and full-size Exercise Detail View (`FR-LIB-004`), while keeping the app faithful to **B1 — Stealth + Surgical Emerald**. All `10` clean-room SVGs from [`DES-003`](svg-missing-exercises-task.md) and all `87` adapted `WG ∪ EK` SVGs now carry the semantic primary-muscle layer (**completed `2027-01-01`**).

| Linked ID | Role / Constraint |
| --- | --- |
| `FR-LIB-001` | Size-budgeted `P0` local exercise catalog (`C_P0 = 97`, `>= 2` frames per exercise). |
| `FR-LIB-004` | Simplified Exercise Detail View (`P1`) consuming the same multi-frame SVGs at large scale. |
| `FR-RTN-002` | Routine Editor cards displaying `48×48` multi-frame exercise thumbnails immediately right of the drag handle (`03-routine-editor.png`). |
| `DES-001` | Theme Kit `v1.2.0` ([`tokens.json`](tokens.json), [`design-spec.md`](design-spec.md)) — `accent.primary` role governance (`exerciseMuscleHighlight`) & `<= 10%` screen chromatic budget. |
| `DES-003` | Upstream `P0` task ([`svg-missing-exercises-task.md`](svg-missing-exercises-task.md)) — **COMPLETE (`2027-01-01`)**, `10` clean-room SVGs (`97/97` total, `0` `RepDB` WebPs remaining). |
| `NFR-A11Y-002` | WCAG 2.1 AA contrast across Dark (default) and Light themes. |
| `NFR-PERF-005` | Total `P0` app install size **`<= 150 MB`**; `assets/exercises/` directory **`<= 10 MB`** (`7.189 MB` verified). |

---

## 2. Scope & Technical Implementation Contract

Dedicated, semantic **major/primary muscle-group highlight `<path>` / shape layers** are now applied across **every frame of all `97` `P0` exercise SVGs**:
- **`83`** adapted `bryllim/workout-guide` exercises (`249` `.svg` files, `6,878,804 B`, `modified: true`)
- **`4`** adapted `everkinetic/data` exercises (`8` `.svg` files: `barbell_curl`, `floor_press`, `neutral_grip_pulldown`, `zercher_squat`, `modified: true`)
- **`10`** clean-room `original_clean` exercises from [`DES-003`](svg-missing-exercises-task.md) (`30` `.svg` files, `228,117 B`, `modified: false`)
- **Total**: **`97` exercises · `287` transparent SVGs · `7,189,390 B` (`7.189 MB` decimal / `6.856 MiB`)**

**Layering & Theme-Token Binding Rules**:
1. **Semantic Layer Structure**: Highlight shapes live inside `<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight" fill="var(--exercise-muscle-accent, currentColor)">...</g>` separate from the base silhouette `<g id="silhouette" fill="currentColor">` (or `fill="none" stroke="currentColor"` on line-based `original_clean` silhouettes).
2. **Primary Muscles Only (`Exercise.primaryMuscles[]`)**: Highlights strictly each exercise's **primary** muscle group(s) — never secondary stabilizers, never multi-hue heatmaps.
3. **Dynamic Token Binding (Zero Hardcoded Hexes)**:
   - Highlight layers bind via `fill="var(--exercise-muscle-accent, currentColor)"` (substituted cleanly at runtime from the typed theme token **`accent.primary`** via `resolveSvgFrameColors` in `src/data/svgFrames.ts`).
   - Resolved runtime colors:
     - **Dark Mode**: `accent.primary` = `#22C55E` (`7.57:1` on `bg.surfaceElevated` `#181B21`; `8.16:1` on `bg.surface` `#111317`).
     - **Light Mode**: `accent.primary` = `#147538` (`5.02:1` on `bg.surfaceElevated` `#ECEFF4`; `5.39:1` on `bg.surface` `#F5F7FA`).
   - Verified `0` raw hex colors, `0` `rgb()`/`rgba()`/`hsl()`/`hsla()`, and `0` `<style>`/`style=` across all `287` SVGs.
4. **Restraint**: Highlight shapes are compact anatomical focal cues rather than solid green blobs.

---

## 3. Licensing (`CC BY-SA 4.0`) & Theme Kit (`DES-001`) Guardrails

### `CC BY-SA 4.0` Share-Alike Compliance
- **`"modified": true`** is set on all **`87`** adapted `WG ∪ EK` entries in [`assets/exercises/manifest.json`](../../assets/exercises/manifest.json) (`schemaVersion: "1.1.0"`).
- [`assets/exercises/ATTRIBUTION.md`](../../assets/exercises/ATTRIBUTION.md), [`assets/exercises/LICENSE-ASSETS.md`](../../assets/exercises/LICENSE-ASSETS.md), and root [`README.md`](../../README.md) explicitly document the stripped white fills, `<g id="silhouette" fill="currentColor">` wrapping, and added `<g id="primary-muscle-highlight">` layer.
- Modified upstream SVGs remain under **`CC BY-SA 4.0`** with zero extraction DRM/TPM. Application source code remains independent from the visual SVG assets.

### Theme Kit `DES-001` Synchronization
- **`"exerciseMuscleHighlight"`** is synced in [`docs/design/tokens.json`](tokens.json) (`v1.2.0` `accentBudget.allowedAccentRoles` + `roleNotes`), [`docs/design/design-spec.md`](design-spec.md), and `GEMINI.md` (`DES-001` directive).
- **Verified Screen Coverage (`<= 10.0%` Gate — Playwright + Pillow, `390×844` = `329,160 px`, diff vs. monochrome control)**:
  - `03-routine-editor` Dark (`#22C55E`): **`0.276%`** (`907 px`, alpha-weighted `0.189%`; 6× `48×48` SVG muscle highlights `0.032%`) — **PASS**
  - `03-routine-editor` Light (`#147538`): **`0.274%`** (`902 px`, alpha-weighted `0.189%`) — **PASS**
  - `01-exercise-library` Dark (`#22C55E`): **`0.091%`** (`301 px`, alpha-weighted `0.030%`) — **PASS**
  - `01-exercise-library` Light (`#147538`): **`0.091%`** (`301 px`, alpha-weighted `0.030%`) — **PASS**

---

## 4. Acceptance Criteria & Verification Checklist

- [x] **Upstream Dependency Complete**: [`DES-003`](svg-missing-exercises-task.md) finalized (`97/97` transparent SVGs in `assets/exercises/`, `0` temporary `RepDB` WebPs remaining).
- [x] **Full Catalog Coverage (`97/97`)**: Every frame of all `97` exercises (`287` SVGs) contains `<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight" fill="var(--exercise-muscle-accent, currentColor)">` matching `Exercise.primaryMuscles[]` anatomically (`check-assets.mjs --strict-svg-only --require-muscle-layer` PASS).
- [x] **Zero Hardcoded Hexes & Dynamic Theme Binding**: Base paths bind to `currentColor`; highlight group binds dynamically to `var(--exercise-muscle-accent, currentColor)` → typed `accent.primary` (`#22C55E` Dark / `#147538` Light); `0` raw color literals across all `287` SVGs.
- [x] **XML & Security Hygiene**: All `287` SVGs pass `check-assets.mjs --strict-svg-only --require-muscle-layer` (well-formed XML, `0` `<script>`, `0` embedded base64 `<image>` / `data:image/`, `0` inline event handlers, `0` opaque white background `<rect>`).
- [x] **Visual QC (`48×48` Thumbnail + Full Detail)**: Batch Dark (`#181B21`, `#22C55E`) and Light (`#F5F7FA`, `#147538`) contact sheets inspected at `256×256` and `48×48` verifying legibility, accurate primary-muscle targeting, and zero clipping.
- [x] **Contrast & Accent Budget (`NFR-A11Y-002`, `DES-001`)**: Dark `#22C55E` (`7.57:1` on `#181B21`) and Light `#147538` (`5.02:1` on `#ECEFF4`) contrast verified; `tokens.json` (`v1.2.0`), `design-spec.md`, and `GEMINI.md` synced with `exerciseMuscleHighlight`; Surgical Emerald screen coverage verified strictly **`<= 10.0%`** across all 4 simulated screens (`03-routine-editor`: **`0.276%`** Dark / **`0.274%`** Light; `01-exercise-library`: **`0.091%`** Dark / **`0.091%`** Light).
- [x] **Budget Check (`NFR-PERF-005`)**: Total `assets/exercises/` directory is **`7,189,390 B` (`7.189 MB` decimal / `6.856 MiB`)**, strictly **`<= 10 MB`** (`2.811 MB` margin; `maxSvg = 118.66 KB` on `sumo_deadlift/frame-3.svg`).
- [x] **Manifest & Legal Sync**: `manifest.json` (`schemaVersion: "1.1.0"`) updated (`modified: true` on all `87` adapted `WG ∪ EK` entries, `modified: false` on `10` `original_clean` entries, exact updated byte totals, 100% 1:1 disk bijection); `ATTRIBUTION.md`, `LICENSE-ASSETS.md`, and `README.md` updated for `CC BY-SA 4.0` muscle-highlight modifications and `RepDB` retirement.
