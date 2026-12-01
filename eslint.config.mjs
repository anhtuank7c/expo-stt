// The rules aim at mistakes that fail at runtime. Formatting is left to Prettier.
//
// Not eslint-config-expo: its plugins for React, imports and Expo need ESLint 9, which is no longer
// maintained.
import eslintReact from '@eslint-react/eslint-plugin';
import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier/flat';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import importX from 'eslint-plugin-import-x';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    '**/node_modules/',
    '**/build/',
    '**/dist/',
    '**/.expo/',
    'example/android/',
    'example/ios/',
    // The documentation site, with its own package and tooling.
    'website/',
    // Generators of the diagrams.
    'docs/',
    '**/expo-env.d.ts',
  ]),

  js.configs.recommended,

  {
    plugins: { 'import-x': importX },
    settings: {
      'import-x/extensions': ['.ts', '.tsx', '.js', '.cjs'],
      'import-x/parsers': { '@typescript-eslint/parser': ['.ts', '.tsx'] },
      'import-x/resolver-next': [
        createTypeScriptImportResolver({
          noWarnOnMultipleProjects: true,
          project: ['tsconfig.json', 'plugin/tsconfig.json', 'example/tsconfig.json'],
        }),
      ],
    },
    rules: {
      'import-x/no-cycle': 'error',
      'import-x/no-unresolved': 'error',
      'import-x/no-duplicates': 'error',
      'import-x/first': 'error',
      'no-console': 'error',
      eqeqeq: ['error', 'smart'],
    },
  },

  {
    files: ['**/*.ts', '**/*.tsx'],
    extends: [tseslint.configs.recommended, eslintReact.configs['recommended-typescript']],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      // Names, not mistakes.
      '@eslint-react/naming-convention-ref-name': 'off',
      // The lists that use an index never change their order.
      '@eslint-react/no-array-index-key': 'off',
      // A promise nobody awaits or catches swallows its error.
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: { attributes: false } }],
      '@typescript-eslint/await-thenable': 'error',
      // A new value in a union type must be handled by every switch over it.
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        { considerDefaultExhaustiveForUnions: true },
      ],
      '@typescript-eslint/no-unnecessary-type-assertion': 'error',
      // Deprecated APIs do not come back.
      '@typescript-eslint/no-deprecated': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },

  {
    files: ['**/*.config.{js,mjs}', 'app.plugin.js'],
    languageOptions: { globals: { ...globals.node } },
    // Built by `npm run build`.
    rules: { 'import-x/no-unresolved': ['error', { ignore: ['plugin/build'] }] },
  },

  prettierConfig,
]);
