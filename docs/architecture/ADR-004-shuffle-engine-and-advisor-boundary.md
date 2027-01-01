# ADR-004: Shuffle Engine & Pluggable `ShuffleAdvisor` Boundary

| Field | Value |
| --- | --- |
| **ADR ID** | `ADR-004` |
| **Title** | Shuffle Engine & Pluggable `ShuffleAdvisor` Boundary |
| **Status** | Accepted (`P0` Paradigm 1; `P1` `TBD` Post-`P0`) |
| **Date** | `2027-01-01` |
| **Resolves** | `OD-04` (`docs/BRD.md` §10.2) |
| **Primary Evidence** | `RES-002` — [`docs/research/model-architecture-eval.md`](../research/model-architecture-eval.md) |
| **Related Documents** | [`docs/BRD.md`](../BRD.md) (`BRD-001 v1.4.0`), [`ADR-001`](./ADR-001-platform-navigation-storage-backend-seam.md), [`ADR-002`](./ADR-002-exercise-catalog-media-pipeline.md), [`ADR-003`](./ADR-003-dynamicism-engine-and-prng.md), [`RES-001`](../research/starter-routines-catalog.md), [`RES-003`](../research/dynamicism-metric-design.md) |
| **Governs** | `FR-SHF-001`–`010`, `FR-DAT-003`, `NFR-PERF-002`, `NFR-PERF-003`, `NFR-SAFE-001`, `NFR-SAFE-002`, `NFR-SEC-002`, `NFR-SEC-003`, `EVAL-SAFE-001`–`EVAL-LAT-001` |
| **Adjacent Context** | `FR-RTN-003`, `FR-DYN-003`, `NFR-PERF-005`, `NFR-REL-001`, `NFR-SEC-001`, `NFR-PLAT-001`, `NFR-PLAT-002`, `NFR-PLAT-004` |
| **Target Specs** | `specs/00-foundation-platform/` (interface skeleton), `specs/06a-manual-shuffle/` (`P0`), `specs/07-model-intelligence-layer/` (`P1`, gated post-`P0`) |

---

## 1. Context & Drivers

Workout Shuffler's core differentiator is one-tap **Manual Shuffle** (`FR-SHF-001`) paired with a clean whole-workout diff (`FR-SHF-006`) and honest cross-shuffle effort tracking via Dynamicism (`FR-DYN-002`). Selecting a valid, fresh workout shuffle is a **bounded combinatorial selection problem**, *not* an open-ended text-generation task:

- **Bounded Problem Dimensions**: At most `S <= 15` routine slots, `K <= 10` pre-filtered allowlisted candidate exercises per unlocked slot, `C <= 500` total catalog exercises (`C_P0 = 97` in `v1.0.0` per `RES-001`), and `H <= 1,000` historical sessions (sliced to a rolling 6-week / 12-session window per `FR-SHF-005`).
- **Hard Install-Size Ceiling (`NFR-PERF-005`)**: Total `P0` app install size MUST remain **`<= 150 MB`** (with `~39.5–70 MB` already occupied by the Expo/RN runtime, seed database, and `C_P0 = 97` media baseline per `RES-001` §6.2; compare Strong `~156 MB`, JEFIT `~319 MB`, Hevy `~337 MB`, and Google Play's `200 MB` base-app cap).
- **Zero Prose Rationales (`FR-SHF-006`)**: The Shuffle Diff Preview shows changed, locked, and kept rows plus muscle-group volume deltas — **zero** per-pair rationale essays. Any architecture paying compute or token cost to generate natural-language sentences in the shuffle hot path provides zero product value.
- **Zero Mode Pickers & Zero BYOK / User Toggles (`FR-SHF-001`, `FR-SHF-009`, `FR-DAT-003`, `NFR-SEC-002`)**: There is one unified **Shuffle** button (governed by the `Conservative` / `Balanced` / `Adventurous` intensity control) — no user-selected shuffle modes, no end-user model picker, no AI on/off toggle, and no client-facing API-key / BYOK screen.
- **Scope Guardrails (`BRD-001 v1.4.0`)**: Inputs, features, and advisor payloads exclude hardware-profile filters, contraindication/exclusion lists, per-set classification tags, lifting-cadence/cue metadata, template archiving, user-selected shuffle modes, per-pair prose rationales, and BYOK/end-user model toggles.
- **Offline Gym Reliability & Cross-Engine Determinism (`NFR-REL-001`, `NFR-SAFE-002`, `NFR-PLAT-002`)**: `P0` runs 100% offline with zero login and zero telemetry (`NFR-SEC-001`). Identical inputs MUST produce byte-identical outputs across Node.js CI, iOS Hermes, Android Hermes, and the planned `v2.0` Node/TypeScript backend.
- **Cross-Platform Parity (`NFR-PLAT-001`)**: Single React Native + Expo + TypeScript (`strict: true`) codebase supporting iOS `>= 15.0` and Android `>= API 26`, including older `3–4 GB` RAM devices.

---

## 2. Decisions

### 2.1 `P0` (`v1.0.0`) — Paradigm 1 Confirmed: Pure-TS Deterministic Engine

`P0` ships **Paradigm 1** (pure TypeScript in `src/domain/shuffle/`, zero React Native/Expo/SQLite/HTTP imports per `NFR-PLAT-002`, `0 MB` binary delta, `0` network calls, `USD 0.0000 / 1K` shuffles):

1. **Weighted Substitution Graph & Recency Anti-Repetition (`FR-SHF-005`)**:
   - Candidate allowlists filter strictly over curated `substitutionEdges` (`variation`, `equivalent`, `regression`, `progression`), primary/secondary muscle overlap, `movementPattern` compatibility, and `mechanics` / `laterality` / `loadType` parity.
   - Rolling history scan extracts the **last 6 weeks / 12 sessions** (whichever bounds the active recency window) and applies exponential recency decay penalizing recently performed exercises (any exercise performed in the last 2 sessions ranks strictly below an equivalent unused option on biomechanics ties).
   - `P1` hook: `dynamicismSignals` (`freshnessBand` from `FR-DYN-003`) increases swap priority on `low`-freshness / long-unshuffled slots without changing the unified **Shuffle** UX.
2. **Quantified Intensity Change Budgets (`FR-SHF-002`)**:
   - **`Conservative`**: Swap `<= 35%` of unlocked slots (min `1` when unlocked `>= 1` and feasible); prefer `variation` edges; rep-range shift `<= ±2` reps; preserve overall ordering.
   - **`Balanced` (default)**: Swap `40%–70%` of unlocked slots; allow `variation` and `equivalent` edges; rep-range shift `<= ±4` reps; minor same-tier ordering shifts allowed.
   - **`Adventurous`**: Swap `70%–100%` of unlocked slots; allow broader equivalents matching primary muscles; rep-range shift up to `±6` reps; ordering variance allowed (plus `P1` `FR-RTN-003` superset swaps).
3. **In-Preview Locks, Fingerprint Avoidance & Silent Retention (`FR-SHF-003`, `FR-SHF-006`, `FR-SHF-010`)**:
   - Slots in `lockedSlotIds` (from editor `isLockedByDefault` or toggled mid-preview) are excluded from candidate pools and copied verbatim (exercise ID, sets, reps, rest).
   - **Shuffle Again** derives a new deterministic seed and passes `avoidProposalFingerprints` to penalize repeating prior diffs while keeping preview locks fixed.
   - **Silent Retention (`FR-SHF-010`)**: If `allowlist[i]` is empty (all compatible substitutes are already active or locked), slot `i` silently retains its original exercise — zero crashes, zero infinite loops, zero duplicates, and zero warning banners.
4. **Deterministic Seeding (`ADR-003`, `OD-07`, `NFR-SAFE-002`)**:
   - Uses `fnv1a32(seedString)` + `mulberry32(state)` (strictly `Math.imul` and unsigned `>>> 0` shifts) exclusively for tie-breaking and weighted top-`K` sampling.
   - `Math.random()`, `Date.now()`, and nondeterministic iteration order are banned inside `src/domain/shuffle/`.
5. **Beam Search (`B = 32`) + 2-Opt Local-Search Refinement**:
   - Executes `O(C)` movement-pattern bucket pre-filtering → top-`K = 10` scored allowlist per unlocked slot → **beam search (`B = 32`) using parent-pointer backtracking** (no per-expansion visited-set array cloning) → **2-opt refinement** (2 passes: single-slot re-selection + pairwise same-pattern ordering swaps).
6. **Shared Deterministic `ConstraintValidator` (`src/domain/shuffle/validator.ts`, `FR-SHF-004`, `NFR-SAFE-001`)**:
   - Both the `P0` deterministic path and any future `P1+` model-assisted path MUST execute the exact same validator module:

| Check Tier | Invariant | Enforcement & Behavior |
| --- | --- | --- |
| **Hard (`100%`)** | **Catalog Validity** | Every `proposedExerciseId` exists in the active catalog (local `P0`; local + online `P1`). |
| **Hard (`100%`)** | **Zero Duplicates** | No exercise ID appears more than once (except intentionally duplicated locked slots). |
| **Hard (`100%`)** | **Locked Slot Integrity** | Zero mutations (ID, sets, reps, rest) to any slot in `lockedSlotIds`. |
| **Soft (Warning)** | **Primary Muscle Volume** | Each original primary muscle group stays within `±20%` or `±1` working set (whichever is wider) when feasible; emits structured `warnings[]` otherwise. |
| **Soft (Warning)** | **Comparable Effort / Dynamicism** | Overall proposed effort / Dynamicism estimate remains comparable to original (especially for `P1` `FR-RTN-003` superset swaps). |
| **Soft (Warning)** | **Ordering Heuristic** | `compound` exercises precede `isolation` exercises unless overridden by locked slots. |

Hard violations NEVER reach the UI: any candidate failing a hard check triggers silent fallback to the validated deterministic proposal.

### 2.2 Compute Budget Evidence (`RES-002` §3.2.1)

Exhaustive brute force over `S = 15` slots × `K = 10` candidates is `K^S = 10^15` combinations — intractable in *any* language (even C/Rust at `10^9` states/sec takes `~11.6 days` per tap). Constrained search reduces worst-case work to:

- **Complexity**: `O(C + S · B · K)` ≈ `500 + 15 × 32 × 10 = 5,300` candidate evaluations (`~50K–150K` scalar arithmetic ops).
- **Exact Beam Expansions**: Because slot 0 starts with `1` beam and slot 1 produces at most `K = 10` beams, `S = 15, K = 10, B = 32` executes exactly **`10 + 100 + 13 × 320 = 4,270`** beam expansions.

**Verified Node.js `v22.23.5` (V8) Inline Micro-Benchmark** (`RES-002` §3.2.1; `S = 15` unlocked slots, `C = 500` catalog, `H = 1,000` unsorted sessions, `200` measured iterations after `50` warmup runs; `4 vCPU Intel(R) Xeon(R) @ 2.30 GHz`, `15 GiB RAM`):

| Runtime / Implementation | `p50` | `p95` | `p99` | Min / Max (Mean) | Headroom vs. `NFR-PERF-002` (`150 ms` p95) |
| --- | :---: | :---: | :---: | :---: | :---: |
| **Node `v22.23.5` (V8) — Parent-Pointer Beam + 2-Opt** | **`1.477 ms`** | **`4.266 ms`** | **`5.806 ms`** | `1.262` / `6.070 ms` (`1.756 ms`) | **`35.2×`** faster |
| **Mobile Hermes Estimate (`3–5×` V8, conservative)** | `~4.4–7.4 ms` | **`~12.8–21.3 ms`** | `~17.4–29.0 ms` | — | **`7.0×–11.7×`** headroom |
| *Rejected naive prototype (`Uint8Array` clone/expansion)* | *`12.048 ms`* | *`17.584 ms`* | *`37.384 ms`* | *`~2.1 MB` GC/shuffle* | *`~8×` slower p50; GC churn* |

- **Implementation Mandate**: `src/domain/shuffle/` MUST use parent-pointer backtracking inside beam search to eliminate per-expansion typed-array cloning.
- **Benchmark Caveat**: Numbers reflect synthetic domain fixtures (no SQLite I/O or RN UI rendering). Typical 6–10 slot routines execute faster; real iOS and Android Hermes device timings MUST be verified in `EVAL-LAT-001` when `specs/06a-manual-shuffle/` lands.

### 2.3 Rust / Native JSI / WASM Rejected for `P0` and `P1`

Native solvers (`UniFFI`, JSI, or WASM) are **explicitly rejected** for `P0` and `P1` mobile shuffling:

- **Zero User-Perceptible Gain**: Reducing a `~5–21 ms` local solve to `~0.5–1 ms` is imperceptible against human tap perception and fits inside one `16.7 ms` 60 fps frame at `p50`.
- **Breaks `NFR-PLAT-002`**: Introduces a second language and parity test suite, shattering the single pure-TS `domain` package shared across RN mobile, Node CI Vitest/`fast-check`, and the `v2.0` Node backend.
- **FFI & Footprint Tax**: Adds **`~0.5–2 ms`** FFI/JSI marshaling overhead (nearly matching the entire TS solve), **`+2–8 MB`** native binaries per ABI (eating into `NFR-PERF-005` `<= 150 MB`), Cargo/NDK/Xcode cross-compilation CI overhead, native debugging friction, and breaks Expo Go compatibility.
- **When to Revisit**: Only if a future `v2.0+` server solves multi-week periodized mesocycle ILP / CP-SAT schedules across high concurrent QPS.

### 2.4 `P1` Service Layer Framing (Product Agility, Never CPU Relief)

- **Not for Compute Speed**: Offloading deterministic shuffling to a remote server for CPU performance backfires — cellular 4G RTT + TLS/JSON (`80–250 ms`) is **`10×–50×` slower** than local pure TS and fails offline gym basements (`NFR-REL-001`).
- **Reserved for Agility**: A `P1+` / `v2.0` service layer exists strictly for **product & ops agility** — updating substitution graphs and ranking weights without App Store/Play Store releases, running controlled A/B experiments, cross-device sync, and proxying any hosted advisor API keys server-side (`NFR-SEC-002`).
- **Already Architected**: `NFR-PLAT-004` (`ADR-001`) exposes the async, JSON-serializable `ShuffleService` boundary now, while keeping local pure-TS compiled for instant offline execution and silent fallback.

| Dimension | Pure TS Local (`P0` Confirmed) | Rust / Native JSI / WASM | `P1` Service Layer (Remote API) |
| --- | --- | --- | --- |
| **Compute Latency (`S=15, C=500, H=1000`)** | `1.5–4.3 ms` V8 / `~4–21 ms` est. Hermes | `~0.2–1 ms` core + `~0.5–2 ms` FFI | `~1–3 ms` server + **`80–250 ms` 4G RTT** |
| **Offline Gym Support (`NFR-REL-001`)** | **100% offline** | 100% offline | **No** (requires local TS fallback) |
| **Binary Size Delta (`NFR-PERF-005`)** | **`0 MB`** | `+2–8 MB` / ABI | `0 MB` client |
| **Code Sharing (`NFR-PLAT-002`)** | **Single TS `domain`** | Breaks TS-only sharing | Reuses TS `domain` on Node backend |
| **Server-Side Agility / Secrets / A/B** | App release required | App release required | **Instant** (flags, weights, proxy keys) |
| **CI / Build Complexity** | **Minimal** (Expo Go compatible) | High (Cargo + NDK + Xcode) | Medium (API infra + rate limits) |
| **Verdict** | **WIN (`P0` + local fallback)** | **Reject (`P0`/`P1`)** | **Defer to post-`P0`/`v2.0` agility only** |

### 2.5 Explicitly Rejected Model Classes (`RES-002` PO Sign-Off `2027-01-01`)

| Model Class | Quantitative Evidence (`RES-002` §§4.3–4.5, 5) | Primary Disqualifier |
| --- | --- | --- |
| **Bundled 1B–4B On-Device SLMs** (Paradigm 4a) | `Gemma 3 1B Q4`: `~640–965 MB` (**`4.3×–6.4×`** cap); `Qwen3 1.7B Q4`: `~1.04–1.37 GB` (**`6.9×–9.1×`**); `Gemma 4 E4B` / `Phi-4-Mini` / `Qwen3-4B Q4`: `~2.24–2.97 GB` (**`14.9×–19.8×`**); RAM `1.1–4.2 GB`; TTFT `0.9–2.4 s` (`~2–12 s` total); `LiteRT-LM` tool-call `91%` iOS vs `32%` Android. | Destroys `NFR-PERF-005` (`<= 150 MB`), OOM-kills `3–4 GB` phones, thermal throttling, breaks Expo Go, export fragility. |
| **OS-Only Flagship APIs as Primary** (Paradigm 4b) | `Apple Foundation Models` (iOS 26+ Apple Intelligence only; `1–7%` false refusals — risks terms like "skull crusher"/"deadlift"); Android `ML Kit Decisions API` (`1.0.0-alpha1`, foreground-only, Gemini Nano 4 only — Galaxy S23 unsupported). | Fails `NFR-PLAT-001` parity across iOS `>= 15.0` and Android `>= API 26`. Revisit only in 2028+ as optional pre-proxy tier. |
| **Client-Side ONNX Embedding Runtime** (Paradigm 3b) | `all-MiniLM-L6-v2` INT8 (`~22 MB`) + ONNX Runtime Mobile (`~8 MB`) + store/RN bridge = **`~30–37 MB`** (20%–25% of `150 MB` cap). Note: Apple built-in embedding scored `0.135` nDCG@10 on SciFact. | Unnecessary bloat and native prebuild for a closed `120–500` catalog (`FR-LIB-003` is `P2`). Build-time precomputed FP16 vectors cost only `90–375 KB`. |
| **Generative Cloud LLMs in Hot Path** (Paradigm 5) | Jan 1, 2027 standard rates (`1,200 in / 250 out`): `gpt-6-luna` / `claude-haiku-5-5` **`USD 0.2450/1K` (`4.86×` Jev)**; `luna` +800 reasoning **`USD 0.6450/1K` (`12.80×`)**; `gemini-3.8-flash` **`USD 3.6750/1K` (`72.92×`)**; `gpt-6.2-sol` / `claude-sonnet-5-6` **`USD 4.9000/1K` (`97.22×`)**; `claude-opus-5-6` **`USD 9.8000/1K` (`194.44×`)**; `gpt-6.3-astra` **`USD 19.6000/1K` (`388.89×`)**. Latency `1.0–16.4 s`; borderline flip rates `6.2%–34.8%`. | Cost, latency, thinking-token variance, schema/hallucination risk, and model-retirement churn (Dec 2026 `GPT-5`/`Gemini 2.5` retirements, Jan 1, 2027 `Gemini 3.8/3.6 Flash` `2×` jump). Allowable *only* offline for editorial/CI catalog curation. |

### 2.6 `P1` Advisor Status — `TBD` (Deferred Post-`P0` Evaluation)

The `P1` intelligence-layer paradigm is **NOT locked yet (`TBD`)**. After `P0` ships, the team will review real `Accept` vs. *Shuffle Again* behavior and observed substitution-quality gaps before deciding whether to stay on tuned Paradigm 1 (with server-side graph/weight tuning) or promote a `ShuffleAdvisor`.

#### Transport-Agnostic Contract Defined Now (`src/domain/shuffle/advisor.ts`)

Defined immediately in `00-foundation-platform` with **zero** RN, Expo, HTTP, or vendor SDK imports (`NFR-PLAT-002`, `NFR-PLAT-004`). In `P0`, the deterministic adapter is wired directly (`0` network calls, `0` model calls, `engineSource = 'deterministic'`, zero user toggles, zero BYOK):

```ts
// Implements: FR-SHF-004, FR-SHF-009, FR-SHF-010, NFR-PLAT-002, NFR-PLAT-004, NFR-SEC-003

export type AdvisorEngineSource =
  | 'deterministic'
  | 'model_assisted'
  | 'deterministic_fallback';

export type AdvisorFallbackReason =
  | 'disabled_by_config'
  | 'offline'
  | 'timeout'
  | 'http_error'
  | 'rate_limited'
  | 'malformed_response'
  | 'out_of_allowlist'
  | 'constraint_violation';

export interface SlotCandidateSet {
  readonly slotId: string;
  readonly originalExerciseId: string;
  readonly allowedCandidateIds: readonly string[]; // Pre-filtered; excludes locked/active IDs
  readonly targetSets: number;
  readonly repRangeMin: number;
  readonly repRangeMax: number;
  readonly restSeconds: number;
  readonly freshnessBand?: 'high' | 'normal' | 'low'; // P1 FR-DYN-003
  readonly eligibleSupersetPairs?: ReadonlyArray<readonly [string, string]>; // P1 FR-RTN-003
}

export interface AdvisorInput {
  readonly requestId: string;                  // UUID v4
  readonly createdAt: string;                  // ISO-8601 UTC
  readonly seed: string;
  readonly intensity: 'conservative' | 'balanced' | 'adventurous';
  readonly lockedSlotIds: readonly string[];
  readonly slots: readonly SlotCandidateSet[]; // Unlocked slots w/ >= 1 valid candidate
  readonly recentExerciseIds: readonly string[]; // Rolling 2-session IDs only (no PII)
  readonly avoidProposalFingerprints: readonly string[];
  readonly sanitizedRoutineLabel?: string;     // Omitted by default; stripped & capped if sent
}

export interface SlotProbabilityDecision {
  readonly slotId: string;
  readonly choiceProbabilities: Readonly<Record<string, number>>; // Keys strictly subset of allowedCandidateIds
  readonly recommendSupersetProb?: number;     // Noul P(true) for P1 FR-RTN-003
  readonly selectedSupersetPair?: readonly [string, string];
}

export interface AdvisorOutput {
  readonly advisorModelId: string;             // e.g., 'deterministic-v1' or 'jev-1.16.0'
  readonly decisions: readonly SlotProbabilityDecision[];
  readonly coherenceScore?: number;            // Normalized [0, 1] Score primitive
  readonly latencyMs: number;
}

export interface ShuffleAdvisor {
  readonly id: string;
  advise(input: AdvisorInput, signal: AbortSignal): Promise<AdvisorOutput>;
}
```

#### Leading Shortlisted Candidate — Paradigm 6 (Hybrid + TypeSafe `jev-1.16.0` LTSafe)

If post-`P0` data warrants an upgrade, **Paradigm 6** (`4.512 / 5.00` weighted matrix score, #1 quality upgrade at `4.5 / 5.0`, vs. Paradigm 1 `4.590` and Paradigm 2 `4.293`) leads evaluation:

- **Mechanism**: Local deterministic allowlist + `FR-SHF-010` silent retention → selective escalation (`~40%` complex taps: `Balanced`/`Adventurous` with `>= 3` unlocked slots, `low`-freshness lifts, or `FR-RTN-003` superset eligibility; `~60%` `Conservative`/single-slot/offline stay local deterministic) → **TypeSafe `jev-1.16.0` LTSafe** via first-party backend proxy `/v1/shuffle/advise` → pure-TS bipartite **Collision Resolver** (`U[i, c] = log(P_i(c) + eps)`, greedy argmax or exact Hungarian in `< 0.5 ms`) → shared **`ConstraintValidator`**.
- **Economics (Verified `2027-01-01` Standard Rates)**: **`USD 0.0202 / 1K`** (`USD 20.16 / 1M`) at 40% selective escalation to **`USD 0.0504 / 1K`** (`USD 50.40 / 1M`) at 100% online (`1,200` input tokens, output free; US-only `api.us.typesafe.ai` `1.1×` = `USD 0.0554 / 1K`). Backup failover vendor: Google `gemini-decision-2` (`USD 0.10 / 1M` = `USD 0.1200 / 1K`).
- **Stability & Lifespan**: 24-month LTSafe guarantee through Dec 16, 2028; `Choice` / `Score` / `Noul` typed schema prevents invalid-ID hallucination; `1.2%` mean / `3.8%` worst test-retest flip rate; instruction-hierarchy security training; Zero Data Retention (ZDR) DPA confirmation required prior to production traffic.
- **Locked `NFR-PERF-003` Latency & Privacy SLA** (for any `P1` cloud decision advisor):
  - Hard client `AbortController` timeout: **`<= 1.0 s` (`1,000 ms`)**; instant silent `deterministic_fallback` on fault. *(Because generative SLMs/LLMs are rejected, the `6.0 s` generative cap in `BRD-001` does not apply unless ever reopened.)*
  - `FR-DAT-003` Settings disclosure required before enabling outbound calls (enumerating structural IDs, target sets/reps/rest, `freshnessBand`, `intensity`, and fingerprints; zero PII, zero free-text notes by default, zero historical raw weights, zero device IDs).
- **Promotion Gates (`RES-002` §8.3 — ALL Mandatory Before `P1` Production Rollout)**:

| Gate | Mandatory Threshold (vs. `P0` Deterministic Baseline) | Action If Failed |
| --- | --- | --- |
| **Safety & Fault Fallback** | `EVAL-SAFE-001 = 100%` AND fault-injection fallback = `100%` across all 6 fault classes | Hard block |
| **Core Eval Gates** | `EVAL-BAL-001 >= 95%`, `EVAL-NOV-001 >= 90%`, `EVAL-ORD-001 >= 95%`, `EVAL-DYN-001 >= 95%` | Block promotion |
| **Meaningful Lift** | Blind pairwise win rate **`>= 58%`** (or `>= 10 pp` lift on `FR-RTN-003` superset / multi-slot synergy; paired McNemar `p < 0.05`, 10K-resample bootstrap 95% CI, `N >= 50` human-graded pairs) | **Keep `P0` deterministic** |
| **Latency SLA** | Realized end-to-end **`p95 <= 800 ms`** (incl. cellular RTT; hard cutoff `1,000 ms`, `< 5%` fallback on healthy 4G/LTE) | Tune escalation / region |
| **Cost Ceiling** | Realized billed cost **`<= USD 0.15 / 1,000 shuffles`** | Tighten tokens / escalation ratio |
| **Stability** | Test-retest worst-slot flip rate **`<= 10%`** across borderline swaps (5 repeats, unique `requestId`s) | Re-tune criteria |

- **Offline Eval Judge Recommendation**: Pair deterministic PR blockers with **Jev `jev-1.16.0`** (`USD 0.0588 / 1K` eval cases, `1.2%` mean flip rate) as nightly semantic judge, cross-checked against an independent vendor (`gemini-decision-2` or `claude-sonnet-5-6`) plus blinded human review to eliminate self-bias.
- **Post-`P0` Operational Decisions Still Open**: (1) escalation ratio `40%` vs `100%`, (2) US-only residency (`+10%`), (3) `~2–4 hr` human grading budget for `50–60` golden pairs, and (4) hosting of stateless `/v1/shuffle/advise` aligned with `ADR-001` `v2.0` backend stack.

### 2.7 `v2.0` Long-Term Option — Distilled Pure-TS Ranker (Paradigm 3a)

Once opted-in `v2.0` backend telemetry accrues **`>= 10K–50K`** real `Accept` / *Shuffle Again* / `Cancel` / session-adherence events (solving the Day-1 cold-start gap):

- Train a **`LightGBM` / GBDT** learning-to-rank ensemble on pure-domain features (edge relationship, Jaccard muscle overlap, `laterality`/`mechanics`/`loadType` parity, `freshnessBand`, recency, intensity, `estimatedEffortDeltaPct`, fingerprint distance, slot order, superset ratio, accept/cancel priors).
- Export as a **`~50–150 KB`** pure-TS decision-tree array paired with CI-precomputed **`375 KB` FP16** embeddings (`500 ex × 384d × 2 B`; `90 KB` for `120` ex) — total **`< 0.5 MB`**.
- Recovers **`< 5 ms`** local/Node pure-TS execution (`NFR-PLAT-002`), **`USD 0 / 1M`** shuffles, 100% offline execution, and zero vendor dependency. Retain Jev (or LTSafe successor) solely for cold-start newly added exercises, `FR-RTN-003` exploration, and offline `evals/` judging.

---

## 3. Shared Safety & Fault-Fallback Envelope

```mermaid
flowchart TD
    A["ShuffleRequest (routineSnapshot, historyWindow, dynamicismSignals, intensity, lockedSlotIds, seed)"] --> B["Pure-TS Pre-Filter & Allowlist Builder (FR-SHF-002/003/005)"]
    B --> B1["Empty allowlist[i]? Retain Original Silently (FR-SHF-010)"]
    B1 --> C{"System Flag: Advisor Enabled & Online?"}
    C -- "No (P0 / offline / Conservative fast-path)" --> D["Deterministic Beam Search (B=32) + 2-Opt + fnv1a32/mulberry32 (ADR-003)"]
    C -- "Yes (P1+ backend proxy)" --> E["Sanitize Input (NFR-SEC-003) & Call ShuffleAdvisor (AbortController <= 1.0s)"]
    E -- "Timeout / Offline / 429 / 5xx / Malformed / Out-of-Allowlist" --> F["Silent deterministic_fallback (FR-SHF-009)"]
    E -- "Typed Choice / Score / Noul Probabilities" --> G["Pure-TS Bipartite Collision Resolver (Zero Duplicates, Compound-First)"]
    F --> D
    D --> H["Shared Deterministic ConstraintValidator (FR-SHF-004, NFR-SAFE-001)"]
    G --> H
    H -- "Hard Violation (Catalog / Duplicate / Lock)" --> F
    H -- "Pass (100% Hard Invariants)" --> I["ShuffleProposal (engineSource, advisorModelId?, warnings[], proposalFingerprint)"]
```

---

## 4. Consequences, Security Controls & Risks

### Positive Consequences
- **`P0` Ships Fast, Lean, & Offline**: `0 MB` ML bloat, `0` vendor spend, `1.5–4.3 ms` V8 (`~13–21 ms` est. Hermes p95), and byte-identical reproducibility across CI, mobile, and `v2.0` backend.
- **Zero Lock-In & Safe Rollout**: `ShuffleAdvisor` and `ShuffleService` decouple callers from execution location and model provider; toggling a single remote flag reverts to `P0` behavior with zero mobile release.
- **Uniform Safety Guarantee**: One `ConstraintValidator` enforces `100%` hard invariants identically across deterministic and model-assisted proposals.

### Negative Consequences & Trade-offs
- **Hand-Tuned `P0` Heuristics**: Paradigm 1 scores `3.2 / 5.0` on swap quality in `RES-002` — greedy/weighted rules can miss subtle whole-workout axial-fatigue or grip-redundancy pairings as catalogs expand to `120–500` exercises (`FR-LIB-005`).
- **`P1` Proxy Ops & Privacy Disclosure (If Promoted)**: Enabling a cloud advisor requires running a thin stateless proxy, managing server-side spend/rate limits, confirming ZDR/no-training DPA terms, and displaying the `FR-DAT-003` Settings disclosure.
- **Vendor Pricing Uncertainty**: TypeSafe explicitly states it cannot prove `USD 0.042 / 1M` pricing is unsubsidized long-term — mitigated by Exit Trigger A (`gemini-decision-2` / open-weights) and the `v2.0` GBDT path.

### Security & Privacy Controls (`FR-DAT-003`, `NFR-SEC-001`–`003`)

| Control | Requirement | Concrete Implementation |
| --- | --- | --- |
| **Zero Telemetry (`P0`)** | `NFR-SEC-001` | `0` outbound network calls, `0` analytics/tracking SDKs, `0` API keys in `P0`. |
| **Zero Client Secrets (`P1+`)** | `NFR-SEC-002`, `FR-DAT-003` | `TYPESAFE_API_KEY` (or backup `GEMINI_API_KEY`) resides strictly in backend proxy secrets; CI static audit asserts zero vendor keys/hostnames in mobile bundle, SQLite, logs, or JSON exports. |
| **Zero PII Egress (`P1+`)** | `FR-DAT-003` | Only catalog IDs, target sets/reps/rest, `freshnessBand`, `intensity`, and fingerprints leave device; never names, emails, free-form workout notes, raw historical weights, device IDs, or timezone timestamps. |
| **Prompt-Injection Defense** | `NFR-SEC-003` | Omit user-authored routine names and notes by default; if included, strip control/delimiter chars and cap to 64 UTF-8 chars. Validate every returned candidate key with strict `Set.has()` against `allowedCandidateIds`. |
| **Timeout, Spend & Rate Limits** | `NFR-PERF-003` | Client `AbortController` cutoff at `1,000 ms`; backend workspace spend caps + per-IP/device rate limiting; ZDR DPA check before production enablement. |

---

## 5. Verification & Eval Gates (`EVAL-SAFE-001`–`EVAL-LAT-001`)

Golden benchmark datasets under `evals/datasets/` (`>= 45` curated scenarios per `BRD-001` §8.4) plus `fast-check` property suites (`>= 1,000` runs per invariant in `specs/06a-manual-shuffle/`) enforce all six hard CI blockers:

| Eval ID | Phase | Metric & Method | Gate Threshold | Enforcement |
| --- | --- | --- | --- | --- |
| `EVAL-SAFE-001` | `P0` | `%` proposals passing catalog validity, zero duplicates, and locked-slot integrity (incl. in-preview locks) | **`100%`** (zero tolerance) | Hard CI Blocker |
| `EVAL-BAL-001` | `P0` | `%` feasible scenarios keeping every original primary muscle within `±20%` or `±1` working set | **`>= 95%`** | Hard CI Blocker |
| `EVAL-NOV-001` | `P0` | At `Balanced`/`Adventurous`: `%` unlocked feasible slots absent from last 2 sessions; mean Jaccard across 3 consecutive *Shuffle Again* calls | **`>= 90%`** novel; mean Jaccard **`>= 0.50`** | Hard CI Blocker |
| `EVAL-ORD-001` | `P0` | `%` shuffled routines ordering `compound` before `isolation` (excl. locked overrides) | **`>= 95%`** | Hard CI Blocker |
| `EVAL-DYN-001` | `P0` (+`P1`) | `P0`: cross-shuffle equivalence pairs within `RES-003` tolerance; `P1`: unshuffled-stall vs. post-shuffle-dip classification | `P0`: **`>= 95%`**; `P1` P/R: **`>= 95% / >= 95%`** | Hard CI Blocker |
| `EVAL-LAT-001` | `P0` (+`P1`) | `P0`: p95 runtime on `S=15 / H=1,000 / C=500` fixture (plus real iOS/Android Hermes check); `P1`: silent fallback across **6 fault classes** (`timeout` at `1,001 ms`, HTTP `500`, HTTP `429`, malformed/truncated JSON, injected foreign exercise ID, prompt-injected label payload) | Deterministic p95 **`<= 150 ms`**; Fault Fallback **`100%`** | Hard CI Blocker |

---

## 6. Exit Triggers & Rollback Plan

1. **Exit Trigger A — Advisor Pricing / Policy Shift**: If TypeSafe raises `jev-1.16.0` (or successor) pricing above **`USD 0.12 / 1M`** input tokens or degrades ZDR/LTSafe terms → swap the single backend `ShuffleAdvisor` adapter to **Google `gemini-decision-2`** (`USD 0.10 / 1M`), or evaluate self-hosted **`OpenDecider-small-td` / `Laya` (Apache 2.0)** once volume exceeds the `5M–10M` shuffles/month GPU breakeven (`RES-002` §6.3: `1× T4` `~5.07M`/mo, `2× T4 HA` `~10.14M`/mo at `USD 0.35/hr`).
2. **Exit Trigger B — OS-Native Decision APIs Mature (2028+)**: If both Apple Foundation Models and Android `ML Kit Decisions API` reach GA across **`> 70%`** of active target devices with zero false-refusal regressions → evaluate an optional pre-proxy local tier behind `ShuffleAdvisor` + `ConstraintValidator`.
3. **Exit Trigger C — Telemetry Distillation (`v2.0`)**: Once opted-in `v2.0` backend logging reaches **`>= 10K–50K`** real interactions → graduate the hot path to **Paradigm 3a** (pure-TS `LightGBM`/GBDT + `<= 375 KB` FP16 embeddings, `< 5 ms`, `USD 0 / 1M`).
4. **Exit Trigger D — Complex Multi-Week Optimization (`v2.0+`)**: Only if future mesocycle auto-periodization introduces multi-week ILP / CP-SAT scheduling at high backend QPS → re-evaluate a native server-side solver (e.g., Rust/C++) strictly behind the backend service layer.
5. **Instant Rollback**: Set remote feature flag `shuffle.advisor.mode = 'deterministic'` — immediate zero-binary rollback to `P0` behavior.

---

## 7. Traceability Summary

| IDs | How `ADR-004` Satisfies / Governs Them |
| --- | --- |
| `OD-04`, `RES-002` | Resolves `OD-04`: `P0` Paradigm 1 confirmed, Rust/native & SLMs/LLMs/client-ONNX rejected, `P1` `TBD` post-`P0` w/ Paradigm 6 shortlisted. |
| `FR-SHF-001`–`006`, `FR-SHF-010` | Unified Shuffle button, intensity budgets, locks, shared `ConstraintValidator`, rolling recency + `fnv1a32`/`mulberry32` determinism, diff/fingerprint avoidance, silent retention. |
| `FR-SHF-007`, `FR-SHF-008` | Orthogonal apply scopes (`P1` `Update Routine` / `Save as New`) consume any valid `ShuffleProposal`; `P2` mid-workout quick swap reuses the same allowlist + `ConstraintValidator`. |
| `FR-SHF-009`, `FR-DAT-003` | System-configured `ShuffleAdvisor` contract (zero user toggles/BYOK), `FR-DAT-003` disclosure, silent `deterministic_fallback`. |
| `FR-RTN-003`, `FR-DYN-003` | Optional `P1` `eligibleSupersetPairs` / `recommendSupersetProb` and `freshnessBand` slots on `AdvisorInput` / `SlotProbabilityDecision`. |
| `NFR-PERF-002`, `NFR-PERF-003`, `NFR-PERF-005` | `1.477/4.266/5.806 ms` V8 (`35.2×` headroom), locked `<= 1.0 s` timeout & `<= 800 ms` p95 cloud SLA, `0 MB` `P0` model footprint. |
| `NFR-SAFE-001`, `NFR-SAFE-002`, `NFR-REL-001` | Shared `ConstraintValidator` (`100%` hard invariants), pure-TS seeded determinism, 100% offline `P0` & fallback. |
| `NFR-SEC-001`–`003`, `NFR-PLAT-001`, `002`, `004` | Zero `P0` telemetry, server-side-only secrets, input sanitization & allowlist checks, OS parity, pure-TS `domain`, async `ShuffleService` seam. |
| `EVAL-SAFE-001`–`EVAL-LAT-001` | Exact thresholds, `fast-check` property suites, 6 fault-injection classes, and `RES-002` §8.3 promotion gates. |
