# Evaluation Harness (`evals/`)

Deterministic, offline-first Node CI evaluation harness executing against the pure TypeScript domain core (`src/domain/`), with zero network calls required.

## Running Locally

```bash
pnpm run eval
# Or directly:
npx tsx evals/run-evals.ts
# Optional JSON artifact output:
npx tsx evals/run-evals.ts --out coverage/eval-summary.json
```

Outputs a single structured JSON summary (`{ suite, passed, gates }`) to stdout and exits `0` when all active gates pass, or `1` if any gate fails.

## Active Foundation Smoke Gates (`00-foundation-platform`)

| Gate ID         | Smoke Coverage                                                                                                                                                                             | Threshold                             |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| `EVAL-SAFE-001` | `fnv1a32` golden vectors (`ADR-003`), `mulberry32` golden floats, astral UTF-8 seed determinism, `nextFloat`/`nextInt` range bounds                                                        | Exact match (`100%`)                  |
| `EVAL-DYN-001`  | Lossless `10×` `kg ↔ lb` UI-boundary toggle (`FR-DAT-002`), strict Epley `1..15` PR anchors, `loggingUnit !== 'reps'` exclusion (`OC-05`), endurance taper flat cap at `1.75` (`30+` reps) | Exact match / `1e-11` float tolerance |
| `EVAL-LAT-001`  | Timing sanity check across `1,000` combined PRNG, unit-conversion, and e1RM operations                                                                                                     | `< 150 ms` (`NFR-PERF-002` budget)    |

## Upcoming Golden Benchmark Datasets (`evals/datasets/`, `>= 45` Scenarios)

Per [`docs/BRD.md`](../docs/BRD.md) §8.4, future feature specs populate `evals/datasets/` and plug into the extension slot in [`run-evals.ts`](run-evals.ts):

| Scenario Bucket                                                                                                                           | Count | Phase       | Target Spec                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ----: | ----------- | ---------------------------------------------------- |
| Anti-boredom / manual Shuffle (`Conservative`, `Balanced`, `Adventurous`, locking, consecutive _Shuffle Again_)                           |  `12` | `P0`        | `06a-manual-shuffle`                                 |
| Dynamicism calibration (cross-shuffle effort-equivalence pairs) + `P1` freshness trajectories (stall vs. adaptation dip)                  |  `12` | `P0` / `P1` | `05-dashboard-dynamicism`                            |
| Adversarial & edge-case scenarios (`1`-ex / `15`-ex routines, cold start, all-locked, tiny catalog + `P1` malformed/unsafe advisor mocks) |  `10` | `P0` / `P1` | `06a-manual-shuffle` / `07-model-intelligence-layer` |
| Superset-swap & Low-Dynamicism intervention scenarios                                                                                     |  `11` | `P1`        | `06b` / `07-model-intelligence-layer`                |

Total target benchmark corpus: **`45+` curated scenarios**.

## Full Hard CI Gates (`docs/BRD.md` §8.4)

| Eval ID         | Phase       | Metric                                                                               | Gate Threshold                                       |
| --------------- | ----------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| `EVAL-SAFE-001` | `P0`        | Hard Invariant Compliance (catalog validity, zero duplicates, locked slot integrity) | **`100%`**                                           |
| `EVAL-BAL-001`  | `P0`        | Muscle-Group Volume Preservation (`±20%` or `±1` working set)                        | **`>= 95%`**                                         |
| `EVAL-NOV-001`  | `P0`        | Anti-Boredom / Novelty Score (novel slots & mean Jaccard distance across 3 shuffles) | **`>= 90%`** novel; Jaccard **`>= 0.50`**            |
| `EVAL-ORD-001`  | `P0`        | Ordering & Biomechanical Coherence (compounds before isolations)                     | **`>= 95%`**                                         |
| `EVAL-DYN-001`  | `P0` / `P1` | Dynamicism Equivalence & Freshness Accuracy                                          | **`>= 95%`** calibration; **`>= 95%`** P/R freshness |
| `EVAL-LAT-001`  | `P0` / `P1` | Performance (`15`-ex / `1,000`-session / `500`-ex) & Fault-Fallback Reliability      | p95 **`<= 150 ms`**; fallback **`100%`**             |
