# Exercise Media Assets — Attribution & Credits

This directory (`assets/exercises/`) bundles **95 of 97** local `P0` exercise illustrations (**270** media files: **257** `.svg` + **13** `.webp`, `7,035,388` bytes / `7.035 MB` decimal), indexed in [`manifest.json`](manifest.json).

Two upstream open/free licenses apply strictly to these visual media assets (see [`LICENSE-ASSETS.md`](LICENSE-ASSETS.md)). **App source code remains independent** from the CC BY-SA 4.0 visual asset collection.

---

## 1. Bryl Lim (`bryllim/workout-guide`) — CC BY-SA 4.0

- **Coverage in this directory**: **83 exercises** (**249** `.svg` files, `frame-1.svg` through `frame-3.svg`, unmodified upstream `512 × 512` transparent single-`<path>` SVGs).
- **Creator & Source**: [Bryl Lim](https://bryllim.com) — [`github.com/bryllim/workout-guide`](https://github.com/bryllim/workout-guide) (`packages/workout-guide/assets/`).
- **Upstream Derivation Notice**: Per upstream [`ATTRIBUTION.md`](https://github.com/bryllim/workout-guide/blob/main/ATTRIBUTION.md), seventy-six first-pose frames in `bryllim/workout-guide` are vector-traced adaptations of rasterized [Everkinetic](https://github.com/everkinetic/data) SVGs (also licensed under CC BY-SA 4.0). Exact per-frame source URLs and modification notes are retained in upstream `packages/workout-guide/manifest.json`.
- **License**: [Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/).
- **Modifications Made Here**: **None** (`modified: false` in `manifest.json`). Files are vendored verbatim from upstream.

---

## 2. Everkinetic (`everkinetic/data`) — CC BY-SA 4.0 *(Modified)*

- **Coverage in this directory**: **4 exercises** (**8** `.svg` files, `frame-1.svg` = `relaxation`, `frame-2.svg` = `tension`).
- **Creator & Source**: [Everkinetic](https://github.com/everkinetic/data) (`dist/svg/`).
- **License**: [Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/).
- **Modifications Made Here (`modified: true` in `manifest.json`)**:
  The following **4 Everkinetic exercises (8 SVGs)** were normalized for transparent Dark & Light theme rendering:
  1. **`barbell_curl`** ← `dist/svg/0211-relaxation.svg`, `dist/svg/0211-tension.svg`
  2. **`floor_press`** ← `dist/svg/0070-relaxation.svg`, `dist/svg/0070-tension.svg` *(close visual equivalent: one-arm barbell floor press)*
  3. **`neutral_grip_pulldown`** ← `dist/svg/0096-relaxation.svg`, `dist/svg/0096-tension.svg` *(v-bar pull-down)*
  4. **`zercher_squat`** ← `dist/svg/0161-relaxation.svg`, `dist/svg/0161-tension.svg` *(upstream title: "Zecher [sic] Squats")*
  - **Exact changes**: Removed the opaque white Potrace background layer (`<g fill="#FFF">`) so the canvas is fully transparent with no white-box artifact, and normalized dark foreground fills (`#333`) to `currentColor` for native Dark/Light theme tinting. No geometry paths were redrawn.
- **Share-Alike & Extraction Notice**: These adapted SVGs remain licensed under **CC BY-SA 4.0**. No DRM or effective technological measure (TPM) is applied to restrict users or downstream recipients from accessing or extracting the adapted SVG files.

---

## 3. RepDB (`RepDB/exercise-dataset`) — RepDB Free Tier License v1.0

**Exercise data by RepDB (repdb.co)**

- **Coverage in this directory**: **8 gap-fill exercises** (**13** flat `512 × 512` RGB `.webp` files from `images/flat/` only):
  - `cable_chest_press` ← `cable-chest-press` (`frame-1.webp`, `frame-2.webp`)
  - `hang_power_clean` ← `hang-power-clean` (`frame-1.webp`, `frame-2.webp`)
  - `kb_rack_carry` ← `kettlebell-rack-hold` (`frame-1.webp`, close 1-frame hold)
  - `med_ball_rotational_slam` ← `medicine-ball-slam` (`frame-1.webp`, `frame-2.webp`, close vertical slam)
  - `med_ball_slam` ← `medicine-ball-slam` (`frame-1.webp`, `frame-2.webp`)
  - `stiff_leg_deadlift` ← `stiff-leg-deadlift` (`frame-1.webp`, `frame-2.webp`)
  - `suitcase_carry` ← `suitcase-carry` (`frame-1.webp`, 1-frame hold)
  - `zercher_carry` ← `barbell-zercher-hold` (`frame-1.webp`, close 1-frame hold)
- **Creator & Source**: Sergei Argutin / [RepDB (`repdb.co`)](https://repdb.co) — [`github.com/RepDB/exercise-dataset`](https://github.com/RepDB/exercise-dataset) (`images/flat/`).
- **License**: [RepDB Free Tier License v1.0](https://github.com/RepDB/exercise-dataset/blob/main/LICENSE-DATA.md).
- **Modifications Made Here**: **None** (`modified: false` in `manifest.json`). Files are vendored verbatim from upstream.
- **Compliance Constraints**:
  - **In-app use only**: Strictly 8 image fills (`13` WebP files) are included. **Zero** RepDB JSON dataset files, **zero** `premium-samples/` preview animations (evaluation-only per Term 6), and **zero** generative-AI derivations/restylings (prohibited per Term 5).
  - **Mandatory Product Attribution Reminder (Term 2)**: Before shipping any app build, place a visible credit link — **`Exercise data by RepDB (repdb.co)`** — in:
    1. The app's **About / Credits** screen, and
    2. The repository root **`README.md`**.

---

## 4. Uncovered `P0` Catalog Slugs (`2 / 97`)

Tracked in [`manifest.json`](manifest.json) (`missingSlugs`) and `ADR-002`:
- `safety_bar_squat` (`s_swap`, `squat`)
- `trap_bar_carry` (`s_swap`, `carry`)
