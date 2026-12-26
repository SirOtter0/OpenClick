import js from '@eslint/js';
import ts from 'typescript-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig(
  globalIgnores([
    '.output/**',
    '.wxt/**',
    '**/dist/**',
    'coverage/**',
    'artifacts/**',
    'desktop/target/**',
    'desktop/app/gen/**',
  ]),
  {
    files: ['**/*.{mjs,js,ts}'],
    extends: [js.configs.recommended],
    rules: {
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
    },
  },
  {
    files: ['**/*.{mjs,js}'],
    languageOptions: {
      globals: Object.fromEntries(
        [
          'console',
          'process',
          'Buffer',
          'WebSocket',
          'URL',
          'setTimeout',
          'setInterval',
          'clearInterval',
          'clearTimeout',
          'performance',
          'document',
          'window',
          'getComputedStyle',
          'innerWidth',
          'Element',
          'MutationObserver',
          'structuredClone',
        ].map((key) => [key, 'readonly']),
      ),
    },
  },
  {
    files: ['**/*.ts'],
    extends: [...ts.configs.recommended],
    rules: {
      'no-undef': 'off', // tsc validates names in TypeScript.
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
);
