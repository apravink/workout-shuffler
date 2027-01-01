import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { createSeededRng, fnv1a32, mulberry32, nextInt, normalizeSeed } from '../prng';

describe('prng', () => {
  describe('fnv1a32', () => {
    it('matches ADR-003 and standard FNV-1a 32-bit golden vectors', () => {
      expect(fnv1a32('')).toBe(0x811c9dc5);
      expect(fnv1a32('a')).toBe(0xe40c292c);
      expect(fnv1a32('foobar')).toBe(0xbf9cf968);
      expect(fnv1a32('workout-shuffler:v1:seed')).toBe(0x29d3ab28);
    });

    it('hashes multi-byte UTF-8 inputs deterministically', () => {
      const twoByte = fnv1a32('café');
      const threeByte = fnv1a32('日本語');
      const astral = fnv1a32('🏋️💪');
      const loneHigh = fnv1a32('\ud800x');

      for (const h of [twoByte, threeByte, astral, loneHigh]) {
        expect(Number.isInteger(h)).toBe(true);
        expect(h).toBeGreaterThanOrEqual(0);
        expect(h).toBeLessThanOrEqual(0xffffffff);
      }
      expect(fnv1a32('🏋️💪')).toBe(astral);
      expect(fnv1a32('\ud800x')).toBe(loneHigh);
    });

    it('produces unsigned 32-bit integers deterministically for arbitrary strings', () => {
      fc.assert(
        fc.property(fc.string(), (input) => {
          const first = fnv1a32(input);
          const second = fnv1a32(input);
          expect(first).toBe(second);
          expect(Number.isInteger(first)).toBe(true);
          expect(first).toBeGreaterThanOrEqual(0);
          expect(first).toBeLessThanOrEqual(0xffffffff);
        }),
        { numRuns: 1000 },
      );
    });
  });

  describe('normalizeSeed', () => {
    it('normalizes strings and finite numbers into uint32 and rejects non-finite numbers', () => {
      expect(normalizeSeed('workout-shuffler:v1:seed')).toBe(0x29d3ab28);
      expect(normalizeSeed(42)).toBe(42);
      expect(normalizeSeed(-1)).toBe(0xffffffff);
      expect(() => normalizeSeed(Number.NaN)).toThrow(RangeError);
      expect(() => normalizeSeed(Number.POSITIVE_INFINITY)).toThrow(RangeError);
      expect(() => normalizeSeed(Number.NEGATIVE_INFINITY)).toThrow(RangeError);
    });
  });

  describe('mulberry32', () => {
    it('matches ADR-003 verified golden sequence for seed "workout-shuffler:v1:seed"', () => {
      const rng = mulberry32(fnv1a32('workout-shuffler:v1:seed'));
      const draws = [rng(), rng(), rng()];
      expect(draws).toEqual([0.1577230147086084, 0.17998701822943985, 0.23468970437534153]);
    });

    it('reproduces sequences across twin instances and diverges on distinct seeds', () => {
      const a = mulberry32(123456);
      const b = mulberry32(123456);
      const c = mulberry32(123457);

      const seqA = Array.from({ length: 100 }, () => a());
      const seqB = Array.from({ length: 100 }, () => b());
      expect(seqA).toEqual(seqB);
      expect(seqA[0]).not.toBe(c());
    });

    it('always yields finite values in [0, 1) reproducibly', () => {
      fc.assert(
        fc.property(fc.integer({ min: 0, max: 0xffffffff }), (seed) => {
          const r1 = mulberry32(seed);
          const r2 = mulberry32(seed);
          for (let i = 0; i < 20; i += 1) {
            const v1 = r1();
            const v2 = r2();
            expect(v1).toBe(v2);
            expect(Number.isFinite(v1)).toBe(true);
            expect(v1).toBeGreaterThanOrEqual(0);
            expect(v1).toBeLessThan(1);
          }
        }),
        { numRuns: 1000 },
      );
    });
  });

  describe('nextInt and createSeededRng', () => {
    it('rejects non-positive or non-integer maxExclusive values', () => {
      const rng = mulberry32(1);
      expect(nextInt(rng, 1)).toBe(0);
      expect(() => nextInt(rng, 0)).toThrow(RangeError);
      expect(() => nextInt(rng, -5)).toThrow(RangeError);
      expect(() => nextInt(rng, 1.5)).toThrow(RangeError);
      expect(() => nextInt(rng, Number.NaN)).toThrow(RangeError);
    });

    it('returns deterministic bounded integers via createSeededRng', () => {
      const seededA = createSeededRng('routine-1:session-2:attempt-0');
      const seededB = createSeededRng('routine-1:session-2:attempt-0');
      expect(seededA.seedUint32).toBe(fnv1a32('routine-1:session-2:attempt-0'));
      expect(seededA.seedUint32).toBe(seededB.seedUint32);
      expect(seededA.nextFloat()).toBe(seededB.nextFloat());
      expect(seededA.nextInt(10)).toBe(seededB.nextInt(10));

      fc.assert(
        fc.property(
          fc.integer({ min: 0, max: 0xffffffff }),
          fc.integer({ min: 1, max: 10000 }),
          (seed, maxExclusive) => {
            const rng = createSeededRng(seed);
            const value = rng.nextInt(maxExclusive);
            expect(Number.isInteger(value)).toBe(true);
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThan(maxExclusive);
          },
        ),
        { numRuns: 1000 },
      );
    });
  });
});
