// Initial normalized v1 SQLite schema aligned with BRD-001 v1.4.0 §5.1, ADR-001, and spec 00.
// Uses SQLite STRICT-compatible column types without the STRICT table suffix so iOS >= 15.0
// (SQLite 3.36) and Android API >= 26 remain supported.

import type { Migration } from './types';

export const initialMigration: Migration = {
  version: 1,
  name: '0001_initial',
  upSql: `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY CHECK (version > 0),
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
);

CREATE TABLE exercises (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  aliases_json TEXT NOT NULL,
  primary_muscles_json TEXT NOT NULL,
  secondary_muscles_json TEXT NOT NULL,
  movement_pattern TEXT NOT NULL,
  equipment TEXT NOT NULL,
  mechanics TEXT NOT NULL CHECK (mechanics IN ('compound', 'isolation')),
  laterality TEXT NOT NULL CHECK (laterality IN ('bilateral', 'unilateral')),
  load_type TEXT NOT NULL CHECK (load_type IN ('external', 'bodyweight', 'assisted')),
  logging_unit TEXT NOT NULL DEFAULT 'reps' CHECK (logging_unit IN ('reps', 'seconds', 'meters')),
  equivalence_factors_json TEXT NOT NULL,
  is_bundled INTEGER NOT NULL CHECK (is_bundled IN (0, 1)),
  is_custom INTEGER NOT NULL DEFAULT 0 CHECK (is_custom IN (0, 1))
);

CREATE TABLE exercise_media_frames (
  exercise_id TEXT NOT NULL,
  frame_index INTEGER NOT NULL CHECK (frame_index >= 0),
  uri TEXT NOT NULL,
  format TEXT NOT NULL CHECK (format IN ('svg', 'webp', 'png')),
  width INTEGER,
  height INTEGER,
  PRIMARY KEY (exercise_id, frame_index),
  FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE CASCADE
);

CREATE TABLE exercise_substitution_edges (
  source_exercise_id TEXT NOT NULL,
  target_exercise_id TEXT NOT NULL,
  similarity_score REAL NOT NULL CHECK (similarity_score >= 0 AND similarity_score <= 1),
  relationship TEXT NOT NULL CHECK (relationship IN ('variation', 'equivalent', 'regression', 'progression')),
  PRIMARY KEY (source_exercise_id, target_exercise_id),
  FOREIGN KEY (source_exercise_id) REFERENCES exercises(id) ON DELETE CASCADE,
  FOREIGN KEY (target_exercise_id) REFERENCES exercises(id) ON DELETE CASCADE
);

CREATE TABLE user_preferences (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  unit_system TEXT NOT NULL CHECK (unit_system IN ('kg', 'lb')),
  default_rest_seconds INTEGER NOT NULL CHECK (default_rest_seconds BETWEEN 0 AND 600),
  default_shuffle_intensity TEXT NOT NULL CHECK (default_shuffle_intensity IN ('conservative', 'balanced', 'adventurous')),
  reference_bodyweight_grams INTEGER NOT NULL DEFAULT 75000 CHECK (reference_bodyweight_grams > 0),
  updated_at TEXT NOT NULL
);

CREATE TABLE routines (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_template INTEGER NOT NULL DEFAULT 0 CHECK (is_template IN (0, 1)),
  template_metadata_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE routine_exercises (
  slot_id TEXT PRIMARY KEY,
  routine_id TEXT NOT NULL,
  exercise_id TEXT NOT NULL,
  order_index INTEGER NOT NULL CHECK (order_index >= 0),
  target_sets INTEGER NOT NULL CHECK (target_sets BETWEEN 1 AND 20),
  rep_range_min INTEGER NOT NULL CHECK (rep_range_min BETWEEN 1 AND 100),
  rep_range_max INTEGER NOT NULL CHECK (rep_range_max <= 100),
  rest_seconds INTEGER NOT NULL CHECK (rest_seconds BETWEEN 0 AND 600),
  target_rpe REAL CHECK (target_rpe IS NULL OR (target_rpe >= 1 AND target_rpe <= 10)),
  target_rir INTEGER CHECK (target_rir IS NULL OR (target_rir >= 0 AND target_rir <= 5)),
  superset_group_id TEXT,
  is_locked_by_default INTEGER NOT NULL DEFAULT 0 CHECK (is_locked_by_default IN (0, 1)),
  notes TEXT NOT NULL DEFAULT '',
  CHECK (rep_range_max >= rep_range_min),
  FOREIGN KEY (routine_id) REFERENCES routines(id) ON DELETE CASCADE,
  FOREIGN KEY (exercise_id) REFERENCES exercises(id)
);

CREATE TABLE workout_sessions (
  id TEXT PRIMARY KEY,
  source_routine_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('in_progress', 'completed', 'abandoned')),
  started_at TEXT NOT NULL,
  completed_at TEXT,
  total_volume_grams INTEGER NOT NULL DEFAULT 0 CHECK (total_volume_grams >= 0),
  dynamicism_score_bps INTEGER CHECK (dynamicism_score_bps IS NULL OR (dynamicism_score_bps BETWEEN 0 AND 10000)),
  dynamicism_breakdown_json TEXT,
  shuffle_metadata_json TEXT,
  notes TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (source_routine_id) REFERENCES routines(id) ON DELETE SET NULL
);

CREATE TABLE session_exercises (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  exercise_id TEXT NOT NULL,
  order_index INTEGER NOT NULL CHECK (order_index >= 0),
  superset_group_id TEXT,
  notes TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (session_id) REFERENCES workout_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (exercise_id) REFERENCES exercises(id)
);

CREATE TABLE logged_sets (
  id TEXT PRIMARY KEY,
  session_exercise_id TEXT NOT NULL,
  set_index INTEGER NOT NULL CHECK (set_index >= 0),
  weight_grams INTEGER NOT NULL CHECK (weight_grams >= 0),
  reps INTEGER NOT NULL CHECK (reps >= 0),
  rpe REAL CHECK (rpe IS NULL OR (rpe >= 1 AND rpe <= 10)),
  rir INTEGER CHECK (rir IS NULL OR (rir >= 0 AND rir <= 5)),
  side TEXT CHECK (side IS NULL OR side IN ('both', 'left', 'right')),
  completed INTEGER NOT NULL CHECK (completed IN (0, 1)),
  completed_at TEXT,
  notes TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (session_exercise_id) REFERENCES session_exercises(id) ON DELETE CASCADE
);

CREATE TABLE dynamicism_records (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('session', 'exercise', 'routine')),
  target_id TEXT NOT NULL,
  score_bps INTEGER NOT NULL CHECK (score_bps BETWEEN 0 AND 10000),
  effort_equivalent_volume_grams INTEGER CHECK (effort_equivalent_volume_grams IS NULL OR effort_equivalent_volume_grams >= 0),
  novelty_component REAL,
  progression_component REAL,
  freshness_band TEXT CHECK (freshness_band IS NULL OR freshness_band IN ('high', 'normal', 'low')),
  low_band_reason TEXT CHECK (low_band_reason IS NULL OR low_band_reason IN ('stagnation', 'low_effort', 'regression')),
  sessions_since_last_shuffle INTEGER CHECK (sessions_since_last_shuffle IS NULL OR sessions_since_last_shuffle >= 0),
  computed_at TEXT NOT NULL
);

CREATE TABLE retained_routine_metrics (
  id TEXT PRIMARY KEY,
  deleted_routine_name TEXT NOT NULL,
  total_sessions INTEGER NOT NULL CHECK (total_sessions >= 0),
  total_volume_grams INTEGER NOT NULL CHECK (total_volume_grams >= 0),
  dynamicism_score_sum_bps INTEGER NOT NULL CHECK (dynamicism_score_sum_bps >= 0),
  dynamicism_score_count INTEGER NOT NULL CHECK (dynamicism_score_count >= 0),
  best_e1rm_by_exercise_json TEXT NOT NULL,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  pruned_at TEXT NOT NULL
);

CREATE INDEX idx_routine_exercises_routine_order
  ON routine_exercises (routine_id, order_index);

CREATE INDEX idx_workout_sessions_status_started
  ON workout_sessions (status, started_at DESC);

CREATE INDEX idx_session_exercises_session_order
  ON session_exercises (session_id, order_index);

CREATE INDEX idx_logged_sets_exercise_idx
  ON logged_sets (session_exercise_id, set_index);

CREATE INDEX idx_dynamicism_target_scope
  ON dynamicism_records (scope, target_id, computed_at DESC);
`.trim(),
};
