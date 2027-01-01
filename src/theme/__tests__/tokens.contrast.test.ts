import { describe, expect, it } from 'vitest';

import { darkTheme, getDynamicismColor, getTheme } from '../index';
import type { ThemeMode } from '../index';

const MODES: readonly ThemeMode[] = ['dark', 'light'];

function getRelativeLuminance(hex: string): number {
  const match = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!match) {
    throw new RangeError(`Expected 3- or 6-digit hex color token, received: ${hex}`);
  }
  const digits = match[1];
  const full = digits.length === 3 ? [...digits].map((ch) => ch + ch).join('') : digits;
  const toLinear = (offset: number): number => {
    const channel = Number.parseInt(full.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(0) + 0.7152 * toLinear(2) + 0.0722 * toLinear(4);
}

function getContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const lum1 = getRelativeLuminance(foregroundHex);
  const lum2 = getRelativeLuminance(backgroundHex);
  return (Math.max(lum1, lum2) + 0.05) / (Math.min(lum1, lum2) + 0.05);
}

describe('WCAG 2.1 AA contrast matrix (NFR-A11Y-002)', () => {
  it.each(MODES)('meets contrast thresholds across surfaces and pairs in %s mode', (mode) => {
    const { colors } = getTheme(mode);
    const surfaces: readonly [string, string][] = [
      ['bg.canvas', colors.bg.canvas],
      ['bg.surface', colors.bg.surface],
      ['bg.surfaceElevated', colors.bg.surfaceElevated],
    ];
    const foregrounds: readonly [string, string][] = [
      ['text.primary', colors.text.primary],
      ['text.secondary', colors.text.secondary],
      ['text.muted', colors.text.muted],
      ['icon.default', colors.icon.default],
      ['accent.primary', colors.accent.primary],
      ['status.caution', colors.status.caution],
      ['status.destructive', colors.status.destructive],
    ];

    for (const [surfaceName, surfaceHex] of surfaces) {
      for (const [fgName, fgHex] of foregrounds) {
        expect(
          getContrastRatio(fgHex, surfaceHex),
          `${fgName} on ${surfaceName}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
      expect(
        getContrastRatio(colors.icon.muted, surfaceHex),
        `icon.muted on ${surfaceName}`,
      ).toBeGreaterThanOrEqual(3.0);
    }

    const pairs: readonly [string, string, string][] = [
      ['cta.primaryText on cta.primaryBg', colors.cta.primaryText, colors.cta.primaryBg],
      ['accent.onPrimary on accent.primary', colors.accent.onPrimary, colors.accent.primary],
      ['status.onCaution on status.caution', colors.status.onCaution, colors.status.caution],
    ];
    for (const [label, fgHex, bgHex] of pairs) {
      expect(getContrastRatio(fgHex, bgHex), label).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('getDynamicismColor threshold behavior', () => {
  it.each(MODES)('maps >= 50 to accent.primary and < 50 to status.caution in %s mode', (mode) => {
    const { colors } = getTheme(mode);
    for (const score of [50, 84, 100]) {
      const color = getDynamicismColor(score, mode);
      expect(color).toBe(colors.accent.primary);
      expect(color).not.toBe(colors.status.destructive);
    }
    for (const score of [49.99, 44, 0]) {
      const color = getDynamicismColor(score, mode);
      expect(color).toBe(colors.status.caution);
      expect(color).not.toBe(colors.status.destructive);
    }
  });

  it('defaults to dark mode when mode is omitted', () => {
    expect(getDynamicismColor(50)).toBe(darkTheme.colors.accent.primary);
    expect(getDynamicismColor(49.99)).toBe(darkTheme.colors.status.caution);
  });
});
