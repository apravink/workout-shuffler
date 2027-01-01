// Cross-engine deterministic PRNG (OD-07, NFR-SAFE-002, NFR-PLAT-002).
// Uses strictly 32-bit unsigned arithmetic via Math.imul and >>> 0 with pure-JS
// UTF-8 encoding so Node V8, iOS Hermes, and Android Hermes match byte-for-byte.

export type Uint32 = number;
export type Prng = () => number;

export interface SeededRng {
  readonly seedUint32: Uint32;
  nextFloat(): number;
  nextInt(maxExclusive: number): number;
}

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const MULBERRY_INCREMENT = 0x6d2b79f5;
const UINT32_MODULUS = 4294967296;

/** Deterministic FNV-1a 32-bit hash over UTF-8 bytes of `input` (returns uint32). */
export function fnv1a32(input: string): Uint32 {
  let hash = FNV_OFFSET_BASIS;
  const mix = (byte: number): void => {
    hash ^= byte;
    hash = Math.imul(hash, FNV_PRIME);
  };

  for (let i = 0; i < input.length; i += 1) {
    let code = input.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = ((code - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
        i += 1;
      }
    }

    if (code <= 0x7f) {
      mix(code);
    } else if (code <= 0x7ff) {
      mix(0xc0 | (code >> 6));
      mix(0x80 | (code & 0x3f));
    } else if (code <= 0xffff) {
      mix(0xe0 | (code >> 12));
      mix(0x80 | ((code >> 6) & 0x3f));
      mix(0x80 | (code & 0x3f));
    } else {
      mix(0xf0 | (code >> 18));
      mix(0x80 | ((code >> 12) & 0x3f));
      mix(0x80 | ((code >> 6) & 0x3f));
      mix(0x80 | (code & 0x3f));
    }
  }

  return hash >>> 0;
}

/** Normalizes a string or finite numeric seed into an unsigned 32-bit integer. */
export function normalizeSeed(seed: string | number): Uint32 {
  if (typeof seed === 'string') {
    return fnv1a32(seed);
  }
  if (!Number.isFinite(seed)) {
    throw new RangeError(`PRNG seed must be finite, received ${String(seed)}`);
  }
  return seed >>> 0;
}

/** Deterministic 32-bit mulberry32 PRNG yielding floats uniformly in [0, 1). */
export function mulberry32(seed: Uint32): Prng {
  let state = seed >>> 0;
  return () => {
    state = (state + MULBERRY_INCREMENT) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / UINT32_MODULUS;
  };
}

/** Returns a deterministic integer in [0, maxExclusive). */
export function nextInt(rng: Prng, maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError(
      `maxExclusive must be a positive integer, received ${String(maxExclusive)}`,
    );
  }
  return Math.floor(rng() * maxExclusive);
}

/** Creates a seeded PRNG wrapper exposing `seedUint32`, `nextFloat()`, and `nextInt()`. */
export function createSeededRng(seed: string | number): SeededRng {
  const seedUint32 = normalizeSeed(seed);
  const generator = mulberry32(seedUint32);
  return {
    seedUint32,
    nextFloat: generator,
    nextInt: (maxExclusive: number) => nextInt(generator, maxExclusive),
  };
}
