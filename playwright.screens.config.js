// Screenshot capture for the README (full effects, not part of CI).
import base from './playwright.config.js';
import { defineConfig } from '@playwright/test';

export default defineConfig({
  ...base,
  testDir: './tests/screens',
  retries: 0,
  reporter: 'list',
});
