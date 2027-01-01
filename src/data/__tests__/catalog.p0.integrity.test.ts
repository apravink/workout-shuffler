import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  isNonRepExercise,
  validateCatalogIntegrity,
  type CatalogManifestParity,
} from '../../domain/catalog';
import type { Exercise, MovementPattern } from '../../domain/types';
import catalogRaw from '../catalog.p0.json';

interface ManifestFrame {
  readonly frameIndex: number;
  readonly path: string;
  readonly format: string;
  readonly bytes: number;
}

interface ManifestExercise {
  readonly pattern: MovementPattern;
  readonly frames: readonly ManifestFrame[];
}

interface ExerciseManifest {
  readonly catalogSize: number;
  readonly totalMediaFiles: number;
  readonly exercises: Readonly<Record<string, ManifestExercise>>;
}

const REPO_ROOT = path.resolve(__dirname, '../../..');
const ASSETS_DIR = path.join(REPO_ROOT, 'assets/exercises');
const MANIFEST_PATH = path.join(ASSETS_DIR, 'manifest.json');

const catalogP0 = catalogRaw as unknown as readonly Exercise[];

function computeKappa(exercise: Exercise): number {
  const f = exercise.equivalenceFactors;
  return f.leverageLoadFactor * f.stabilizationFactor * f.unilateralFactor * f.romWorkFactor;
}

function readSvgViewBox(relativePath: string): { width: number; height: number } {
  const svg = fs.readFileSync(path.join(ASSETS_DIR, relativePath), 'utf8');
  const match = svg.match(/viewBox="([^"]+)"/);
  if (!match) {
    throw new Error(`Missing viewBox in ${relativePath}`);
  }
  const parts = match[1]
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  return { width: parts[2], height: parts[3] };
}

describe('catalog.p0.json integrity', () => {
  it('passes validateCatalogIntegrity with 1:1 manifest parity, RES-003/ADR-003 calibration, and loggingUnit rules', () => {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) as ExerciseManifest;
    const slugs = Object.keys(manifest.exercises);
    const patternsBySlug: Record<string, MovementPattern> = {};
    const frameCountsBySlug: Record<string, number> = {};

    for (const slug of slugs) {
      const entry = manifest.exercises[slug];
      patternsBySlug[slug] = entry.pattern;
      frameCountsBySlug[slug] = entry.frames.length;
    }

    const parity: CatalogManifestParity = { slugs, patternsBySlug, frameCountsBySlug };
    const result = validateCatalogIntegrity(catalogP0, {
      minPerPattern: 5,
      minMediaFrames: 2,
      requiredMediaFormat: 'svg',
      manifest: parity,
    });

    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(result.stats.totalExercises).toBe(manifest.catalogSize);
    expect(result.stats.totalMediaFrames).toBe(manifest.totalMediaFiles);

    const byId = new Map(catalogP0.map((exercise) => [exercise.id, exercise]));
    expect(byId.has('incline_db_bench')).toBe(true);
    expect(byId.has('incline_db_press')).toBe(false);

    for (const exercise of catalogP0) {
      const mEntry = manifest.exercises[exercise.id];
      expect(exercise.isBundled).toBe(true);
      expect(exercise.equivalenceFactors.loggingUnit).toBeDefined();

      if (exercise.id === 'plank') {
        expect(exercise.equivalenceFactors.loggingUnit).toBe('seconds');
        expect(isNonRepExercise(exercise)).toBe(true);
      } else if (exercise.movementPattern === 'carry') {
        expect(exercise.equivalenceFactors.loggingUnit).toBe('meters');
        expect(isNonRepExercise(exercise)).toBe(true);
      } else {
        expect(exercise.equivalenceFactors.loggingUnit).toBe('reps');
        expect(isNonRepExercise(exercise)).toBe(false);
      }

      exercise.mediaFrames.forEach((frame, index) => {
        const mFrame = mEntry.frames[index];
        const dims = readSvgViewBox(mFrame.path);
        expect(frame.frameIndex).toBe(mFrame.frameIndex);
        expect(frame.uri).toBe(mFrame.path);
        expect(frame.width).toBe(dims.width);
        expect(frame.height).toBe(dims.height);
      });
    }

    const anchors = [
      'barbell_back_squat',
      'barbell_bench_press',
      'overhead_press',
      'barbell_bent_over_row',
    ];
    for (const id of anchors) {
      expect(computeKappa(byId.get(id)!)).toBeCloseTo(1.0, 4);
    }
    expect(computeKappa(byId.get('half_kneeling_landmine_press')!)).toBeCloseTo(2.2361, 4);
    expect(computeKappa(byId.get('landmine_press')!)).toBeCloseTo(1.894, 4);
  });

  it('contains zero removed BRD-001 v1.4.0 concepts in keys or values', () => {
    const forbiddenKeyTokens = new Set([
      'equipmentprofile',
      'equipmentprofiles',
      'gymprofile',
      'gymprofiles',
      'injuries',
      'injuryexclusions',
      'jointstress',
      'jointstresstags',
      'contraindications',
      'excludedexercises',
      'avoidjoints',
      'settype',
      'settypes',
      'warmup',
      'dropset',
      'failureset',
      'tempo',
      'eccentricseconds',
      'concentricseconds',
      'techniquecues',
      'formcues',
      'instructions',
      'shufflemode',
      'shufflemodes',
      'rationale',
      'rationaleprose',
      'pairrationale',
      'archived',
      'archivedat',
      'isarchived',
      'apikey',
      'byokapikey',
      'cardio',
      'gps',
      'heartrate',
    ]);
    const forbiddenValuePattern =
      /\b(?:equipment[\s_-]?profile|joint[\s_-]?stress|contraindication|set[\s_-]?type|drop[\s_-]?set|failure[\s_-]?set|technique[\s_-]?cue|api[\s_-]?key|gps)\b/i;

    const violations: string[] = [];
    const visit = (value: unknown, pointer: string): void => {
      if (typeof value === 'string') {
        if (forbiddenValuePattern.test(value)) {
          violations.push(`value:${pointer}=${value}`);
        }
        return;
      }
      if (Array.isArray(value)) {
        value.forEach((item, index) => visit(item, `${pointer}[${index}]`));
        return;
      }
      if (typeof value === 'object' && value !== null) {
        for (const [key, child] of Object.entries(value)) {
          const normalized = key.toLowerCase().replace(/[-_]+/g, '');
          if (forbiddenKeyTokens.has(normalized)) {
            violations.push(`key:${pointer}.${key}`);
          }
          visit(child, `${pointer}.${key}`);
        }
      }
    };

    visit(catalogRaw, 'catalog');
    expect(violations).toEqual([]);
  });
});
