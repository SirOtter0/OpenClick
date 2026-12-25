import { defineConfig } from 'vitest/config';
export default defineConfig({
  define: { __FASTEST__: '1000' },
  test: {
    include: ['tests/**/*.test.ts'],
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts', 'entrypoints/**/*.ts'],
      exclude: ['**/*.d.ts'],
      reporter: ['text', 'json-summary', 'html'],
    },
  },
});
