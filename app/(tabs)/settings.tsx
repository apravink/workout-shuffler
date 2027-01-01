import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppData } from '../../src/data';
import {
  REF_BODYWEIGHT_KG,
  kgToLb,
  lbToKg,
  roundDisplayWeight,
  type ShuffleIntensity,
  type UnitSystem,
} from '../../src/domain';
import { usePreferencesStore } from '../../src/store';
import { useTheme, type ThemeMode } from '../../src/theme';
import { PrimaryButton, ScreenHeader, SecondaryButton, SurfaceCard } from '../../src/ui';

const REST_OPTIONS = [60, 90, 120, 180] as const;

const INTENSITY_OPTIONS: readonly {
  readonly value: ShuffleIntensity;
  readonly label: string;
  readonly hint: string;
}[] = [
  {
    value: 'conservative',
    label: 'Conservative',
    hint: 'Fewer swaps, prioritizing close biomechanically similar variations.',
  },
  {
    value: 'balanced',
    label: 'Balanced',
    hint: 'Moderate variety while preserving movement patterns and effort.',
  },
  {
    value: 'adventurous',
    label: 'Adventurous',
    hint: 'Broader substitutions across equivalent exercises for fresh sessions.',
  },
];

const THEME_OPTIONS: readonly { readonly value: ThemeMode; readonly label: string }[] = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
];

const MIN_BODYWEIGHT_KG = 20;
const MAX_BODYWEIGHT_KG = 300;
const DEFAULT_TOLERANCE_KG = 0.05;

function isDefaultBodyweight(kg: number | undefined): boolean {
  if (kg === undefined) {
    return true;
  }
  return Math.abs(kg - REF_BODYWEIGHT_KG) < DEFAULT_TOLERANCE_KG;
}

function formatBodyweightForInput(kg: number | undefined, unit: UnitSystem): string {
  if (isDefaultBodyweight(kg)) {
    return '';
  }
  const valueKg = kg ?? REF_BODYWEIGHT_KG;
  const converted = unit === 'lb' ? kgToLb(valueKg) : valueKg;
  return String(roundDisplayWeight(converted, 0.1));
}

function formatDefaultPlaceholder(unit: UnitSystem): string {
  const value = unit === 'lb' ? kgToLb(REF_BODYWEIGHT_KG) : REF_BODYWEIGHT_KG;
  return `${roundDisplayWeight(value, 0.1).toFixed(1)} ${unit} (default)`;
}

function SegmentedPill({
  label,
  selected,
  onPress,
  testID,
  accessibilityLabel,
  tabular = false,
}: {
  readonly label: string;
  readonly selected: boolean;
  readonly onPress: () => void;
  readonly testID: string;
  readonly accessibilityLabel: string;
  readonly tabular?: boolean;
}) {
  const { theme } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;

  return (
    <Pressable
      accessible
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.pill,
        {
          backgroundColor: selected ? colors.cta.primaryBg : colors.bg.surfaceElevated,
          borderColor: selected ? colors.cta.primaryBg : colors.border.hairline,
          borderWidth: borderWidth.hairline,
          borderRadius: radius.pill,
          minHeight: accessibility.minTouchTargetDp,
          minWidth: accessibility.minTouchTargetDp,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <Text
        maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
        style={{
          color: selected ? colors.cta.primaryText : colors.text.secondary,
          fontSize: typography.scale.body.fontSize,
          fontWeight: selected ? '700' : typography.scale.body.fontWeight,
          lineHeight: typography.scale.body.lineHeight,
          fontVariant: tabular ? ['tabular-nums'] : undefined,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function SectionLabel({ children }: { readonly children: string }) {
  const { theme } = useTheme();
  const { colors, typography, accessibility } = theme;

  return (
    <Text
      maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
      style={{
        color: colors.text.muted,
        fontSize: typography.scale.microLabel.fontSize,
        fontWeight: typography.scale.microLabel.fontWeight,
        lineHeight: typography.scale.microLabel.lineHeight,
        letterSpacing: typography.scale.microLabel.letterSpacing,
        textTransform: typography.scale.microLabel.textTransform,
      }}
    >
      {children}
    </Text>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const data = useAppData();
  const { theme } = useTheme();
  const preferences = usePreferencesStore((state) => state.preferences);
  const updatePreferences = usePreferencesStore((state) => state.updatePreferences);
  const setUnitSystem = usePreferencesStore((state) => state.setUnitSystem);
  const setThemeMode = usePreferencesStore((state) => state.setThemeMode);

  const [bodyweightText, setBodyweightText] = useState(() =>
    formatBodyweightForInput(preferences.referenceBodyweightKg, preferences.unitSystem),
  );
  const [bodyweightStatus, setBodyweightStatus] = useState<string | null>(null);
  const [savingBodyweight, setSavingBodyweight] = useState(false);

  useEffect(() => {
    setBodyweightText(
      formatBodyweightForInput(preferences.referenceBodyweightKg, preferences.unitSystem),
    );
    setBodyweightStatus(null);
  }, [preferences.referenceBodyweightKg, preferences.unitSystem]);

  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;
  const appVersion = Constants.expoConfig?.version ?? '0.1.0';
  const activeIntensityMeta =
    INTENSITY_OPTIONS.find((item) => item.value === preferences.defaultShuffleIntensity) ??
    INTENSITY_OPTIONS[1];

  const handleSaveBodyweight = async () => {
    const trimmed = bodyweightText.trim();
    setSavingBodyweight(true);
    try {
      if (trimmed.length === 0) {
        await updatePreferences({ referenceBodyweightKg: REF_BODYWEIGHT_KG });
        setBodyweightStatus(
          `Using optional default (${roundDisplayWeight(
            preferences.unitSystem === 'lb' ? kgToLb(REF_BODYWEIGHT_KG) : REF_BODYWEIGHT_KG,
            0.1,
          ).toFixed(1)} ${preferences.unitSystem}).`,
        );
        return;
      }

      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setBodyweightStatus('Enter a valid positive number, or leave blank for the default.');
        return;
      }

      const nextKg = preferences.unitSystem === 'lb' ? lbToKg(parsed) : parsed;
      if (nextKg < MIN_BODYWEIGHT_KG || nextKg > MAX_BODYWEIGHT_KG) {
        const minDisplay = Math.round(
          preferences.unitSystem === 'lb' ? kgToLb(MIN_BODYWEIGHT_KG) : MIN_BODYWEIGHT_KG,
        );
        const maxDisplay = Math.round(
          preferences.unitSystem === 'lb' ? kgToLb(MAX_BODYWEIGHT_KG) : MAX_BODYWEIGHT_KG,
        );
        setBodyweightStatus(
          `Enter a value between ${minDisplay} and ${maxDisplay} ${preferences.unitSystem}.`,
        );
        return;
      }

      await updatePreferences({ referenceBodyweightKg: roundDisplayWeight(nextKg, 0.1) });
      setBodyweightStatus('Bodyweight preference saved.');
    } finally {
      setSavingBodyweight(false);
    }
  };

  const handleResetBodyweight = async () => {
    setSavingBodyweight(true);
    try {
      setBodyweightText('');
      await updatePreferences({ referenceBodyweightKg: REF_BODYWEIGHT_KG });
      setBodyweightStatus('Reset to optional default.');
    } finally {
      setSavingBodyweight(false);
    }
  };

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safeArea, { backgroundColor: colors.bg.canvas }]}
      testID="settings-screen"
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: spacing.layout.screenGutter,
          paddingTop: spacing.sm,
          paddingBottom: spacing['3xl'],
          gap: spacing.layout.sectionGap,
        }}
      >
        <ScreenHeader title="Settings" subtitle="Preferences & credits" testID="settings-header" />

        <SurfaceCard testID="settings-units-card" style={{ gap: spacing.md }}>
          <SectionLabel>Weight Unit</SectionLabel>
          <View accessibilityRole="radiogroup" style={[styles.pillRow, { gap: spacing.sm }]}>
            <SegmentedPill
              label="LB"
              selected={preferences.unitSystem === 'lb'}
              onPress={() => {
                void setUnitSystem('lb');
              }}
              accessibilityLabel="Pounds"
              testID="settings-unit-lb"
            />
            <SegmentedPill
              label="KG"
              selected={preferences.unitSystem === 'kg'}
              onPress={() => {
                void setUnitSystem('kg');
              }}
              accessibilityLabel="Kilograms"
              testID="settings-unit-kg"
            />
          </View>
        </SurfaceCard>

        <SurfaceCard testID="settings-rest-card" style={{ gap: spacing.md }}>
          <SectionLabel>Default Rest Timer</SectionLabel>
          <View accessibilityRole="radiogroup" style={[styles.pillRow, { gap: spacing.sm }]}>
            {REST_OPTIONS.map((seconds) => (
              <SegmentedPill
                key={seconds}
                label={`${seconds}s`}
                selected={preferences.defaultRestSeconds === seconds}
                onPress={() => {
                  void updatePreferences({ defaultRestSeconds: seconds });
                }}
                accessibilityLabel={`${seconds} seconds default rest`}
                testID={`settings-rest-${seconds}`}
                tabular
              />
            ))}
          </View>
        </SurfaceCard>

        <SurfaceCard testID="settings-intensity-card" style={{ gap: spacing.md }}>
          <SectionLabel>Default Shuffle Intensity</SectionLabel>
          <View accessibilityRole="radiogroup" style={[styles.pillRow, { gap: spacing.sm }]}>
            {INTENSITY_OPTIONS.map((option) => (
              <SegmentedPill
                key={option.value}
                label={option.label}
                selected={preferences.defaultShuffleIntensity === option.value}
                onPress={() => {
                  void updatePreferences({ defaultShuffleIntensity: option.value });
                }}
                accessibilityLabel={`${option.label} shuffle intensity`}
                testID={`settings-intensity-${option.value}`}
              />
            ))}
          </View>
          <Text
            maxFontSizeMultiplier={maxFontScale}
            style={{
              color: colors.text.secondary,
              fontSize: typography.scale.body.fontSize,
              fontWeight: typography.scale.body.fontWeight,
              lineHeight: typography.scale.body.lineHeight,
            }}
          >
            {activeIntensityMeta.hint}
          </Text>
        </SurfaceCard>

        <SurfaceCard testID="settings-bodyweight-card" style={{ gap: spacing.md }}>
          <SectionLabel>Bodyweight (Optional)</SectionLabel>
          <Text
            maxFontSizeMultiplier={maxFontScale}
            style={{
              color: colors.text.secondary,
              fontSize: typography.scale.body.fontSize,
              fontWeight: typography.scale.body.fontWeight,
              lineHeight: typography.scale.body.lineHeight,
            }}
          >
            Optional reference used for bodyweight-exercise volume estimates. Leave blank to use the
            default 75.0 kg baseline.
          </Text>
          <View style={[styles.inputRow, { gap: spacing.sm }]}>
            <TextInput
              accessibilityLabel={`Optional bodyweight in ${preferences.unitSystem}`}
              keyboardType="decimal-pad"
              maxFontSizeMultiplier={maxFontScale}
              onChangeText={(value) => {
                setBodyweightText(value);
                setBodyweightStatus(null);
              }}
              placeholder={formatDefaultPlaceholder(preferences.unitSystem)}
              placeholderTextColor={colors.text.muted}
              returnKeyType="done"
              testID="settings-bodyweight-input"
              value={bodyweightText}
              style={[
                styles.input,
                {
                  backgroundColor: colors.bg.surfaceElevated,
                  borderColor: colors.border.strong,
                  borderWidth: borderWidth.hairline,
                  borderRadius: radius.input,
                  color: colors.text.primary,
                  fontSize: typography.scale.tableValue.fontSize,
                  fontWeight: typography.scale.tableValue.fontWeight,
                  fontVariant: ['tabular-nums'],
                  minHeight: accessibility.minTouchTargetDp,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                },
              ]}
            />
            <Text
              maxFontSizeMultiplier={maxFontScale}
              style={{
                color: colors.text.muted,
                fontSize: typography.scale.microLabel.fontSize,
                fontWeight: typography.scale.microLabel.fontWeight,
                textTransform: 'uppercase',
              }}
            >
              {preferences.unitSystem}
            </Text>
          </View>
          {bodyweightStatus ? (
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="settings-bodyweight-status"
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.body.fontSize,
                lineHeight: typography.scale.body.lineHeight,
              }}
            >
              {bodyweightStatus}
            </Text>
          ) : null}
          <View style={[styles.buttonRow, { gap: spacing.sm }]}>
            <PrimaryButton
              label="Save"
              disabled={savingBodyweight}
              onPress={() => {
                void handleSaveBodyweight();
              }}
              style={styles.flexButton}
              testID="settings-bodyweight-save-button"
            />
            <SecondaryButton
              label="Use Default"
              disabled={savingBodyweight}
              onPress={() => {
                void handleResetBodyweight();
              }}
              style={styles.flexButton}
              testID="settings-bodyweight-reset-button"
            />
          </View>
        </SurfaceCard>

        <SurfaceCard testID="settings-appearance-card" style={{ gap: spacing.md }}>
          <SectionLabel>Appearance</SectionLabel>
          <View accessibilityRole="radiogroup" style={[styles.pillRow, { gap: spacing.sm }]}>
            {THEME_OPTIONS.map((option) => (
              <SegmentedPill
                key={option.value}
                label={option.label}
                selected={preferences.themeMode === option.value}
                onPress={() => {
                  void setThemeMode(option.value);
                }}
                accessibilityLabel={`${option.label} appearance`}
                testID={`settings-theme-${option.value}`}
              />
            ))}
          </View>
        </SurfaceCard>

        <SurfaceCard testID="settings-onboarding-card" style={{ gap: spacing.md }}>
          <SectionLabel>Setup</SectionLabel>
          <SecondaryButton
            label="Replay Intro & Setup"
            onPress={() => router.push('/onboarding')}
            fullWidth
            testID="settings-replay-onboarding-button"
          />
        </SurfaceCard>

        <SurfaceCard testID="settings-about-card" style={{ gap: spacing.md }}>
          <SectionLabel>About & Credits</SectionLabel>
          <Text
            maxFontSizeMultiplier={maxFontScale}
            style={{
              color: colors.text.primary,
              fontSize: typography.scale.cardTitle.fontSize,
              fontWeight: typography.scale.cardTitle.fontWeight,
              lineHeight: typography.scale.cardTitle.lineHeight,
            }}
          >
            Workout Shuffler v{appVersion}
          </Text>
          <Text
            maxFontSizeMultiplier={maxFontScale}
            style={{
              color: colors.text.muted,
              fontSize: typography.scale.microLabel.fontSize,
              fontWeight: typography.scale.microLabel.fontWeight,
              lineHeight: typography.scale.microLabel.lineHeight,
              fontVariant: ['tabular-nums'],
            }}
          >
            Storage: {data.mode === 'sqlite' ? 'Local SQLite (Offline)' : 'In-Memory (Web)'}
          </Text>

          <View
            style={{
              borderTopColor: colors.border.hairline,
              borderTopWidth: borderWidth.hairline,
              paddingTop: spacing.md,
              gap: spacing.sm,
            }}
          >
            <SectionLabel>Exercise Illustration Credits</SectionLabel>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="settings-credits-attribution"
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.body.fontSize,
                lineHeight: typography.scale.body.lineHeight,
              }}
            >
              Bundled exercise illustrations include adapted SVG artwork from Bryl Lim
              (bryllim/workout-guide, CC BY-SA 4.0) and Everkinetic (everkinetic/data, CC BY-SA
              4.0), modified with transparent backgrounds, monochrome currentColor silhouettes, and
              primary-muscle highlight layers. Seventy-six first-pose frames in
              bryllim/workout-guide derive from Everkinetic SVGs under CC BY-SA 4.0.
            </Text>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.body.fontSize,
                lineHeight: typography.scale.body.lineHeight,
              }}
            >
              Additional illustrations are Workout Shuffler Original SVGs (clean-room artwork).
              Adapted CC BY-SA 4.0 assets remain licensed under CC BY-SA 4.0 separately from app
              source code.
            </Text>
          </View>

          <View
            style={{
              borderTopColor: colors.border.hairline,
              borderTopWidth: borderWidth.hairline,
              paddingTop: spacing.md,
              gap: spacing.sm,
            }}
          >
            <SectionLabel>Safety & Non-Medical Disclaimer</SectionLabel>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="settings-medical-disclaimer"
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.body.fontSize,
                lineHeight: typography.scale.body.lineHeight,
              }}
            >
              Workout Shuffler provides informational workout tracking and exercise substitution
              suggestions only. It is not medical advice, diagnosis, or treatment. Consult a
              qualified healthcare or fitness professional if you experience pain, injury, or have
              medical conditions.
            </Text>
          </View>
        </SurfaceCard>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  pill: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    minWidth: 0,
  },
  buttonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  flexButton: {
    flexGrow: 1,
    minWidth: 120,
  },
});
