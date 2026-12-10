const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.research/*', 'modules/face-landmarker/nitrogen/*', 'modules/face-landmarker/lib/*'],
  },
  {
    // eslint-plugin-react's version auto-detect calls an API removed in ESLint 10.
    settings: { react: { version: '19.3' } },
  },
  {
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-native', 'react-native-*', 'expo*', '@/ui/*', '@/vision/*', '@/storage/*'],
              message: 'src/core must stay pure TypeScript with no React Native or app imports.',
            },
          ],
        },
      ],
    },
  },
]);
