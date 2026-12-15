import { defineConfig, devices } from '@playwright/test'

const apiPort = Number.parseInt(process.env.E2E_API_PORT ?? '5130', 10)
const fePort = Number.parseInt(process.env.E2E_FE_PORT ?? '5173', 10)
const apiBaseUrl = process.env.E2E_API_BASE_URL ?? `http://localhost:${apiPort}`
const baseUrl = process.env.E2E_BASE_URL ?? `http://localhost:${fePort}`
const apiCommand =
  process.env.E2E_API_COMMAND ??
  `dotnet run --project ../backend/src/Remodul.Api/Remodul.Api.csproj --no-launch-profile --urls ${apiBaseUrl}`
const connectionString =
  process.env.E2E_CONNECTION_STRING ??
  'Host=localhost;Port=5432;Database=remodul_e2e;Username=remodul;Password=remodul'
const protocolRoot = process.env.E2E_PROTOCOL_ROOT
const reuseServer = (process.env.E2E_REUSE_SERVER ?? 'false').toLowerCase() === 'true'
const disableWebServer = (process.env.E2E_DISABLE_WEBSERVER ?? 'false').toLowerCase() === 'true'
const reporterOutputFile = process.env.E2E_RESULTS_JSON ?? 'test-results/playwright-results.json'
const outputDir = process.env.E2E_OUTPUT_DIR ?? 'test-results'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [['list'], ['json', { outputFile: reporterOutputFile }]],
  outputDir,
  use: {
    baseURL: baseUrl,
    screenshot: (process.env.PW_SCREENSHOT as 'off' | 'on' | 'only-on-failure' | undefined) ?? 'on',
    trace: 'on-first-retry',
  },
  ...(disableWebServer
    ? {}
    : {
        webServer: [
          {
            command: apiCommand,
            url: `${apiBaseUrl}/health`,
            reuseExistingServer: reuseServer,
            stdout: 'ignore',
            stderr: 'pipe',
            env: {
              ASPNETCORE_ENVIRONMENT: 'E2E',
              ASPNETCORE_URLS: apiBaseUrl,
              Security__EnableTestApi: 'true',
              Testing__AllowClockOverride: 'true',
              ConnectionStrings__Default: connectionString,
              ...(protocolRoot ? { Storage__ProtocolRoot: protocolRoot } : {}),
            },
          },
          {
            command: `npm run dev -- --host 127.0.0.1 --port ${fePort} --strictPort`,
            url: baseUrl,
            reuseExistingServer: reuseServer,
            stdout: 'ignore',
            stderr: 'pipe',
            env: {
              VITE_API_BASE_URL: apiBaseUrl,
              WEB_LOCAL_API_PROXY_TARGET: apiBaseUrl,
              E2E_API_BASE_URL: apiBaseUrl,
            },
          },
        ],
      }),
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
})
