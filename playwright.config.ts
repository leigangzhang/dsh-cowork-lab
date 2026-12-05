/**
 * Playwright 端到端：脚本与截图基线定稿后原样带回 dsh-cowork 当验收。
 *
 * - 截图按平台分开存（`-darwin` / `-linux`），各平台第一次跑 `npm run e2e:update` 生成自己的基线。
 * - `PW_CHROMIUM_PATH` 指向本机已装的 Chromium 时用它（版本与 @playwright/test 不一致的环境）。
 */
import { defineConfig, devices } from '@playwright/test'

const executablePath = process.env.PW_CHROMIUM_PATH

export default defineConfig({
  testDir: 'e2e',
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFileName}/{arg}-{platform}{ext}',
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
