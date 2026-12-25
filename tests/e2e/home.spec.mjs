/* global document */
import { test, expect } from '@playwright/test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const members = require('../../src/data/members.json')
const meta = require('../../src/data/meta.json')

test('homepage shows the ring, its members and its styles', async ({ page }) => {
    const stylesheet = page.waitForResponse('**/assets/styles/main.css')

    await page.goto('/')

    expect((await stylesheet).ok()).toBe(true)
    await expect(page.locator('h1')).toHaveText(meta.title)
    await expect(page.locator('.sites tbody tr:not(.sites__empty)')).toHaveCount(members.length)
    await expect(page.locator('svg a')).toHaveCount(members.length)
})

test('banner shows the owner and every ring link', async ({ page }) => {
    await page.goto('/')

    const banner = page.locator('webring-banner').first()
    await expect(banner).toContainText('is owned by Your Name Here')
    await expect(banner.locator('.links a')).toHaveText([
        'Skip Prev',
        'Prev',
        'Next',
        'Skip Next',
        'Random',
        'Next 5',
        'Beatmatch',
        'List Sites'
    ])
    await expect(banner.getByRole('link', { name: 'Next', exact: true }))
        .toHaveAttribute('href', /\/next\?from=/)
})

test('sign-up form asks for an email address and says how it is used', async ({ page }) => {
    await page.goto('/')

    const email = page.getByLabel('Your Email:')
    await expect(email).toHaveAttribute('type', 'email')
    await expect(email).toHaveAttribute('name', 'email')
    await expect(email).toHaveAttribute('required')
    await expect(email).toHaveAccessibleDescription(/Never published/)
})

test('map labels stay inside the map', async ({ page }) => {
    await page.goto('/')

    const map = await page.locator('svg.map').boundingBox()
    const labels = await page.locator('svg.map text').all()
    expect(labels).toHaveLength(members.length)
    for (const label of labels) {
        const box = await label.boundingBox()
        expect(box.x).toBeGreaterThanOrEqual(map.x)
        expect(box.x + box.width).toBeLessThanOrEqual(map.x + map.width)
    }
})

test('mixer banner shows the owner, its four buttons and the pixel font', async ({ page }) => {
    await page.goto('/')

    const banner = page.locator('webring-banner[theme="mixer"]')
    await expect(banner).toContainText('Owned by Your Name Here')
    await expect(banner.locator('.keys a')).toHaveText(['Prev', 'Random', 'Next', 'Beatmatch'])
    await expect(banner.getByRole('link', { name: 'Beatmatch' }))
        .toHaveAttribute('href', /\/beatmatch\?from=/)
    await expect.poll(() => page.evaluate(() =>
        [...document.fonts].filter(font => font.family.includes('Crossfade Pixel')).map(font => font.status)
    )).toEqual(['loaded', 'loaded'])
})
