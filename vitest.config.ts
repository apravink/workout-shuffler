import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const rootDir = fileURLToPath(new URL('.', import.meta.url).href);

export default defineConfig({
  resolve: {
    alias: {
      '@domain': `${rootDir}src/domain`,
      '@data': `${rootDir}src/data`,
      '@theme': `${rootDir}src/theme`,
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: ['node_modules', 'dist', '.expo'],
    coverage: {
      provider: 'v8',
      include: ['src/domain/**/*.ts'],
      exclude: ['src/domain/**/*.test.ts', 'src/domain/**/__tests__/**', 'src/domain/index.ts'],
      thresholds: {
        branches: 90,
      },
    },
  },
});
