import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { UnitSystem } from '../src/domain';
import { usePreferencesStore } from '../src/store';
import { useTheme } from '../src/theme';
import { PrimaryButton, SecondaryButton, SurfaceCard } from '../src/ui';

type OnboardingStep = 1 | 2;

export default function OnboardingScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const storedUnit = usePreferencesStore((state) => state.preferences.unitSystem);
  const completeOnboarding = usePreferencesStore((state) => state.completeOnboarding);

  const [step, setStep] = useState<OnboardingStep>(1);
  const [selectedUnit, setSelectedUnit] = useState<UnitSystem>(storedUnit);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  const handleFinish = async (unit: UnitSystem) => {
    if (isSubmitting) {
      return;
    }
    setIsSubmitting(true);
    try {
      await completeOnboarding({ unitSystem: unit });
      router.replace('/(tabs)');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom', 'left', 'right']}
      style={[styles.safeArea, { backgroundColor: colors.bg.canvas }]}
      testID="onboarding-screen"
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
            Step {step} / 2
          </Text>
          <View style={[styles.segmentRow, { gap: spacing.xs }]}>
            <View
              style={[
                styles.segment,
                {
                  backgroundColor: colors.accent.primary,
                  borderRadius: radius.pill,
                },
              ]}
            />
            <View
              style={[
                styles.segment,
                {
                  backgroundColor: step === 2 ? colors.accent.primary : colors.track.inactive,
                  borderRadius: radius.pill,
                },
              ]}
            />
          </View>
        </View>

        <Pressable
          accessible
          accessibilityLabel="Skip setup"
          accessibilityRole="button"
          disabled={isSubmitting}
          hitSlop={spacing.xs}
          onPress={() => {
            void handleFinish(selectedUnit);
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
                      onPress={() => setSelectedUnit(unit)}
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
                within your capabilities and consult a qualified healthcare or fitness professional
                if you experience pain, injury, or have medical conditions.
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
        ) : (
          <>
            <PrimaryButton
              label="Get Started"
              disabled={isSubmitting}
              fullWidth
              onPress={() => {
                void handleFinish(selectedUnit);
              }}
              testID="onboarding-get-started-button"
            />
            <SecondaryButton
              label="Back"
              disabled={isSubmitting}
              fullWidth
              onPress={() => setStep(1)}
              testID="onboarding-back-button"
            />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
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
  footer: {
    width: '100%',
  },
});
