# Model Architecture Evaluation — Pluggable `ShuffleAdvisor` (`RES-002`)

---

## 1. Document Control & Scope Guardrails

| Field | Value |
| --- | --- |
| **Deliverable ID** | `RES-002` |
| **Document Path** | `docs/research/model-architecture-eval.md` |
| **Status** | Product-Owner Reviewed — `P0` Paradigm 1 Confirmed; `P1` `TBD` Post-`P0` |
| **BRD Baseline** | [`docs/BRD.md`](../BRD.md) `v1.4.0` (`BRD-001`) |
| **Target ADR / Spec** | `ADR-004` (`OD-04`) → `specs/07-model-intelligence-layer/` (`FR-SHF-009`, `FR-DAT-003`) |
| **Covered Requirements** | `FR-SHF-001`–`010`, `FR-RTN-003`, `FR-DAT-003`, `FR-DYN-002`–`004`, `NFR-PERF-001`–`005`, `NFR-REL-001`, `NFR-SAFE-001`–`002`, `NFR-SEC-001`–`003`, `NFR-PLAT-001`–`004`, `EVAL-SAFE-001`, `EVAL-BAL-001`, `EVAL-NOV-001`, `EVAL-ORD-001`, `EVAL-DYN-001`, `EVAL-LAT-001` |
| **Evaluation Date** | `2027-01-01` (pricing and specs verified as of Jan 1, 2027 UTC) |
| **Author** | Research Agent (`model-evaluator`); revised per Product-Owner review (`2027-01-01`) |
| **PO Review Sign-Off** | **Approved (`2027-01-01`)**: Rejected bundled on-device SLMs & generative cloud LLMs; confirmed `P0` ships Paradigm 1 (pure-TS deterministic) without Rust/native solver; **`P1` paradigm marked `TBD`** pending post-`P0` data. |

### Explicit Scope Guardrails (`BRD-001 v1.4.0` Compliance)

Every candidate architecture, JSON schema, feature vector, and evaluation metric in this document strictly honors the approved `v1.4.0` scope:

- **System/Backend-Configured Only**: The `P1+` `ShuffleAdvisor` is controlled exclusively by app/backend deployment configuration (e.g., server feature flag or runtime config). It MUST **never** expose an end-user model picker, AI on/off toggle, or BYOK API-key screen (`FR-SHF-009`, `FR-DAT-003`, `NFR-SEC-002`).
- **Shared Deterministic Safety Gate**: Every advisor output—rule-based or model-assisted—MUST operate strictly over a **pre-filtered candidate allowlist** and pass the exact same pure-TypeScript `ConstraintValidator` (`FR-SHF-004`, `NFR-SAFE-001`), falling back silently to `engineSource = 'deterministic_fallback'` on timeout, HTTP error, malformed output, or invariant violation (`FR-SHF-009`, `FR-SHF-010`).
- **Zero Per-Pair Rationale Prose in `P0`**: The Shuffle Diff Preview displays changed/locked/kept status and muscle-group volume deltas without per-exercise rationale essays (`FR-SHF-006`). Consequently, models receive **no value credit** for free-form text generation inside the shuffle hot path.
- **Zero Removed / Deprecated Concepts**: No `EquipmentProfile` objects, no injury or joint-stress exclusion lists, no `setType` classifiers, no tempo or technique cues, no user-selected shuffle modes, no routine archive/restore, and no end-user BYOK toggles appear anywhere in proposed advisor inputs, outputs, or feature sets.

---

## 2. Executive Summary & Winning Recommendation

**Headline Conclusion**: **Do NOT ship an on-device SLM or a generative cloud LLM for Workout Shuffler.** Workout shuffling is a *bounded combinatorial selection problem* over a small, pre-filtered allowlist (typically 3–10 valid substitutes per slot across 1–15 slots), **not** an open-ended text-generation task. Shipping a 1B–4B quantized SLM destroys the `NFR-PERF-005` (`<= 150 MB`) install-size cap (**~4.3×–19.8×** total install size; weights alone are **4×–19×** the cap), while generative cloud LLMs add avoidable latency, output-token cost, thinking-token variance, and schema/hallucination risk to produce decisions that typed decision models return in one parallel pass with mathematically bounded outputs.

> **Product-Owner Review Sign-Off (`2027-01-01`)**: Agreed to **reject on-device SLMs and generative cloud LLMs** to keep the app lean and focus on strong deterministic substitutions first (`P0` Paradigm 1, pure TypeScript — Rust/native solver not justified; see Section 3.2.1). The `P1` intelligence-layer upgrade is **deferred as `TBD` post-`P0`**, to be re-evaluated using real `P0` Accept vs. *Shuffle Again* behavior and observed substitution-quality gaps.

### Phased Winning Stack for `ADR-004`

| Phase | Active `ShuffleAdvisor` Architecture | Marginal Cost / 1K Shuffles | Typical Latency (p50 / p95) | App Binary Delta | Key Strategic Rationale |
| --- | --- | --- | --- | --- | --- |
| **`P0` (`v1.0.0`)** *(Confirmed)* | **Paradigm 1**: Pure-TS Deterministic Rules + Weighted Substitution Graph | `USD 0.0000` | `~1.5–4.3 ms` V8 / `~4–21 ms` est. Hermes (`<= 150 ms` `NFR-PERF-002`) | `0 MB` | Highest overall matrix score (`4.59 / 5.00`); 100% offline, zero login, zero network, byte-identical across Node V8 & Hermes (`NFR-SAFE-002`). |
| **`P1` (`v1.1.0`)** *(`TBD` Post-`P0`)* | **`TBD — Re-evaluate after P0 release`** *(leading shortlisted candidate: **Paradigm 6 Hybrid** → Deterministic Allowlist + `ConstraintValidator` + **TypeSafe Jev `jev-1.16.0` LTSafe** via backend proxy)* | `USD 0.0202` (40% escalated) to `USD 0.0504` (100% online) *(if Paradigm 6 selected)* | `~100–250 ms` / `<= 1.0 s` cap (`NFR-PERF-003`) *(if cloud advisor enabled)* | `0 MB` | Final `P1` model/paradigm choice deferred until real `P0` Accept vs. *Shuffle Again* data and substitution-quality gaps exist. Paradigm 6 leads shortlisted upgrades (`4.51 / 5.00`, swap quality `>= 4.0`, zero invalid-ID hallucination, 24-month LTSafe through Dec 2028, silent `deterministic_fallback` offline). |
| **`v2.0` (Backend + Scale)** | **Hybrid + Distilled Pure-TS `LightGBM`/GBDT + Precomputed Embeddings** *(keep Jev for cold-start slots, `FR-RTN-003` superset pairs & offline `evals/` judging)* | `USD 0.0000` (local/Node ranker) | `1–5 ms` / `< 25 ms` | `< 0.5 MB` (375 KB FP16 embeddings + ~100 KB trees) | Once opted-in `v2.0` backend telemetry collects `>= 10K–50K` Accept / *Shuffle Again* / Cancel interactions, distill preference ranking into a pure-TS tree ensemble (`NFR-PLAT-002`)—recovering offline speed, zero marginal cost, and zero vendor dependency. |

> **Key Trade-off (If `P1` Selects Paradigm 6 Post-`P0`)**: Adopting Jev `jev-1.16.0` in `P1` would introduce an outbound backend proxy dependency (and `FR-DAT-003` privacy disclosure for anonymized structural IDs), plus a modest API cost (`USD 50.40` per 1,000,000 shuffles at 100% online traffic, or `USD 20.16` per 1M at 40% selective escalation). That trade-off is strictly superior to bundling `0.6–2.8 GB` mobile SLM weights, accepting platform-fragmented OS APIs (`Apple FM` / Android `ML Kit Decisions API`), or paying `4.9×–97×` more for slower generative LLMs. If TypeSafe changes pricing or terms post-LTSafe, the exact same `ShuffleAdvisor` contract swaps cleanly to **Google `gemini-decision-2`** (`USD 0.10/M` input) or self-hosted **Laya 421M** (Apache 2.0) / **JevEmbed-Qwen3-Embedding-0.6B** behind the backend proxy.

---

## 3. Problem Framing, Constraints & Shared Safety Envelope

### 3.1 Why Shuffling Is a Bounded Decision Problem

Given a `ShuffleRequest` (`docs/BRD.md` Section 5.1), the intelligence layer must answer a narrow set of structured questions over a **finite, pre-filtered catalog**:

1. **Per-slot candidate selection**: For each unlocked slot `i`, choose **one** exercise `id` from `allowlist[i]` (typically `3–10` biomechanically compatible exercises not already locked in the routine), respecting intensity budgets (`Conservative`: `<= 35%` slots, `Balanced`: `40–70%`, `Adventurous`: `70–100%`; `FR-SHF-002`).
2. **Cross-slot diversity & flow**: Avoid pairing redundant movement angles (e.g., two nearly identical flat-bench variants) across unlocked slots while honoring compound-before-isolation ordering (`FR-SHF-004`).
3. **Freshness & Dynamicism prioritization (`P1`)**: Upweight swapping long-unshuffled / `low` freshness-band lifts (`FR-DYN-003`, `FR-SHF-005`) and keep recently performed exercises penalized.
4. **Superset introduction / dissolution (`P1`, `FR-RTN-003`)**: Decide whether an unlocked single-lift slot (or adjacent pair) benefits from swapping to a pre-validated superset pair at comparable estimated effort / Dynamicism delta.

**What it is NOT**: It is *not* conversational coaching, *not* free-form workout writing, *not* multi-turn tool calling, and *not* prose rationale generation (`FR-SHF-006`). Any model whose architecture pays compute to decode English sentences token-by-token is paying an unnecessary tax on latency, cost, reliability, and mobile battery.

### 3.2 Hard Requirements Driving Architecture Choice

| Requirement | Constraint | Architectural Consequence |
| --- | --- | --- |
| `NFR-PERF-002` (`P0`) | Deterministic shuffle `<= 150 ms` p95 (15 exercises, 1,000 sessions, 500 catalog) | Local `P0` engine must be zero-network, pure TS, no native ML bridge cold-start. |
| `NFR-PERF-003` (`P1`) | Advisor timeout `<= 1.0 s` (decision classifiers) / `<= 6.0 s` (generative SLMs/LLMs) + silent fallback | Favors single-pass decision models (`70–500 ms`) over autoregressive decoding (`1.5–10+ s`). |
| `NFR-PERF-005` (`P0`) | Total app install size **`<= 150 MB`** (Strong ~156 MB, JEFIT ~319 MB, Hevy ~337 MB; Play base cap 200 MB) | Eliminates self-bundled 1B–4B SLMs (`600 MB–2.8 GB`) and heavily penalizes `> 30 MB` ONNX bundles. |
| `NFR-REL-001` (`P0`) | Zero required network calls in `P0`; graceful gym dead-zone degradation in `P1+` | Local deterministic fallback MUST always remain compiled and instant. |
| `NFR-SAFE-001` (`P0`) | `100%` pass rate on catalog validity, zero duplicates, locked-slot integrity (`EVAL-SAFE-001`) | Every advisor sits strictly inside `Allowlist -> Advisor -> ConstraintValidator`. |
| `NFR-SAFE-002` (`P0`) | Byte-identical deterministic outputs across Node CI, iOS Hermes, Android Hermes, Node backend | Pure-TS deterministic math with seeded PRNG (`OD-07`, e.g., `mulberry32` + FNV-1a). |
| `NFR-SEC-001/002/003` | Zero telemetry in `P0`; server-side-only API keys in `P1`; prompt-injection sanitization & strict schema | No client-embedded API keys; strip/delimit free-text notes & routine names before any model call. |
| `NFR-PLAT-001` (`P0`) | Feature parity across iOS `>= 15.0` and Android `>= API 26` | Rules out OS-exclusive flagship-only APIs as a *sole* intelligence tier. |
| `NFR-PLAT-002/004` (`P0`) | Pure TS `domain` (zero RN/Expo imports); async JSON-serializable service boundaries for `v2.0` backend | Keeps `ShuffleAdvisor` swappable between local, proxy-backed, and future `v2.0` server-side execution. |

### 3.2.1 Combinatorial Compute Budget: Pure TypeScript vs. Rust vs. `P1` Service Layer

> **Product-Owner Question (`2027-01-01`)**: *"How much processing is needed for the combinatorial problem? Would considering doing this on the service layer (`P1`) or using something like Rust make sense?"*

**Short Answer**: **No Rust, and no service-layer offload for CPU performance.** Bounded workout shuffling completes in **~1.5 ms p50 / ~4.3 ms p95** in pure TypeScript on Node.js 22 (**~4–21 ms** conservatively estimated on mobile Hermes) — clearing the `NFR-PERF-002` `<= 150 ms` p95 budget by an order of magnitude. Reserve a `P1+` service layer strictly for **product agility** (server-side weight tuning, A/B testing, secret-bearing advisor API calls, cross-device sync), never for compute relief.

#### 1. Complexity Math (Why Brute Force Is Never Used)

Worst-case `BRD` sizing is `S <= 15` routine slots, `K <= 10` valid candidates per slot drawn from a `C <= 500` exercise catalog, and `H <= 1,000` historical sessions (sliced to a **6-week / 12-session sliding window**, `FR-SHF-005`):

- **Exhaustive brute force (`K^S`)**: `10^15` combinations — intractable in *any* language (even C/Rust at `10^9` states/sec would take `~11.6 days` per tap) and completely unnecessary for gym substitutions.
- **Practical constrained search (Pre-Filter + Beam Search `B = 24–32` or Greedy + 2-Opt Local Search + `ConstraintValidator`)**:
  - Worst-case complexity is **`O(C + S · B · K)`** ≈ `500 + 15 × 32 × 10 = 5,300` candidate evaluations (plus scanning the sliding history window), totaling roughly **`~50K–150K` scalar arithmetic ops** per shuffle.
  - Because slot 0 starts with `1` beam and slot 1 has at most `K = 10` beams, an exact `S = 15, K = 10, B = 32` beam search performs **`10 + 100 + 13 × 320 = 4,270`** beam expansions — trivially small for a modern JS engine.

#### 2. Measured Pure-TS Micro-Benchmark (Node.js 22 V8)

An inline synthetic micro-benchmark (`node -e`, zero repo script files left behind) exercised the full worst-case pipeline with **15 unlocked slots**, **500 catalog exercises**, **1,000 historical sessions** (full unsorted array scan → 6-week / last-12 window + exponential recency decay), `O(C)` movement-pattern bucket pre-filtering, top-`K = 10` allowlist scoring (`mulberry32` PRNG), **beam search (`B = 32`, `4,270` expansions)** with parent pointers, **2-opt local-search refinement** (2 passes: single-slot re-selection + pairwise same-pattern ordering swaps), and a full **`ConstraintValidator`** pass across **`200` measured iterations** after `50` warmup runs:

| Runtime / Environment | `p50` | `p95` | `p99` | Min / Max (Mean) | Headroom vs. `NFR-PERF-002` (`150 ms` p95) |
| --- | :---: | :---: | :---: | :---: | :---: |
| **Node.js `v22.23.5` (V8) — Measured** | **`1.477 ms`** | **`4.266 ms`** | **`5.806 ms`** | `1.262` / `6.070 ms` (`1.756 ms`) | **`35.2×`** faster than `150 ms` |
| **Mobile Hermes Estimate (`3–5×` V8, conservative)** | `~4.4–7.4 ms` | `~12.8–21.3 ms` | `~17.4–29.0 ms` | — | **`7.0×–11.7×`** headroom (p50 single-digit ms) |

- **Allocation / GC Note**: A naive prototype cloning a `500`-byte `Uint8Array` visited-set on every beam expansion (`~2.1 MB` transient garbage/shuffle) still cleared `150 ms` on V8 (`p50 = 12.048 ms`, `p95 = 17.584 ms`, `p99 = 37.384 ms`), confirming that using parent-pointer backtracking (zero per-expansion array cloning) eliminates `~8×` GC overhead and keeps `src/domain/shuffle/` comfortably in single-digit ms.
- **Hardware & Synthetic Disclaimer**: Measured on a dedicated Linux VM (`4 vCPU Intel(R) Xeon(R) CPU @ 2.30 GHz`, `15 GiB RAM`, Node `v22.23.5`) with synthetic exercise/session fixtures (no SQLite I/O or RN UI rendering). Typical 6–10 slot gym routines run even faster. Real iOS and Android Hermes device timings MUST be verified in `EVAL-LAT-001` once `specs/06a-manual-shuffle/` lands.

#### 3. Verdicts: Rust vs. `P1` Service Layer

- **Rust (`UniFFI` / JSI / WASM) Verdict — NOT justified for `P0`/`P1` mobile**:
  - Pure TS already clears `NFR-PERF-002` (`<= 150 ms`) by **`~10×–35×`+** (`p50` single-digit ms on Hermes estimate; `~35×–100×` on V8). Speeding a `~5 ms` solve to `~0.5 ms` is imperceptible to a human tapping a button (frame budget is `16.7 ms` at 60 fps).
  - Breaks **`NFR-PLAT-002`** (single pure-TS `domain` package shared across React Native mobile, Vitest Node CI, and future `v2.0` Node backend) by introducing a second language and parity test surface.
  - Adds cross-compilation CI/toolchain complexity (NDK/Cargo/Xcode), native-bridge debugging friction, **`~0.5–2 ms` FFI/JSI marshaling overhead** (nearly matching the entire TS solve!), and **`+2–8 MB` native binaries per ABI** — eating into `NFR-PERF-005` (`<= 150 MB`).
  - *When to revisit*: Only if a future `v2.0+` backend ever solves **multi-week periodized mesocycle ILPs / CP-SAT** schedules across thousands of concurrent users at high QPS.
- **`P1` Service Layer Verdict — NO for CPU performance; YES solely for product agility post-`P0` / `v2.0`**:
  - Offloading deterministic search for "speed" **backfires**: typical gym cellular RTT (`80–250 ms` TLS/JSON) is **`10×–50×` slower** than local pure TS and fails offline gym basements (`NFR-REL-001`).
  - Valid reasons to route via a service layer post-`P0`/`v2.0` are strictly **product & ops agility**: server-side weight/substitution-graph tuning without App Store review cycles, controlled A/B experiments, cross-device sync, and holding secret API keys for any hosted advisor (e.g., TypeSafe Jev if selected for `P1`).
  - That path is **already architected** via **`NFR-PLAT-004`** (async, JSON-serializable `ShuffleService` boundary), while keeping local pure-TS compiled for instant offline execution and silent fallback.

#### 4. Side-by-Side Comparison

| Dimension | Pure TS Local (`P0` Confirmed) | Rust / Native JSI / WASM | `P1` Service Layer (Remote API) |
| --- | --- | --- | --- |
| **Compute Latency (`S=15, C=500, H=1000`)** | `~1.5–4.3 ms` V8 / `~4–21 ms` est. Hermes | `~0.2–1 ms` core + `~0.5–2 ms` FFI | `~1–3 ms` server CPU + **`80–250 ms` cellular RTT** |
| **Offline Gym Support (`NFR-REL-001`)** | **100% offline** | 100% offline | **No** (requires local TS fallback) |
| **Binary Size Delta (`NFR-PERF-005`)** | **`0 MB`** | `+2–8 MB` per ABI | `0 MB` client |
| **Code Sharing (`NFR-PLAT-002`)** | **Single TS `domain`** (RN + CI + Node) | Breaks TS-only sharing; dual impl/bindings | Reuses TS `domain` on Node backend |
| **Server-Side Agility / Secrets / A/B** | App release required | App release required | **Instant** (feature flags, API keys, sync) |
| **CI / Build Complexity** | **Minimal** (Expo Go compatible) | High (Cargo + NDK + Xcode prebuild) | Medium (API infra + auth/rate limits) |
| **Verdict** | **WIN for `P0` & local fallback** | **Reject for `P0`/`P1`** | **Defer to post-`P0`/`v2.0` agility only** |

### 3.3 Shared Deterministic Safety Envelope

```mermaid
flowchart TD
    A["ShuffleRequest (routineSnapshot, historyWindow, dynamicismSignals, intensity, lockedSlotIds, seed)"] --> B["Pure-TS Pre-Filter & Candidate Allowlist Builder (FR-SHF-002/003/005)"]
    B --> C{"System Flag: Advisor Enabled & Online?"}
    C -- "No (P0 / offline / Conservative fast-path)" --> D["Deterministic Ranker (Seeded PRNG + Weighted Substitution Graph)"]
    C -- "Yes (P1+ backend proxy)" --> E["Sanitize Free Text (NFR-SEC-003) & Call ShuffleAdvisor (Timeout <= 1.0s)"]
    E -- "Timeout / 5xx / Malformed / Out-of-Allowlist" --> F["Silent deterministic_fallback (FR-SHF-009)"]
    E -- "Typed Probabilities / Selections" --> G["Collision Resolver (Zero Duplicates, Compound-First Order)"]
    F --> D
    D --> H["Shared Deterministic ConstraintValidator (FR-SHF-004, EVAL-SAFE-001)"]
    G --> H
    H -- "Hard Violation" --> D
    H -- "Valid (100%)" --> I["ShuffleProposal (engineSource, advisorModelId?, proposalFingerprint)"]
```

*Note on `FR-SHF-010`*: If `allowlist[i]` is empty (every compatible substitute is already locked or present), the slot is never passed to the advisor and is silently retained in place without banners or error states.

### 3.4 Snapshot of the Late-2026 Decision-Model Ecosystem

Between September and December 2026, **"System One" / calibrated decision APIs** became a first-class production category distinct from generative LLMs:

- **TypeSafe AI `Jev` (`jev-1.16.0`)**: Launched Sept 15, 2026 (`USD 40M` seed led by DCVC); `jev-1.16.0` shipped Dec 16, 2026 as its first **LTSafe** release (guaranteed 24-month lifespan through Dec 16, 2028; 12 months' deprecation notice). Standard pricing effective **Jan 1, 2027 00:00 UTC** is **`USD 0.042 / 1M` input tokens, output free** (US-only endpoint `api.us.typesafe.ai` adds `1.1×` = `USD 0.0462 / 1M`). Supports `Choice`, `Score`, `Noul` (boolean `P(true)`), and experimental `Box` (image regions, off by default). Adds instruction-hierarchy security training (`Jev 1.16`), Zero Data Retention, HIPAA/BAA options, and workspace spend/rate caps. Note vendor candor: TypeSafe states it cannot prove current pricing is unsubsidized long-term.
- **Google `Gemini Decision 1 / 2`**: `gemini-decision-1` (Nov 11, 2026) and **`gemini-decision-2`** (Dec 15, 2026) offer calibrated yes/no, choice (up to 255 options), and score primitives at **`USD 0.10 / 1M` input tokens, output free**, 262K context, multimodal.
- **OpenAI Decisions API**: Endpoint (`developers.openai.com/api/docs/guides/decisions`) backed by `gpt-6-luna` for structured judgments.
- **On-Device OS Decisions**: Google launched **Android `ML Kit Decisions API` (Alpha)** on Dec 8, 2026 (`com.google.mlkit:genai-decision:1.0.0-alpha1`), built on Gemini Nano 4 (Gemma 4) + AICore with Boolean/Choice/Score primitives and zero bundled weights—currently Alpha, foreground-only, and restricted to Gemini Nano 4 devices.
- **Open-Weights Decision Ecosystem**: **`JevForDecision`** (merged as experimental module in Hugging Face `transformers`, Dec 18, 2026, e.g., `autotrust/JEV-9B`), **`JevEmbed`** (`HITsz-TMG/JevEmbed`, fine-tuning embeddings into `Choice`/`Score`/`Noul` deciders, incl. `Qwen3-Embedding-0.6B`/`4B` and `EmbeddingGemma2`), **`Laya`** (Convai Innovations, 421M `ModernBERT-large`, Apache 2.0, `~33 ms` on T4 GPU), and **`OpenDecider`** (Qwen3-4B LoRA / 9B).

---

## 4. Comparative Evaluation of Six Candidate Paradigms

### 4.1 Paradigm 1 — Pure Deterministic Rules + Weighted Substitution Graph (`P0` Baseline)

- **Mechanism**: Weighted scoring function over curated `substitutionEdges` (`variation`, `equivalent`, `regression`, `progression`), primary/secondary muscle overlap, `movementPattern` match, recency decay penalty over the last 6 weeks / 12 sessions (`FR-SHF-005`), `P1` Dynamicism freshness weight (`FR-DYN-003`), and seeded PRNG (`mulberry32` + FNV-1a, `OD-07`) sampling across top-`K` valid candidates, plus `avoidProposalFingerprints` penalty on *Shuffle Again*.
- **Strengths**:
  - Executes in `5–40 ms` locally (`<< 150 ms` p95 `NFR-PERF-002`) with zero network, zero battery spike, and zero app-size overhead.
  - `100%` reproducible across Node CI, iOS Hermes, and Android Hermes (`NFR-SAFE-002`).
  - Zero runtime cost (`USD 0.00` at any scale), zero privacy exposure (`NFR-SEC-001`), trivial to unit- and property-test (`fast-check`, `>= 1,000` runs).
- **Limitations**:
  - **Local-optimum / combinatorial blind spot**: Independent greedy slot swaps can yield awkward whole-workout pairings (e.g., excessive axial spinal loading or redundant wrist/grip fatigue across three pulling variations) as the `P1` catalog expands to `120–500` exercises (`FR-LIB-005`).
  - **Hand-tuned weights drift**: Balancing similarity, novelty, `FR-RTN-003` superset swaps, and adaptation-window freshness across diverse splits (`Strength` vs. `Wrestling/Grappling` vs. `Endurance`) requires brittle manual heuristics.
  - **Zero user-preference adaptation**: Cannot learn that lifters repeatedly re-shuffle out of certain clunky transitions without telemetry + ML.
- **Verdict**: **Mandatory `P0` launch engine AND permanent `deterministic_fallback` safety floor for all `P1+` phases.**

---

### 4.2 Paradigm 2 — Calibrated Zero-Shot Decision / Classification Models (`Jev` & Open Equivalents)

This paradigm replaces text decoding with a **single parallel forward pass** returning typed values and calibrated probability distributions over developer-defined options.

#### Sub-Options Compared

| Model / Variant | Hosting / License | Size / Hardware | Latency (Observed / Published) | Price / 1M Input (Output Free) | Zero-Shot Quality & Caveats |
| --- | --- | --- | --- | --- | --- |
| **TypeSafe `jev-1.16.0` (LTSafe)** | Cloud API (via backend proxy); closed weights | Managed; 64K default ctx | `70–500 ms` (vendor `97 ms` mean on 14-Q cookbook; StationX `150–700 ms` E2E; OpenRouter `50–70 ms` server) | **`USD 0.042`** global / **`USD 0.0462`** US-only (`api.us.typesafe.ai`) | Strongest published stability (`1.2%` mean / `3.8%` worst flip rate vs. `6.2%–34.8%` LLMs); instruction-hierarchy security training; **cannot self-host or fine-tune**; pricing unguaranteed post-LTSafe. |
| **Google `gemini-decision-2`** | Cloud API (via backend proxy); closed weights | Managed; 262K ctx; up to 255 options | Low (faster than Decision 1; typically `100–400 ms` class) | `USD 0.10` | Strong backup/failover vendor; `2.38×` Jev's token price (still cheap at `USD 0.12/1K` shuffles). |
| **Open `JevForDecision`** (e.g., `autotrust/JEV-9B`) | Self-hosted GPU (`transformers` experimental, Dec 2026) | `9B` params (~`7.3 GB` VRAM 4-bit w/ Q4 heads in OpenDecider class) | `~30–120 ms` on A10/L4 GPU (+ network) | Infra only (no per-token fee) | Full weight ownership & fine-tuning; experimental HF API; **way too large for mobile**. |
| **Convai `Laya` (421M `ModernBERT-large`)** | Self-hosted GPU/CPU; Apache 2.0 | `421M` (~`0.45–0.85 GB` FP16/INT8; 512–1,024 tok ctx) | `~33 ms` on Tesla T4 GPU; slower on CPU | Infra only | **Critical caveat**: untuned zero-shot English base is weak; fine-tuned `laya-typed-decisions` reaches `75.3–76.6%` on `typed-decisions` (`KL 0.134`, `Brier 0.071`). Requires domain labeled dataset + temperature recalibration. |
| **`OpenDecider-small-td`** (Qwen3-4B LoRA) | Self-hosted GPU / GGUF; open weights | `4B` (~`4.5 GB` Q8 / `~2.5 GB` Q4) | `~40–150 ms` on mid GPU | Infra only | `77.8%` on `typed-decisions` (`KL 0.092`, `Brier 0.048`, **in-distribution**). Good backend self-host candidate once labeled data exists. |
| **`DeBERTa-v3-large-zeroshot-v2.0` (NLI)** | Self-hosted CPU/GPU or ONNX; MIT | `435M` (**`538.8 MB`** INT8 ONNX; XSmall = `95.9 MB`) | `~10–80 ms`/pair on GPU; multiplies by option count | Infra only | `0.673` macro-F1 zero-shot / `0.846` few-shot. Cross-encoder scores `(premise, hypothesis)` per candidate — slower scaling than parallel single-pass Jev heads; `538.8 MB` violates `NFR-PERF-005` on mobile. |

#### Direct Mapping: Workout Shuffling → `Choice` / `Score` / `Noul` (Zero Invalid-ID Hallucination)

Because **every candidate ID is declared in the question schema at request time**, Jev **mathematically cannot invent a nonexistent exercise ID, output malformed JSON, or emit a locked exercise ID**. All `N` slots and global quality checks execute in **one parallel forward pass** (TypeSafe's parallel-question benchmark confirmed batched and single-question means agree within `0.004`, adding minimal latency per extra question).

**Illustrative `POST /v1/systemone` Payload (via Backend Proxy — Zero Removed Fields):**

```json
{
  "model": "jev-1.16.0",
  "state": {
    "routine_intent": {
      "slot_count": 6,
      "intensity": "balanced",
      "locked_exercise_ids": ["barbell_back_squat"],
      "recent_2_session_ids": ["db_bench_press", "romanian_deadlift", "lat_pulldown"]
    },
    "slots_to_swap": [
      {
        "slot_id": "s2",
        "original": { "id": "incline_barbell_bench", "pattern": "horizontal_push", "primary": ["chest"], "mechanics": "compound", "freshness": "low" },
        "target": { "sets": 4, "rep_min": 6, "rep_max": 10, "rest_s": 120 }
      },
      {
        "slot_id": "s4",
        "original": { "id": "seated_cable_row", "pattern": "horizontal_pull", "primary": ["back"], "mechanics": "compound", "freshness": "normal" },
        "target": { "sets": 3, "rep_min": 8, "rep_max": 12, "rest_s": 90 }
      }
    ],
    "avoid_fingerprints": ["fp_88a1c3"]
  },
  "questions": {
    "pick_s2": {
      "type": "choice",
      "instructions": "Select the best fresh substitute for slot s2 (incline_barbell_bench, low freshness) preserving chest compound stimulus and complementing barbell_back_squat fatigue. Penalize recently performed lifts.",
      "criteria": {
        "landmine_press": "Equivalent chest/shoulder compound press; unilateral-capable, high stabilizer demand, not performed recently",
        "incline_db_bench": "Tight variation of incline press; bilateral dumbbell stability, fresh",
        "dip": "Compound chest/triceps press; high relative effort, fresh",
        "db_bench_press": "Flat horizontal press; WARNING performed in last 2 sessions",
        "keep_original": "Retain incline_barbell_bench only if all candidates are redundant or mismatched"
      }
    },
    "pick_s4": {
      "type": "choice",
      "instructions": "Select the best horizontal pull substitute for slot s4 balancing pressing volume from s2.",
      "criteria": {
        "chest_supported_row": "Horizontal pull, high lat/mid-back isolation from lower-back fatigue after back squat",
        "single_arm_db_row": "Unilateral dumbbell horizontal pull; strong anti-rotation stimulus",
        "pendlay_row": "Explosive bent-over barbell row; higher lower-back load after barbell_back_squat"
      }
    },
    "s2_superset_candidate": {
      "type": "noul",
      "instructions": "Is replacing single slot s2 with a pre-validated antagonist superset pair (e.g., pressing + face-pull/band pull-apart) appropriate at balanced intensity while keeping estimated session Dynamicism comparable?"
    },
    "workout_balance_fit": {
      "type": "score",
      "instructions": "Rate overall session synergy (axial fatigue spacing, push-pull balance, novelty vs. last 2 sessions) if s2 and s4 use the selected fresh compounds.",
      "criteria": [
        "0: Poor — redundant pattern or excessive cumulative axial fatigue",
        "1: Acceptable — biomechanically valid with minor fatigue overlap",
        "2: Strong — well-balanced push/pull, distinct movement angles, high novelty"
      ]
    }
  }
}
```

#### Solving Cross-Slot Duplicates & Calibration Post-Hoc

Because independent `Choice` heads over overlapping pools (e.g., two pressing slots sharing `landmine_press`) could each assign max probability to the same exercise, the deterministic **Collision Resolver** operates on the returned **full probability distributions** `P(candidate | slot)`:

1. Build the `M × |C|` log-probability utility matrix `U[i, c] = log(P_i(c) + eps)` masked to `-inf` for disallowed/locked IDs.
2. Solve maximum-weight bipartite matching (greedy argmax by margin for `M <= 15` or exact Hungarian algorithm in `< 0.5 ms` pure TS).
3. Feed the resulting collision-free assignment directly into `ConstraintValidator` (`FR-SHF-004`). Because `U[i, c]` is strictly finite only for `allowlist[i]`, **0% out-of-allowlist IDs and 0% duplicate IDs** can ever survive.
4. For `FR-RTN-003` (`P1` superset swaps), gate the swap strictly on `Noul >= tau` (threshold `tau` calibrated on `evals/` golden scenarios, e.g., `0.70`), AND verify estimated effort/Dynamicism delta stays within tolerance inside `ConstraintValidator`.

- **Why Jev `jev-1.16.0` Shines Here**: Zero-shot biomechanical reasoning without needing 10,000 labeled shuffle interactions, parallel multi-slot scoring in `~100–500 ms`, deterministic-grade consistency (`1.2%` mean flip rate across 14-question rubrics in TypeSafe's cookbook), and native `USD 0.042/M` economics.
- **Honest Risks**: Closed weights (no on-device path, no fine-tuning); network round-trip required; TypeSafe states pricing isn't guaranteed unsubsidized forever; no published independent sports-science benchmark (must validate via `EVAL-*` protocol in Section 8!).

---

### 4.3 Paradigm 3 — Lightweight Embedding & ML Classifiers / Rerankers

Three distinct sub-architectures live in this category and have **radically different mobile footprints**:

| Sub-Option | Footprint (Binary + Weights) | Cold / Warm Latency | Offline? | Cold-Start Quality (Zero Interaction Data) | Post-Telemetry Quality (`>= 10K` Labels) |
| --- | --- | --- | --- | --- | --- |
| **3a. Precomputed Offline Embeddings + Pure-TS `LightGBM`/GBDT Ranker** | **`~0.14–0.48 MB`** (`120 ex × 384d FP16 = 90 KB`; `500 ex = 375 KB`; JSON tree ensemble `~50–150 KB`) | **`< 2 ms`** pure TS (zero native bridge) | **Yes (100%)** | Low–Medium (`~3.0–3.3 / 5.0` — static cosine similarity lacks contextual synergy & user feedback) | **High (`3.8–4.4 / 5.0`)** — learns personalized accept/reshuffle/cancel preferences |
| **3b. On-Device ONNX Embedding Runtime (`all-MiniLM-L6-v2` INT8)** | **`~30–37 MB`** (`~22 MB` model + `~8 MB` ONNX Runtime Mobile + `~1.2 MB` vector store + RN bridge; optional ExecuTorch CoreML adds `+0.4 MB` iOS / `+1.7 MB` xnnpack Android) | `2.8 ms` iPhone 17 CoreML; `13.5 ms` Galaxy S23 (`0.62–0.64` nDCG@10 on SciFact) | **Yes (100%)** | Medium (`3.5 / 5.0` — semantic similarity matches names/aliases, weak on axial fatigue or Dynamicism trade-offs) | Medium–High (as feature extractor feeding a ranker) |
| **3c. `JevEmbed` / `EmbeddingGemma` (308M) Server-Side** | `0 MB` mobile (server GPU: `0.6B–4B` params, `< 200 MB` RAM quantized for EmbeddingGemma 308M if mobile) | `15–60 ms` on server GPU | No (server-only unless blowing `150 MB` mobile budget) | Medium–High (`JevEmbed` fine-tuned on `6.05M` `JevEmbed-Data-V2` examples for Choice/Score/Noul) | High (fine-tunable on Workout Shuffler interaction logs) |

**Key Architectural Insight — Don't Ship an Embedding Runtime for a Closed Catalog!**
Because `P0`–`P1` has no custom exercises (`FR-LIB-003` is `P2`) and even the expanded online catalog is only `120–500` exercises (`FR-LIB-005`), running `all-MiniLM-L6-v2` on a user's phone wastes **30–37 MB** (20%–25% of the entire `150 MB` install budget) and requires Expo prebuild native modules just to compute static vectors that **never change at runtime**. Computing those vectors once in CI at catalog-build time produces:
- `120 exercises × 384 dims × 2 bytes (FP16)` = **`90.0 KB`**
- `500 exercises × 384 dims × 2 bytes (FP16)` = **`375.0 KB`** (or `187.5 KB` INT8!)

Combined with a **GBDT / `LightGBM` learning-to-rank model** trained on ~18 engineered pure-domain features (edge relationship, primary/secondary Jaccard muscle overlap, `laterality`/`mechanics`/`loadType` parity, `freshnessBand`, sessions since last performed, intensity level, `estimatedEffortDeltaPct`, `avoidProposalFingerprints` distance, slot order position, superset pairing ratio, and historical accept/cancel rates) and compiled directly to a pure-TS decision-tree array (`~50–150 KB`, zero native deps, 100% deterministic across V8 and Hermes), **Paradigm 3a becomes the ideal `v2.0` endgame**.

- **Why NOT `P0` or `P1`?**: **Cold-start problem.** Because `P0` is zero-login and zero-telemetry (`NFR-SEC-001`), there are **zero** user acceptance, *Shuffle Again*, or cancellation logs to train a GBDT! Training on synthetic rule-generated labels merely clones Paradigm 1 with added complexity. Wait for `v2.0` backend telemetry (or distill from Jev + human-curated eval pairs once `P1` accumulates signal).
- **Also note**: `Apple's built-in embedding` scored only **`0.135` nDCG@10** on SciFact in Software Mansion's Dec 2026 benchmark—completely unsuitable for retrieval/similarity.

---

### 4.4 Paradigm 4 — On-Device Small Language Models (1B–4B) & OS-Native Models

#### Hard Reality Check vs. `NFR-PERF-005` (`<= 150 MB` Total Install Cap)

Grounded in Software Mansion's Dec 17, 2026 benchmark (14 React Native AI libraries on iPhone 17 / A19 8 GB & Samsung Galaxy S23 / Snapdragon 8 Gen 2 8 GB) plus official ExecuTorch & Android docs:

| Stack / Model | Runtime Binary Overhead (No Weights!) | Quantized Model Weights (Q4) | Total App Install Size (`~39.5–70 MB` `RES-001` baseline + Runtime + Weights) | Peak Runtime RAM (Mobile) | Typical Speed (Structured Shuffle JSON ~200 tok) | `NFR-PERF-005` (`<= 150 MB`)? |
| --- | --- | --- | --- | --- | --- | --- |
| **Gemma 3 1B Q4** (`LiteRT-LM` / `ExecuTorch`) | `+1–19 MB` iOS / `+5–38 MB` Android (`+92 MB` QNN, `+96 MB` `llama.rn`) | `~600–800 MB` | **`~640–965 MB`** (**4.3×–6.4× over cap**) | `~0.9–1.5 GB` | `~2.0–4.5 s` (TTFT + decode) | **FAIL** |
| **Qwen3 1.7B Q4** (`ExecuTorch` MLX / `llama.rn` Metal / `LiteRT-LM`) | `+1.4–19 MB` iOS / `+10–96 MB` Android | `~1.0–1.2 GB` | **`~1.04–1.37 GB`** (**6.9×–9.1× over cap**) | `1.1 GB` (`LiteRT-LM` iOS) – `1.6 GB` (`llama.rn` iOS) – **`3.7–3.8 GB`** (`LiteRT-LM` OpenCL S23!) | `44–48 tok/s` iOS / `23–28 tok/s` S23; **TTFT `0.9–2.4 s`** (1K prompt) + `4–8 s` decode = **`~5–10 s`** | **FAIL** |
| **Gemma 4 E4B / Phi-4-Mini (3.8B) / Qwen3-4B Q4** | Same as above | `~2.2–2.8 GB` | **`~2.24–2.97 GB`** (**14.9×–19.8× over cap**) | **`~2.8–4.2 GB`** (risks OS OOM kill on 4–6 GB phones!) | `20–35 tok/s` flagship; `6–12 s+` total JSON | **FAIL** |
| **Apple Foundation Models** (iOS 26+, ~3B mixed 2/4-bit) | `< 1 MB` (thin wrapper) | `0 MB` (OS-shared) | **`~40–71 MB`** | `0 MB` app RAM | `62–72 words/s`; tool call `0.5–0.8 s` | **PASS** *(iOS flagship only)* |
| **Android `ML Kit Decisions API`** (Alpha, Dec 2026, Gemini Nano 4) | `< 1 MB` (Play services / AICore) | `0 MB` (OS-shared) | **`~40–71 MB`** | `0 MB` app RAM | `< several hundred ms` warm single-Q (3.8×–5.5× faster than text) | **PASS** *(Nano 4 Android only)* |

*Baseline note (`RES-001` §6.2, `C_P0 = 97` exercises)*: `~39.5–65 MB` SVG (2–4 frames) or `~43–70 MB` WebP q75 total install, including `38–63 MB` Expo/RN runtime + seed database.

#### Five Disqualifying Issues for Bundled On-Device SLMs (4a)

1. **`NFR-PERF-005` Hard Failure**: Even the *smallest* useful 1B Q4 model exceeds the `150 MB` app cap by **`4.3×–6.4×`** (`~640–965 MB` total; up to **`14.9×–19.8×`** for 4B models), blowing past Google Play's `200 MB` base-app limit and Hevy (`~337 MB`) / JEFIT (`~319 MB`)! On-demand post-install downloads (`600 MB–2.8 GB`) contradict `NFR-REL-001` cold-start gym usability, punish cellular data plans, and cause massive abandonment.
2. **RAM & Minimum-Spec Device Crashes**: Target platforms are iOS `>= 15.0` and Android `>= API 26` (`NFR-PLAT-001`), where many active devices have only `3–4 GB` total RAM. A `1.5–3.8 GB` inference footprint triggers OS jetsam/OOM kills during backgrounded rest-timer use.
3. **Thermal & Battery Throttling**: Sustained peak NPU load throttles mobile silicon within `2–3 minutes`; gym sessions already keep screens awake for 45–75 minutes alongside rest-timer notifications.
4. **Constrained-Decoding & Export Fragility**: Without constrained decoding, prompt-only JSON schema validity drops to **`76–91%`**. Even with constrained decoding (`98–100%` valid), bindings have subtle export bugs—Software Mansion measured `LiteRT-LM` scoring `91%` tool-call accuracy on iPhone 17 vs. **`32%` on Android** (returning numeric arguments as `null`), and none of the 14 libraries run in Expo Go (all require custom prebuilds and add `10–85 s` clean Android builds).
5. **Latency Ceiling**: A `1,000`-token shuffle prompt incurs `0.9–2.4 s` TTFT *before* decoding starts, easily hitting or exceeding `NFR-PERF-003` (`<= 6.0 s` generative cap) on mid-tier hardware.

#### Why OS-Native Models (4b) Cannot Be the Primary Engine

- **Platform Fragmentation (`NFR-PLAT-001`)**: `Apple Foundation Models` requires Apple Intelligence hardware (excludes iOS 15–17 and older iPhones); Android `ML Kit Decisions API` is **Alpha**, foreground-only, and requires Gemini Nano 4 (even a flagship **Galaxy S23** lacked Gemini Nano support in the Dec 2026 benchmark!).
- **Safety Filter False Refusals**: Apple Foundation Models refused **`1–7%` of ordinary prompts** in Software Mansion's benchmark—unpredictable UX regressions on words like "skull crusher", "hang clean", or "deadlift".
- **Future Opportunistic Enhancement Only**: Once both iOS and Android expose stable, GA, calibrated single-pass Decision APIs across `> 70%` of the install base (2028+), an **optional offline local tier** could sit *below* the backend proxy (still strictly behind `ShuffleAdvisor` and `ConstraintValidator`). It is **not** viable for `P1` in 2027.

---

### 4.5 Paradigm 5 — Online / Cloud LLMs (Mini & Frontier via Backend Proxy)

Evaluating verified **Jan 1, 2027** standard API pricing (assuming `1,200` input tokens, `250` output JSON tokens; reasoning variants add `~800` thinking tokens billed as output):

| Tier & Model (Jan 2027 Verified) | Input / Output (USD / 1M tok) | Typical E2E Latency | Cost / 1K Shuffles | Cost / 1M Shuffles | Key Failure Modes for Shuffling |
| --- | --- | --- | --- | --- | --- |
| **Mini**: `gpt-6-luna` (non-reasoning JSON) | `0.10` / `0.50` | `~1.0–2.5 s` (`1.66 s` cookbook w/ 14-Q) | `USD 0.2450` | `USD 245.00` | `4.9×` Jev cost; TypeSafe self-consistency eval showed `31.1%` flip rate on least-stable borderline check even at `temp=0`! |
| **Mini**: `gpt-6-luna` (+800 reasoning tok) | `0.10` / `0.50` | `~3.0–6.1 s` | `USD 0.6450` | `USD 645.00` | Hidden reasoning tokens blow latency near/past `NFR-PERF-003` (`6.0 s`). |
| **Mini**: `claude-haiku-5-5` (`<= 100K` prompt) | `0.10` / `0.50` | `~1.1–4.5 s` (OpenRouter `1.12 s`; reasoning `4.46 s`) | `USD 0.2450` | `USD 245.00` | Note 100K cliff (`0.50/2.50` above 100K; not triggered by 1.2K shuffle payloads). `4.9×` Jev cost. |
| **Mid**: `gemini-3.8-flash` *(doubled Jan 1, 2027!)* | `1.50` / `7.50` | `~1.5–4.0 s` | `USD 3.6750` (`USD 9.68` w/ thinking) | `USD 3,675.00` | Intro pricing ended **today** (`0.75/3.75` → `1.50/7.50`); thinking tokens billed as output. **`73×` Jev cost.** |
| **Frontier**: `gpt-6.2-sol` / `claude-sonnet-5-6` | `2.00` / `10.00` | `~2.5–8.3 s` | `USD 4.9000` | `USD 4,900.00` | Overkill for slot selection; `97×` Jev cost; breaks `6.0 s` ceiling under reasoning mode. |
| **Flagship**: `claude-opus-5-6` | `4.00` / `20.00` | `~4.0–10.0 s` | `USD 9.8000` | `USD 9,800.00` | `194×` Jev cost; untenable at free-tier consumer mobile scale. |
| **Flagship**: `gpt-6.3-astra` (short ctx) | `8.00` / `40.00` | `~6.0–16.4 s` | `USD 19.6000` | `USD 19,600.00` | **`389×` Jev cost**; completely unsuited to interactive gym taps. |

**Additional Hidden Cost of Cloud LLMs — Model Retirement Churn**: In late 2026 alone, Google retired `Gemini 2.5 Pro/Flash` (Dec 1, 2026) and OpenAI retired `GPT-5`, `GPT-5-mini`, `GPT-5-nano`, and `GPT-5-pro` (Dec 11, 2026), while `Gemini 3.8/3.6 Flash` doubled rates on Jan 1, 2027. Generative prompt tuning & schema parsing require constant re-testing across rapid retirements, whereas Jev `1.16.0` ships a 24-month LTSafe contract with zero decoder parsing.

**Where Cloud LLMs *Might* Fit Later (`v2.x+`, NOT `P1`)**: Offline *catalog curation* (generating draft `substitutionEdges` and alias lists during CI/editorial review, verified by humans and unit tests) or optional future natural-language chat coaching outside the Shuffle hot path.

---

### 4.6 Paradigm 6 — Hybrid Stacks & Classifier-as-Judge for Offline Evals

#### A. Recommended Runtime Hybrid Stack

Combine the deterministic engine's speed and hard invariants with Jev's calibrated zero-shot judgment **only where combinatorial judgment adds value**:

1. **Always Local & Deterministic**: Pre-filter allowlist, locked-slot stripping, `FR-SHF-010` silent retention, recency hard penalty, and `ConstraintValidator` (`FR-SHF-004`).
2. **Selective Escalation Gate (Cuts API Cost by ~60% & Keeps Simple Shuffles Instant)**:
   - **Fast-path (~60% of taps)**: `Conservative` swaps (`<= 35%` slots, tight `variation` edges), single-slot unlocked routines, or offline/poor-reception gym requests → resolved locally in `<= 40 ms` (`engineSource = 'deterministic'`).
   - **Escalated advisor path (~40% of taps, or 100% during A/B evaluation)**: `Balanced` / `Adventurous` multi-slot shuffles (`>= 3` unlocked slots), routines containing `low`-freshness lifts (`FR-DYN-003`), or `FR-RTN-003` superset-swap eligibility → call **`jev-1.16.0`** via backend proxy with strict `<= 1.0 s` client timeout (`NFR-PERF-003`).
   - On any fault (timeout, offline, 429/5xx, malformed response) → silent `deterministic_fallback`.
3. **Bipartite Collision Resolver → `ConstraintValidator`**: Converts Jev's per-slot `Choice` probability matrix into a globally duplicate-free, compound-first `ShuffleProposal`.
4. **`v2.0` Distillation Loop**: Log anonymized, opted-in `ShuffleProposal` feature snapshots + outcome signals (`Accept` vs. `Shuffle Again` vs. `Cancel` vs. completed session adherence) in the `v2.0` backend. Once `>= 10K–50K` real interactions accrue, train a `LightGBM` ranker (plus Jev-scored soft targets for sparse exercise pairs) and export it as a `< 150 KB` pure-TS tree array alongside `375 KB` FP16 precomputed embeddings—graduating the hot path to **USD 0.00 / 1M shuffles and `< 5 ms` latency**, keeping Jev solely for newly added catalog exercises and offline evals.

#### B. Classifier-as-Judge (`Jev`) vs. Cloud LLM-as-Judge for Offline `evals/`

Evaluating `evals/` scenarios (beyond hard programmatic `EVAL-SAFE/BAL/ORD/LAT` gates) benefits from a semantic rubric judge assessing *biomechanical coherence*, *fatigue distribution*, and *superset pairing sensibility*.

| Judge Approach | Cost / 1,000 Eval Cases (`1,400 in / 250 out`) | Consistency (Test-Retest Flip Rate) | Latency / 1K Cases | CI Determinism & Fit |
| --- | --- | --- | --- | --- |
| **Deterministic Metrics (`EVAL-*`)** | `USD 0.0000` | `0.0%` | `< 1 s` | Primary hard CI blocker (PR gate). |
| **Jev `jev-1.16.0` (6 `Noul`/`Score` rubric Qs)** | **`USD 0.0588`** | **`1.2%` mean / `3.8%` worst** (`0/40 > 10%` flip, Jev 1.14 cookbook) | `~10–30 s` parallel | **Winner for nightly / `RES-002` shadow evals**: cheap enough to run on every nightly release, calibrated probabilities enable threshold ROC tracking, no prose-parsing bugs. |
| **`gpt-6-luna` JSON Judge** | `USD 0.2650` (`4.5×` Jev) | `27.6%–34.8%` worst question (cookbook) | `~30–120 s` | Too noisy on borderline swap quality comparisons. |
| **`claude-sonnet-5-6` JSON Judge** | `USD 5.3000` (`90×` Jev) | `6.2%–29.3%` worst question | `~60–300 s` | Reserve strictly for **one-off calibration audits** cross-checking Jev judge agreement against blinded human raters. |
| **`claude-opus-5-6` JSON Judge** | `USD 10.6000` (`180×` Jev) | `6.4%` worst (Opus 5.5 reasoning cookbook) | `~120–400 s` | Too expensive/slow for CI; use only for golden rubric authoring / spot audits. |

*Verdict*: Use **deterministic gates as hard PR blockers** and **Jev `jev-1.16.0` as the automated semantic judge** in nightly/pre-release advisor comparison suites (validated against `>= 50` human-graded golden swap pairs to prevent circular self-bias where Jev judges its own proposals—always run a spot-check with an independent vendor like `gemini-decision-2` or `claude-sonnet-5-6` + blinded human review!).

---

## 5. Weighted Comparison Matrix

Weights reflect `BRD-001 v1.4.0` priorities (sum = **100%**). Scores are `1.0` (disqualifying/poor) to `5.0` (ideal). Higher `Complexity` score = *simpler* to build and maintain.

| Criterion | Weight | Rationale |
| --- | --- | --- |
| **Swap Quality & Coherence** | **22%** | Whole-workout synergy, fatigue spacing, `FR-RTN-003` superset swaps across `120+` catalog |
| **Calibration, Determinism & Safety** | **18%** | `EVAL-SAFE-001` (`100%`), zero invalid IDs, test-retest stability, reproducibility |
| **Cold/Warm Latency** | **14%** | `NFR-PERF-002` (`<= 150 ms` det.) & `NFR-PERF-003` (`<= 1.0 s` classifier / `<= 6.0 s` gen.) |
| **Local / Backend-Pivot Fit** | **12%** | `NFR-PLAT-002` pure TS & `NFR-PLAT-004` transport-agnostic async seam + cross-platform parity |
| **Mobile Binary & RAM Footprint** | **12%** | Hard `NFR-PERF-005` (`<= 150 MB` total install cap) + 3–4 GB older-device RAM safety |
| **Unit Economics** | **8%** | Marginal + infra cost per 1K and 1M shuffles (USD) |
| **Privacy, Injection & Secret Hygiene** | **7%** | `NFR-SEC-001/002/003`, `FR-DAT-003` (data egress, injection surface, server-side keys) |
| **Engineering & Maint. Complexity** | **7%** | Expo/RN build burden, model retirement churn, fine-tuning/ops load (`5.0` = simplest) |

### Full Scores (`1.0–5.0`, Weighted Total `/ 5.00` and `/ 100`)

| Paradigm / Variant | Quality (22%) | Safety (18%) | Latency (14%) | Portability (12%) | Footprint (12%) | Economics (8%) | Privacy (7%) | Complexity (7%) | **Weighted Score (`/ 5.00`)** | **Index (`/ 100`)** | Quality `>= 4.0`? |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1. Deterministic Rules + Graph (`P0`)** | 3.2 | 5.0 | 5.0 | 5.0 | 5.0 | 5.0 | 5.0 | 4.8 | **4.590** | **91.8** | No *(Baseline)* |
| **3a. Precomputed Emb + Pure-TS GBDT** `*` | 3.8 | 4.7 | 5.0 | 5.0 | 4.9 | 5.0 | 4.8 | 3.2 | **4.530** | **90.6** | No *(`v2.0` data req.)* |
| **6. Hybrid: Det → Jev `1.16` (`v2` → GBDT)** | **4.5** | **4.9** | **4.0** | **4.7** | **5.0** | **4.8** | **4.0** | **3.6** | **4.512** | **90.2** | **YES (#1 Upgrade)** |
| **2. Calibrated Decision Model (`Jev 1.16`)** | 4.2 | 4.6 | 3.8 | 4.3 | 5.0 | 4.6 | 3.6 | 3.9 | **4.293** | **85.9** | **YES (#2)** |
| **3b. On-Device ONNX Emb (`MiniLM` INT8)** | 3.5 | 4.4 | 4.3 | 3.3 | 3.4 | 5.0 | 5.0 | 2.9 | **3.921** | **78.4** | No |
| **5a. Cloud LLM Mini (`Luna` / `Haiku 5.5`)** | 4.3 | 3.3 | 2.4 | 4.0 | 5.0 | 3.8 | 3.4 | 3.3 | **3.729** | **74.6** | YES (#3) |
| **4b. OS-Native (`Apple FM` / `Nano 4` Dec.)** | 3.6 | 3.6 | 3.6 | 1.8 | 4.9 | 5.0 | 5.0 | 2.0 | **3.638** | **72.8** | No *(Fragmented)* |
| **5b. Cloud LLM Frontier (`Sol` / `Sonnet 5.6`)** | 4.6 | 3.4 | 1.5 | 4.0 | 5.0 | 1.6 | 3.4 | 3.2 | **3.504** | **70.1** | YES (#4) |
| **4a. Bundled On-Device SLM (`1B–4B Q4`)** | 3.4 | 3.0 | 1.8 | 2.2 | **1.0** | 5.0 | 5.0 | 1.5 | **2.779** | **55.6** | No *(Fails `NFR-PERF-005`)* |

`*` *Caveat on `3a`*: Score assumes **`>= 10K–50K` labeled user-interaction events** exist to train the GBDT ranker. On Day 1 (zero-login, zero-telemetry `P0`/`P1`), `3a` cold-start swap quality drops to `~3.0–3.3`, making it strictly a **`v2.0` graduation target**, not a `P1` launch option.

**Why Paradigm 6 Edges Paradigm 2 (`4.512` vs. `4.293`)**: Selective escalation keeps `Conservative`/simple swaps on the instant deterministic path (`Latency 4.0`, `Economics 4.8`, `Privacy 4.0`, `Portability 4.7`), while adding the deterministic Collision Resolver + `ConstraintValidator` raises end-to-end safety to `4.9` and lets `Jev` focus exclusively on multi-slot contextual balance and `FR-RTN-003` supersets (`Quality 4.5`).

---

## 6. Unit Economics & Self-Hosting Breakeven (USD)

### 6.1 Token Payload Assumptions (Per Shuffle Request)

- **Lean routine (6 exercises, 2–3 unlocked, 4 candidates/slot)**: `~800` input tokens, `~180` output tokens (LLM JSON).
- **Base benchmark routine (10 exercises, 5–6 unlocked, 5 candidates/slot + biomechanics JSON + summary history/Dynamicism tags)**: **`1,200` input tokens**, **`250` output tokens** (LLM JSON, zero rationale prose).
- **Dense routine (15 exercises, 10–12 unlocked, 8–10 candidates/slot)**: `~2,500` input tokens, `~400` output tokens (LLM JSON).
- **Reasoning-LLM sensitivity**: Adds `~800` hidden reasoning/thinking tokens billed at output rate → `1,050` output tokens total.

### 6.2 Inference Cost per 1,000 & 1,000,000 Shuffles (`USD`, Standard Rates Effective `2027-01-01`)

| Option / Workload | Input / Output Tokens | Rate (USD / 1M in / out) | Cost / **1,000** Shuffles | Cost / **1,000,000** Shuffles | Multiplier vs. Jev `1.16` (100%) |
| --- | :---: | :---: | ---: | ---: | :---: |
| **Deterministic Rules (`P0`)** | 0 / 0 | `0.00 / 0.00` | `USD 0.0000` | `USD 0.00` | — |
| **Precomputed Emb + Pure-TS GBDT (`v2.0`)** | 0 / 0 | `0.00 / 0.00` | `USD 0.0000` | `USD 0.00` | — |
| **Hybrid: Det → Jev `1.16` (40% escalated)** | 480 avg / 0 | `0.042 / 0.00` | **`USD 0.0202`** | **`USD 20.16`** | **0.40×** |
| **Jev `1.16` (lean, 800 tok)** | 800 / 0 | `0.042 / 0.00` | `USD 0.0336` | `USD 33.60` | 0.67× |
| **Jev `1.16` (global, base 1,200 tok)** | 1,200 / 0 | `0.042 / 0.00` | **`USD 0.0504`** | **`USD 50.40`** | **1.00×** |
| **Jev `1.16` (US-only `api.us.typesafe.ai`, 1.1×)** | 1,200 / 0 | `0.0462 / 0.00` | `USD 0.0554` | `USD 55.44` | 1.10× |
| **Jev `1.16` (dense 15-ex, 2,500 tok)** | 2,500 / 0 | `0.042 / 0.00` | `USD 0.1050` | `USD 105.00` | 2.08× |
| **Google `gemini-decision-2` (base)** | 1,200 / 0 | `0.10 / 0.00` | `USD 0.1200` | `USD 120.00` | 2.38× |
| **`gpt-6-luna` (non-reasoning JSON)** | 1,200 / 250 | `0.10 / 0.50` | `USD 0.2450` | `USD 245.00` | 4.86× |
| **`claude-haiku-5-5` (`<= 100K` JSON)** | 1,200 / 250 | `0.10 / 0.50` | `USD 0.2450` | `USD 245.00` | 4.86× |
| **`gpt-6-luna` (+800 reasoning tokens)** | 1,200 / 1,050 | `0.10 / 0.50` | `USD 0.6450` | `USD 645.00` | 12.80× |
| **`gemini-3.8-flash` (Jan 2027 std JSON)** | 1,200 / 250 | `1.50 / 7.50` | `USD 3.6750` | `USD 3,675.00` | 72.92× |
| **`gemini-3.8-flash` (+800 thinking tokens)** | 1,200 / 1,050 | `1.50 / 7.50` | `USD 9.6750` | `USD 9,675.00` | 191.96× |
| **`gpt-6.2-sol` / `claude-sonnet-5-6` (JSON)** | 1,200 / 250 | `2.00 / 10.00` | `USD 4.9000` | `USD 4,900.00` | 97.22× |
| **`claude-opus-5-6` (JSON)** | 1,200 / 250 | `4.00 / 20.00` | `USD 9.8000` | `USD 9,800.00` | 194.44× |
| **`gpt-6.3-astra` (short ctx, JSON)** | 1,200 / 250 | `8.00 / 40.00` | `USD 19.6000` | `USD 19,600.00` | 388.89× |

*Note on Real-World Consumer Scale*: An active lifter training 4×/week tapping Shuffle twice per session triggers `~35` shuffles/month. Even **100,000 MAU** (`~3.5M` shuffles/month) costs **`USD 176.40/month`** at 100% Jev `1.16` routing (or **`USD 70.56/month`** at 40% selective escalation)—less than a single backend engineer-hour! By contrast, `gpt-6.2-sol` or `claude-sonnet-5-6` would cost **`USD 17,150/month`** at the same 100K MAU. *(Note: lightweight serverless proxy compute/egress adds roughly `USD 0.002–0.01` per 1K requests, independent of model choice.)*

### 6.3 Self-Hosted Open-Weights Breakeven (`Laya` 421M on T4 GPU)

Using an illustrative cloud GPU price of **`USD 0.35/hr`** (`USD 255.50/month` for 730 hours on 1× T4 GPU, excluding MLOps/autoscale/engineer time):

- **1× T4 GPU (no HA)**: Breakeven vs. Jev `1.16` (`USD 50.40/1M`) = **`5.07M` shuffles/month** (~145K MAU at 35 shuffles/user/month).
- **2× T4 GPU (active-active multi-AZ HA)**: `USD 511.00/month` → Breakeven = **`10.14M` shuffles/month** (~290K MAU).

**Takeaway**: Do **not** self-host `Laya`, `JevEmbed`, or `OpenDecider` in `P1`. Managed Jev `1.16` is dramatically cheaper *and* avoids GPU ops until multi-hundred-thousand MAU—at which point the `v2.0` pure-TS GBDT distiller (`USD 0.00/1M`) is usually even better than self-hosting a GPU encoder. *(Note: TypeSafe's documented starting limits are `100K–250K tok/s` and `80 req/s` / `1,200 rpm` depending on plan tier—easily covering `> 4,800 shuffles/min` out of the box before requesting enterprise limits.)*

---

## 7. Transport-Agnostic `ShuffleAdvisor` Contract & Security Boundaries

### 7.1 Pure-TypeScript Interface Sketch (`NFR-PLAT-002`, `NFR-PLAT-004`)

Placed in `src/domain/shuffle/advisor.ts` with **zero** React Native, Expo, HTTP client, or SDK imports.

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
  readonly allowedCandidateIds: readonly string[]; // Pre-filtered, excludes locked/active IDs
  readonly targetSets: number;
  readonly repRangeMin: number;
  readonly repRangeMax: number;
  readonly restSeconds: number;
  readonly freshnessBand?: 'high' | 'normal' | 'low'; // P1 FR-DYN-003
  readonly eligibleSupersetPairs?: ReadonlyArray<readonly [string, string]>; // P1 FR-RTN-003
}

export interface AdvisorInput {
  readonly requestId: string;           // UUID v4
  readonly createdAt: string;           // ISO-8601 UTC
  readonly seed: string;
  readonly intensity: 'conservative' | 'balanced' | 'adventurous';
  readonly lockedSlotIds: readonly string[];
  readonly slots: readonly SlotCandidateSet[]; // Only unlocked slots w/ >= 1 valid candidate
  readonly recentExerciseIds: readonly string[]; // Rolling 2-session recency summary (IDs only)
  readonly avoidProposalFingerprints: readonly string[];
  readonly sanitizedRoutineLabel?: string; // Stripped, length-capped, control-chars removed
}

export interface SlotProbabilityDecision {
  readonly slotId: string;
  readonly choiceProbabilities: Readonly<Record<string, number>>; // Keys strictly ⊆ allowedCandidateIds
  readonly recommendSupersetProb?: number; // Noul P(true) for FR-RTN-003
  readonly selectedSupersetPair?: readonly [string, string];
}

export interface AdvisorOutput {
  readonly advisorModelId: string;      // e.g., 'jev-1.16.0' or 'deterministic-v1'
  readonly decisions: readonly SlotProbabilityDecision[];
  readonly coherenceScore?: number;     // Normalized [0, 1] Score primitive
  readonly latencyMs: number;
}

export interface ShuffleAdvisor {
  readonly id: string;
  advise(input: AdvisorInput, signal: AbortSignal): Promise<AdvisorOutput>;
}
```

### 7.2 Privacy Disclosure & Security Checklist (`FR-DAT-003`, `NFR-SEC-002`, `NFR-SEC-003`)

| Control | Requirement | Concrete Implementation |
| --- | --- | --- |
| **Zero Client Secrets** | `NFR-SEC-002`, `FR-DAT-003` | `TYPESAFE_API_KEY` (or backup `GEMINI_API_KEY`) lives **strictly** in backend proxy environment secrets; mobile client calls only our first-party `/v1/shuffle/advise` HTTPS endpoint. CI static scan asserts zero vendor API keys or provider hostnames inside bundle, SQLite, logs, or JSON exports. |
| **Zero PII Egress** | `FR-DAT-003` | Only anonymized catalog IDs (`barbell_back_squat`), numeric target sets/reps/rest, `freshnessBand`, `intensity`, and `avoidProposalFingerprints` leave the device. **Never** send user name, email, free-form workout notes, timestamps with timezone, device IDs, or raw historical weights. Settings discloses this exact schema when `P1` cloud advisor is enabled. |
| **Prompt-Injection Defense** | `NFR-SEC-003` | By default, **omit** user-authored routine names and notes from `AdvisorInput` entirely. If ever passed for context, strip control/delimiter chars, cap at 64 UTF-8 chars, and isolate in a typed JSON string field (`Jev 1.16` also adds instruction-hierarchy training). Output validation **never trusts model text**: every key in `choiceProbabilities` is checked with strict `Set.has()` against `allowedCandidateIds`. |
| **Timeouts & Spend Caps** | `NFR-PERF-003`, ops hygiene | Client `AbortController` hard cutoff at `1,000 ms` (fallback immediately, never block gym taps). Server-side workspace spend limits + per-IP/device rate limiting prevent runaway bills (Jev 1.16 supports up to 100 workspaces with independent spend/rate caps). |
| **Zero Data Retention (ZDR)** | Compliance | Confirm ZDR & no-training terms on TypeSafe DPA before enabling `P1` production traffic; route via `api.us.typesafe.ai` (`USD 0.0462/M`) if US-only data residency is desired (`api.typesafe.ai` adds EU/APAC routing no earlier than Jan 16, 2027). |

---

## 8. Executable Benchmark Protocol (`evals/` Harness)

Once the `P0` deterministic baseline and `evals/datasets/` (`>= 45` golden scenarios per `docs/BRD.md` Section 8.4) exist, execute this reproducible head-to-head protocol before drafting/finalizing `ADR-004`.

### 8.1 Proposed Directory Layout & CLI Entry Points

```text
evals/
  datasets/
    p0-shuffle-golden.jsonl          # 12 anti-boredom + intensity + in-preview lock scenarios
    p0-dynamicism-golden.jsonl       # 12 cross-shuffle equivalence + P1 freshness trajectories
    p0-adversarial.jsonl             # 10 tiny catalog / all-locked / injection / fault mocks
    p1-superset-freshness.jsonl      # 11 FR-RTN-003 superset swap & Low-Dynamicism cases
    res002-pairwise-audit.jsonl      # 60 curated routines (Starter + Custom) for blind quality scoring
  runners/
    run-baseline.ts                  # Runs Paradigm 1 (deterministic) headlessly in Node
    run-advisor.ts                   # Plugs --advisor=jev-1.16|gemini-dec-2|luna|laya-http|hybrid
    run-fault-injection.ts           # Exercises all 6 fault classes -> asserts 100% fallback
    judge-quality.ts                 # Runs Jev judge + spot-audit cross-vendor judge + stats
  reports/                           # Generated JSON + Markdown summary artifacts (gitignored or release-tagged)
```

```bash
# 1. Establish locked P0 deterministic baseline (Node CI, zero network)
pnpm vitest run evals/runners/run-baseline.ts -- --dataset=all --out=evals/reports/p0-det.json

# 2. Replay P1 candidate advisors through identical ConstraintValidator & Allowlist
TYPESAFE_API_KEY="$TYPESAFE_API_KEY" pnpm tsx evals/runners/run-advisor.ts \
  --advisor=jev-1.16.0 --mode=hybrid-40pct --dataset=evals/datasets/res002-pairwise-audit.jsonl \
  --repeats=5 --out=evals/reports/jev-1.16-hybrid.json

pnpm tsx evals/runners/run-advisor.ts \
  --advisor=gemini-decision-2 --dataset=evals/datasets/res002-pairwise-audit.jsonl \
  --repeats=5 --out=evals/reports/gemini-dec-2.json

pnpm tsx evals/runners/run-advisor.ts \
  --advisor=gpt-6-luna --dataset=evals/datasets/res002-pairwise-audit.jsonl \
  --repeats=5 --out=evals/reports/gpt-6-luna.json

# 3. Fault-injection stress suite (timeout, HTTP 500, HTTP 429, malformed JSON, out-of-allowlist ID, prompt injection)
pnpm vitest run evals/runners/run-fault-injection.ts -- --advisor=jev-1.16.0

# 4. Compute statistical comparison (paired McNemar + 10,000-iter bootstrap 95% CI + ECE/Brier)
pnpm tsx evals/runners/judge-quality.ts \
  --baseline=evals/reports/p0-det.json \
  --candidate=evals/reports/jev-1.16-hybrid.json \
  --human-labels=evals/datasets/blind-human-grades-50.jsonl
```

*(Note: Vendor API keys above run strictly inside developer/CI evaluation sandboxes—never bundled into the mobile app.)*

### 8.2 Measurement Suite & Statistical Rigor

1. **All Hard `BRD` Eval Gates**:
   - `EVAL-SAFE-001`: Hard invariant pass rate (`catalog valid`, `0 duplicates`, `0 locked-slot mutations`) — **must be `100%`**.
   - `EVAL-BAL-001`: Primary muscle-group set volume within `±20%` or `±1` set — **must be `>= 95%`**.
   - `EVAL-NOV-001`: Novel unlocked slots (absent from last 2 sessions) **`>= 90%`**; mean pairwise Jaccard across 3 consecutive *Shuffle Again* calls **`>= 0.50`**.
   - `EVAL-ORD-001`: Compound-before-isolation ordering **`>= 95%`**.
   - `EVAL-DYN-001`: Cross-shuffle effort/Dynamicism delta within `RES-003` tolerance **`>= 95%`** (especially `FR-RTN-003` single-lift ↔ superset swaps); `P1` freshness Precision/Recall **`>= 95% / >= 95%`**.
   - `EVAL-LAT-001`: Deterministic p95 **`<= 150 ms`**; advisor fault fallback **`100%`** across all 6 injected classes (timeout at `1,001 ms`, HTTP 500, HTTP 429, truncated/corrupt JSON, injected foreign exercise ID, prompt-injection payload in routine label).
2. **Model-Specific Metrics**:
   - **Latency Distribution**: `p50`, `p95`, `p99` end-to-end (including simulated cellular TLS RTT of `80–150 ms`, NOT just server compute time) + timeout fallback rate at `1,000 ms`.
   - **Test-Retest Stability (Flip Rate)**: Run 5 repeats per scenario with unique throwaway `requestId`s (defeating caching); record mean and worst-slot choice flip rate.
   - **Probability Calibration**: Expected Calibration Error (**ECE**), **Brier score**, and **KL divergence** vs. blinded human-labeled optimal swap distributions (`N >= 50` pairs graded by 2 knowledgeable lifters/coaches; report inter-rater Cohen's kappa).
   - **Blind Pairwise Preference**: Randomized A/B comparison (*Deterministic* vs. *Candidate Advisor*, labels stripped, zero prose rationales) measuring win/tie/loss rate using **paired McNemar's test** (`p < 0.05`) and **10,000-resample bootstrap 95% CI**.
   - **Realized Unit Cost**: Actual billed input/output tokens logged from provider `usage` objects extrapolated to `1K` and `1M` shuffles.

### 8.3 Quantitative Promotion / Kill Gates (`P0` → `P1` Rollout)

A `P1` model-assisted advisor **only** promotes from shadow/eval to production rollout if **ALL** conditions pass simultaneously:

| Gate | Requirement to Promote over `P0` Deterministic | Action If Failed |
| --- | --- | --- |
| Safety & Fallback | `EVAL-SAFE-001 = 100%` AND fault-injection fallback = `100%` | Hard block — fix validator/client |
| Core Quality | `EVAL-BAL-001 >= 95%`, `EVAL-NOV-001 >= 90%`, `EVAL-ORD-001 >= 95%`, `EVAL-DYN-001 >= 95%` | Block promotion |
| Meaningful Lift | Blind pairwise win rate `>= 58%` (or `>= 10 pp` lift on `FR-RTN-003` superset / multi-slot synergy cases, `p < 0.05`) vs. `P0` | **Keep `P0` deterministic!** Do not add cloud latency/cost for `< 5%` noise |
| Latency SLA | Realized end-to-end `p95 <= 800 ms` (hard timeout `1,000 ms`, fallback rate `< 5%` on healthy 4G/LTE) | Try selective escalation or switch endpoint region |
| Cost Ceiling | Realized billed cost **`<= USD 0.15 / 1,000 shuffles`** | Tighten payload tokens or lower escalation ratio |
| Stability | Test-retest worst-slot flip rate `<= 10%` across borderline swaps | Re-tune criteria text / bump temperature-free threshold |

---

## 9. Phased Recommendation for `ADR-004` & Open Decisions

### 9.1 Recommended `ADR-004` Decision Statement

1. **`P0` (`v1.0.0`) — Confirmed (PO Sign-Off `2027-01-01`)**: Ship **Paradigm 1** (pure-TS Deterministic Rules + Weighted Substitution Graph + seeded PRNG `OD-07`). No Rust/native solver or service-layer compute offload is justified (Section 3.2.1). Define the transport-agnostic `ShuffleAdvisor` interface and shared `ConstraintValidator` now, with the deterministic adapter wired directly (`0` model calls, `0` outbound network requests).
2. **`P1` (`v1.1.0`) — `TBD — Re-evaluate after P0 release`**: Defer locking the `P1` model/paradigm choice until real `P0` Accept vs. *Shuffle Again* data and observed substitution-quality gaps are reviewed post-launch. **Paradigm 6 (Hybrid: Deterministic Allowlist + `ConstraintValidator` → TypeSafe `jev-1.16.0` LTSafe via server-side proxy)** remains the **leading shortlisted candidate** — if selected, enable it behind a remote system feature flag **only after** clearing all Section 8.3 promotion gates on `evals/`, defaulting to selective escalation (~40% complex/multi-slot/`FR-RTN-003`/`low`-freshness requests) with `1,000 ms` hard timeout, silent `deterministic_fallback`, `FR-DAT-003` Settings privacy disclosure, and ZDR/no-training verification.
3. **`v2.0` (Backend + Scale)**: Introduce opted-in interaction logging (Accept / *Shuffle Again* / Cancel) on the dedicated backend. Once `>= 10K–50K` real preference records accumulate, train and distill **Paradigm 3a** (precomputed `FP16` catalog embeddings `<= 375 KB` + pure-TS `LightGBM`/GBDT ranker `<= 150 KB`) for `USD 0.00/1M`, `< 5 ms` execution — keeping `jev-1.16.0` (or its LTSafe successor) for newly added catalog exercises, `FR-RTN-003` exploration, and nightly `evals/` semantic judging.
4. **Explicitly Rejected — Confirmed (PO Sign-Off `2027-01-01`)**: Reject self-bundled on-device 1B–4B SLMs (violate `NFR-PERF-005` `<= 150 MB` cap), OS-only flagship models as primary engine (violate `NFR-PLAT-001` parity), client-side ONNX embedding runtimes for a closed catalog (unnecessary `30–37 MB` bloat), Rust/native JSI solvers for `P0`/`P1` mobile shuffling (Section 3.2.1), and generative cloud LLMs in the interactive Shuffle hot path (`4.9×–389×` higher cost, slower, noisier).

### 9.2 Vendor Lock-In Mitigation & Exit Triggers

Because all callers target `ShuffleAdvisor` (Section 7.1), switching providers requires only a **single backend adapter swap** (zero mobile app updates!):

- **Exit Trigger A**: TypeSafe raises `jev-1.16.0` or successor pricing above `USD 0.12 / 1M` input tokens or degrades ZDR/LTSafe terms → switch adapter to **Google `gemini-decision-2`** (`USD 0.10/M`) or re-evaluate **self-hosted `OpenDecider-small-td` / `Laya` (Apache 2.0)** if monthly volume exceeds `5M–10M` shuffles.
- **Exit Trigger B**: Both Apple Foundation Models and Android `ML Kit Decisions API` reach GA across `> 70%` of active target devices with zero false-refusal regressions → evaluate an optional on-device pre-proxy tier behind the same `ShuffleAdvisor` interface.
- **Rollback Plan**: Toggle the backend feature flag `shuffle.advisor.mode = 'deterministic'` — instant rollback to `P0` behavior with zero client binary release.

### 9.3 Open Questions for Product-Owner Sign-Off (`ADR-004` / Post-`P0` Gate)

1. **`P1` Paradigm Selection — `TBD` (Deferred Post-`P0` Release)**: Decide post-`P0` — based on real `P0` Accept vs. *Shuffle Again* data and observed substitution-quality gaps — whether to stay on tuned Paradigm 1 (`deterministic` + server-side weight/graph updates via `NFR-PLAT-004`), promote the leading shortlisted **Paradigm 6 (`Hybrid + jev-1.16.0` LTSafe)**, or adopt an alternative `ShuffleAdvisor` adapter.
2. **Selective Escalation (`40%`) vs. Always-On (`100%`) *(If Paradigm 6 Promoted in `P1`)*:** Confirm whether `Conservative` shuffles should stay local/deterministic (`USD 20.16/1M`, instant feel) or also invoke `jev-1.16.0` (`USD 50.40/1M`) for unified A/B testing during the initial rollout.
3. **US-Only Processing Residency (`api.us.typesafe.ai`) *(If Paradigm 6 Promoted in `P1`)*:** Confirm whether the `+10%` premium (`USD 0.0462/M` = `USD 55.44/1M` at 100%) is preferred once TypeSafe enables EU/APAC routing (after Jan 16, 2027), balancing latency for global users vs. US residency simplicity.
4. **Human Golden Grading Budget for `evals/` *(If Evaluating `P1` Advisors)*:** Approve a `~2–4 hour` subject-matter review of `50–60` shuffled workouts (blinded deterministic vs. `jev-1.16.0` vs. `gemini-decision-2`) to anchor Section 8.3 promotion gates and calibrate the Jev eval judge without self-bias.
5. **`P1` Backend Proxy Hosting Choice *(If Cloud Advisor or Agility Layer Added)*:** Align the thin stateless `/v1/shuffle/advise` proxy (holding `TYPESAFE_API_KEY`, rate limits, and feature flag) with the planned `v2.0` backend stack decision in `ADR-001` (`OD-06`).

---

## 10. Sources & Verification Log (Verified `2027-01-01`)

- **TypeSafe AI — Jev Docs, Models, Pricing & LTSafe (`jev-1.16.0`)**: [docs.typesafe.ai/models](https://docs.typesafe.ai/models), [typesafe.ai/blog/jev-1-16](https://typesafe.ai/blog/jev-1-16), [docs.typesafe.ai/legal](https://docs.typesafe.ai/legal), [help.typesafe.ai — pricing & rate limits](https://help.typesafe.ai/articles/5187202169-how-much-does-jev-cost) *(note: vendor docs explicitly note `USD 0.042/M` standard rate applies Jan 1, 2027 00:00 UTC after Dec 31, 2026 50% promo; US-only endpoint `1.1×`; 24-month LTSafe guarantee through Dec 16, 2028)*.
- **TypeSafe Self-Consistency Cookbook (Jev 1.14 vs. LLMs)**: [docs.typesafe.ai/cookbooks/consistency_noul_cookbook](https://docs.typesafe.ai/cookbooks/consistency_noul_cookbook) and [parallel_questions](https://docs.typesafe.ai/cookbooks/parallel_questions) *(vendor-authored evals; treat headline speed/cost multipliers conservatively)*.
- **TypeSafe Independent Reviews & Coverage**: [DataCamp — Jev Explained (Sept 2026)](https://www.datacamp.com/blog/system-one-models-jev) *(documents vendor candor on subsidized pricing)*; [StationX — Jev AI (Sept 2026)](https://app.stationx.net/articles/jev-ai-cybersecurity); [Simular — What Is Jev (Jan 2027)](https://www.simular.ai/articles/what-is-jev); [OpenRouter — Jev 1.14 / 1.16](https://openrouter.ai/typesafe/jev-1.16).
- **Google Gemini Decision 1 & 2 (`USD 0.10/M` input, free output)**: [Google Blog — Gemini Decisions API (Nov 2026)](https://blog.google/innovation-and-ai/technology/developers-tools/gemini-decisions-api/) and [Gemini Decision 2 (Dec 15, 2026)](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-decision-2/).
- **Open-Weights System One Equivalents**: [Hugging Face `transformers` — `JevForDecision` (Dec 18, 2026)](https://huggingface.co/docs/transformers/model_doc/jev); [HITsz-TMG `JevEmbed` & `JevEmbed-Data-V2` (Dec 2026)](https://github.com/HITsz-TMG/JevEmbed); [Convai Innovations `Laya` (Apache 2.0, 421M)](https://huggingface.co/convaiinnovations/laya); [OrcaRouter — Laya vs Decider (Sept 2026)](https://www.orcarouter.ai/blog/laya-vs-decider); [`local-jev-bench` (Dec 2026)](https://github.com/tak-bro/local-jev-bench); [Minerva `OpenDecider`](https://github.com/Minerva-Laboratories/OpenDecider); [`deberta-v3-large-zeroshot-v2.0` INT8 ONNX (`538.8 MB`)](https://webai.show/models/deberta-v3-large-zeroshot-v2-0/).
- **On-Device React Native AI & OS-Native Frameworks (Dec 2026)**: [Software Mansion — On-Device AI in React Native: 2026 Benchmark (Dec 17, 2026)](https://ai.swmansion.com/blog/on-device-ai-react-native-benchmark) *(iPhone 17 & Galaxy S23; 14 libraries; RAM, binary size, JSON validity, Apple FM refusal rates)*; [React Native ExecuTorch Native Binary Sizes](https://docs.swmansion.com/react-native-executorch/docs/core-and-advanced/native-libraries); [Android Developers Blog — ML Kit Decisions API Alpha (Dec 8, 2026)](https://developer.android.com/blog/posts/fast-calibrated-on-device-decisions-ml-kit-decisions-api); [Apple Foundation Models 3rd Gen (June 2026)](https://machinelearning.apple.com/research/introducing-third-generation-of-apple-foundation-models).
- **On-Device Embeddings**: [MVP Factory — `all-MiniLM-L6-v2` INT8 + ONNX Runtime Mobile size breakdown (Mar 2026)](https://mvpfactory.io/blog/building-a-local-rag-pipeline-on-mobile-vector-search-with-sqlite-on-device/); [Hugging Face — `EmbeddingGemma` (308M, <200 MB RAM quantized)](https://huggingface.co/blog/embeddinggemma).
- **Cloud LLM Pricing & Retirements (Verified Late Dec 2026 / Jan 1, 2027)**: [OpenAI API Pricing (`gpt-6-luna`, `gpt-6.2-sol`, `gpt-6.3-astra`)](https://developers.openai.com/api/docs/pricing) & [OpenAI Decisions Guide](https://developers.openai.com/api/docs/guides/decisions); [Anthropic Claude Platform Pricing (`claude-haiku-5-5`, `claude-sonnet-5-6`, `claude-opus-5-6`)](https://platform.claude.com/docs/en/about-claude/pricing); [AI Weekly — Gemini 3.8/3.6 Flash Jan 1, 2027 Price Doubling (`USD 1.50 / 7.50`)](https://aiweekly.co/alerts/google-doubles-gemini-flash-api-prices-starting-january-1-2027); [AI Superior — Dec 2026 Model Retirements (`GPT-5`, `Gemini 2.5`)](https://aisuperior.com/cost-comparison-of-llm-models/).
