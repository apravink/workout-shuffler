# Workout Shuffler

Offline-first mobile strength-training tracker and deterministic whole-workout shuffler built with Expo, React Native, TypeScript, and SQLite.

- **Local-first & offline-capable**: Core tracking, Dynamicism scoring, and workout shuffling operate completely on-device with zero login wall, zero ads, and zero tracking SDKs.
- **Pure-TS domain core (`src/domain/`)**: Deterministic PRNG, lossless unit conversions (integer grams), and Epley e1RM helpers isolated from React, Expo, and I/O (`NFR-PLAT-002`).
- **Transport-agnostic data layer (`src/data/`)**: Async repository and service contracts plus versioned SQLite migrations (`NFR-PLAT-004`, `NFR-REL-002`).
- **Design system (`src/theme/`)**: Typed tokens loaded directly from `docs/design/tokens.json` (`DES-001` — **B1: Stealth + Surgical Emerald**, WCAG 2.1 AA Dark/Light contrast).

## Architecture & Documentation

- Product requirements: [`docs/BRD.md`](docs/BRD.md) (`BRD-001 v1.4.0`)
- Architecture Decision Records: [`docs/architecture/`](docs/architecture/)
  - `ADR-001`: Platform, navigation, storage, and backend seam
  - `ADR-002`: Exercise catalog and media pipeline
  - `ADR-003`: Dynamicism engine and deterministic PRNG
  - `ADR-004`: Shuffle engine and advisor boundary
- Design specification & tokens: [`docs/design/design-spec.md`](docs/design/design-spec.md) · [`docs/design/tokens.json`](docs/design/tokens.json)
- Foundation specification & test plan: [`specs/00-foundation-platform/spec.md`](specs/00-foundation-platform/spec.md) · [`specs/00-foundation-platform/test-plan.md`](specs/00-foundation-platform/test-plan.md)
- Eval harness notes: [`evals/README.md`](evals/README.md)

## Getting Started

Requirements: Node.js `>= 22` and `pnpm`.

```bash
pnpm install
pnpm run ci
```

### Scripts

| Command                  | Purpose                                                                                                   |
| ------------------------ | --------------------------------------------------------------------------------------------------------- |
| `pnpm run typecheck`     | Strict TypeScript check (`tsc --noEmit`)                                                                  |
| `pnpm run lint`          | ESLint 9 flat config + domain purity, SQLite seam, and raw-color bans                                     |
| `pnpm run format:check`  | Prettier formatting check across code and config files                                                    |
| `pnpm run format`        | Auto-format code and config files with Prettier                                                           |
| `pnpm run test`          | Run Vitest unit and `fast-check` property suites                                                          |
| `pnpm run test:coverage` | Run Vitest with V8 coverage (`>= 90%` branch floor on `src/domain/**`)                                    |
| `pnpm run check:assets`  | Validate `assets/exercises/` manifest bijection, `<= 10 MB` cap, SVG/WebP integrity, and attribution docs |
| `pnpm run eval`          | Run headless foundation smoke evaluation gates (`tsx evals/run-evals.ts`)                                 |
| `pnpm run ci`            | Run the full verification pipeline                                                                        |
| `npx expo start`         | Launch the Expo development server                                                                        |

## Attribution & Asset Licensing

Visual media files under `assets/exercises/` are governed by their respective upstream licenses and do **not** alter the license of application source code. Full per-exercise credits and legal summaries live in [`assets/exercises/ATTRIBUTION.md`](assets/exercises/ATTRIBUTION.md) and [`assets/exercises/LICENSE-ASSETS.md`](assets/exercises/LICENSE-ASSETS.md).

### Vector SVG Artwork — CC BY-SA 4.0

- **Bryl Lim (`bryllim/workout-guide`) — CC BY-SA 4.0**: 83 exercises (249 unmodified `.svg` files) from [github.com/bryllim/workout-guide](https://github.com/bryllim/workout-guide), licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- **Everkinetic (`everkinetic/data`) — CC BY-SA 4.0** _(Modified)_: 4 exercises (8 `.svg` files: `barbell_curl`, `floor_press`, `neutral_grip_pulldown`, `zercher_squat`) from [github.com/everkinetic/data](https://github.com/everkinetic/data), licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Modifications: opaque white Potrace background layer removed and dark foreground fills normalized to `currentColor` for transparent Dark/Light theme tinting.

### Temporary Raster WebP Gap Fills — RepDB Free Tier License v1.0

**Exercise data by RepDB (repdb.co)**

8 gap-fill exercises (13 flat `512 × 512` `.webp` files) are temporarily sourced from [github.com/RepDB/exercise-dataset](https://github.com/RepDB/exercise-dataset) under the RepDB Free Tier License v1.0 (Term 2 attribution required here and in the in-app About / Credits screen while any RepDB asset remains bundled). No RepDB JSON dataset files or `premium-samples/` animations are included.
