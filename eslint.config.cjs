const { defineConfig } = require('eslint/config');
const universe = require('eslint-config-universe/flat/native');
const universeWeb = require('eslint-config-universe/flat/web');

module.exports = defineConfig([
  {
    ignores: ['**/build', '**/node_modules', 'example/{android,ios,dist,.expo}'],
  },
  ...universe,
  ...universeWeb,
  {
    files: ['**/*.config.js', 'app.plugin.js'],
    languageOptions: { globals: { __dirname: 'readonly', module: 'writable', require: 'readonly' } },
  },
]);
