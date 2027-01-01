import rawTokens from '../../docs/design/tokens.json';

export type ThemeMode = 'dark' | 'light';

export type FontWeight = '400' | '500' | '600' | '700' | '800' | '900';

export type TextTransform = 'none' | 'capitalize' | 'uppercase' | 'lowercase';

export type FontVariantToken = 'tabular-nums';

export type AccentRole =
  | 'progressFill'
  | 'setCheckmark'
  | 'dynamicismMetric'
  | 'shuffleSwappedMarker'
  | 'shuffleButtonBorder'
  | 'lockedExerciseIcon'
  | 'prHighlight'
  | 'exerciseMuscleHighlight';

export interface ColorPalette {
  readonly bg: {
    readonly canvas: string;
    readonly surface: string;
    readonly surfaceElevated: string;
  };
  readonly border: {
    readonly hairline: string;
    readonly strong: string;
  };
  readonly text: {
    readonly primary: string;
    readonly secondary: string;
    readonly muted: string;
  };
  readonly icon: {
    readonly default: string;
    readonly muted: string;
  };
  readonly track: {
    readonly inactive: string;
  };
  readonly cta: {
    readonly primaryBg: string;
    readonly primaryText: string;
  };
  readonly accent: {
    readonly primary: string;
    readonly onPrimary: string;
    readonly subtleBg: string;
  };
  readonly status: {
    readonly caution: string;
    readonly onCaution: string;
    readonly cautionSubtleBg: string;
    readonly destructive: string;
  };
}

export interface TypographyStyleToken {
  readonly fontSize: number;
  readonly fontWeight: FontWeight;
  readonly lineHeight: number;
  readonly letterSpacing: number;
  readonly tabularNums?: boolean;
  readonly textTransform?: TextTransform;
}

export interface TypographyScale {
  readonly fontFamily: {
    readonly sans: string;
    readonly numeral: string;
    readonly numeralFontVariant: readonly FontVariantToken[];
  };
  readonly scale: {
    readonly heroTimer: TypographyStyleToken;
    readonly heroMetric: TypographyStyleToken;
    readonly screenTitle: TypographyStyleToken;
    readonly cardTitle: TypographyStyleToken;
    readonly body: TypographyStyleToken;
    readonly tableValue: TypographyStyleToken;
    readonly microLabel: TypographyStyleToken;
  };
}

export interface SpacingTokens {
  readonly unit: number;
  readonly xs: number;
  readonly sm: number;
  readonly md: number;
  readonly lg: number;
  readonly xl: number;
  readonly '2xl': number;
  readonly '3xl': number;
  readonly layout: {
    readonly screenGutter: number;
    readonly cardPadding: number;
    readonly sectionGap: number;
  };
}

export interface RadiusTokens {
  readonly sm: number;
  readonly input: number;
  readonly card: number;
  readonly pill: number;
}

export interface BorderWidthTokens {
  readonly hairline: number;
  readonly focus: number;
}

export interface AccessibilityTokens {
  readonly minTouchTargetPt: number;
  readonly minTouchTargetDp: number;
  readonly minBodyContrast: number;
  readonly minUiContrast: number;
  readonly maxFontScaleSupport: number;
}

export interface AccentBudgetTokens {
  readonly maxChromaticAccents: number;
  readonly maxAccentScreenCoveragePct: number;
  readonly primaryAccent: string;
  readonly semanticStatusTokens: readonly string[];
  readonly allowedAccentRoles: readonly AccentRole[];
  readonly roleNotes: Readonly<Record<AccentRole, string>>;
}

export interface Theme {
  readonly mode: ThemeMode;
  readonly colors: ColorPalette;
  readonly typography: TypographyScale;
  readonly spacing: SpacingTokens;
  readonly radius: RadiusTokens;
  readonly borderWidth: BorderWidthTokens;
  readonly accessibility: AccessibilityTokens;
  readonly accentBudget: AccentBudgetTokens;
}

export interface ThemeTokens {
  readonly schemaVersion: string;
  readonly themeName: string;
  readonly sourceRef: string;
  readonly defaultMode: ThemeMode;
  readonly color: Readonly<Record<ThemeMode, ColorPalette>>;
  readonly typography: TypographyScale;
  readonly spacing: SpacingTokens;
  readonly radius: RadiusTokens;
  readonly borderWidth: BorderWidthTokens;
  readonly accessibility: AccessibilityTokens;
  readonly accentBudget: AccentBudgetTokens;
}

type RawColorPalette = typeof rawTokens.color.dark;

export const DYNAMICISM_CAUTION_THRESHOLD = 50 as const;

const VALID_FONT_WEIGHTS: ReadonlySet<string> = new Set(['400', '500', '600', '700', '800', '900']);

const VALID_TEXT_TRANSFORMS: ReadonlySet<string> = new Set([
  'none',
  'capitalize',
  'uppercase',
  'lowercase',
]);

function asFontWeight(value: string): FontWeight {
  if (!VALID_FONT_WEIGHTS.has(value)) {
    throw new RangeError(`Unsupported fontWeight token value: ${value}`);
  }
  return value as FontWeight;
}

function asTextTransform(value: string): TextTransform {
  if (!VALID_TEXT_TRANSFORMS.has(value)) {
    throw new RangeError(`Unsupported textTransform token value: ${value}`);
  }
  return value as TextTransform;
}

function asThemeMode(value: string): ThemeMode {
  if (value !== 'dark' && value !== 'light') {
    throw new RangeError(`Unsupported defaultMode token value: ${value}`);
  }
  return value;
}

function mapColorPalette(palette: RawColorPalette): ColorPalette {
  return {
    bg: {
      canvas: palette.bg.canvas.value,
      surface: palette.bg.surface.value,
      surfaceElevated: palette.bg.surfaceElevated.value,
    },
    border: {
      hairline: palette.border.hairline.value,
      strong: palette.border.strong.value,
    },
    text: {
      primary: palette.text.primary.value,
      secondary: palette.text.secondary.value,
      muted: palette.text.muted.value,
    },
    icon: {
      default: palette.icon.default.value,
      muted: palette.icon.muted.value,
    },
    track: {
      inactive: palette.track.inactive.value,
    },
    cta: {
      primaryBg: palette.cta.primaryBg.value,
      primaryText: palette.cta.primaryText.value,
    },
    accent: {
      primary: palette.accent.primary.value,
      onPrimary: palette.accent.onPrimary.value,
      subtleBg: palette.accent.subtleBg.value,
    },
    status: {
      caution: palette.status.caution.value,
      onCaution: palette.status.onCaution.value,
      cautionSubtleBg: palette.status.cautionSubtleBg.value,
      destructive: palette.status.destructive.value,
    },
  };
}

export const schemaVersion: string = rawTokens.$schemaVersion;
export const themeName: string = rawTokens.themeName;
export const sourceRef: string = rawTokens.sourceRef;
export const defaultMode: ThemeMode = asThemeMode(rawTokens.defaultMode);

export const typography: TypographyScale = {
  fontFamily: {
    sans: rawTokens.typography.fontFamily.sans.value,
    numeral: rawTokens.typography.fontFamily.numeral.value,
    numeralFontVariant: rawTokens.typography.fontFamily.numeral
      .fontVariant as readonly FontVariantToken[],
  },
  scale: {
    heroTimer: {
      fontSize: rawTokens.typography.scale.heroTimer.fontSize,
      fontWeight: asFontWeight(rawTokens.typography.scale.heroTimer.fontWeight),
      lineHeight: rawTokens.typography.scale.heroTimer.lineHeight,
      letterSpacing: rawTokens.typography.scale.heroTimer.letterSpacing,
      tabularNums: rawTokens.typography.scale.heroTimer.tabularNums,
    },
    heroMetric: {
      fontSize: rawTokens.typography.scale.heroMetric.fontSize,
      fontWeight: asFontWeight(rawTokens.typography.scale.heroMetric.fontWeight),
      lineHeight: rawTokens.typography.scale.heroMetric.lineHeight,
      letterSpacing: rawTokens.typography.scale.heroMetric.letterSpacing,
      tabularNums: rawTokens.typography.scale.heroMetric.tabularNums,
    },
    screenTitle: {
      fontSize: rawTokens.typography.scale.screenTitle.fontSize,
      fontWeight: asFontWeight(rawTokens.typography.scale.screenTitle.fontWeight),
      lineHeight: rawTokens.typography.scale.screenTitle.lineHeight,
      letterSpacing: rawTokens.typography.scale.screenTitle.letterSpacing,
    },
    cardTitle: {
      fontSize: rawTokens.typography.scale.cardTitle.fontSize,
      fontWeight: asFontWeight(rawTokens.typography.scale.cardTitle.fontWeight),
      lineHeight: rawTokens.typography.scale.cardTitle.lineHeight,
      letterSpacing: rawTokens.typography.scale.cardTitle.letterSpacing,
    },
    body: {
      fontSize: rawTokens.typography.scale.body.fontSize,
      fontWeight: asFontWeight(rawTokens.typography.scale.body.fontWeight),
      lineHeight: rawTokens.typography.scale.body.lineHeight,
      letterSpacing: rawTokens.typography.scale.body.letterSpacing,
    },
    tableValue: {
      fontSize: rawTokens.typography.scale.tableValue.fontSize,
      fontWeight: asFontWeight(rawTokens.typography.scale.tableValue.fontWeight),
      lineHeight: rawTokens.typography.scale.tableValue.lineHeight,
      letterSpacing: rawTokens.typography.scale.tableValue.letterSpacing,
      tabularNums: rawTokens.typography.scale.tableValue.tabularNums,
    },
    microLabel: {
      fontSize: rawTokens.typography.scale.microLabel.fontSize,
      fontWeight: asFontWeight(rawTokens.typography.scale.microLabel.fontWeight),
      lineHeight: rawTokens.typography.scale.microLabel.lineHeight,
      letterSpacing: rawTokens.typography.scale.microLabel.letterSpacing,
      textTransform: asTextTransform(rawTokens.typography.scale.microLabel.textTransform),
    },
  },
};

export const spacing: SpacingTokens = {
  unit: rawTokens.spacing.unit,
  xs: rawTokens.spacing.xs,
  sm: rawTokens.spacing.sm,
  md: rawTokens.spacing.md,
  lg: rawTokens.spacing.lg,
  xl: rawTokens.spacing.xl,
  '2xl': rawTokens.spacing['2xl'],
  '3xl': rawTokens.spacing['3xl'],
  layout: {
    screenGutter: rawTokens.spacing.layout.screenGutter,
    cardPadding: rawTokens.spacing.layout.cardPadding,
    sectionGap: rawTokens.spacing.layout.sectionGap,
  },
};

export const radius: RadiusTokens = {
  sm: rawTokens.radius.sm,
  input: rawTokens.radius.input,
  card: rawTokens.radius.card,
  pill: rawTokens.radius.pill,
};

export const borderWidth: BorderWidthTokens = {
  hairline: rawTokens.borderWidth.hairline,
  focus: rawTokens.borderWidth.focus,
};

export const accessibility: AccessibilityTokens = {
  minTouchTargetPt: rawTokens.accessibility.minTouchTargetPt,
  minTouchTargetDp: rawTokens.accessibility.minTouchTargetDp,
  minBodyContrast: rawTokens.accessibility.minBodyContrast,
  minUiContrast: rawTokens.accessibility.minUiContrast,
  maxFontScaleSupport: rawTokens.accessibility.maxFontScaleSupport,
};

export const accentBudget: AccentBudgetTokens = {
  maxChromaticAccents: rawTokens.accentBudget.maxChromaticAccents,
  maxAccentScreenCoveragePct: rawTokens.accentBudget.maxAccentScreenCoveragePct,
  primaryAccent: rawTokens.accentBudget.primaryAccent,
  semanticStatusTokens: rawTokens.accentBudget.semanticStatusTokens,
  allowedAccentRoles: rawTokens.accentBudget.allowedAccentRoles as readonly AccentRole[],
  roleNotes: rawTokens.accentBudget.roleNotes,
};

export const darkTheme: Theme = {
  mode: 'dark',
  colors: mapColorPalette(rawTokens.color.dark),
  typography,
  spacing,
  radius,
  borderWidth,
  accessibility,
  accentBudget,
};

export const lightTheme: Theme = {
  mode: 'light',
  colors: mapColorPalette(rawTokens.color.light),
  typography,
  spacing,
  radius,
  borderWidth,
  accessibility,
  accentBudget,
};

export const themeTokens: ThemeTokens = {
  schemaVersion,
  themeName,
  sourceRef,
  defaultMode,
  color: {
    dark: darkTheme.colors,
    light: lightTheme.colors,
  },
  typography,
  spacing,
  radius,
  borderWidth,
  accessibility,
  accentBudget,
};

/**
 * Returns the complete typed theme for the requested appearance mode.
 * Defaults to dark mode per DES-001 (`docs/design/tokens.json`).
 */
export function getTheme(mode: ThemeMode = 'dark'): Theme {
  return mode === 'light' ? lightTheme : darkTheme;
}

/**
 * Resolves the semantic color for a Dynamicism score.
 * Returns `accent.primary` when `score >= 50` and `status.caution` when `score < 50`.
 * Never returns `status.destructive`.
 */
export function getDynamicismColor(score: number, mode: ThemeMode = 'dark'): string {
  const theme = getTheme(mode);
  return score >= DYNAMICISM_CAUTION_THRESHOLD
    ? theme.colors.accent.primary
    : theme.colors.status.caution;
}
