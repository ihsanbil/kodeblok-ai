import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'public', 'dev-dist', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  /* Batas modul (docs/ARCHITECTURE.md §3) */
  {
    files: ['src/runtime/**', 'src/codegen/**', 'src/blocks/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/editor/*', '**/ui/*', '**/app/*'],
              message: 'runtime/codegen/blocks tidak boleh bergantung pada editor atau UI.'
            }
          ]
        }
      ]
    }
  },
  {
    files: ['src/project/**', 'src/content/**', 'src/ai/**', 'src/storage/**', 'src/assets/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/editor/*', '**/ui/*', '**/app/*', '**/runtime/*'],
              message: 'Modul data/logika murni tidak boleh bergantung pada UI, editor, atau runtime.'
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
        { patterns: [{ group: ['**/ui/*', '**/app/*'], message: 'editor tidak boleh bergantung pada UI aplikasi.' }] }
      ]
    }
  },
  {
    files: ['tests/e2e/**'],
    languageOptions: { globals: { KB: 'readonly' } },
    rules: { 'no-useless-assignment': 'off' }
  }
);
