import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';

export default defineConfig(
  globalIgnores(['**/.*/', 'dist/', 'memory/', 'public/', 'research/', 'src/assets/']),
  js.configs.recommended,
  ...svelte.configs.recommended,
  ...svelte.configs.prettier,
  {
    rules: {
      // Omitted object properties and the _ placeholder in indexed loops are intentional.
      'no-unused-vars': ['error', { ignoreRestSiblings: true, argsIgnorePattern: '^_$', varsIgnorePattern: '^_$' }],
    },
  },
  {
    files: ['src/**/*.{js,svelte}'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['*.config.js', 'scripts/**/*.{mjs,cjs}', 'tests/**/*.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    // These Node scripts also run callbacks in Chrome via Playwright.
    files: ['scripts/shot.mjs', 'scripts/ready-made.mjs', 'scripts/{measure,seen}/**/*.{js,mjs,cjs}'],
    languageOptions: { globals: globals.browser },
  },
);
