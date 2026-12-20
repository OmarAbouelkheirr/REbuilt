import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import prettierConfig from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'dist-game/**',
      'node_modules/**',
      'ai-server/**',
      '.kiln/**',
      'assets/**',
      'docs/**',
      'public/**',
      'skills/**',
      '.agents/**',
      'kiln.mjs',
      'agy.mjs',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        console: 'readonly',
        process: 'readonly',
        URL: 'readonly',
        Buffer: 'readonly',
        fetch: 'readonly',
        AbortSignal: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Three.js / R3F camera & Object3D instances returned by useThree() are intentionally mutated in effects.
      'react-hooks/immutability': 'off',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    // Mechanically enforce that simulation core stays 100% independent of React and Three.js
    files: ['src/sim/**/*.ts', 'src/game/sim/**/*.ts', 'src/script/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-*', 'three', 'three/*', '@react-three/*'],
              message: 'Simulation and REBOOT Script code must remain independent of React and Three.js.',
            },
          ],
        },
      ],
    },
  },
  {
    // T3: colors come from the locked palette (getPaletteHex) or src/style color modules, never raw hex literals
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/style/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/^#[0-9A-Fa-f]{6}$/]',
          message: 'Use getPaletteHex(token), FEEDBACK_COLORS or UI_THEME from src/style instead of a hex literal.',
        },
      ],
    },
  },
  prettierConfig,
);
