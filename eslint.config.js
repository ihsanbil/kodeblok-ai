import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'public', 'dev-dist', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  /* Module boundaries (docs/ARCHITECTURE.md §3) */
  {
    files: ['src/runtime/**', 'src/codegen/**', 'src/codetext/**', 'src/blocks/**', 'src/hardware/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/editor/*', '**/ui/*', '**/app/*'],
              message: 'runtime/codegen/blocks/hardware must not depend on the editor or UI.'
            }
          ]
        }
      ]
    }
  },
  {
    files: ['src/project/**', 'src/content/**', 'src/storage/**', 'src/assets/**', 'src/i18n/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/editor/*', '**/ui/*', '**/app/*', '**/runtime/*'],
              message: 'Data/pure-logic modules must not depend on the UI, editor or runtime.'
            }
          ]
        }
      ]
    }
  },
  {
    files: ['src/editor/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['**/ui/*', '**/app/*'], message: 'The editor must not depend on the app UI.' }] }
      ]
    }
  },
  /* EduBlock Game (game/) keeps the same boundaries */
  {
    files: ['game/src/runtime/**', 'game/src/codegen/**', 'game/src/blocks/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/editor/*', '**/ui/*', '**/app/*'],
              message: 'runtime/codegen/blocks must not depend on the editor or UI.'
            }
          ]
        }
      ]
    }
  },
  {
    files: [
      'game/src/project/**',
      'game/src/content/**',
      'game/src/storage/**',
      'game/src/assets/**',
      'game/src/i18n/**'
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/editor/*', '**/ui/*', '**/app/*', '**/runtime/*'],
              message: 'Data/pure-logic modules must not depend on the UI, editor or runtime.'
            }
          ]
        }
      ]
    }
  },
  {
    files: ['game/src/editor/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['**/ui/*', '**/app/*'], message: 'The editor must not depend on the app UI.' }] }
      ]
    }
  },
  /* the landing page must stay small: it never loads an editor */
  {
    files: ['landing/**'],
    ignores: ['landing/**/*.test.ts', 'landing/e2e/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['blockly', 'blockly/*', '**/editor/*', '**/runtime/*', '**/ui/*', '**/app/*', '**/blocks/*'],
              message: 'The landing page loads no editor code.'
            }
          ]
        }
      ]
    }
  },
  {
    files: ['tests/e2e/**', 'game/tests/e2e/**'],
    languageOptions: { globals: { KB: 'readonly' } },
    rules: { 'no-useless-assignment': 'off' }
  }
);
