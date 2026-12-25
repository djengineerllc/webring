import { test, expect } from '@playwright/test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const members = require('../../src/data/members.json')
const meta = require('../../src/data/meta.json')

test('homepage shows the ring, its members and its styles', async ({ page }) => {
    // Keep the test offline: the page embeds the banner from the live site.
    await page.route(
        url => url.hostname !== '127.0.0.1',
        route => route.abort()
    )
    const stylesheet = page.waitForResponse('**/assets/styles/main.css')

    await page.goto('/')

    expect((await stylesheet).ok()).toBe(true)
    await expect(page.locator('h1')).toHaveText(meta.title)
    await expect(page.locator('svg a')).toHaveCount(members.length)
})
