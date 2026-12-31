import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// Muse's VM provides a sandboxed Chromium; elsewhere Playwright's own
// downloaded browser is used.
const sandboxChromium = '/opt/hatch/bin/hatch-chromium-sandbox';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  use: {
    viewport: { width: 1400, height: 900 },
    launchOptions: existsSync(sandboxChromium) ? { executablePath: sandboxChromium } : {},
  },
});
