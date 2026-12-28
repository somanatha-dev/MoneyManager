const { defineConfig, globalIgnores } = require('eslint/config')
const expo = require('eslint-config-expo/flat')

module.exports = defineConfig([
  globalIgnores(['dist/*', '.expo/*']),
  expo,
  {
    files: ['src/**/*.{ts,tsx}'],
    // React Compiler quietly skips a component it cannot follow, and that screen then redraws on every
    // change. These rules name such a component, so the app stays quick.
    rules: {
      'react-hooks/todo': 'error',
      'react-hooks/unsupported-syntax': 'error',
      'react-hooks/rule-suppression': 'error',
      'react-hooks/invariant': 'error',
    },
  },
])
