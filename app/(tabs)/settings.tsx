import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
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
import { useHistoryStore, usePreferencesStore, useRoutineStore } from '../../src/store';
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

interface BackupDryRunSummaryView {
  readonly valid: boolean;
  readonly schemaVersion: string | null;
  readonly routineCount: number;
  readonly sessionCount: number;
  readonly retainedMetricCount: number;
  readonly missingExerciseIds: readonly string[];
  readonly errors: readonly string[];
}

interface BackupDryRunPreview {
  readonly ok: boolean;
  readonly summary: BackupDryRunSummaryView;
}

interface ExportSummary {
  readonly schemaVersion: string;
  readonly bytes: number;
  readonly routineCount: number;
  readonly sessionCount: number;
  readonly retainedMetricCount: number;
  readonly filename: string;
}

interface WebAnchorElement {
  href: string;
  download: string;
  click: () => void;
  remove?: () => void;
}

interface WebGlobals {
  readonly document?: {
    createElement?: (tagName: string) => WebAnchorElement;
    body?: {
      appendChild?: (node: WebAnchorElement) => void;
      removeChild?: (node: WebAnchorElement) => void;
    };
  };
  readonly Blob?: new (parts: string[], options?: { type?: string }) => unknown;
  readonly URL?: {
    createObjectURL?: (blob: unknown) => string;
    revokeObjectURL?: (url: string) => void;
  };
  readonly TextEncoder?: new () => { encode: (input: string) => Uint8Array };
}

function getUtf8ByteLength(text: string): number {
  const MaybeTextEncoder = (globalThis as WebGlobals).TextEncoder;
  if (typeof MaybeTextEncoder === 'function') {
    return new MaybeTextEncoder().encode(text).length;
  }
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

function formatByteCount(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} bytes`;
  }
  return `${(bytes / 1024).toFixed(1)} KB (${bytes} bytes)`;
}

function buildBackupFilename(isoTimestamp: string): string {
  const datePart = isoTimestamp.slice(0, 10).replace(/[^0-9-]/g, '');
  return `workout-shuffler-backup-${datePart || 'export'}.json`;
}

function summarizeExportJson(json: string, fallbackIso: string): ExportSummary {
  const bytes = getUtf8ByteLength(json);
  try {
    const parsed: unknown = JSON.parse(json);
    if (typeof parsed === 'object' && parsed !== null) {
      const record = parsed as Record<string, unknown>;
      const exportedAt = typeof record.exportedAt === 'string' ? record.exportedAt : fallbackIso;
      return {
        schemaVersion: typeof record.schemaVersion === 'string' ? record.schemaVersion : 'unknown',
        bytes,
        routineCount: Array.isArray(record.routines) ? record.routines.length : 0,
        sessionCount: Array.isArray(record.sessions) ? record.sessions.length : 0,
        retainedMetricCount: Array.isArray(record.retainedMetrics)
          ? record.retainedMetrics.length
          : 0,
        filename: buildBackupFilename(exportedAt),
      };
    }
  } catch {
    // Fall back to byte-only metadata if JSON parsing fails unexpectedly.
  }
  return {
    schemaVersion: 'unknown',
    bytes,
    routineCount: 0,
    sessionCount: 0,
    retainedMetricCount: 0,
    filename: buildBackupFilename(fallbackIso),
  };
}

function canDownloadJsonOnWeb(): boolean {
  if (Platform.OS !== 'web') {
    return false;
  }
  const web = globalThis as WebGlobals;
  return (
    typeof web.document !== 'undefined' &&
    typeof web.document.createElement === 'function' &&
    typeof web.Blob === 'function' &&
    typeof web.URL?.createObjectURL === 'function'
  );
}

function downloadJsonOnWeb(json: string, filename: string): boolean {
  if (!canDownloadJsonOnWeb()) {
    return false;
  }
  const web = globalThis as WebGlobals;
  const BlobCtor = web.Blob;
  const createElement = web.document?.createElement;
  const createObjectURL = web.URL?.createObjectURL;
  const revokeObjectURL = web.URL?.revokeObjectURL;
  if (!BlobCtor || !createElement || !createObjectURL) {
    return false;
  }

  const blob = new BlobCtor([json], { type: 'application/json' });
  const objectUrl = createObjectURL(blob);
  const link = createElement('a');
  link.href = objectUrl;
  link.download = filename;
  if (typeof web.document?.body?.appendChild === 'function') {
    web.document.body.appendChild(link);
  }
  link.click();
  if (typeof link.remove === 'function') {
    link.remove();
  } else if (typeof web.document?.body?.removeChild === 'function') {
    web.document.body.removeChild(link);
  }
  if (typeof revokeObjectURL === 'function') {
    setTimeout(() => {
      revokeObjectURL(objectUrl);
    }, 1000);
  }
  return true;
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

function BackupStatColumn({
  label,
  value,
  withLeftDivider = false,
  testID,
}: {
  readonly label: string;
  readonly value: number;
  readonly withLeftDivider?: boolean;
  readonly testID?: string;
}) {
  const { theme } = useTheme();
  const { colors, typography, spacing, borderWidth, accessibility } = theme;

  return (
    <View
      style={[
        styles.statCol,
        withLeftDivider
          ? {
              borderLeftColor: colors.border.hairline,
              borderLeftWidth: borderWidth.hairline,
              paddingLeft: spacing.sm,
            }
          : null,
      ]}
    >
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
        {label}
      </Text>
      <Text
        maxFontSizeMultiplier={accessibility.maxFontScaleSupport}
        testID={testID}
        style={{
          color: colors.text.primary,
          fontSize: typography.scale.tableValue.fontSize,
          fontWeight: '700',
          lineHeight: typography.scale.tableValue.lineHeight,
          fontVariant: ['tabular-nums'],
        }}
      >
        {value}
      </Text>
    </View>
  );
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

  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [exportModalVisible, setExportModalVisible] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportedJson, setExportedJson] = useState('');
  const [exportSummary, setExportSummary] = useState<ExportSummary | null>(null);
  const [exportDownloadStatus, setExportDownloadStatus] = useState<string | null>(null);

  const [importModalVisible, setImportModalVisible] = useState(false);
  const [importRaw, setImportRaw] = useState('');
  const [validatingImport, setValidatingImport] = useState(false);
  const [importingBackup, setImportingBackup] = useState(false);
  const [importPreview, setImportPreview] = useState<BackupDryRunPreview | null>(null);
  const [confirmingReplace, setConfirmingReplace] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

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
  const webDownloadAvailable = canDownloadJsonOnWeb();
  const importBusy = validatingImport || importingBackup;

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

  const handleExportBackup = async () => {
    setExporting(true);
    setBackupStatus(null);
    setExportDownloadStatus(null);
    try {
      const nowIso = new Date().toISOString();
      const json = await data.backup.exportJson(nowIso);
      setExportedJson(json);
      setExportSummary(summarizeExportJson(json, nowIso));
      setExportModalVisible(true);
    } catch (error) {
      setBackupStatus(extractErrorMessage(error, 'Failed to export backup JSON.'));
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadExport = () => {
    if (!exportedJson || !exportSummary) {
      return;
    }
    const started = downloadJsonOnWeb(exportedJson, exportSummary.filename);
    setExportDownloadStatus(
      started
        ? `Downloaded ${exportSummary.filename}.`
        : 'File download is unavailable in this environment. Copy the JSON text above instead.',
    );
  };

  const handleOpenImportModal = () => {
    setBackupStatus(null);
    setImportRaw('');
    setImportPreview(null);
    setConfirmingReplace(false);
    setImportError(null);
    setImportModalVisible(true);
  };

  const handleCloseImportModal = () => {
    if (importingBackup) {
      return;
    }
    setImportModalVisible(false);
    setConfirmingReplace(false);
    setImportError(null);
  };

  const handleValidateImport = async () => {
    if (importRaw.trim().length === 0) {
      return;
    }
    setValidatingImport(true);
    setConfirmingReplace(false);
    setImportError(null);
    try {
      const preview = await data.backup.dryRunImport(importRaw);
      setImportPreview(preview);
    } catch (error) {
      setImportPreview(null);
      setImportError(extractErrorMessage(error, 'Failed to validate backup JSON.'));
    } finally {
      setValidatingImport(false);
    }
  };

  const handleExecuteImport = async (mode: 'merge' | 'replace_all') => {
    if (!importPreview?.ok) {
      return;
    }
    setImportingBackup(true);
    setImportError(null);
    try {
      const result = await data.backup.importJson(importRaw, mode);
      await Promise.all([
        usePreferencesStore.getState().hydrate(data.preferences),
        useRoutineStore.getState().hydrate(data.routines),
        useHistoryStore.getState().hydrate(data.sessions, data.exercises),
      ]);
      const verb = result.mode === 'replace_all' ? 'Replaced data with' : 'Merged';
      setBackupStatus(
        `${verb} ${result.importedRoutines} routines, ${result.importedSessions} sessions, and ${result.importedRetainedMetrics} retained metrics.`,
      );
      setImportModalVisible(false);
      setImportRaw('');
      setImportPreview(null);
      setConfirmingReplace(false);
    } catch (error) {
      setImportError(extractErrorMessage(error, 'Failed to import backup JSON.'));
    } finally {
      setImportingBackup(false);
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

        <SurfaceCard testID="settings-data-backup-card" style={{ gap: spacing.md }}>
          <SectionLabel>Data &amp; Backup</SectionLabel>
          <Text
            maxFontSizeMultiplier={maxFontScale}
            style={{
              color: colors.text.secondary,
              fontSize: typography.scale.body.fontSize,
              fontWeight: typography.scale.body.fontWeight,
              lineHeight: typography.scale.body.lineHeight,
            }}
          >
            Export a versioned JSON backup of your preferences, routines, workouts, and retained
            metrics, or validate and restore a saved backup offline.
          </Text>
          {backupStatus ? (
            <Text
              accessibilityLiveRegion="polite"
              maxFontSizeMultiplier={maxFontScale}
              testID="settings-backup-status"
              style={{
                color: colors.text.primary,
                fontSize: typography.scale.body.fontSize,
                lineHeight: typography.scale.body.lineHeight,
              }}
            >
              {backupStatus}
            </Text>
          ) : null}
          <View style={[styles.buttonRow, { gap: spacing.sm }]}>
            <SecondaryButton
              accessibilityLabel="Export workout data as JSON"
              disabled={exporting || importBusy}
              label={exporting ? 'Exporting…' : 'Export JSON'}
              onPress={() => {
                void handleExportBackup();
              }}
              style={styles.flexButton}
              testID="settings-export-button"
            />
            <SecondaryButton
              accessibilityLabel="Import workout data from JSON"
              disabled={exporting || importBusy}
              label="Import JSON"
              onPress={handleOpenImportModal}
              style={styles.flexButton}
              testID="settings-import-button"
            />
          </View>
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

      {/* Export JSON Modal */}
      <Modal
        animationType="fade"
        onRequestClose={() => setExportModalVisible(false)}
        transparent
        visible={exportModalVisible}
      >
        <View style={[styles.modalOverlay, { padding: spacing.layout.screenGutter }]}>
          <Pressable
            accessible={false}
            onPress={() => setExportModalVisible(false)}
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg.canvas, opacity: 0.78 }]}
          />
          <SurfaceCard
            elevated
            style={[
              styles.modalCard,
              {
                borderColor: colors.border.strong,
              },
            ]}
            testID="backup-export-modal"
          >
            <ScrollView
              contentContainerStyle={{ gap: spacing.md }}
              keyboardShouldPersistTaps="handled"
            >
              <Text
                accessibilityRole="header"
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  color: colors.text.primary,
                  fontSize: typography.scale.screenTitle.fontSize,
                  fontWeight: typography.scale.screenTitle.fontWeight,
                  lineHeight: typography.scale.screenTitle.lineHeight,
                }}
              >
                Export Backup JSON
              </Text>

              {exportSummary ? (
                <View
                  style={{
                    backgroundColor: colors.bg.surface,
                    borderColor: colors.border.hairline,
                    borderWidth: borderWidth.hairline,
                    borderRadius: radius.input,
                    padding: spacing.md,
                    gap: spacing.sm,
                  }}
                  testID="backup-export-summary"
                >
                  <Text
                    maxFontSizeMultiplier={maxFontScale}
                    style={{
                      color: colors.text.secondary,
                      fontSize: typography.scale.body.fontSize,
                      lineHeight: typography.scale.body.lineHeight,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    Schema v{exportSummary.schemaVersion} · {formatByteCount(exportSummary.bytes)}
                  </Text>
                  <View style={[styles.statRow, { gap: spacing.sm }]}>
                    <BackupStatColumn
                      label="Routines"
                      value={exportSummary.routineCount}
                      testID="backup-export-routines-count"
                    />
                    <BackupStatColumn
                      label="Sessions"
                      value={exportSummary.sessionCount}
                      withLeftDivider
                      testID="backup-export-sessions-count"
                    />
                    <BackupStatColumn
                      label="Retained"
                      value={exportSummary.retainedMetricCount}
                      withLeftDivider
                      testID="backup-export-retained-count"
                    />
                  </View>
                </View>
              ) : null}

              <Text
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  color: colors.text.secondary,
                  fontSize: typography.scale.body.fontSize,
                  lineHeight: typography.scale.body.lineHeight,
                }}
              >
                Select and copy the JSON below to keep an offline backup.
              </Text>

              <TextInput
                accessibilityLabel="Exported backup JSON"
                autoCapitalize="none"
                autoCorrect={false}
                editable={false}
                maxFontSizeMultiplier={maxFontScale}
                multiline
                selectTextOnFocus
                testID="backup-export-json-input"
                textAlignVertical="top"
                value={exportedJson}
                style={[
                  styles.jsonInput,
                  {
                    backgroundColor: colors.bg.surface,
                    borderColor: colors.border.strong,
                    borderWidth: borderWidth.hairline,
                    borderRadius: radius.input,
                    color: colors.text.primary,
                    fontSize: typography.scale.body.fontSize,
                    lineHeight: typography.scale.body.lineHeight,
                    fontFamily: Platform.select({
                      ios: 'Menlo',
                      android: 'monospace',
                      default: 'monospace',
                    }),
                    padding: spacing.md,
                  },
                ]}
              />

              {exportDownloadStatus ? (
                <Text
                  accessibilityLiveRegion="polite"
                  maxFontSizeMultiplier={maxFontScale}
                  testID="backup-export-download-status"
                  style={{
                    color: colors.text.secondary,
                    fontSize: typography.scale.body.fontSize,
                    lineHeight: typography.scale.body.lineHeight,
                  }}
                >
                  {exportDownloadStatus}
                </Text>
              ) : null}

              <View style={[styles.buttonRow, { gap: spacing.sm }]}>
                {webDownloadAvailable ? (
                  <SecondaryButton
                    accessibilityLabel="Download backup JSON file"
                    label="Download File"
                    onPress={handleDownloadExport}
                    style={styles.flexButton}
                    testID="backup-export-download-button"
                  />
                ) : null}
                <PrimaryButton
                  accessibilityLabel="Close export backup modal"
                  label="Close"
                  onPress={() => setExportModalVisible(false)}
                  style={styles.flexButton}
                  testID="backup-export-close-button"
                />
              </View>
            </ScrollView>
          </SurfaceCard>
        </View>
      </Modal>

      {/* Import JSON Modal */}
      <Modal
        animationType="fade"
        onRequestClose={handleCloseImportModal}
        transparent
        visible={importModalVisible}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.modalOverlay, { padding: spacing.layout.screenGutter }]}
        >
          <Pressable
            accessible={false}
            onPress={handleCloseImportModal}
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg.canvas, opacity: 0.78 }]}
          />
          <SurfaceCard
            elevated
            style={[
              styles.modalCard,
              {
                borderColor: colors.border.strong,
              },
            ]}
            testID="backup-import-modal"
          >
            <ScrollView
              contentContainerStyle={{ gap: spacing.md }}
              keyboardShouldPersistTaps="handled"
            >
              <Text
                accessibilityRole="header"
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  color: colors.text.primary,
                  fontSize: typography.scale.screenTitle.fontSize,
                  fontWeight: typography.scale.screenTitle.fontWeight,
                  lineHeight: typography.scale.screenTitle.lineHeight,
                }}
              >
                Import Backup JSON
              </Text>

              <Text
                maxFontSizeMultiplier={maxFontScale}
                style={{
                  color: colors.text.secondary,
                  fontSize: typography.scale.body.fontSize,
                  lineHeight: typography.scale.body.lineHeight,
                }}
              >
                Paste a Workout Shuffler backup JSON payload and validate it before importing.
              </Text>

              <TextInput
                accessibilityLabel="Paste backup JSON to import"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!importingBackup}
                maxFontSizeMultiplier={maxFontScale}
                multiline
                onChangeText={(value) => {
                  setImportRaw(value);
                  setImportPreview(null);
                  setConfirmingReplace(false);
                  setImportError(null);
                }}
                placeholder="Paste backup JSON here..."
                placeholderTextColor={colors.text.muted}
                testID="backup-import-json-input"
                textAlignVertical="top"
                value={importRaw}
                style={[
                  styles.jsonInput,
                  {
                    backgroundColor: colors.bg.surface,
                    borderColor: colors.border.strong,
                    borderWidth: borderWidth.hairline,
                    borderRadius: radius.input,
                    color: colors.text.primary,
                    fontSize: typography.scale.body.fontSize,
                    lineHeight: typography.scale.body.lineHeight,
                    fontFamily: Platform.select({
                      ios: 'Menlo',
                      android: 'monospace',
                      default: 'monospace',
                    }),
                    padding: spacing.md,
                  },
                ]}
              />

              <PrimaryButton
                accessibilityLabel="Validate backup JSON preview"
                disabled={importBusy || importRaw.trim().length === 0}
                fullWidth
                label={validatingImport ? 'Validating…' : 'Validate Preview'}
                onPress={() => {
                  void handleValidateImport();
                }}
                testID="backup-import-validate-button"
              />

              {importError ? (
                <View
                  style={{
                    backgroundColor: colors.bg.surface,
                    borderColor: colors.border.strong,
                    borderWidth: borderWidth.hairline,
                    borderRadius: radius.input,
                    padding: spacing.md,
                    gap: spacing.xs,
                  }}
                  testID="backup-import-error"
                >
                  <SectionLabel>Import Error</SectionLabel>
                  <Text
                    maxFontSizeMultiplier={maxFontScale}
                    style={{
                      color: colors.text.secondary,
                      fontSize: typography.scale.body.fontSize,
                      lineHeight: typography.scale.body.lineHeight,
                    }}
                  >
                    {importError}
                  </Text>
                </View>
              ) : null}

              {importPreview ? (
                <View
                  style={{
                    backgroundColor: colors.bg.surface,
                    borderColor: colors.border.strong,
                    borderWidth: borderWidth.hairline,
                    borderRadius: radius.input,
                    padding: spacing.md,
                    gap: spacing.md,
                  }}
                  testID="backup-import-preview"
                >
                  {importPreview.ok && importPreview.summary.valid ? (
                    <>
                      <View style={{ gap: spacing.xs }}>
                        <SectionLabel>Validation Passed</SectionLabel>
                        <Text
                          maxFontSizeMultiplier={maxFontScale}
                          style={{
                            color: colors.text.secondary,
                            fontSize: typography.scale.body.fontSize,
                            lineHeight: typography.scale.body.lineHeight,
                            fontVariant: ['tabular-nums'],
                          }}
                        >
                          Schema v{importPreview.summary.schemaVersion ?? 'unknown'}
                        </Text>
                      </View>
                      <View style={[styles.statRow, { gap: spacing.sm }]}>
                        <BackupStatColumn
                          label="Routines"
                          value={importPreview.summary.routineCount}
                          testID="backup-preview-routines-count"
                        />
                        <BackupStatColumn
                          label="Sessions"
                          value={importPreview.summary.sessionCount}
                          withLeftDivider
                          testID="backup-preview-sessions-count"
                        />
                        <BackupStatColumn
                          label="Retained"
                          value={importPreview.summary.retainedMetricCount}
                          withLeftDivider
                          testID="backup-preview-retained-count"
                        />
                      </View>

                      {!confirmingReplace ? (
                        <View style={[styles.buttonRow, { gap: spacing.sm }]}>
                          <SecondaryButton
                            accessibilityLabel="Merge backup into existing data"
                            disabled={importingBackup}
                            label={importingBackup ? 'Importing…' : 'Merge'}
                            onPress={() => {
                              void handleExecuteImport('merge');
                            }}
                            style={styles.flexButton}
                            testID="backup-import-merge-button"
                          />
                          <SecondaryButton
                            accessibilityLabel="Replace all existing user data with backup"
                            disabled={importingBackup}
                            label="Replace All"
                            onPress={() => setConfirmingReplace(true)}
                            style={styles.flexButton}
                            testID="backup-import-replace-button"
                            variant="destructive"
                          />
                        </View>
                      ) : (
                        <View
                          style={{
                            borderColor: colors.status.destructive,
                            borderWidth: borderWidth.hairline,
                            borderRadius: radius.input,
                            padding: spacing.md,
                            gap: spacing.sm,
                          }}
                          testID="backup-replace-confirm-panel"
                        >
                          <Text
                            accessibilityRole="header"
                            maxFontSizeMultiplier={maxFontScale}
                            style={{
                              color: colors.text.primary,
                              fontSize: typography.scale.cardTitle.fontSize,
                              fontWeight: typography.scale.cardTitle.fontWeight,
                              lineHeight: typography.scale.cardTitle.lineHeight,
                            }}
                          >
                            Confirm Replace All
                          </Text>
                          <Text
                            maxFontSizeMultiplier={maxFontScale}
                            style={{
                              color: colors.text.secondary,
                              fontSize: typography.scale.body.fontSize,
                              lineHeight: typography.scale.body.lineHeight,
                            }}
                          >
                            Replace all existing user routines, workout sessions, and retained
                            metrics with this backup? Bundled exercises and starter templates will
                            be preserved.
                          </Text>
                          <View style={[styles.buttonRow, { gap: spacing.sm }]}>
                            <SecondaryButton
                              accessibilityLabel="Cancel replace all"
                              disabled={importingBackup}
                              label="Cancel"
                              onPress={() => setConfirmingReplace(false)}
                              style={styles.flexButton}
                              testID="backup-replace-cancel-button"
                            />
                            <SecondaryButton
                              accessibilityLabel="Confirm replace all user data"
                              disabled={importingBackup}
                              label={importingBackup ? 'Replacing…' : 'Confirm Replace All'}
                              onPress={() => {
                                void handleExecuteImport('replace_all');
                              }}
                              style={styles.flexButton}
                              testID="backup-replace-confirm-button"
                              variant="destructive"
                            />
                          </View>
                        </View>
                      )}
                    </>
                  ) : (
                    <View style={{ gap: spacing.xs }} testID="backup-import-validation-errors">
                      <SectionLabel>Validation Failed</SectionLabel>
                      {importPreview.summary.errors.map((err, index) => (
                        <Text
                          key={`${index}-${err}`}
                          maxFontSizeMultiplier={maxFontScale}
                          style={{
                            color: colors.text.secondary,
                            fontSize: typography.scale.body.fontSize,
                            lineHeight: typography.scale.body.lineHeight,
                          }}
                        >
                          • {err}
                        </Text>
                      ))}
                      {importPreview.summary.missingExerciseIds.length > 0 ? (
                        <Text
                          maxFontSizeMultiplier={maxFontScale}
                          style={{
                            color: colors.text.muted,
                            fontSize: typography.scale.body.fontSize,
                            lineHeight: typography.scale.body.lineHeight,
                          }}
                        >
                          Missing exercises: {importPreview.summary.missingExerciseIds.join(', ')}
                        </Text>
                      ) : null}
                    </View>
                  )}
                </View>
              ) : null}

              <SecondaryButton
                accessibilityLabel="Close import backup modal"
                disabled={importingBackup}
                fullWidth
                label="Close"
                onPress={handleCloseImportModal}
                testID="backup-import-close-button"
              />
            </ScrollView>
          </SurfaceCard>
        </KeyboardAvoidingView>
      </Modal>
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
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCard: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '90%',
  },
  statRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  statCol: {
    flex: 1,
    minWidth: 72,
    gap: 2,
  },
  jsonInput: {
    minHeight: 160,
    maxHeight: 260,
  },
});
