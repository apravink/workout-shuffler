# Surgical Emerald Major-Muscle Highlights Task Tracker (`DES-004`)

**Deliverable ID**: `DES-004`  
**Priority**: **`P0`** (`v1.0.0` MVP Launch Gate)  
**Status**: `OPEN — Task Only for Now (Required before P0 v1.0.0 launch / 01-exercise-library final media gate; executes across all 97 P0 SVGs — 87 vendored WG ∪ EK + 10 authored in DES-003; does NOT block ADR-001..004 or 00-foundation-platform scaffolding)`  
**Date Opened**: `2027-01-01`  
**Owner**: Design / Asset Pipeline · Frontend Engineering (`01-exercise-library`, `03-routine-management`)

---

## 1. Purpose & Linked Traceability

Adding a subtle, theme-bound **Surgical Emerald primary-muscle highlight layer** across all `97` `P0` exercise SVGs elevates instant visual comprehension at both Routine Editor `48×48` thumbnail scale (`FR-RTN-002`) and full-size Exercise Detail View (`FR-LIB-004`), while keeping the app faithful to **B1 — Stealth + Surgical Emerald**. Because it depends on the final `10` non-`RepDB` SVGs authored in [`DES-003`](svg-missing-exercises-task.md), this task runs **after `DES-003`** and **before `v1.0.0` launch (`01-exercise-library` final media gate)**.

| Linked ID | Role / Constraint |
| --- | --- |
| `FR-LIB-001` | Size-budgeted `P0` local exercise catalog (`C_P0 = 97`, `>= 2` frames per exercise). |
| `FR-LIB-004` | Simplified Exercise Detail View (`P1`) consuming the same multi-frame SVGs at large scale. |
| `FR-RTN-002` | Routine Editor cards displaying `48×48` multi-frame exercise thumbnails immediately right of the drag handle (`03-routine-editor.png`). |
| `DES-001` | Theme Kit `v1.1.0` ([`tokens.json`](tokens.json), [`design-spec.md`](design-spec.md)) — `accent.primary` role governance & `<= 10%` screen chromatic budget. |
| `DES-003` | Upstream `P0` task ([`svg-missing-exercises-task.md`](svg-missing-exercises-task.md)) producing the remaining `10` transparent SVGs (`97/97` total). |
| `NFR-A11Y-002` | WCAG 2.1 AA contrast across Dark (default) and Light themes. |
| `NFR-PERF-005` | Total `P0` app install size **`<= 150 MB`**; `assets/exercises/` directory **`<= 10 MB`**. |

---

## 2. Scope & Technical Implementation Contract

Add a dedicated, semantic **major/primary muscle-group highlight `<path>` layer** to **every frame of all `97` `P0` exercise SVGs**:
- **`83`** vendored `bryllim/workout-guide` exercises (`249` `.svg` files)
- **`4`** normalized `everkinetic/data` exercises (`8` `.svg` files: `barbell_curl`, `floor_press`, `neutral_grip_pulldown`, `zercher_squat`)
- **`10`** newly authored exercises from [`DES-003`](svg-missing-exercises-task.md) (`30` `.svg` files)
- **Total**: **`97` exercises · `287` transparent SVGs** (or `291` if the `4` EK lifts are optionally harmonized to `3f`).

**Layering & Theme-Token Binding Rules**:
1. **Semantic Layer Structure**: Wrap highlight shapes inside `<g id="primary-muscle-highlight" data-role="exerciseMuscleHighlight">...</g>` separate from the base silhouette `<g>` (`currentColor`).
2. **Primary Muscles Only (`Exercise.primaryMuscles[]`)**: Highlight strictly the exercise's **primary** muscle group(s) as declared in the canonical catalog — never secondary stabilizers, never multi-hue heatmaps (no blue, orange, red, or yellow muscle regions).
3. **Dynamic Token Binding (Zero Hardcoded Hexes)**:
   - Use a bindable SVG prop/attribute/CSS variable (e.g., `fill="var(--exercise-muscle-accent, currentColor)"` or explicit `react-native-svg` color injection targeting `#primary-muscle-highlight` via the typed theme token **`accent.primary`**).
   - Resolved runtime colors:
     - **Dark Mode**: `accent.primary` = `#22C55E` (`7.57:1` on `bg.surfaceElevated` `#181B21`; `8.16:1` on `bg.surface` `#111317`).
     - **Light Mode**: `accent.primary` = `#147538` (`5.02:1` on `bg.surfaceElevated` `#ECEFF4`; `5.39:1` on `bg.surface` `#F5F7FA`).
   - Hardcoded hex literals inside React Native UI components remain **prohibited** per `DES-001`.
4. **Restraint**: Keep highlight shapes clean and compact so thumbnails remain crisp silhouettes with subtle emerald focal cues rather than solid green blobs.

---

## 3. Licensing (`CC BY-SA 4.0`) & Theme Kit (`DES-001`) Guardrails

### `CC BY-SA 4.0` Share-Alike Compliance
- Both `bryllim/workout-guide` (`83` exercises) and `everkinetic/data` (`4` exercises) allow adaptation under **`CC BY-SA 4.0`** provided we satisfy attribution & share-alike terms:
  - Set **`"modified": true`** on **every** adapted SVG entry in [`assets/exercises/manifest.json`](../../assets/exercises/manifest.json) (all `87` `WG ∪ EK` exercises).
  - Update [`assets/exercises/ATTRIBUTION.md`](../../assets/exercises/ATTRIBUTION.md) (and [`LICENSE-ASSETS.md`](../../assets/exercises/LICENSE-ASSETS.md) if needed) explicitly documenting the added primary-muscle highlight `<g id="primary-muscle-highlight">` layer.
  - Maintain the modified SVG assets under **`CC BY-SA 4.0`** with zero extraction DRM/TPM. Application source code remains independent from the visual SVG assets.

### Theme Kit `DES-001` Synchronization (On Implementation)
- Before shipping `DES-004` assets in UI components:
  1. Add **`"exerciseMuscleHighlight"`** to `accentBudget.allowedAccentRoles` (with concise `roleNotes` entry) in [`docs/design/tokens.json`](tokens.json).
  2. Sync [`docs/design/design-spec.md`](design-spec.md) (§2 allowed roles, §6 Routine Editor anatomy, §8 notes) and `GEMINI.md` (`DES-001` directive bullet).
  3. **Measure Chromatic Screen Coverage (`<= 10%` Budget)**: Audit `03-routine-editor` (multiple `48×48` thumbnails + locked emerald padlocks + emerald-bordered `Shuffle` pill) and `01-exercise-library` (scrolling catalog rows) to verify total Surgical Emerald pixel coverage stays strictly **`<= 10%`** on every screen.

---

## 4. Acceptance Criteria & Verification Checklist

- [ ] **Upstream Dependency Complete**: [`DES-003`](svg-missing-exercises-task.md) finalized (`97/97` transparent SVGs in `assets/exercises/`, `0` temporary `RepDB` WebPs remaining).
- [ ] **Full Catalog Coverage (`97/97`)**: Every frame of all `97` exercises (`287` SVGs) contains `<g id="primary-muscle-highlight">` matching `Exercise.primaryMuscles[]` anatomically.
- [ ] **Zero Hardcoded Hexes & Dynamic Theme Binding**: Base paths bind to `currentColor`; highlight group binds dynamically to typed `accent.primary` (`#22C55E` Dark / `#147538` Light).
- [ ] **XML & Security Hygiene**: All SVGs pass `xml.etree.ElementTree`, **`0` `<script>`**, **`0` embedded base64 `<image>`**, **`0` opaque white background `<rect>`**.
- [ ] **Visual QC (`48×48` Thumbnail + Full Detail)**: Render representative sample grid (push, pull, squat, hinge, carry, core, isolation) on both Dark (`#181B21`) and Light (`#F5F7FA`) backgrounds at `48×48` and `256×256`; confirm legibility, accurate muscle targeting, and zero clipping.
- [ ] **Contrast & Accent Budget (`NFR-A11Y-002`, `DES-001`)**: Confirm Dark `#22C55E` (`7.57:1` on `#181B21`) and Light `#147538` (`5.02:1` on `#ECEFF4`) contrast, **`<= 10%`** emerald screen coverage across `03-routine-editor` and `01-exercise-library`, and update `tokens.json` / `design-spec.md` / `GEMINI.md` with `exerciseMuscleHighlight`.
- [ ] **Budget Check (`NFR-PERF-005`)**: Total `assets/exercises/` directory remains strictly **`<= 10 MB`** decimal (note: SVGO minification pass recommended if needed to trim overhead from added `<path>` nodes).
- [ ] **Manifest & Legal Sync**: `manifest.json` updated (`modified: true` on all adapted `WG ∪ EK` entries, exact updated byte totals, 100% 1:1 disk bijection); `ATTRIBUTION.md` updated for `CC BY-SA 4.0` muscle-highlight modifications.
