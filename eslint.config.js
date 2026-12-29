import js from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import pluginVue from 'eslint-plugin-vue';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import vueParser from 'vue-eslint-parser';

const strictTypeCheckedForTs = tseslint.configs.strictTypeChecked.map((config) => ({
  ...config,
  files: ['**/*.ts', '**/*.mts', '**/*.cts'],
}));

const sharedStrictRules = {
  '@typescript-eslint/no-explicit-any': 'error',
  '@typescript-eslint/no-non-null-assertion': 'error',
  '@typescript-eslint/ban-ts-comment': 'error',
  'no-console': ['warn', { allow: ['warn', 'error'] }],
  eqeqeq: 'error',
  'no-restricted-syntax': [
    'warn',
    {
      selector: "CallExpression[callee.property.name='$queryRawUnsafe']",
      message:
        'Hindari $queryRawUnsafe; gunakan Prisma query builder atau tagged template $queryRaw.',
    },
    {
      selector: "CallExpression[callee.property.name='$executeRawUnsafe']",
      message:
        'Hindari $executeRawUnsafe; gunakan Prisma query builder atau tagged template $executeRaw.',
    },
  ],
};

export default [
  {
    ignores: [
      '.agents/**',
      '**/dist/**',
      '**/node_modules/**',
      'apps/api/prisma/migrations/**',
      'apps/api/src/generated/**',
      '**/coverage/**',
    ],
  },
  js.configs.recommended,
  {
    files: ['eslint.config.js'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  ...strictTypeCheckedForTs,
  {
    files: ['**/*.ts', '**/*.mts', '**/*.cts'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
      globals: {
        ...globals.node,
      },
    },
    rules: sharedStrictRules,
  },
  ...pluginVue.configs['flat/recommended'],
  {
    files: ['**/*.vue'],
    languageOptions: {
      parser: vueParser,
      parserOptions: {
        parser: tseslint.parser,
        extraFileExtensions: ['.vue'],
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
      globals: {
        ...globals.browser,
      },
    },
    plugins: {
      '@typescript-eslint': tseslint.plugin,
    },
    rules: {
      ...sharedStrictRules,
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'vue/require-default-prop': 'off',
    },
  },
  {
    files: ['apps/api/prisma/seed.ts', 'apps/api/scripts/**/*.ts'],
    rules: {
      'no-console': 'off',
    },
  },
  eslintConfigPrettier,
];
