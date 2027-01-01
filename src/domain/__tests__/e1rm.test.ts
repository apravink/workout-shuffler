import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  MAX_EPLEY_PR_REPS,
  MAX_TAPER_REPS,
  dynamicismRepMultiplier,
  estimateDynamicismE1rm,
  estimateE1rm,
} from '../e1rm';

describe('e1rm', () => {
  it('exposes documented Epley and taper repetition boundaries', () => {
    expect(MAX_EPLEY_PR_REPS).toBe(15);
    expect(MAX_TAPER_REPS).toBe(30);
  });

  describe('estimateE1rm (PR Epley 1..15)', () => {
    it('matches exact Epley anchors and rejects out-of-range reps or invalid weights', () => {
      expect(estimateE1rm(100, 1)).toBe(100);
      expect(estimateE1rm(100, 5)).toBeCloseTo(116.6667, 4);
      expect(estimateE1rm(100, 10)).toBeCloseTo(133.3333, 4);
      expect(estimateE1rm(100, 15)).toBe(150);
      expect(estimateE1rm(100, 16)).toBeNull();
      expect(estimateE1rm(100, 0)).toBeNull();
      expect(estimateE1rm(100, -3)).toBeNull();
      expect(estimateE1rm(0, 5)).toBeNull();
      expect(estimateE1rm(-60, 5)).toBeNull();
      expect(estimateE1rm(Number.NaN, 5)).toBeNull();
      expect(estimateE1rm(Number.POSITIVE_INFINITY, 5)).toBeNull();
      expect(estimateE1rm(100, Number.NaN)).toBeNull();
    });

    it('returns null for non-reps logging units (seconds, meters)', () => {
      expect(estimateE1rm(75, 60, 'seconds')).toBeNull();
      expect(estimateE1rm(75, 10, 'seconds')).toBeNull();
      expect(estimateE1rm(50, 40, 'meters')).toBeNull();
      expect(estimateE1rm(50, 10, 'meters')).toBeNull();
    });
  });

  describe('dynamicismRepMultiplier and estimateDynamicismE1rm', () => {
    it('matches exact endurance taper anchors and caps flat at 30+ reps', () => {
      expect(dynamicismRepMultiplier(Number.NaN)).toBe(1.0);
      expect(dynamicismRepMultiplier(-5)).toBe(1.0);
      expect(dynamicismRepMultiplier(0)).toBe(1.0);
      expect(dynamicismRepMultiplier(1)).toBe(1.0);
      expect(dynamicismRepMultiplier(5)).toBeCloseTo(1.1667, 4);
      expect(dynamicismRepMultiplier(10)).toBeCloseTo(1.3333, 4);
      expect(dynamicismRepMultiplier(15)).toBe(1.5);
      expect(dynamicismRepMultiplier(20)).toBeCloseTo(1.5833, 4);
      expect(dynamicismRepMultiplier(25)).toBeCloseTo(1.6667, 4);
      expect(dynamicismRepMultiplier(30)).toBe(1.75);
      expect(dynamicismRepMultiplier(40)).toBe(1.75);
      expect(dynamicismRepMultiplier(100)).toBe(1.75);

      expect(estimateDynamicismE1rm(100, 1)).toBe(100);
      expect(estimateDynamicismE1rm(100, 20)).toBeCloseTo(158.3333, 4);
      expect(estimateDynamicismE1rm(100, 30)).toBe(175);
      expect(estimateDynamicismE1rm(100, 50)).toBe(175);
      expect(estimateDynamicismE1rm(0, 10)).toBeNull();
      expect(estimateDynamicismE1rm(-10, 10)).toBeNull();
      expect(estimateDynamicismE1rm(100, 0)).toBeNull();
      expect(estimateDynamicismE1rm(75, 60, 'seconds')).toBeNull();
      expect(estimateDynamicismE1rm(50, 40, 'meters')).toBeNull();
    });

    it('is monotonic in weight and reps across 1..30 (property)', () => {
      fc.assert(
        fc.property(
          fc.double({ min: 0.1, max: 500, noNaN: true }),
          fc.double({ min: 0.1, max: 500, noNaN: true }),
          fc.integer({ min: 1, max: 30 }),
          fc.integer({ min: 1, max: 30 }),
          (wA, wB, rA, rB) => {
            const wLow = Math.min(wA, wB);
            const wHigh = Math.max(wA, wB);
            const rLow = Math.min(rA, rB);
            const rHigh = Math.max(rA, rB);

            const byRepLow = estimateDynamicismE1rm(wLow, rLow);
            const byRepHigh = estimateDynamicismE1rm(wLow, rHigh);
            const byWeightHigh = estimateDynamicismE1rm(wHigh, rLow);

            expect(byRepLow).not.toBeNull();
            expect(byRepHigh).not.toBeNull();
            expect(byWeightHigh).not.toBeNull();
            if (byRepLow === null || byRepHigh === null || byWeightHigh === null) {
              throw new Error('Expected non-null dynamicism e1RM for valid reps input');
            }
            expect(byRepLow).toBeLessThanOrEqual(byRepHigh);
            expect(byRepLow).toBeLessThanOrEqual(byWeightHigh);
          },
        ),
        { numRuns: 1000 },
      );
    });

    it('caps flat at w * 1.75 for reps >= 30 and matches estimateE1rm at r = 15', () => {
      fc.assert(
        fc.property(
          fc.double({ min: 0.1, max: 500, noNaN: true }),
          fc.integer({ min: 30, max: 500 }),
          (weightKg, highReps) => {
            expect(estimateDynamicismE1rm(weightKg, highReps)).toBe(weightKg * 1.75);
            expect(estimateE1rm(weightKg, 15)).toBe(estimateDynamicismE1rm(weightKg, 15));
          },
        ),
        { numRuns: 1000 },
      );
    });

    it('excludes seconds and meters logging units for both functions (property)', () => {
      fc.assert(
        fc.property(
          fc.double({ min: 0.1, max: 500, noNaN: true }),
          fc.integer({ min: 1, max: 300 }),
          fc.constantFrom<'seconds' | 'meters'>('seconds', 'meters'),
          (weightKg, reps, unit) => {
            expect(estimateE1rm(weightKg, reps, unit)).toBeNull();
            expect(estimateDynamicismE1rm(weightKg, reps, unit)).toBeNull();
          },
        ),
        { numRuns: 1000 },
      );
    });
  });
});
