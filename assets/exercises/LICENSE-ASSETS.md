# Exercise Asset Licenses (`assets/exercises/`)

This file governs **only** the visual media assets stored inside `assets/exercises/` (indexed in [`manifest.json`](manifest.json)). It does **not** alter the license of the application's own source code, architecture, or documentation.

For per-exercise attribution, upstream IDs, and the list of modified files, see [`ATTRIBUTION.md`](ATTRIBUTION.md).

---

## A. Vector SVG Artwork (`257` files: `workout_guide` + `everkinetic`)

- **License**: **Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)**
- **Legal Code & Deed**:
  - Summary Deed: <https://creativecommons.org/licenses/by-sa/4.0/>
  - Full Legal Text: <https://creativecommons.org/licenses/by-sa/4.0/legalcode>
- **Applies to**:
  - All `249` SVG files from [`bryllim/workout-guide`](https://github.com/bryllim/workout-guide) (`83` exercises, `modified: false`), including upstream first-pose traces derived from Everkinetic. *(Note: Bryl Lim's software/package code is MIT-licensed separately; only the artwork is CC BY-SA 4.0.)*
  - All `8` adapted SVG files from [`everkinetic/data`](https://github.com/everkinetic/data) (`4` exercises: `barbell_curl`, `floor_press`, `neutral_grip_pulldown`, `zercher_squat`, `modified: true` — opaque white Potrace background layer `<g fill="#FFF">` removed and dark foreground normalized to `currentColor`).
- **Key Obligations**:
  1. **Attribution**: Retain credits to **Bryl Lim** (`bryllim.com`) and **Everkinetic** (`github.com/everkinetic/data`), link to CC BY-SA 4.0, and indicate the modifications documented in `ATTRIBUTION.md`.
  2. **ShareAlike**: Any adapted or derivative SVG artwork (including the `4` normalized Everkinetic exercises here) must remain distributed under **CC BY-SA 4.0** (or a compatible license). Independent application source code packaged alongside these assets in a compilation is **not** required to be licensed under CC BY-SA 4.0.
  3. **No DRM / TPM**: Do not apply effective technological measures or DRM that block recipients from extracting or exercising CC BY-SA 4.0 rights over the adapted SVG files.
  4. **No Warranty**: Provided "as-is" without warranty of any kind.

---

## B. Raster WebP Gap Fills (`13` files: `repdb`)

- **License**: **RepDB — Free Tier License (v1.0)**
- **Upstream License Text**: <https://github.com/RepDB/exercise-dataset/blob/main/LICENSE-DATA.md>
- **Licensor**: © 2026 Sergei Argutin (RepDB), Regener Str. 51, 10318 Berlin, Germany (`support@repdb.co`).
- **Applies to**: The `13` flat `512 × 512` RGB `.webp` files listed with `"source": "repdb"` in `manifest.json` (`8` exercises: `cable_chest_press`, `hang_power_clean`, `kb_rack_carry`, `med_ball_rotational_slam`, `med_ball_slam`, `stiff_leg_deadlift`, `suitcase_carry`, `zercher_carry`).
- **Summary of Key Terms** (refer to upstream `LICENSE-DATA.md` for binding text):
  1. **Commercial & personal in-app use permitted** at no cost.
  2. **Attribution required**: Display a visible link — **`Exercise data by RepDB (repdb.co)`** — in the app's **About / Credits** screen and repository root **`README.md`** (`rel="nofollow"` permitted).
  3. **No dataset redistribution**: Do not republish, resell, or repackage these assets (or derivatives) as a dataset, dataset repository, or API. In-app use only. **No RepDB JSON dataset** is bundled in this repository.
  4. **Image modifications**: Resizing, cropping, or recoloring for in-app use is permitted; background-removed or upscaled derivatives remain subject to Term 3.
  5. **No generative-AI derivation**: Do **not** use RepDB images as input, reference, or conditioning material for generative models, style transfer, image-to-image restyling, or tracing/model training.
  6. **No `premium-samples/`**: Paid-tier preview animations are evaluation-only and are strictly excluded from this repository.
  7. **No warranty / not medical advice**: Provided "as is"; exercise imagery is informational only.
