const sharedGlobals = {
  console: 'readonly',
  URL: 'readonly',
  setTimeout: 'readonly',
  clearTimeout: 'readonly',
  structuredClone: 'readonly',
};

const browserGlobals = {
  window: 'readonly',
  document: 'readonly',
  localStorage: 'readonly',
  navigator: 'readonly',
  location: 'readonly',
  getComputedStyle: 'readonly',
  HTMLElement: 'readonly',
  HTMLDialogElement: 'readonly',
  Event: 'readonly',
  CustomEvent: 'readonly',
  Storage: 'readonly',
  crypto: 'readonly',
};

const nodeGlobals = {
  process: 'readonly',
  Buffer: 'readonly',
  __dirname: 'readonly',
  __filename: 'readonly',
};

export default [
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'coverage/**',
      'test-results/**',
      'playwright-report/**',
      'blob-report/**',
    ],
  },
  {
    files: ['**/*.{js,mjs}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: sharedGlobals,
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
      'no-var': 'error',
      'prefer-const': 'error',
      eqeqeq: ['error', 'always'],
    },
  },
  {
    files: ['src/**/*.js'],
    languageOptions: {
      globals: browserGlobals,
    },
  },
  {
    files: ['tests/**/*.{js,mjs}', '*.config.js', 'eslint.config.js'],
    languageOptions: {
      globals: nodeGlobals,
    },
  },
  {
    files: ['tests/e2e/**/*.js'],
    languageOptions: {
      globals: {
        ...sharedGlobals,
        ...browserGlobals,
        ...nodeGlobals,
      },
    },
  },
];
