import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e/demo',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'test-results/DemoOrder/playwright-results.json' }]],
  outputDir: 'test-results/DemoOrder',
  use: {
    baseURL: 'http://localhost:5173',
    screenshot: 'on',
    trace: 'on',
    video: 'on',
    launchOptions: {
      slowMo: 220,
    },
  },
  webServer: [
    {
      command:
        'dotnet run --project ../backend/src/Remodul.Api/Remodul.Api.csproj --no-launch-profile --urls http://localhost:5130',
      url: 'http://localhost:5130/health',
      reuseExistingServer: false,
      stdout: 'ignore',
      stderr: 'pipe',
      env: {
        ASPNETCORE_ENVIRONMENT: 'E2E',
        ASPNETCORE_URLS: 'http://localhost:5130',
        ConnectionStrings__Default:
          process.env.E2E_CONNECTION_STRING ??
          'Host=localhost;Port=5432;Database=remodul_e2e;Username=remodul;Password=remodul',
      },
    },
    {
      command: 'npm run dev',
      url: 'http://localhost:5173',
      reuseExistingServer: false,
      stdout: 'ignore',
      stderr: 'pipe',
      env: {
        VITE_API_BASE_URL: process.env.VITE_API_BASE_URL ?? 'http://localhost:5130',
        E2E_API_BASE_URL: process.env.E2E_API_BASE_URL ?? 'http://localhost:5130',
      },
    },
  ],
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
})
