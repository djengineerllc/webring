import { test, expect } from '@playwright/test'

const signUp = {
    id: '1-a',
    receivedAt: 1798236000000,
    title: '<img src=x onerror=alert(1)>',
    url: 'https://remixes.example/',
    email: 'dj@remixes.example',
    feed: '',
    mixTitle: 'Late Night',
    mixUrl: 'javascript:alert(1)',
    bpm: '124',
    key: '8A'
}

const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
const expires = Math.floor(Date.now() / 1000) + 3600
const token = `${encode({ alg: 'HS256' })}.${encode({ sub: '1', exp: expires })}.signature`
const signedInHash = `#access_token=${token}&refresh_token=r&token_type=bearer&expires_in=3600`

// Stands in for the functions and for Netlify's sign-in service.
const mockAdmin = async (page, { hash = signedInHash, signUps = [signUp], fail, refuse } = {}) => {
    const calls = []
    await page.route('**/.netlify/identity/**', route => route.request().url().endsWith('/user')
        ? route.fulfill({ json: { id: '1', email: 'owner@example.com', app_metadata: { roles: ['admin'] } } })
        : route.fulfill({ contentType: 'text/html', body: 'sign-in service' }))
    await page.route('**/admin/api/*', async route => {
        const name = route.request().url().split('/').pop()
        const body = route.request().postDataJSON()
        if (body) calls.push([name, body])
        if (refuse) return route.fulfill({ status: 403, json: { error: refuse } })
        if (body && fail) return route.fulfill({ status: 400, json: fail })
        await route.fulfill({ json: { signUps } })
    })
    await page.goto(`/admin/${hash}`)
    return calls
}

const signIn = page => page.getByRole('button', { name: 'Sign In with Google' })

test('a visitor sees only the sign-in button, which goes to Google', async ({ page }) => {
    await mockAdmin(page, { hash: '' })
    await expect(page.getByRole('status')).toHaveText('Sign in to see who wants to join.')
    await expect(page.locator('.admin__sign-up')).toHaveCount(0)
    await signIn(page).click()
    await page.waitForURL('**/.netlify/identity/authorize?provider=google')
})

test('coming back from Google shows the queue, and signing out hides it', async ({ page }) => {
    await mockAdmin(page)
    await expect(page.getByRole('status')).toHaveText('1 waiting.')
    expect(page.url()).not.toContain('access_token')
    await page.reload()
    await expect(page.getByRole('status')).toHaveText('1 waiting.')

    await page.getByRole('button', { name: 'Sign Out' }).click()
    await expect(signIn(page)).toBeVisible()
    await expect(page.locator('.admin__sign-up')).toHaveCount(0)
})

test('an account without the role is told so and can sign out', async ({ page }) => {
    await mockAdmin(page, { refuse: "someone@example.com can't manage this ring." })
    await expect(page.getByRole('status')).toHaveText("someone@example.com can't manage this ring.")
    await expect(page.getByRole('button', { name: 'Sign Out' })).toBeVisible()
})

test('an invite email that lands on the home page can be accepted with Google', async ({ page }) => {
    await mockAdmin(page, { hash: '' })
    await page.goto('about:blank')
    await page.goto('/#invite_token=abc')
    await page.waitForURL('**/admin/')
    await signIn(page).click()
    await page.waitForURL('**/authorize?provider=google&invite_token=abc')
})

test('a refused sign-in explains why', async ({ page }) => {
    await mockAdmin(page, { hash: '#error=access_denied&error_description=Signups+not+allowed' })
    await expect(page.getByRole('status')).toHaveText('Signups not allowed')
    await expect(signIn(page)).toBeVisible()
})

test('the owner can fix a sign-up and accept it', async ({ page }) => {
    const calls = await mockAdmin(page)
    await expect(page.getByLabel('Site Name:')).toHaveValue(signUp.title)
    await expect(page.locator('[data-link="mixUrl"]')).not.toHaveAttribute('href')

    await page.getByLabel('Site Name:').fill('Example Remixes')
    await page.getByLabel('Mix URL:').fill('https://remixes.example/late')
    await page.getByRole('button', { name: 'Accept', exact: true }).click()
    await expect(page.getByRole('status')).toContainText('Example Remixes is in.')
    expect(calls[0][1]).toMatchObject({
        signUps: [{ id: '1-a', member: { title: 'Example Remixes', bpm: '124', key: '8A' } }]
    })
    await expect(page.locator('.admin__sign-up')).toHaveCount(0)
})

test('declining asks first', async ({ page }) => {
    const calls = await mockAdmin(page)
    page.once('dialog', dialog => dialog.dismiss())
    await page.getByRole('button', { name: 'Decline', exact: true }).click()
    expect(calls).toEqual([])

    page.once('dialog', dialog => dialog.accept())
    await page.getByRole('button', { name: 'Decline', exact: true }).click()
    await expect(page.getByRole('status')).toContainText('Declined.')
    expect(calls).toEqual([['decline', { ids: ['1-a'] }]])
})

const three = ['One', 'Two', 'Three'].map((title, index) => ({
    ...signUp, title, id: `${index}-a`, mixUrl: 'https://remixes.example/late'
}))

test('the owner can accept some and decline the rest', async ({ page }) => {
    const calls = await mockAdmin(page, { signUps: three })
    const accept = page.getByRole('button', { name: /^Accept Selected/ })
    await expect(accept).toBeDisabled()

    await page.getByLabel('Select', { exact: true }).nth(0).check()
    await page.getByLabel('Select', { exact: true }).nth(2).check()
    await expect(accept).toHaveText('Accept Selected (2)')
    await accept.click()
    await expect(page.getByRole('status')).toContainText('2 sites are in.')
    expect(calls[0][1].signUps.map(({ member }) => member.title)).toEqual(['One', 'Three'])
    await expect(page.locator('.admin__sign-up')).toHaveCount(1)
})

test('select all works with decline, after asking', async ({ page }) => {
    const calls = await mockAdmin(page, { signUps: three })
    await page.getByLabel('Select All').check()
    page.once('dialog', dialog => {
        expect(dialog.message()).toContain('Decline 3 sign-ups?')
        dialog.accept()
    })
    await page.getByRole('button', { name: 'Decline Selected (3)' }).click()
    await expect(page.getByRole('status')).toHaveText('Declined. Nobody is waiting to join.')
    expect(calls).toEqual([['decline', { ids: ['0-a', '1-a', '2-a'] }]])
})

test('a refused group stays and marks the sign-up to fix', async ({ page }) => {
    await mockAdmin(page, {
        signUps: three, fail: { error: 'That site is already in the ring.', id: '1-a' }
    })
    await page.getByLabel('Select All').check()
    await page.getByRole('button', { name: 'Accept Selected (3)' }).click()
    await expect(page.getByRole('status')).toHaveText('Nothing was saved. Check Two.')
    await expect(page.locator('[data-id="1-a"] [data-error]')).toHaveText('That site is already in the ring.')
    await expect(page.locator('.admin__sign-up')).toHaveCount(3)
    await expect(page.getByRole('button', { name: 'Accept Selected (3)' })).toBeEnabled()
})
