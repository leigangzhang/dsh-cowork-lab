/**
 * Playwright 端到端：脚本与截图基线定稿后原样带回 dsh-cowork 当验收。
 *
 * - 截图基线只有 macOS 一套，不入 git：`npm run shots -- pull` 取回（见 scripts/shots.mjs）。
 *   其他系统只跑行为，不比截图。
 * - `PW_CHROMIUM_PATH` 指向本机已装的 Chromium 时用它（版本与 @playwright/test 不一致的环境）。
 */
import { defineConfig, devices } from '@playwright/test'

const executablePath = process.env.PW_CHROMIUM_PATH

export default defineConfig({
  testDir: 'e2e',
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFileName}/{arg}-{platform}{ext}',
  ignoreSnapshots: process.platform !== 'darwin',
  fullyParallel: true,
  reporter: [['list']],
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: 'disabled' } },
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'off',
    ...devices['Desktop Chrome'],
    deviceScaleFactor: 1,
    launchOptions: executablePath === undefined ? {} : { executablePath },
  },
  webServer: {
    command: 'node scripts/serve.mjs',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
  },
})
