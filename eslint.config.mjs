import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const RAW_COLOR_HEX_RE = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![0-9a-fA-F])/;
const RAW_COLOR_FN_RE = /\b(?:rgb|rgba|hsl|hsla)\s*\(/i;

const noRawColorLiteralsRule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow raw hex, rgb(), rgba(), hsl(), and hsla() color literals outside src/theme/ (DES-001).',
    },
    schema: [],
    messages: {
      rawColor:
        'Raw color literal "{{match}}" is forbidden outside src/theme/. Import typed tokens from src/theme (DES-001).',
    },
  },
  create(context) {
    function checkValue(node, value) {
      if (typeof value !== 'string' || value.length === 0) {
        return;
      }
      const hexMatch = value.match(RAW_COLOR_HEX_RE);
      if (hexMatch) {
        context.report({
          node,
          messageId: 'rawColor',
          data: { match: hexMatch[0] },
        });
        return;
      }
      const fnMatch = value.match(RAW_COLOR_FN_RE);
      if (fnMatch) {
        context.report({
          node,
          messageId: 'rawColor',
          data: { match: fnMatch[0] },
        });
      }
    }

    return {
      Literal(node) {
        checkValue(node, node.value);
      },
      TemplateElement(node) {
        checkValue(node, node.value.raw);
      },
    };
  },
};

const workoutShufflerPlugin = {
  rules: {
    'no-raw-color-literals': noRawColorLiteralsRule,
  },
};

const nodeGlobals = {
  AbortController: 'readonly',
  AbortSignal: 'readonly',
  Buffer: 'readonly',
  console: 'readonly',
  performance: 'readonly',
  process: 'readonly',
  setTimeout: 'readonly',
  clearTimeout: 'readonly',
  URL: 'readonly',
};

export default [
  {
    ignores: ['node_modules/**', '.expo/**', 'dist/**', 'coverage/**', 'assets/**', 'docs/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['eslint.config.mjs', 'scripts/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: nodeGlobals,
    },
  },
  {
    files: ['babel.config.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: {
        module: 'writable',
        exports: 'writable',
        require: 'readonly',
      },
    },
  },
  {
    files: ['vitest.config.ts', 'evals/**/*.ts'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: nodeGlobals,
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
    },
  },
  {
    // NFR-PLAT-002: Domain layer must remain pure TypeScript with zero RN/Expo/IO/UI imports.
    files: ['src/domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', message: 'Domain layer must remain pure TS (NFR-PLAT-002).' },
            { name: 'react-native', message: 'Domain layer must remain pure TS (NFR-PLAT-002).' },
            { name: 'expo', message: 'Domain layer must remain pure TS (NFR-PLAT-002).' },
            { name: 'fs', message: 'Node I/O imports are forbidden in src/domain (NFR-PLAT-002).' },
            {
              name: 'path',
              message: 'Node I/O imports are forbidden in src/domain (NFR-PLAT-002).',
            },
            {
              name: 'crypto',
              message: 'Node crypto imports are forbidden in src/domain (NFR-PLAT-002).',
            },
          ],
          patterns: [
            {
              group: [
                'expo-*',
                '@expo/*',
                'node:*',
                '../data',
                '../data/*',
                '../../data',
                '../../data/*',
                '**/data/**',
                '../ui',
                '../ui/*',
                '../../ui',
                '../../ui/*',
                '**/ui/**',
                '../features',
                '../features/*',
                '../../features',
                '../../features/*',
                '**/features/**',
                '../theme',
                '../theme/*',
                '../../theme',
                '../../theme/*',
                '**/theme/**',
                '@data/*',
                '@ui/*',
                '@features/*',
                '@theme/*',
              ],
              message:
                'Domain layer must stay pure TS without React, Expo, Node, or outer-layer imports (NFR-PLAT-002).',
            },
          ],
        },
      ],
    },
  },
  {
    // NFR-SAFE-002: Disallow non-deterministic globals in production domain logic.
    files: ['src/domain/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}', 'src/domain/**/__tests__/**'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Use deterministic seeded PRNG from src/domain/prng.ts (NFR-SAFE-002).',
        },
        {
          object: 'Date',
          property: 'now',
          message: 'Pass explicit timestamps into domain functions (NFR-SAFE-002).',
        },
      ],
    },
  },
  {
    // NFR-PLAT-004: UI, feature, theme, and app layers must not import SQLite directly.
    files: [
      'src/store/**/*.{ts,tsx}',
      'src/features/**/*.{ts,tsx}',
      'src/ui/**/*.{ts,tsx}',
      'src/components/**/*.{ts,tsx}',
      'src/theme/**/*.{ts,tsx}',
      'app/**/*.{ts,tsx}',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'expo-sqlite',
              message:
                'Use async repository/service contracts instead of expo-sqlite (NFR-PLAT-004).',
            },
            {
              name: 'better-sqlite3',
              message:
                'Direct SQLite imports are forbidden outside src/data/sqlite (NFR-PLAT-004).',
            },
            {
              name: 'sql.js',
              message:
                'Direct SQLite imports are forbidden outside src/data/sqlite (NFR-PLAT-004).',
            },
          ],
          patterns: [
            {
              group: [
                '../data/sqlite',
                '../data/sqlite/*',
                '../../data/sqlite',
                '../../data/sqlite/*',
                '**/data/sqlite/**',
                '**/data/migrations/**',
              ],
              message:
                'Do not import SQLite internals or migrations directly in UI/features/app (NFR-PLAT-004).',
            },
          ],
        },
      ],
    },
  },
  {
    // DES-001: Single authorized owner of raw color literals is src/theme/.
    files: ['src/**/*.{ts,tsx}', 'app/**/*.{ts,tsx}'],
    ignores: ['src/theme/**', '**/*.test.{ts,tsx}'],
    plugins: {
      'workout-shuffler': workoutShufflerPlugin,
    },
    rules: {
      'workout-shuffler/no-raw-color-literals': 'error',
    },
  },
  {
    // ADR-003 / NFR-SAFE-002: Ban transcendental Math calls (and retain determinism bans,
    // since flat-config no-restricted-properties replaces rather than merges earlier arrays).
    files: ['src/domain/dynamicism/**/*.ts'],
    ignores: ['**/*.test.ts', 'src/domain/dynamicism/**/__tests__/**'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Use deterministic seeded PRNG from src/domain/prng.ts (NFR-SAFE-002).',
        },
        {
          object: 'Date',
          property: 'now',
          message: 'Pass explicit timestamps into domain functions (NFR-SAFE-002).',
        },
        {
          object: 'Math',
          property: 'pow',
          message: 'Transcendental Math.pow is forbidden in src/domain/dynamicism/ (ADR-003).',
        },
        {
          object: 'Math',
          property: 'exp',
          message: 'Transcendental Math.exp is forbidden in src/domain/dynamicism/ (ADR-003).',
        },
        {
          object: 'Math',
          property: 'log',
          message: 'Transcendental Math.log is forbidden in src/domain/dynamicism/ (ADR-003).',
        },
      ],
    },
  },
];
