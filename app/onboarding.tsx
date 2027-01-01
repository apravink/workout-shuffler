import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  REF_BODYWEIGHT_KG,
  kgToLb,
  lbToKg,
  roundDisplayWeight,
  type UnitSystem,
} from '../src/domain';
import { usePreferencesStore } from '../src/store';
import { useTheme } from '../src/theme';
import { PrimaryButton, SecondaryButton, SurfaceCard } from '../src/ui';

type OnboardingStep = 1 | 2 | 3;

const MIN_BODYWEIGHT_KG = 25;
const MAX_BODYWEIGHT_KG = 300;
const ONBOARDING_STEPS: readonly OnboardingStep[] = [1, 2, 3];

function formatDefaultPlaceholder(unit: UnitSystem): string {
  const value = unit === 'lb' ? kgToLb(REF_BODYWEIGHT_KG) : REF_BODYWEIGHT_KG;
  return `${roundDisplayWeight(value, 0.1).toFixed(1)} ${unit}`;
}

export default function OnboardingScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const storedUnit = usePreferencesStore((state) => state.preferences.unitSystem);
  const completeOnboarding = usePreferencesStore((state) => state.completeOnboarding);

  const [step, setStep] = useState<OnboardingStep>(1);
  const [selectedUnit, setSelectedUnit] = useState<UnitSystem>(storedUnit);
  const [bodyweightText, setBodyweightText] = useState('');
  const [bodyweightKg, setBodyweightKg] = useState<number>(REF_BODYWEIGHT_KG);
  const [bodyweightError, setBodyweightError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  const handleFinish = async (unit: UnitSystem, resolvedBodyweightKg: number) => {
    if (isSubmitting) {
      return;
    }
    setIsSubmitting(true);
    try {
      await completeOnboarding({
        unitSystem: unit,
        referenceBodyweightKg: resolvedBodyweightKg,
      });
      router.replace('/(tabs)');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectUnit = (nextUnit: UnitSystem) => {
    if (nextUnit === selectedUnit) {
      return;
    }
    const trimmed = bodyweightText.trim();
    if (trimmed.length > 0) {
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed) && parsed > 0) {
        const asKg = selectedUnit === 'lb' ? lbToKg(parsed) : parsed;
        const converted = nextUnit === 'lb' ? kgToLb(asKg) : asKg;
        setBodyweightText(String(roundDisplayWeight(converted, 0.1)));
      }
    }
    setSelectedUnit(nextUnit);
    setBodyweightError(null);
  };

  const handleBodyweightContinue = () => {
    const trimmed = bodyweightText.trim();
    if (trimmed.length === 0) {
      setBodyweightError(null);
      setBodyweightKg(REF_BODYWEIGHT_KG);
      setStep(3);
      return;
    }

    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setBodyweightError(
        'Enter a valid positive number, or tap Skip for Now to use the default baseline.',
      );
      return;
    }

    const rawKg = selectedUnit === 'lb' ? lbToKg(parsed) : parsed;
    const roundedKg = roundDisplayWeight(rawKg, 0.1);
    if (roundedKg < MIN_BODYWEIGHT_KG || roundedKg > MAX_BODYWEIGHT_KG) {
      const minDisplay = roundDisplayWeight(
        selectedUnit === 'lb' ? kgToLb(MIN_BODYWEIGHT_KG) : MIN_BODYWEIGHT_KG,
        0.1,
      );
      const maxDisplay = roundDisplayWeight(
        selectedUnit === 'lb' ? kgToLb(MAX_BODYWEIGHT_KG) : MAX_BODYWEIGHT_KG,
        0.1,
      );
      setBodyweightError(
        `Enter a value between ${minDisplay} and ${maxDisplay} ${selectedUnit}, or tap Skip for Now.`,
      );
      return;
    }

    setBodyweightError(null);
    setBodyweightKg(roundedKg);
    setStep(3);
  };

  const handleBodyweightSkip = () => {
    setBodyweightError(null);
    setBodyweightText('');
    setBodyweightKg(REF_BODYWEIGHT_KG);
    setStep(3);
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom', 'left', 'right']}
      style={[styles.safeArea, { backgroundColor: colors.bg.canvas }]}
      testID="onboarding-screen"
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <View
          style={[
            styles.topBar,
            {
              paddingHorizontal: spacing.layout.screenGutter,
              paddingTop: spacing.sm,
              gap: spacing.md,
            },
          ]}
        >
          <View style={[styles.progressBlock, { gap: spacing.xs }]}>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="onboarding-step-indicator"
              style={{
                color: colors.text.muted,
                fontSize: typography.scale.microLabel.fontSize,
                fontWeight: typography.scale.microLabel.fontWeight,
                lineHeight: typography.scale.microLabel.lineHeight,
                letterSpacing: typography.scale.microLabel.letterSpacing,
                textTransform: typography.scale.microLabel.textTransform,
                fontVariant: ['tabular-nums'],
              }}
            >
              Step {step} / 3
            </Text>
            <View style={[styles.segmentRow, { gap: spacing.xs }]}>
              {ONBOARDING_STEPS.map((segmentStep) => (
                <View
                  key={segmentStep}
                  style={[
                    styles.segment,
                    {
                      backgroundColor:
                        step >= segmentStep ? colors.accent.primary : colors.track.inactive,
                      borderRadius: radius.pill,
                    },
                  ]}
                />
              ))}
            </View>
          </View>

          <Pressable
            accessible
            accessibilityLabel="Skip setup"
            accessibilityRole="button"
            disabled={isSubmitting}
            hitSlop={spacing.xs}
            onPress={() => {
              void handleFinish(selectedUnit, REF_BODYWEIGHT_KG);
            }}
            testID="onboarding-skip-button"
            style={({ pressed }) => [
              styles.skipButton,
              {
                minWidth: accessibility.minTouchTargetDp,
                minHeight: accessibility.minTouchTargetDp,
                paddingHorizontal: spacing.md,
                opacity: isSubmitting ? 0.4 : pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text
              maxFontSizeMultiplier={maxFontScale}
              style={{
                color: colors.text.secondary,
                fontSize: typography.scale.body.fontSize,
                fontWeight: typography.scale.body.fontWeight,
                lineHeight: typography.scale.body.lineHeight,
              }}
            >
              Skip
            </Text>
          </Pressable>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingHorizontal: spacing.layout.screenGutter,
              paddingTop: spacing.xl,
              paddingBottom: spacing.xl,
              gap: spacing.layout.sectionGap,
            },
          ]}
        >
          {step === 1 ? (
            <>
              <View style={{ gap: spacing.sm }}>
                <Text
                  accessibilityRole="header"
                  maxFontSizeMultiplier={maxFontScale}
                  style={{
                    color: colors.text.primary,
                    fontSize: typography.scale.screenTitle.fontSize,
                    fontWeight: typography.scale.screenTitle.fontWeight,
                    lineHeight: typography.scale.screenTitle.lineHeight,
                    letterSpacing: typography.scale.screenTitle.letterSpacing,
                  }}
                >
                  Workout Shuffler
                </Text>
                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  style={{
                    color: colors.text.secondary,
                    fontSize: typography.scale.body.fontSize,
                    fontWeight: typography.scale.body.fontWeight,
                    lineHeight: typography.scale.body.lineHeight,
                  }}
                >
                  Offline-first strength tracking with deterministic whole-workout shuffling. No
                  account or login required.
                </Text>
              </View>

              <SurfaceCard testID="onboarding-unit-card" style={{ gap: spacing.md }}>
                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  style={{
                    color: colors.text.muted,
                    fontSize: typography.scale.microLabel.fontSize,
                    fontWeight: typography.scale.microLabel.fontWeight,
                    lineHeight: typography.scale.microLabel.lineHeight,
                    letterSpacing: typography.scale.microLabel.letterSpacing,
                    textTransform: typography.scale.microLabel.textTransform,
                  }}
                >
                  Preferred Weight Unit
                </Text>

                <View accessibilityRole="radiogroup" style={[styles.unitRow, { gap: spacing.md }]}>
                  {(['lb', 'kg'] as const).map((unit) => {
                    const isSelected = selectedUnit === unit;
                    return (
                      <Pressable
                        key={unit}
                        accessible
                        accessibilityLabel={unit === 'lb' ? 'Pounds (LB)' : 'Kilograms (KG)'}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: isSelected }}
                        onPress={() => handleSelectUnit(unit)}
                        testID={`onboarding-unit-${unit}`}
                        style={({ pressed }) => [
                          styles.unitPill,
                          {
                            backgroundColor: isSelected
                              ? colors.cta.primaryBg
                              : colors.bg.surfaceElevated,
                            borderColor: isSelected ? colors.cta.primaryBg : colors.border.hairline,
                            borderWidth: borderWidth.hairline,
                            borderRadius: radius.pill,
                            minHeight: accessibility.minTouchTargetDp + spacing.xs,
                            paddingHorizontal: spacing.lg,
                            paddingVertical: spacing.md,
                            opacity: pressed ? 0.85 : 1,
                          },
                        ]}
                      >
                        <Text
                          maxFontSizeMultiplier={maxFontScale}
                          style={{
                            color: isSelected ? colors.cta.primaryText : colors.text.secondary,
                            fontSize: typography.scale.cardTitle.fontSize,
                            fontWeight: isSelected ? '700' : typography.scale.cardTitle.fontWeight,
                            lineHeight: typography.scale.cardTitle.lineHeight,
                          }}
                        >
                          {unit.toUpperCase()}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  style={{
                    color: colors.text.secondary,
                    fontSize: typography.scale.body.fontSize,
                    lineHeight: typography.scale.body.lineHeight,
                  }}
                >
                  Change units, rest timer, shuffle intensity, and appearance anytime in Settings.
                </Text>
              </SurfaceCard>
            </>
          ) : step === 2 ? (
            <>
              <View style={{ gap: spacing.sm }}>
                <Text
                  accessibilityRole="header"
                  maxFontSizeMultiplier={maxFontScale}
                  style={{
                    color: colors.text.primary,
                    fontSize: typography.scale.screenTitle.fontSize,
                    fontWeight: typography.scale.screenTitle.fontWeight,
                    lineHeight: typography.scale.screenTitle.lineHeight,
                    letterSpacing: typography.scale.screenTitle.letterSpacing,
                  }}
                >
                  Bodyweight (Optional)
                </Text>
                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  style={{
                    color: colors.text.secondary,
                    fontSize: typography.scale.body.fontSize,
                    fontWeight: typography.scale.body.fontWeight,
                    lineHeight: typography.scale.body.lineHeight,
                  }}
                >
                  Used to estimate effort on bodyweight exercises. Skip to use the default 75.0 kg
                  baseline — you can update it anytime in Settings.
                </Text>
              </View>

              <SurfaceCard testID="onboarding-bodyweight-card" style={{ gap: spacing.md }}>
                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  style={{
                    color: colors.text.muted,
                    fontSize: typography.scale.microLabel.fontSize,
                    fontWeight: typography.scale.microLabel.fontWeight,
                    lineHeight: typography.scale.microLabel.lineHeight,
                    letterSpacing: typography.scale.microLabel.letterSpacing,
                    textTransform: typography.scale.microLabel.textTransform,
                  }}
                >
                  Reference Bodyweight
                </Text>

                <View style={[styles.inputRow, { gap: spacing.sm }]}>
                  <TextInput
                    accessibilityLabel={`Bodyweight in ${selectedUnit}, optional`}
                    keyboardType="decimal-pad"
                    maxFontSizeMultiplier={maxFontScale}
                    onChangeText={(value) => {
                      setBodyweightText(value);
                      if (bodyweightError) {
                        setBodyweightError(null);
                      }
                    }}
                    onSubmitEditing={handleBodyweightContinue}
                    placeholder={formatDefaultPlaceholder(selectedUnit)}
                    placeholderTextColor={colors.text.muted}
                    returnKeyType="done"
                    testID="onboarding-bodyweight-input"
                    value={bodyweightText}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.bg.surfaceElevated,
                        borderColor: colors.border.strong,
                        borderWidth: bodyweightError ? borderWidth.focus : borderWidth.hairline,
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
                      lineHeight: typography.scale.microLabel.lineHeight,
                      letterSpacing: typography.scale.microLabel.letterSpacing,
                      textTransform: typography.scale.microLabel.textTransform,
                    }}
                  >
                    {selectedUnit}
                  </Text>
                </View>

                {bodyweightError ? (
                  <Text
                    accessibilityLiveRegion="polite"
                    accessibilityRole="alert"
                    maxFontSizeMultiplier={maxFontScale}
                    testID="onboarding-bodyweight-error"
                    style={{
                      color: colors.text.primary,
                      fontSize: typography.scale.body.fontSize,
                      fontWeight: typography.scale.body.fontWeight,
                      lineHeight: typography.scale.body.lineHeight,
                    }}
                  >
                    {bodyweightError}
                  </Text>
                ) : null}
              </SurfaceCard>
            </>
          ) : (
            <>
              <View style={{ gap: spacing.sm }}>
                <Text
                  accessibilityRole="header"
                  maxFontSizeMultiplier={maxFontScale}
                  style={{
                    color: colors.text.primary,
                    fontSize: typography.scale.screenTitle.fontSize,
                    fontWeight: typography.scale.screenTitle.fontWeight,
                    lineHeight: typography.scale.screenTitle.lineHeight,
                    letterSpacing: typography.scale.screenTitle.letterSpacing,
                  }}
                >
                  Before You Start
                </Text>
                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  style={{
                    color: colors.text.secondary,
                    fontSize: typography.scale.body.fontSize,
                    lineHeight: typography.scale.body.lineHeight,
                  }}
                >
                  All your workout data stays locally on this device with zero cloud sign-in.
                </Text>
              </View>

              <SurfaceCard testID="onboarding-disclaimer-card" style={{ gap: spacing.md }}>
                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  style={{
                    color: colors.text.muted,
                    fontSize: typography.scale.microLabel.fontSize,
                    fontWeight: typography.scale.microLabel.fontWeight,
                    lineHeight: typography.scale.microLabel.lineHeight,
                    letterSpacing: typography.scale.microLabel.letterSpacing,
                    textTransform: typography.scale.microLabel.textTransform,
                  }}
                >
                  Safety & Non-Medical Disclaimer
                </Text>
                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  testID="onboarding-medical-disclaimer"
                  style={{
                    color: colors.text.secondary,
                    fontSize: typography.scale.body.fontSize,
                    fontWeight: typography.scale.body.fontWeight,
                    lineHeight: typography.scale.body.lineHeight,
                  }}
                >
                  Workout Shuffler provides informational workout tracking and exercise substitution
                  suggestions only. It is not medical advice, diagnosis, or treatment. Always train
                  within your capabilities and consult a qualified healthcare or fitness
                  professional if you experience pain, injury, or have medical conditions.
                </Text>
              </SurfaceCard>
            </>
          )}
        </ScrollView>

        <View
          style={[
            styles.footer,
            {
              paddingHorizontal: spacing.layout.screenGutter,
              paddingBottom: spacing.lg,
              paddingTop: spacing.md,
              gap: spacing.sm,
            },
          ]}
        >
          {step === 1 ? (
            <PrimaryButton
              label="Continue"
              disabled={isSubmitting}
              fullWidth
              onPress={() => setStep(2)}
              testID="onboarding-continue-button"
            />
          ) : step === 2 ? (
            <>
              <PrimaryButton
                label="Continue"
                disabled={isSubmitting}
                fullWidth
                onPress={handleBodyweightContinue}
                testID="onboarding-bodyweight-continue"
              />
              <SecondaryButton
                label="Skip for Now"
                disabled={isSubmitting}
                fullWidth
                onPress={handleBodyweightSkip}
                testID="onboarding-bodyweight-skip"
              />
              <SecondaryButton
                label="Back"
                disabled={isSubmitting}
                fullWidth
                onPress={() => setStep(1)}
                testID="onboarding-back-button"
              />
            </>
          ) : (
            <>
              <PrimaryButton
                label="Get Started"
                disabled={isSubmitting}
                fullWidth
                onPress={() => {
                  void handleFinish(selectedUnit, bodyweightKg);
                }}
                testID="onboarding-get-started-button"
              />
              <SecondaryButton
                label="Back"
                disabled={isSubmitting}
                fullWidth
                onPress={() => setStep(2)}
                testID="onboarding-back-button"
              />
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressBlock: {
    flex: 1,
    minWidth: 0,
  },
  segmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  segment: {
    flex: 1,
    height: 4,
  },
  skipButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    flexGrow: 1,
  },
  unitRow: {
    flexDirection: 'row',
  },
  unitPill: {
    flex: 1,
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
  footer: {
    width: '100%',
  },
});
