// Add onboarding completion and theme mode columns to user_preferences (spec 02).

import type { Migration } from './types';

export const onboardingFlagMigration: Migration = {
  version: 2,
  name: '0002_onboarding_flag',
  upSql: `
ALTER TABLE user_preferences ADD COLUMN onboarding_completed INTEGER NOT NULL DEFAULT 0 CHECK (onboarding_completed IN (0, 1));
ALTER TABLE user_preferences ADD COLUMN theme_mode TEXT NOT NULL DEFAULT 'dark' CHECK (theme_mode IN ('dark', 'light'));
`.trim(),
};
