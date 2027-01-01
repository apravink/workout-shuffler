import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  KG_TO_LB,
  LB_TO_KG,
  formatWeightFromKg,
  gramsToKg,
  kgToGrams,
  kgToLb,
  lbToKg,
  roundDisplayWeight,
} from '../units';

describe('units', () => {
  it('exposes exact international avoirdupois constants', () => {
    expect(LB_TO_KG).toBe(0.45359237);
    expect(KG_TO_LB).toBe(1 / 0.45359237);
  });

  it('converts known reference weights accurately', () => {
    expect(kgToGrams(0)).toBe(0);
    expect(kgToGrams(20)).toBe(20000);
    expect(kgToGrams(75)).toBe(75000);
    expect(kgToGrams(lbToKg(100))).toBe(45359);
    expect(kgToGrams(lbToKg(45))).toBe(20412);
    expect(gramsToKg(45359)).toBe(45.359);
  });

  it('formats and rounds display weights without mutating canonical records', () => {
    const record = { weightKg: 60 };
    expect(formatWeightFromKg(record.weightKg, 'kg')).toBe('60.00');
    expect(formatWeightFromKg(record.weightKg, 'lb')).toBe('132.3');
    expect(formatWeightFromKg(record.weightKg, 'kg', 1)).toBe('60.0');
    expect(formatWeightFromKg(record.weightKg, 'lb', 0)).toBe('132');

    for (let i = 0; i < 10; i += 1) {
      formatWeightFromKg(record.weightKg, 'lb');
      formatWeightFromKg(record.weightKg, 'kg');
    }
    expect(record.weightKg).toBe(60);

    expect(roundDisplayWeight(100.04, 0.1)).toBe(100);
    expect(roundDisplayWeight(100.06, 0.1)).toBe(100.1);
    expect(roundDisplayWeight(62.3, 0.5)).toBe(62.5);
    expect(roundDisplayWeight(102, 5)).toBe(100);
  });

  it('rejects negative, non-finite, or malformed inputs with RangeError', () => {
    expect(() => kgToGrams(-1)).toThrow(RangeError);
    expect(() => kgToGrams(Number.NaN)).toThrow(RangeError);
    expect(() => kgToGrams(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => gramsToKg(-10)).toThrow(RangeError);
    expect(() => gramsToKg(10.5)).toThrow(RangeError);
    expect(() => kgToLb(-5)).toThrow(RangeError);
    expect(() => lbToKg(-5)).toThrow(RangeError);
    expect(() => roundDisplayWeight(-1, 0.5)).toThrow(RangeError);
    expect(() => roundDisplayWeight(10, 0)).toThrow(RangeError);
    expect(() => roundDisplayWeight(10, Number.NaN)).toThrow(RangeError);
    expect(() => formatWeightFromKg(10, 'kg', -1)).toThrow(RangeError);
    expect(() => formatWeightFromKg(10, 'kg', 7)).toThrow(RangeError);
    expect(() => formatWeightFromKg(10, 'kg', 1.5)).toThrow(RangeError);
  });

  it('round-trips canonical integer grams without error (property)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2_000_000 }), (grams) => {
        expect(kgToGrams(gramsToKg(grams))).toBe(grams);
      }),
      { numRuns: 1000 },
    );
  });

  it('round-trips lb <-> kg and keeps canonical weightKg across 10x toggles', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 20_000 }), (tenthsLb) => {
        const lb = tenthsLb / 10;
        const canonicalKg = lbToKg(lb);
        expect(Math.abs(kgToLb(canonicalKg) - lb)).toBeLessThanOrEqual(1e-10);

        const grams = kgToGrams(canonicalKg);
        const restoredLb = kgToLb(gramsToKg(grams));
        expect(Math.abs(restoredLb - lb)).toBeLessThanOrEqual(0.002);

        const initialKgDisplay = formatWeightFromKg(canonicalKg, 'kg');
        const initialLbDisplay = formatWeightFromKg(canonicalKg, 'lb');
        for (let toggle = 0; toggle < 10; toggle += 1) {
          expect(formatWeightFromKg(canonicalKg, 'lb')).toBe(initialLbDisplay);
          expect(formatWeightFromKg(canonicalKg, 'kg')).toBe(initialKgDisplay);
        }
      }),
      { numRuns: 1000 },
    );
  });

  it('preserves monotonicity for lbToKg and kgToLb (property)', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1000, noNaN: true }),
        fc.double({ min: 0, max: 1000, noNaN: true }),
        (a, b) => {
          const low = Math.min(a, b);
          const high = Math.max(a, b);
          expect(lbToKg(low)).toBeLessThanOrEqual(lbToKg(high));
          expect(kgToLb(low)).toBeLessThanOrEqual(kgToLb(high));
        },
      ),
      { numRuns: 1000 },
    );
  });
});
