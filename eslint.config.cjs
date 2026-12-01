// The rules aim at mistakes that fail at runtime. Formatting is left to Prettier.
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier/flat');
const { defineConfig, globalIgnores } = require('eslint/config');

module.exports = defineConfig([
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

  expoConfig,

  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: __dirname },
    },
    settings: {
      'import/resolver': {
        typescript: { project: ['tsconfig.json', 'plugin/tsconfig.json', 'example/tsconfig.json'] },
      },
    },
    rules: {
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
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },

  {
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'import/no-cycle': 'error',
      'no-console': 'error',
      eqeqeq: ['error', 'smart'],
    },
  },

  {
    files: ['**/*.config.{js,cjs}', 'app.plugin.js'],
    languageOptions: {
      globals: { require: 'readonly', module: 'writable', __dirname: 'readonly', process: 'readonly' },
    },
  },

  {
    files: ['**/__tests__/**'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },

  prettierConfig,
]);
