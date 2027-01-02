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
      // Reanimated keeps such views outside of React. When all pages changed, cards stayed invisible on Android, or the
      // app stopped. Enter and Over do the same with ordinary views.
      'no-restricted-syntax': [
        'error',
        { selector: 'JSXAttribute[name.name=/^(entering|exiting|layout)$/]', message: 'Use Enter or Over.' },
      ],
    },
  },
])
