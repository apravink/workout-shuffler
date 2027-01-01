import { useRouter, type Href } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { useAppData } from '../../src/data';
import type { ExperienceLevel, Routine, Specialization } from '../../src/domain';
import { useRoutineStore } from '../../src/store';
import { useTheme } from '../../src/theme';
import { PrimaryButton, ScreenHeader, SecondaryButton, SurfaceCard } from '../../src/ui';

type ExperienceFilter = 'all' | ExperienceLevel;
type SpecializationFilter = 'all' | Specialization;

const EXPERIENCE_OPTIONS: readonly { readonly value: ExperienceFilter; readonly label: string }[] =
  [
    { value: 'all', label: 'All' },
    { value: 'beginner', label: 'Beginner' },
    { value: 'intermediate', label: 'Intermediate' },
    { value: 'advanced', label: 'Advanced' },
  ];

const SPECIALIZATION_OPTIONS: readonly {
  readonly value: SpecializationFilter;
  readonly label: string;
}[] = [
  { value: 'all', label: 'All' },
  { value: 'strength', label: 'Strength' },
  { value: 'hypertrophy', label: 'Hypertrophy' },
  { value: 'endurance', label: 'Endurance' },
  { value: 'sport_specific', label: 'Sport-Specific' },
];

const EXPERIENCE_LABELS: Record<ExperienceLevel, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

const SPECIALIZATION_LABELS: Record<Specialization, string> = {
  strength: 'Strength',
  hypertrophy: 'Hypertrophy',
  endurance: 'Endurance',
  sport_specific: 'Sport-Specific',
};

const SPORT_TAG_LABELS: Readonly<Record<string, string>> = {
  wrestling_grappling: 'Wrestling & Grappling',
  field_court_power: 'Field & Court Power',
  combat_boxing: 'Combat & Boxing',
};

function formatSportTag(tag: string): string {
  const known = SPORT_TAG_LABELS[tag];
  if (known) {
    return known;
  }
  return tag
    .split('_')
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatExerciseCount(count: number): string {
  return count === 1 ? '1 exercise' : `${count} exercises`;
}

function BackChevronIcon({ color }: { readonly color: string }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Path
        d="M15 5L8 12L15 19"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function FilterChip({
  label,
  selected,
  onPress,
  testID,
  accessibilityLabel,
}: {
  readonly label: string;
  readonly selected: boolean;
  readonly onPress: () => void;
  readonly testID: string;
  readonly accessibilityLabel: string;
}) {
  const { theme } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;

  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      hitSlop={spacing.xs}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.chip,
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
          fontWeight: selected ? '600' : typography.scale.body.fontWeight,
          lineHeight: typography.scale.body.lineHeight,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function MetadataPill({ label, testID }: { readonly label: string; readonly testID?: string }) {
  const { theme } = useTheme();
  const { colors, typography, spacing, radius, borderWidth, accessibility } = theme;

  return (
    <View
      accessible
      accessibilityRole="text"
      testID={testID}
      style={[
        styles.metadataPill,
        {
          backgroundColor: colors.bg.surfaceElevated,
          borderColor: colors.border.hairline,
          borderWidth: borderWidth.hairline,
          borderRadius: radius.pill,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.xs,
        },
      ]}
    >
      <Text
        maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
        style={{
          color: colors.text.secondary,
          fontSize: typography.scale.microLabel.fontSize,
          fontWeight: typography.scale.microLabel.fontWeight,
          lineHeight: typography.scale.microLabel.lineHeight,
          letterSpacing: typography.scale.microLabel.letterSpacing,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

function StarterTemplateCard({
  template,
  disabled,
  creating,
  onUseTemplate,
}: {
  readonly template: Routine;
  readonly disabled: boolean;
  readonly creating: boolean;
  readonly onUseTemplate: (templateId: string) => void;
}) {
  const { theme } = useTheme();
  const { colors, typography, spacing, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;
  const metadata = template.templateMetadata;

  return (
    <SurfaceCard testID={`starter-template-card-${template.id}`} style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.xs }}>
        <Text
          maxFontSizeMultiplier={maxFontScale}
          testID={`starter-template-name-${template.id}`}
          style={{
            color: colors.text.primary,
            fontSize: typography.scale.cardTitle.fontSize,
            fontWeight: typography.scale.cardTitle.fontWeight,
            lineHeight: typography.scale.cardTitle.lineHeight,
            letterSpacing: typography.scale.cardTitle.letterSpacing,
          }}
        >
          {template.name}
        </Text>
        <Text
          maxFontSizeMultiplier={maxFontScale}
          testID={`starter-template-count-${template.id}`}
          style={{
            color: colors.text.secondary,
            fontSize: typography.scale.body.fontSize,
            fontWeight: typography.scale.body.fontWeight,
            lineHeight: typography.scale.body.lineHeight,
            fontVariant: ['tabular-nums'],
          }}
        >
          {formatExerciseCount(template.items.length)}
        </Text>
        {template.description.length > 0 ? (
          <Text
            maxFontSizeMultiplier={maxFontScale}
            style={{
              color: colors.text.muted,
              fontSize: typography.scale.body.fontSize,
              fontWeight: '400',
              lineHeight: typography.scale.body.lineHeight,
            }}
          >
            {template.description}
          </Text>
        ) : null}
      </View>

      {metadata ? (
        <View style={[styles.pillsRow, { gap: spacing.sm }]}>
          <MetadataPill
            label={EXPERIENCE_LABELS[metadata.experienceLevel]}
            testID={`starter-template-experience-${template.id}`}
          />
          <MetadataPill
            label={SPECIALIZATION_LABELS[metadata.specialization]}
            testID={`starter-template-specialization-${template.id}`}
          />
          {metadata.sportTag ? (
            <MetadataPill
              label={formatSportTag(metadata.sportTag)}
              testID={`starter-template-sport-${template.id}`}
            />
          ) : null}
        </View>
      ) : null}

      <View style={styles.cardActionRow}>
        <SecondaryButton
          label={creating ? 'Creating…' : 'Use Template'}
          onPress={() => onUseTemplate(template.id)}
          disabled={disabled}
          accessibilityLabel={`Use template ${template.name}`}
          testID={`use-template-button-${template.id}`}
        />
      </View>
    </SurfaceCard>
  );
}

export default function NewRoutineScreen() {
  const router = useRouter();
  const data = useAppData();
  const { theme } = useTheme();
  const { colors, typography, spacing, borderWidth, accessibility } = theme;
  const maxFontScale = accessibility.maxFontScaleSupport;

  const starterTemplates = useRoutineStore((state) => state.starterTemplates);
  const hydrated = useRoutineStore((state) => state.hydrated);
  const repo = useRoutineStore((state) => state.repo);
  const hydrate = useRoutineStore((state) => state.hydrate);
  const createBlankRoutine = useRoutineStore((state) => state.createBlankRoutine);
  const createFromTemplate = useRoutineStore((state) => state.createFromTemplate);

  const [experienceFilter, setExperienceFilter] = useState<ExperienceFilter>('all');
  const [specializationFilter, setSpecializationFilter] = useState<SpecializationFilter>('all');
  const [creatingTarget, setCreatingTarget] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated || repo !== data.routines) {
      void hydrate(data.routines);
    }
  }, [data.routines, hydrate, hydrated, repo]);

  const filteredTemplates = useMemo(() => {
    return starterTemplates.filter((template) => {
      const meta = template.templateMetadata;
      if (!meta) {
        return false;
      }
      if (experienceFilter !== 'all' && meta.experienceLevel !== experienceFilter) {
        return false;
      }
      if (specializationFilter !== 'all' && meta.specialization !== specializationFilter) {
        return false;
      }
      return true;
    });
  }, [experienceFilter, specializationFilter, starterTemplates]);

  // RES-001 §3: surface closest same-specialization or same-experience templates on empty P0 cells.
  const closestMatches = useMemo(() => {
    if (filteredTemplates.length > 0 || starterTemplates.length === 0) {
      return [];
    }
    return starterTemplates.filter((template) => {
      const meta = template.templateMetadata;
      if (!meta) {
        return false;
      }
      if (specializationFilter !== 'all' && meta.specialization === specializationFilter) {
        return true;
      }
      return experienceFilter !== 'all' && meta.experienceLevel === experienceFilter;
    });
  }, [experienceFilter, filteredTemplates.length, specializationFilter, starterTemplates]);

  const isCreating = creatingTarget !== null;

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(tabs)/routines' as Href);
  };

  const handleCreateBlank = async () => {
    if (isCreating) {
      return;
    }
    setErrorMessage(null);
    setCreatingTarget('blank');
    try {
      const created = await createBlankRoutine();
      router.replace(`/routines/${created.id}` as Href);
    } catch {
      setErrorMessage('Could not create routine. Please try again.');
    } finally {
      setCreatingTarget(null);
    }
  };

  const handleUseTemplate = async (templateId: string) => {
    if (isCreating) {
      return;
    }
    setErrorMessage(null);
    setCreatingTarget(templateId);
    try {
      const created = await createFromTemplate(templateId);
      router.replace(`/routines/${created.id}` as Href);
    } catch {
      setErrorMessage('Could not create routine from template. Please try again.');
    } finally {
      setCreatingTarget(null);
    }
  };

  const handleResetFilters = () => {
    setExperienceFilter('all');
    setSpecializationFilter('all');
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom', 'left', 'right']}
      style={[styles.safeArea, { backgroundColor: colors.bg.canvas }]}
      testID="new-routine-screen"
    >
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: spacing.layout.screenGutter,
          paddingTop: spacing.sm,
          paddingBottom: spacing['2xl'],
          gap: spacing.layout.sectionGap,
        }}
      >
        <ScreenHeader
          title="New Routine"
          testID="new-routine-header"
          left={
            <Pressable
              accessible
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={spacing.xs}
              onPress={handleBack}
              testID="new-routine-back-button"
              style={({ pressed }) => [
                styles.backButton,
                {
                  minWidth: accessibility.minTouchTargetDp,
                  minHeight: accessibility.minTouchTargetDp,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <BackChevronIcon color={colors.icon.default} />
            </Pressable>
          }
        />

        <View style={{ gap: spacing.xs }}>
          <PrimaryButton
            label={creatingTarget === 'blank' ? 'Creating…' : 'Create Blank Routine'}
            onPress={() => {
              void handleCreateBlank();
            }}
            disabled={isCreating}
            fullWidth
            accessibilityLabel="Create blank routine"
            testID="create-blank-routine-button"
          />
          <Text
            maxFontSizeMultiplier={maxFontScale}
            style={{
              color: colors.text.muted,
              fontSize: typography.scale.body.fontSize,
              fontWeight: '400',
              lineHeight: typography.scale.body.lineHeight,
              textAlign: 'center',
            }}
          >
            Start from scratch with your own exercises
          </Text>
        </View>

        {errorMessage ? (
          <SurfaceCard
            testID="new-routine-error"
            style={{
              borderColor: colors.border.strong,
              borderWidth: borderWidth.hairline,
            }}
          >
            <Text
              maxFontSizeMultiplier={maxFontScale}
              style={{
                color: colors.text.primary,
                fontSize: typography.scale.body.fontSize,
                fontWeight: typography.scale.body.fontWeight,
                lineHeight: typography.scale.body.lineHeight,
              }}
            >
              {errorMessage}
            </Text>
          </SurfaceCard>
        ) : null}

        <View style={{ gap: spacing.md }}>
          <View style={styles.sectionHeaderRow}>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              accessibilityRole="header"
              style={{
                color: colors.text.muted,
                fontSize: typography.scale.microLabel.fontSize,
                fontWeight: typography.scale.microLabel.fontWeight,
                lineHeight: typography.scale.microLabel.lineHeight,
                letterSpacing: typography.scale.microLabel.letterSpacing,
                textTransform: typography.scale.microLabel.textTransform,
              }}
            >
              Starter Templates
            </Text>
            <Text
              maxFontSizeMultiplier={maxFontScale}
              testID="starter-templates-count"
              style={{
                color: colors.text.muted,
                fontSize: typography.scale.microLabel.fontSize,
                fontWeight: typography.scale.microLabel.fontWeight,
                lineHeight: typography.scale.microLabel.lineHeight,
                letterSpacing: typography.scale.microLabel.letterSpacing,
                fontVariant: ['tabular-nums'],
              }}
            >
              {filteredTemplates.length}
            </Text>
          </View>

          <View style={{ gap: spacing.sm }}>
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
              Experience
            </Text>
            <View
              style={[styles.chipsRow, { gap: spacing.sm }]}
              testID="template-experience-filters"
            >
              {EXPERIENCE_OPTIONS.map((option) => (
                <FilterChip
                  key={option.value}
                  label={option.label}
                  selected={experienceFilter === option.value}
                  onPress={() => setExperienceFilter(option.value)}
                  accessibilityLabel={`Filter by ${option.label} experience`}
                  testID={`filter-experience-${option.value}`}
                />
              ))}
            </View>
          </View>

          <View style={{ gap: spacing.sm }}>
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
              Specialization
            </Text>
            <View
              style={[styles.chipsRow, { gap: spacing.sm }]}
              testID="template-specialization-filters"
            >
              {SPECIALIZATION_OPTIONS.map((option) => (
                <FilterChip
                  key={option.value}
                  label={option.label}
                  selected={specializationFilter === option.value}
                  onPress={() => setSpecializationFilter(option.value)}
                  accessibilityLabel={`Filter by ${option.label} specialization`}
                  testID={`filter-specialization-${option.value}`}
                />
              ))}
            </View>
          </View>
        </View>

        {!hydrated && starterTemplates.length === 0 ? (
          <SurfaceCard testID="templates-loading-card" style={styles.loadingCard}>
            <ActivityIndicator color={colors.text.muted} />
            <Text
              maxFontSizeMultiplier={maxFontScale}
              style={{
                color: colors.text.muted,
                fontSize: typography.scale.body.fontSize,
                fontWeight: typography.scale.body.fontWeight,
                lineHeight: typography.scale.body.lineHeight,
              }}
            >
              Loading templates…
            </Text>
          </SurfaceCard>
        ) : filteredTemplates.length === 0 ? (
          <View style={{ gap: spacing.layout.sectionGap }}>
            <SurfaceCard testID="templates-empty-card" style={{ gap: spacing.md }}>
              <Text
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  color: colors.text.primary,
                  fontSize: typography.scale.cardTitle.fontSize,
                  fontWeight: typography.scale.cardTitle.fontWeight,
                  lineHeight: typography.scale.cardTitle.lineHeight,
                  letterSpacing: typography.scale.cardTitle.letterSpacing,
                }}
              >
                No exact template matches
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
                Adjust Experience or Specialization filters to browse bundled starter templates.
              </Text>
              <SecondaryButton
                label="Reset Filters"
                onPress={handleResetFilters}
                accessibilityLabel="Reset template filters"
                testID="templates-reset-filters-button"
              />
            </SurfaceCard>

            {closestMatches.length > 0 ? (
              <View style={{ gap: spacing.layout.sectionGap }} testID="templates-closest-matches">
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
                  Closest Matches
                </Text>
                {closestMatches.map((template) => (
                  <StarterTemplateCard
                    key={template.id}
                    template={template}
                    disabled={isCreating}
                    creating={creatingTarget === template.id}
                    onUseTemplate={(id) => {
                      void handleUseTemplate(id);
                    }}
                  />
                ))}
              </View>
            ) : null}
          </View>
        ) : (
          <View style={{ gap: spacing.layout.sectionGap }} testID="starter-templates-list">
            {filteredTemplates.map((template) => (
              <StarterTemplateCard
                key={template.id}
                template={template}
                disabled={isCreating}
                creating={creatingTarget === template.id}
                onUseTemplate={(id) => {
                  void handleUseTemplate(id);
                }}
              />
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  backButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeaderRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chip: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  metadataPill: {
    alignSelf: 'flex-start',
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cardActionRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  loadingCard: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'center',
  },
});
