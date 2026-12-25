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

// Stands in for the functions and for Google's button.
const mockAdmin = async (page, { signedIn, signUps = [signUp], fail }) => {
    const calls = []
    await page.route('https://accounts.google.com/gsi/client', route => route.fulfill({
        contentType: 'text/javascript',
        body: `window.google = { accounts: { id: {
            initialize: options => { window.signIn = options.callback },
            renderButton: element => {
                const button = document.createElement('button')
                button.textContent = 'Sign in with Google'
                button.onclick = () => window.signIn({ credential: 'token' })
                element.append(button)
            },
            disableAutoSelect() {}
        } } }`
    }))
    await page.route('**/admin/api/*', async route => {
        const name = route.request().url().split('/').pop()
        const body = route.request().postDataJSON()
        if (body) calls.push([name, body])
        if (name === 'login') signedIn = true
        if (name === 'logout') signedIn = false
        if (body && fail) return route.fulfill({ status: 400, json: fail })
        await route.fulfill({ json: { clientId: 'client', signedIn, signUps } })
    })
    await page.goto('/admin/')
    return calls
}

test('signing in shows the queue, and signing out hides it', async ({ page }) => {
    const calls = await mockAdmin(page, { signedIn: false })
    await expect(page.locator('.admin__sign-up')).toHaveCount(0)

    await page.getByRole('button', { name: 'Sign in with Google' }).click()
    await expect(page.getByRole('status')).toHaveText('1 waiting.')
    expect(calls).toEqual([['login', { credential: 'token' }]])

    await page.getByRole('button', { name: 'Sign Out' }).click()
    await expect(page.locator('.admin__sign-up')).toHaveCount(0)
})

test('the owner can fix a sign-up and accept it', async ({ page }) => {
    const calls = await mockAdmin(page, { signedIn: true })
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
    const calls = await mockAdmin(page, { signedIn: true })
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
    const calls = await mockAdmin(page, { signedIn: true, signUps: three })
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
    const calls = await mockAdmin(page, { signedIn: true, signUps: three })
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
        signedIn: true, signUps: three, fail: { error: 'That site is already in the ring.', id: '1-a' }
    })
    await page.getByLabel('Select All').check()
    await page.getByRole('button', { name: 'Accept Selected (3)' }).click()
    await expect(page.getByRole('status')).toHaveText('Nothing was saved. Check Two.')
    await expect(page.locator('[data-id="1-a"] [data-error]')).toHaveText('That site is already in the ring.')
    await expect(page.locator('.admin__sign-up')).toHaveCount(3)
    await expect(page.getByRole('button', { name: 'Accept Selected (3)' })).toBeEnabled()
})
