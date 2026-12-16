import { defineConfig } from 'oxlint'
export default defineConfig({
  categories: { correctness: 'deny', perf: 'deny', suspicious: 'deny' },
  plugins: ['oxc', 'typescript', 'unicorn', 'react'],
  options: { typeAware: true, denyWarnings: true, reportUnusedDisableDirectives: 'deny' },
  ignorePatterns: [
    'vendor/**',
    'dist*/**',
    'patches/**',
    'target-installer/**',
    'docs/**',
    '.t3/**',
  ],
  env: { node: true },
  rules: { 'react/react-in-jsx-scope': 'off' },
  overrides: [
    // A VS Code Webview accepts only its message. The browser targetOrigin API does not apply.
    {
      files: [
        'src/host/views/webviewRegistry.ts',
        'src/host/bridge.ts',
        'src/webview/bridge-client.ts',
      ],
      rules: { 'unicorn/require-post-message-target-origin': 'off' },
    },
    // Effect uses _tag as the standard discriminant for errors and data.
    {
      files: ['src/**/*.ts', 'src/**/*.tsx'],
      rules: { 'no-underscore-dangle': ['error', { allow: ['_tag'] }] },
    },
    {
      files: ['src/webview/**/*.ts', 'src/webview/**/*.tsx'],
      env: { browser: true, node: false },
      // The compiler's minimal dependency rule rejects intentional invalidations (font
      // changes, stream revisions, and navigation). Check stale closures with exhaustive-deps.
      rules: {
        'react/exhaustive-effect-dependencies': 'off',
        'react/exhaustive-deps': 'error',
      },
    },
    // These scenarios drive one UI, repository or service through a sequence of steps.
    {
      files: [
        '**/*.test.ts',
        '**/*.test.tsx',
        '**/*.test.mjs',
        'scripts/e2e/**/*.ts',
        'scripts/e2e/**/*.mjs',
        'scripts/verify-*.ts',
        'scripts/verify-*.mjs',
        'scripts/capture-readme.mjs',
        'scripts/prepare-*-fixture.ts',
      ],
      rules: { 'no-await-in-loop': 'off' },
    },
    // Tests deliberately supply partial SDK fixtures, branded IDs and invalid wire data.
    {
      files: [
        '**/*.test.ts',
        '**/*.test.tsx',
        'src/host/testing/**/*.ts',
        'src/webview/testing/**/*.tsx',
        'src/webview/setupTests.ts',
        'scripts/prepare-*-fixture.ts',
        'scripts/verify-composer-undo.ts',
        'scripts/verify-response-layout.ts',
        'scripts/verify-streaming-layout.ts',
        'scripts/verify-views.ts',
      ],
      rules: { 'typescript/no-unsafe-type-assertion': 'off' },
    },
    {
      files: ['**/*.test.ts', '**/*.test.mjs'],
      env: { node: true },
      rules: {
        'typescript/no-floating-promises': [
          'error',
          {
            allowForKnownSafeCalls: [
              { from: 'package', package: 'node:test', name: ['test', 'default'] },
            ],
          },
        ],
      },
    },
  ],
})
