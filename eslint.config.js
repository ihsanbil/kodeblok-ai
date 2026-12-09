import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'public', 'dev-dist', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  /* Modul lama hasil pindahan dari js/: aturan dilonggarkan sampai dipecah ke TypeScript (ROADMAP 0.3). */
  {
    files: ['src/app/**/*.js'],
    rules: {
      'no-empty': 'off',
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      'no-cond-assign': 'off',
      'no-sequences': 'off',
      '@typescript-eslint/no-unused-expressions': 'off'
    }
  },
  {
    files: ['tests/e2e/**'],
    languageOptions: { globals: { KB: 'readonly' } },
    rules: { 'no-useless-assignment': 'off' }
  }
);
