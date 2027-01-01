import { describe, expect, it } from 'vitest';

import rawTokens from '../../../docs/design/tokens.json';
import {
  DYNAMICISM_CAUTION_THRESHOLD,
  accessibility,
  accentBudget,
  darkTheme,
  defaultMode,
  getDynamicismColor,
  getTheme,
  lightTheme,
  schemaVersion,
  typography,
} from '../index';
import type { AccentRole, ThemeMode } from '../index';

const EXPECTED_ACCENT_ROLES: readonly AccentRole[] = [
  'progressFill',
  'setCheckmark',
  'dynamicismMetric',
  'shuffleSwappedMarker',
  'shuffleButtonBorder',
  'lockedExerciseIcon',
  'prHighlight',
];

const MODES: readonly ThemeMode[] = ['dark', 'light'];

function parseHexRgb(hex: string): readonly [number, number, number] {
  const normalized = hex.trim();
  const match = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(normalized);
  if (!match) {
    throw new RangeError(`Expected 3- or 6-digit hex color token, received: ${hex}`);
  }
  const digits = match[1];
  if (digits.length === 3) {
    const r = Number.parseInt(digits[0] + digits[0], 16);
    const g = Number.parseInt(digits[1] + digits[1], 16);
    const b = Number.parseInt(digits[2] + digits[2], 16);
    return [r, g, b];
  }
  const r = Number.parseInt(digits.slice(0, 2), 16);
  const g = Number.parseInt(digits.slice(2, 4), 16);
  const b = Number.parseInt(digits.slice(4, 6), 16);
  return [r, g, b];
}

function srgbToLinear(channel: number): number {
  const normalized = channel / 255;
  return normalized <= 0.04045 ? normalized / 12.92 : Math.pow((normalized + 0.055) / 1.055, 2.4);
}

function getRelativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

function getContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const lum1 = getRelativeLuminance(foregroundHex);
  const lum2 = getRelativeLuminance(backgroundHex);
  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('theme tokens schema and governance (DES-001)', () => {
  it('matches tokens.json schemaVersion 1.1.0 and dark default mode', () => {
    expect(rawTokens.$schemaVersion).toBe('1.1.0');
    expect(schemaVersion).toBe('1.1.0');
    expect(rawTokens.defaultMode).toBe('dark');
    expect(defaultMode).toBe('dark');
    expect(getTheme()).toBe(darkTheme);
    expect(getTheme('dark')).toBe(darkTheme);
    expect(getTheme('light')).toBe(lightTheme);
  });

  it('enforces the 95/5 monochrome budget and all 7 allowedAccentRoles', () => {
    expect(accentBudget.maxChromaticAccents).toBe(1);
    expect(accentBudget.maxAccentScreenCoveragePct).toBeLessThanOrEqual(10);
    expect(accentBudget.allowedAccentRoles).toHaveLength(7);
    for (const role of EXPECTED_ACCENT_ROLES) {
      expect(accentBudget.allowedAccentRoles).toContain(role);
      expect(accentBudget.roleNotes[role].length).toBeGreaterThan(0);
    }
  });

  it('enforces accessibility floor tokens and tabular numerals', () => {
    expect(accessibility.minTouchTargetPt).toBeGreaterThanOrEqual(44);
    expect(accessibility.minTouchTargetDp).toBeGreaterThanOrEqual(48);
    expect(accessibility.minBodyContrast).toBeGreaterThanOrEqual(4.5);
    expect(accessibility.minUiContrast).toBeGreaterThanOrEqual(3.0);
    expect(accessibility.maxFontScaleSupport).toBeGreaterThanOrEqual(1.5);
    expect(typography.fontFamily.numeralFontVariant).toContain('tabular-nums');
    expect(typography.scale.heroTimer.tabularNums).toBe(true);
    expect(typography.scale.heroMetric.tabularNums).toBe(true);
    expect(typography.scale.tableValue.tabularNums).toBe(true);
  });

  it('derives dark and light palettes directly from tokens.json without drift', () => {
    for (const mode of MODES) {
      const theme = getTheme(mode);
      const rawPalette = rawTokens.color[mode];
      expect(theme.colors.bg.canvas).toBe(rawPalette.bg.canvas.value);
      expect(theme.colors.bg.surface).toBe(rawPalette.bg.surface.value);
      expect(theme.colors.bg.surfaceElevated).toBe(rawPalette.bg.surfaceElevated.value);
      expect(theme.colors.border.hairline).toBe(rawPalette.border.hairline.value);
      expect(theme.colors.border.strong).toBe(rawPalette.border.strong.value);
      expect(theme.colors.text.primary).toBe(rawPalette.text.primary.value);
      expect(theme.colors.text.secondary).toBe(rawPalette.text.secondary.value);
      expect(theme.colors.text.muted).toBe(rawPalette.text.muted.value);
      expect(theme.colors.icon.default).toBe(rawPalette.icon.default.value);
      expect(theme.colors.icon.muted).toBe(rawPalette.icon.muted.value);
      expect(theme.colors.track.inactive).toBe(rawPalette.track.inactive.value);
      expect(theme.colors.cta.primaryBg).toBe(rawPalette.cta.primaryBg.value);
      expect(theme.colors.cta.primaryText).toBe(rawPalette.cta.primaryText.value);
      expect(theme.colors.accent.primary).toBe(rawPalette.accent.primary.value);
      expect(theme.colors.accent.onPrimary).toBe(rawPalette.accent.onPrimary.value);
      expect(theme.colors.accent.subtleBg).toBe(rawPalette.accent.subtleBg.value);
      expect(theme.colors.status.caution).toBe(rawPalette.status.caution.value);
      expect(theme.colors.status.onCaution).toBe(rawPalette.status.onCaution.value);
      expect(theme.colors.status.cautionSubtleBg).toBe(rawPalette.status.cautionSubtleBg.value);
      expect(theme.colors.status.destructive).toBe(rawPalette.status.destructive.value);
    }
  });
});

describe('WCAG 2.1 AA contrast matrix (NFR-A11Y-002)', () => {
  for (const mode of MODES) {
    describe(`${mode} mode`, () => {
      const theme = getTheme(mode);
      const surfaces = [
        ['bg.canvas', theme.colors.bg.canvas],
        ['bg.surface', theme.colors.bg.surface],
        ['bg.surfaceElevated', theme.colors.bg.surfaceElevated],
      ] as const;

      const textAndAccentTokens = [
        ['text.primary', theme.colors.text.primary],
        ['text.secondary', theme.colors.text.secondary],
        ['text.muted', theme.colors.text.muted],
        ['icon.default', theme.colors.icon.default],
        ['accent.primary', theme.colors.accent.primary],
        ['status.caution', theme.colors.status.caution],
        ['status.destructive', theme.colors.status.destructive],
      ] as const;

      for (const [surfaceName, surfaceHex] of surfaces) {
        for (const [tokenName, tokenHex] of textAndAccentTokens) {
          it(`${tokenName} on ${surfaceName} meets >= 4.5:1`, () => {
            expect(getContrastRatio(tokenHex, surfaceHex)).toBeGreaterThanOrEqual(4.5);
          });
        }

        it(`icon.muted on ${surfaceName} meets >= 3.0:1`, () => {
          expect(getContrastRatio(theme.colors.icon.muted, surfaceHex)).toBeGreaterThanOrEqual(3.0);
        });
      }

      it('cta.primaryText on cta.primaryBg meets >= 4.5:1', () => {
        expect(
          getContrastRatio(theme.colors.cta.primaryText, theme.colors.cta.primaryBg),
        ).toBeGreaterThanOrEqual(4.5);
      });

      it('accent.onPrimary on accent.primary meets >= 4.5:1', () => {
        expect(
          getContrastRatio(theme.colors.accent.onPrimary, theme.colors.accent.primary),
        ).toBeGreaterThanOrEqual(4.5);
      });

      it('status.onCaution on status.caution meets >= 4.5:1', () => {
        expect(
          getContrastRatio(theme.colors.status.onCaution, theme.colors.status.caution),
        ).toBeGreaterThanOrEqual(4.5);
      });
    });
  }
});

describe('getDynamicismColor threshold behavior', () => {
  it('uses threshold 50', () => {
    expect(DYNAMICISM_CAUTION_THRESHOLD).toBe(50);
  });

  for (const mode of MODES) {
    it(`resolves accent.primary for >= 50 and status.caution for < 50 in ${mode} mode`, () => {
      const theme = getTheme(mode);

      for (const highScore of [50, 84, 100]) {
        const resolved = getDynamicismColor(highScore, mode);
        expect(resolved).toBe(theme.colors.accent.primary);
        expect(resolved).not.toBe(theme.colors.status.destructive);
      }

      for (const lowScore of [49.99, 44, 0]) {
        const resolved = getDynamicismColor(lowScore, mode);
        expect(resolved).toBe(theme.colors.status.caution);
        expect(resolved).not.toBe(theme.colors.status.destructive);
      }
    });
  }

  it('defaults to dark mode when mode is omitted', () => {
    expect(getDynamicismColor(50)).toBe(darkTheme.colors.accent.primary);
    expect(getDynamicismColor(49.99)).toBe(darkTheme.colors.status.caution);
  });
});
