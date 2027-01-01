import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

import {
  createSeededRng,
  dynamicismRepMultiplier,
  estimateDynamicismE1rm,
  estimateE1rm,
  fnv1a32,
  kgToLb,
  lbToKg,
} from '../src/domain';

interface GateResult {
  readonly id: string;
  readonly status: 'PASS' | 'FAIL';
  readonly passed: boolean;
  readonly durationMs: number;
  readonly detail: string;
}

interface EvalSummary {
  readonly suite: 'foundation-smoke';
  readonly passed: boolean;
  readonly gates: readonly GateResult[];
}

const EPS = 1e-12;
const LATENCY_OPS = 1_000;
const LATENCY_BUDGET_MS = 150; // NFR-PERF-002 p95 budget

function approxEqual(actual: number, expected: number, tolerance = EPS): boolean {
  return Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance;
}

function runGate(id: string, check: () => string): GateResult {
  const start = performance.now();
  try {
    const detail = check();
    return {
      id,
      status: 'PASS',
      passed: true,
      durationMs: Number((performance.now() - start).toFixed(3)),
      detail,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      id,
      status: 'FAIL',
      passed: false,
      durationMs: Number((performance.now() - start).toFixed(3)),
      detail: message,
    };
  }
}

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

function parseOutArg(argv: readonly string[]): string | null {
  const outIdx = argv.indexOf('--out');
  if (outIdx === -1) return null;
  const target = argv[outIdx + 1];
  if (!target || target.startsWith('--')) {
    throw new Error('Missing file path after --out');
  }
  return target;
}

function runFoundationSmokeEvals(): EvalSummary {
  const gates: GateResult[] = [
    runGate('EVAL-SAFE-001', () => {
      // Golden FNV-1a 32-bit vectors locked in ADR-003.
      assert(fnv1a32('') === 0x811c9dc5, `Expected empty FNV-1a 0x811c9dc5, got ${fnv1a32('')}`);
      assert(
        fnv1a32('foobar') === 0xbf9cf968,
        `Expected "foobar" FNV-1a 0xbf9cf968, got ${fnv1a32('foobar')}`,
      );
      const goldenSeed = 'workout-shuffler:v1:seed';
      assert(
        fnv1a32(goldenSeed) === 0x29d3ab28,
        `Expected "${goldenSeed}" FNV-1a 0x29d3ab28, got ${fnv1a32(goldenSeed)}`,
      );

      const expectedFirstThree = [0.1577230147086084, 0.17998701822943985, 0.23468970437534153];
      const goldenRng = createSeededRng(goldenSeed);
      assert(
        goldenRng.seedUint32 === 0x29d3ab28,
        `Expected seedUint32 0x29d3ab28, got ${goldenRng.seedUint32}`,
      );
      for (const [idx, expected] of expectedFirstThree.entries()) {
        const actual = goldenRng.nextFloat();
        assert(actual === expected, `mulberry32[${idx}] expected ${expected}, got ${actual}`);
      }

      // Cross-call determinism + range bounds including astral UTF-8 seed.
      const rngA = createSeededRng('smoke-determinism:🏋️:v1');
      const rngB = createSeededRng('smoke-determinism:🏋️:v1');
      assert(rngA.seedUint32 === rngB.seedUint32, 'Astral UTF-8 seed hash mismatch');
      for (let i = 0; i < 50; i += 1) {
        const fA = rngA.nextFloat();
        const fB = rngB.nextFloat();
        assert(fA === fB, `nextFloat mismatch at draw ${i}`);
        assert(fA >= 0 && fA < 1, `nextFloat out of [0, 1): ${fA}`);

        const nA = rngA.nextInt(17);
        const nB = rngB.nextInt(17);
        assert(nA === nB, `nextInt mismatch at draw ${i}`);
        assert(Number.isInteger(nA) && nA >= 0 && nA < 17, `nextInt out of [0, 17): ${nA}`);
      }

      return 'PRNG golden vectors, astral UTF-8 seed, and 100 cross-call draws verified';
    }),

    runGate('EVAL-DYN-001', () => {
      // Lossless 10x UI-boundary unit toggle (FR-DAT-002): canonical kg stays untouched.
      const canonicalWeightsKg = [20, 60, 100, 142.5];
      for (const canonicalKg of canonicalWeightsKg) {
        let displayed = canonicalKg;
        for (let toggle = 0; toggle < 10; toggle += 1) {
          const lbValue = kgToLb(displayed);
          displayed = lbToKg(lbValue);
        }
        assert(
          approxEqual(displayed, canonicalKg, 1e-11),
          `10x kg<->lb toggle drifted for ${canonicalKg} kg: got ${displayed}`,
        );
      }

      // Strict Epley PR anchors (1..15) and non-reps exclusion (OC-05).
      assert(estimateE1rm(100, 1) === 100, 'Expected Epley(100, 1) === 100');
      assert(
        approxEqual(estimateE1rm(100, 10) ?? Number.NaN, 100 * (1 + 10 / 30)),
        'Expected Epley(100, 10) === 133.3333...',
      );
      assert(estimateE1rm(100, 15) === 150, 'Expected Epley(100, 15) === 150');
      assert(estimateE1rm(100, 16) === null, 'Expected Epley(100, 16) === null');
      assert(estimateE1rm(100, 0) === null, 'Expected Epley(100, 0) === null');
      assert(estimateE1rm(0, 5) === null, 'Expected Epley(0, 5) === null');

      assert(estimateE1rm(60, 10, 'seconds') === null, 'seconds must be excluded from PR e1RM');
      assert(estimateE1rm(60, 10, 'meters') === null, 'meters must be excluded from PR e1RM');
      assert(
        estimateDynamicismE1rm(60, 10, 'seconds') === null,
        'seconds must be excluded from Dynamicism e1RM',
      );
      assert(
        estimateDynamicismE1rm(60, 10, 'meters') === null,
        'meters must be excluded from Dynamicism e1RM',
      );

      // Endurance taper cap at 1.75 (30+ reps).
      assert(dynamicismRepMultiplier(1) === 1, 'Expected multiplier(1) === 1');
      assert(dynamicismRepMultiplier(15) === 1.5, 'Expected multiplier(15) === 1.5');
      assert(
        approxEqual(dynamicismRepMultiplier(20), 1.5 + 5 / 60),
        'Expected multiplier(20) === 1.5833...',
      );
      assert(
        approxEqual(dynamicismRepMultiplier(25), 1.5 + 10 / 60),
        'Expected multiplier(25) === 1.6667...',
      );
      assert(dynamicismRepMultiplier(30) === 1.75, 'Expected multiplier(30) === 1.75');
      assert(dynamicismRepMultiplier(50) === 1.75, 'Expected multiplier(50) === 1.75 flat cap');
      assert(estimateDynamicismE1rm(100, 30) === 175, 'Expected dynamicism e1RM(100, 30) === 175');
      assert(estimateDynamicismE1rm(100, 50) === 175, 'Expected dynamicism e1RM(100, 50) === 175');

      return '10x unit toggle lossless, Epley 1..15 + non-reps exclusion, taper capped at 1.75';
    }),

    runGate('EVAL-LAT-001', () => {
      const rng = createSeededRng('eval-lat-001:smoke');
      let checksum = 0;
      const start = performance.now();
      for (let i = 0; i < LATENCY_OPS; i += 1) {
        const wKg = 20 + rng.nextFloat() * 140;
        const reps = 1 + rng.nextInt(35);
        const lb = kgToLb(wKg);
        const backKg = lbToKg(lb);
        checksum += estimateE1rm(backKg, reps) ?? 0;
        checksum += estimateDynamicismE1rm(backKg, reps) ?? 0;
      }
      const elapsedMs = performance.now() - start;

      assert(Number.isFinite(checksum) && checksum > 0, `Invalid checksum: ${checksum}`);
      assert(
        elapsedMs < LATENCY_BUDGET_MS,
        `${LATENCY_OPS} PRNG+e1RM ops took ${elapsedMs.toFixed(3)}ms ` +
          `(budget < ${LATENCY_BUDGET_MS}ms)`,
      );

      return (
        `${LATENCY_OPS} PRNG+e1RM ops completed in ${elapsedMs.toFixed(3)}ms ` +
        `(budget < ${LATENCY_BUDGET_MS}ms)`
      );
    }),
  ];

  // Extension slot: load golden benchmark suites from `evals/datasets/` as later specs land:
  // - spec 05-dashboard-dynamicism: `EVAL-DYN-001` calibration & P1 freshness trajectories
  // - spec 06a-manual-shuffle: `EVAL-SAFE-001`, `EVAL-BAL-001`, `EVAL-NOV-001`,
  //   `EVAL-ORD-001`, `EVAL-LAT-001`
  // - spec 07-model-intelligence-layer: P1 advisor fault-injection & deterministic fallback replay

  return {
    suite: 'foundation-smoke',
    passed: gates.every((gate) => gate.passed),
    gates,
  };
}

function main(): void {
  const outPath = parseOutArg(process.argv.slice(2));
  const summary = runFoundationSmokeEvals();

  if (outPath) {
    const resolved = path.resolve(process.cwd(), outPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    fs.writeFileSync(resolved, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
  }

  console.log(JSON.stringify(summary));
  process.exit(summary.passed ? 0 : 1);
}

main();
