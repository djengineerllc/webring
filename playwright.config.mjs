import { defineConfig } from '@playwright/test'

export default defineConfig({
    testDir: 'tests/e2e',
    forbidOnly: !!process.env.CI,
    use: { baseURL: 'http://127.0.0.1:4173' },
    webServer: {
        command: 'node tests/e2e/server.mjs',
        url: 'http://127.0.0.1:4173',
        reuseExistingServer: false
    }
})
